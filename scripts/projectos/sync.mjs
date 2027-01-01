#!/usr/bin/env node
/**
 * ProjectOS analytics sync worker.
 *
 * Tails the NDJSON analytics files produced by scripts/analytics-server.mjs and
 * pushes them into ProjectOS tables through the auto-API. Runs completely
 * outside the web server, so it has zero impact on site performance.
 *
 * Usage:
 *   node scripts/projectos/sync.mjs            # continuous worker (default)
 *   node scripts/projectos/sync.mjs --once     # process everything pending and exit
 *   node scripts/projectos/sync.mjs --interval=5000
 */

import { open, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient, ProjectOsError } from './client.mjs';
import { mapContact, mapEvent, mapRequest, mergeSession, mergeVisitor } from './schema.mjs';

const FILE_PATTERN = /^(events|requests|contacts)-\d{4}-\d{2}-\d{2}\.ndjson$/;
const BATCH_SIZE = 100;
const MAX_LINES_PER_CHUNK = 500;
const MAX_ID_CACHE_PER_TABLE = 10_000;
const MAX_CACHED_SESSIONS = 5_000;
const MAX_CACHED_VISITORS = 5_000;

function setBounded(map, key, value, maxSize) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`[sync] Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

const args = new Set(process.argv.slice(2));
const once = args.has('--once');
const intervalArg = [...args].find((arg) => arg.startsWith('--interval='));
const intervalMs = Math.max(1000, Number(intervalArg?.split('=')[1] || process.env.PROJECTOS_SYNC_INTERVAL_MS || 3000));

const client = createClient({
  baseUrl: required('PROJECTOS_URL'),
  projectId: required('PROJECTOS_PROJECT_ID'),
  secretKey: required('PROJECTOS_SECRET_KEY'),
});
const dataDir = process.env.ANALYTICS_DATA_DIR || '/srv/apps/portfolio/shared/data/analytics';
const statePath = process.env.PROJECTOS_SYNC_STATE || join(dataDir, '..', 'projectos-sync-state.json');
const lockPath = `${statePath}.lock`;

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

async function loadState() {
  try {
    const raw = await readFile(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.files && typeof parsed.files === 'object') return parsed;
  } catch {
    /* first run */
  }
  return { files: {}, updatedAt: null };
}

let state = await loadState();
let stateDirty = false;

async function saveState() {
  if (!stateDirty) return;
  state.updatedAt = new Date().toISOString();
  const tmp = `${statePath}.tmp-${process.pid}`;
  await writeFile(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  await rename(tmp, statePath);
  stateDirty = false;
}

function setOffset(fileName, offset, records) {
  const previous = state.files[fileName] || { offset: 0, records: 0 };
  state.files[fileName] = { offset, records: (previous.records || 0) + records };
  stateDirty = true;
}

/* ------------------------------------------------------------------ */
/* Lock                                                                */
/* ------------------------------------------------------------------ */

let lockHandle = null;

async function acquireLock() {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      lockHandle = await open(lockPath, 'wx', 0o600);
      await lockHandle.writeFile(String(process.pid));
      return true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let pid = 0;
      try {
        pid = Number((await readFile(lockPath, 'utf8')).trim());
      } catch {
        /* ignore */
      }
      let alive = false;
      if (pid > 0) {
        try {
          process.kill(pid, 0);
          alive = true;
        } catch {
          alive = false;
        }
      }
      if (alive) return false;
      await unlink(lockPath).catch(() => {});
    }
  }
  return false;
}

async function releaseLock() {
  if (!lockHandle) return;
  await lockHandle.close().catch(() => {});
  lockHandle = null;
  await unlink(lockPath).catch(() => {});
}

/* ------------------------------------------------------------------ */
/* ProjectOS upsert + batch helpers                                    */
/* ------------------------------------------------------------------ */

/** tableName -> Map(key -> recordId) */
const recordIdCache = new Map();

function idCacheFor(table) {
  if (!recordIdCache.has(table)) recordIdCache.set(table, new Map());
  return recordIdCache.get(table);
}

async function findRecordId(table, keyColumn, keyValue) {
  const { data } = await client.listRecords(table, { filter: keyColumn, value: keyValue, limit: 1 });
  return data[0]?.id || null;
}

async function upsertRecord(table, keyColumn, keyValue, values) {
  const cache = idCacheFor(table);
  let recordId = cache.get(keyValue);
  if (recordId) {
    setBounded(cache, keyValue, recordId, MAX_ID_CACHE_PER_TABLE);
  } else {
    recordId = await findRecordId(table, keyColumn, keyValue);
    if (recordId) setBounded(cache, keyValue, recordId, MAX_ID_CACHE_PER_TABLE);
  }
  if (recordId) {
    try {
      await client.updateRecord(table, recordId, values);
      return 'updated';
    } catch (error) {
      if (error instanceof ProjectOsError && error.status === 404) {
        cache.delete(keyValue);
        recordId = null;
      } else {
        throw error;
      }
    }
  }
  try {
    const result = await client.insertRows(table, [values]);
    const created = result.data;
    if (created?.id) setBounded(cache, keyValue, created.id, MAX_ID_CACHE_PER_TABLE);
    return 'created';
  } catch (error) {
    if (error instanceof ProjectOsError && error.status === 409) {
      // Another writer created it in the meantime: look it up and patch.
      const existing = await findRecordId(table, keyColumn, keyValue);
      if (existing) {
        setBounded(cache, keyValue, existing, MAX_ID_CACHE_PER_TABLE);
        await client.updateRecord(table, existing, values);
        return 'updated';
      }
      return 'duplicate';
    }
    throw error;
  }
}

/**
 * Insert rows in batches. Duplicate rows (409) and invalid rows (400/413) are
 * isolated row-by-row so a single bad record can never block the pipeline.
 * Transient/network failures are rethrown so the caller retries the chunk.
 */
async function insertRowsSafely(table, rows, stats) {
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    const batch = rows.slice(start, start + BATCH_SIZE);
    try {
      const result = await client.insertRows(table, batch);
      stats.inserted += result.count ?? batch.length;
    } catch (error) {
      const status = error instanceof ProjectOsError ? error.status : 0;
      if (!status || status >= 500 || status === 429) throw error;
      // Batch-level rejection: retry each row individually.
      for (const row of batch) {
        try {
          await client.insertRows(table, [row]);
          stats.inserted += 1;
        } catch (rowError) {
          const rowStatus = rowError instanceof ProjectOsError ? rowError.status : 0;
          if (rowStatus === 409) {
            stats.duplicates += 1;
            continue;
          }
          if (rowStatus >= 400 && rowStatus < 500) {
            stats.rejected += 1;
            const key = row.event_id || row.request_id || row.contact_id || '';
            console.warn(`[sync] ${table}: rejected row ${key}: ${rowError.message}`);
            continue;
          }
          throw rowError;
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Chunk processing                                                    */
/* ------------------------------------------------------------------ */

const sessions = new Map();
const visitors = new Map();

/**
 * Load the most recent sessions/visitors from ProjectOS so that aggregates
 * continue from the stored state after a worker restart instead of starting
 * from zero for sessions that are still active.
 */
async function preloadRecent(table, keyColumn, map, maxRecords = 2000) {
  const cache = idCacheFor(table);
  let offset = 0;
  let loaded = 0;
  for (;;) {
    const { data, total } = await client.listRecords(table, {
      limit: 100,
      offset,
      sort: 'updatedAt',
      dir: 'desc',
    });
    for (const record of data) {
      const key = record[keyColumn];
      if (!key) continue;
      const { id, createdAt, updatedAt, _meta, ...values } = record;
      void createdAt;
      void updatedAt;
      void _meta;
      setBounded(map, key, values, maxRecords);
      setBounded(cache, key, id, MAX_ID_CACHE_PER_TABLE);
      loaded += 1;
    }
    offset += data.length;
    if (data.length < 100 || offset >= total || loaded >= maxRecords) break;
  }
  return loaded;
}

async function preloadAggregates() {
  try {
    const [sessionCount, visitorCount] = await Promise.all([
      preloadRecent('visitor_sessions', 'session_id', sessions),
      preloadRecent('visitors', 'visitor_id', visitors),
    ]);
    console.log(`[sync] preloaded ${sessionCount} sessions, ${visitorCount} visitors from ProjectOS`);
  } catch (error) {
    console.warn(`[sync] preload skipped: ${error.message}`);
  }
}

function parseLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

async function processChunk(fileName, kind, rawLines) {
  const eventRows = [];
  const requestRows = [];
  const contactRows = [];
  const sessionSnapshots = new Map();
  const visitorSnapshots = new Map();

  for (const rawLine of rawLines) {
    const record = parseLine(rawLine);
    if (!record) continue;

    if (kind === 'events') {
      const row = mapEvent(record);
      if (row) eventRows.push(row);
      const event = record.event;
      if (event?.session_id) {
        const key = event.session_id;
        if (!sessionSnapshots.has(key)) {
          const existing = sessions.get(key);
          sessionSnapshots.set(key, existing === undefined ? undefined : structuredClone(existing));
        }
        const merged = mergeSession(sessions.get(key), record);
        if (merged) setBounded(sessions, key, merged, MAX_CACHED_SESSIONS);
      }
      if (event?.visitor_id) {
        const key = event.visitor_id;
        if (!visitorSnapshots.has(key)) {
          const existing = visitors.get(key);
          visitorSnapshots.set(key, existing === undefined ? undefined : structuredClone(existing));
        }
        const merged = mergeVisitor(visitors.get(key), record);
        if (merged) setBounded(visitors, key, merged, MAX_CACHED_VISITORS);
      }
    } else if (kind === 'requests') {
      const row = mapRequest(record);
      if (row) requestRows.push(row);
    } else if (kind === 'contacts') {
      const row = mapContact(record);
      if (row) contactRows.push(row);
    }
  }

  const stats = {
    fileName,
    events: 0,
    requests: 0,
    contacts: 0,
    sessions: { created: 0, updated: 0 },
    visitors: { created: 0, updated: 0 },
    inserted: 0,
    duplicates: 0,
    rejected: 0,
  };

  try {
    if (eventRows.length) {
      await insertRowsSafely('visitor_events', eventRows, stats);
      stats.events = eventRows.length;
    }
    if (requestRows.length) {
      await insertRowsSafely('http_requests', requestRows, stats);
      stats.requests = requestRows.length;
    }
    if (contactRows.length) {
      await insertRowsSafely('contact_submissions', contactRows, stats);
      stats.contacts = contactRows.length;
    }

    for (const [key, snapshot] of sessionSnapshots) {
      const values = sessions.get(key);
      if (!values) continue;
      const action = await upsertRecord('visitor_sessions', 'session_id', key, values);
      if (action === 'created') stats.sessions.created += 1;
      else if (action === 'updated') stats.sessions.updated += 1;
      void snapshot;
    }
    for (const [key, snapshot] of visitorSnapshots) {
      const values = visitors.get(key);
      if (!values) continue;
      const action = await upsertRecord('visitors', 'visitor_id', key, values);
      if (action === 'created') stats.visitors.created += 1;
      else if (action === 'updated') stats.visitors.updated += 1;
      void snapshot;
    }
    return stats;
  } catch (error) {
    // Roll back in-memory aggregates so a retry does not double count.
    for (const [key, snapshot] of sessionSnapshots) {
      if (snapshot === undefined) sessions.delete(key);
      else setBounded(sessions, key, snapshot, MAX_CACHED_SESSIONS);
    }
    for (const [key, snapshot] of visitorSnapshots) {
      if (snapshot === undefined) visitors.delete(key);
      else setBounded(visitors, key, snapshot, MAX_CACHED_VISITORS);
    }
    throw error;
  }
}

async function listAnalyticsFiles() {
  let names;
  try {
    names = await readdir(dataDir);
  } catch {
    return [];
  }
  return names.filter((name) => FILE_PATTERN.test(name)).sort();
}

async function readChunk(fileName, offset, maxLines = MAX_LINES_PER_CHUNK) {
  const filePath = join(dataDir, fileName);
  const info = await stat(filePath);
  let start = offset;
  if (info.size < start) start = 0; // file was truncated/replaced
  if (info.size === start) return { lines: [], nextOffset: start, truncated: start !== offset };

  const length = Math.min(info.size - start, 4 * 1024 * 1024);
  const buffer = Buffer.alloc(length);
  const handle = await open(filePath, 'r');
  try {
    await handle.read(buffer, 0, length, start);
  } finally {
    await handle.close();
  }

  const lines = [];
  let consumed = 0;
  let lineStart = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    if (buffer[i] === 10) {
      lines.push(buffer.subarray(lineStart, i).toString('utf8'));
      consumed = i + 1;
      lineStart = i + 1;
      if (lines.length >= maxLines) break;
    }
  }
  return { lines, nextOffset: start + consumed, truncated: start !== offset };
}

/* ------------------------------------------------------------------ */
/* Cycle                                                               */
/* ------------------------------------------------------------------ */

async function runCycle() {
  let totalRecords = 0;
  let progress = true;

  while (progress) {
    progress = false;
    const files = await listAnalyticsFiles();

    for (const fileName of files) {
      const kind = fileName.slice(0, fileName.indexOf('-'));
      let offset = state.files[fileName]?.offset || 0;

      for (;;) {
        const { lines, nextOffset, truncated } = await readChunk(fileName, offset);
        if (truncated && lines.length === 0 && nextOffset === 0) {
          setOffset(fileName, 0, 0);
          await saveState();
          offset = 0;
          continue;
        }
        if (!lines.length) break;

        const stats = await processChunk(fileName, kind, lines);
        offset = nextOffset;
        setOffset(fileName, offset, lines.length);
        await saveState();
        progress = true;
        totalRecords += lines.length;

        const changed =
          stats.events + stats.requests + stats.contacts + stats.sessions.created + stats.sessions.updated +
          stats.visitors.created + stats.visitors.updated;
        if (changed > 0 || stats.duplicates > 0 || stats.rejected > 0) {
          console.log(
            `[sync] ${fileName}: +${stats.events} events, +${stats.requests} requests, +${stats.contacts} contacts, ` +
              `sessions ${stats.sessions.created}/${stats.sessions.updated} (new/upd), ` +
              `visitors ${stats.visitors.created}/${stats.visitors.updated} (new/upd), ` +
              `duplicates ${stats.duplicates}, rejected ${stats.rejected}`,
          );
        }
        if (lines.length < MAX_LINES_PER_CHUNK) break;
      }
    }
  }
  return totalRecords;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

let stopping = false;
process.on('SIGTERM', () => {
  stopping = true;
});
process.on('SIGINT', () => {
  stopping = true;
});

async function main() {
  const locked = await acquireLock();
  if (!locked) {
    console.log('[sync] Another sync worker is already running; exiting.');
    return;
  }
  try {
    console.log(
      `[sync] started (${once ? 'once' : `interval ${intervalMs}ms`}) -> ${process.env.PROJECTOS_URL} project ${process.env.PROJECTOS_PROJECT_ID}`,
    );
    await preloadAggregates();
    do {
      try {
        const count = await runCycle();
        if (once) console.log(`[sync] processed ${count} new records.`);
      } catch (error) {
        console.error(`[sync] cycle failed: ${error.message}`);
        if (once) process.exitCode = 1;
      }
      if (once || stopping) break;
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    } while (!stopping);
  } finally {
    await saveState().catch(() => {});
    await releaseLock();
  }
}

await main();
