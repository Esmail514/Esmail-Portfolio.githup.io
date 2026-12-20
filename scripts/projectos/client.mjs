/**
 * Minimal ProjectOS auto-API client (Node built-ins only).
 * Docs: https://projectos.esmailx.com/api/v1/docs
 */

export class ProjectOsError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'ProjectOsError';
    this.status = status;
    this.body = body;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createClient({
  baseUrl,
  projectId,
  secretKey,
  fetchImpl = fetch,
  timeoutMs = 20_000,
  retries = 3,
} = {}) {
  if (!baseUrl || !projectId || !secretKey) {
    throw new Error('ProjectOS client requires baseUrl, projectId and secretKey');
  }
  const root = baseUrl.replace(/\/+$/, '');
  const projectPath = `${root}/api/v1/projects/${encodeURIComponent(projectId)}`;

  async function call(path, { method = 'GET', body, query } = {}) {
    const url = new URL(projectPath + path);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(url, {
          method,
          headers: {
            'x-api-key': secretKey,
            accept: 'application/json',
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });
        clearTimeout(timer);
        const text = await response.text();
        let parsed;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          parsed = { raw: text };
        }
        if (response.ok) return parsed;
        const message = parsed?.error || parsed?.message || `HTTP ${response.status}`;
        const error = new ProjectOsError(message, response.status, parsed);
        // Retry only transient failures.
        if (response.status >= 500 || response.status === 429) {
          lastError = error;
          if (attempt < retries) {
            await sleep(400 * 2 ** attempt);
            continue;
          }
        }
        throw error;
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof ProjectOsError) throw error;
        lastError = error;
        if (attempt < retries) {
          await sleep(400 * 2 ** attempt);
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  }

  return {
    async listTables() {
      const data = await call('/tables');
      return Array.isArray(data?.tables) ? data.tables : [];
    },

    async createTable(definition) {
      return call('/tables', { method: 'POST', body: definition });
    },

    async insertRows(table, rows) {
      if (!Array.isArray(rows) || rows.length === 0) return { count: 0 };
      if (rows.length === 1) {
        const data = await call(`/${encodeURIComponent(table)}`, { method: 'POST', body: rows[0] });
        return { count: 1, data: data?.data };
      }
      const data = await call(`/${encodeURIComponent(table)}`, { method: 'POST', body: rows });
      return { count: data?.count ?? rows.length, data: data?.data };
    },

    async listRecords(table, { filter, value, limit = 1, offset = 0, sort, dir } = {}) {
      const data = await call(`/${encodeURIComponent(table)}`, {
        query: { filter, value, limit, offset, sort, dir },
      });
      return { total: data?.total ?? 0, data: Array.isArray(data?.data) ? data.data : [] };
    },

    async updateRecord(table, recordId, values) {
      return call(`/${encodeURIComponent(table)}`, {
        method: 'PATCH',
        query: { id: recordId },
        body: values,
      });
    },

    async ping() {
      return call('/native-sql', { method: 'POST', body: { sql: 'select 1' } });
    },
  };
}
