import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TABLES,
  contactId,
  mapContact,
  mapEvent,
  mapRequest,
  mergeSession,
  mergeVisitor,
  requestId,
} from '../scripts/projectos/schema.mjs';

const columnNames = (table) => new Set(TABLES.find((entry) => entry.name === table).columns.map((column) => column.name));

function assertKnownColumns(table, row) {
  const known = columnNames(table);
  for (const key of Object.keys(row)) {
    assert.ok(known.has(key), `${table}.${key} is not a defined column`);
  }
}

test('ProjectOS table definitions use valid unique column names', () => {
  assert.equal(TABLES.length, 5);
  for (const table of TABLES) {
    assert.match(table.name, /^[a-z0-9_]+$/);
    assert.ok(table.columns.length <= 100, `${table.name} has too many columns`);
    const seen = new Set();
    for (const column of table.columns) {
      assert.match(column.name, /^[a-z0-9_]+$/);
      assert.notEqual(column.name, 'id', 'ProjectOS reserves the id column');
      assert.ok(!seen.has(column.name), `duplicate column ${table.name}.${column.name}`);
      seen.add(column.name);
      assert.ok(['string', 'number', 'boolean', 'datetime', 'json'].includes(column.type));
    }
  }
});

test('mapEvent extracts event, profile, geo and only known columns', () => {
  const record = {
    event: {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'scroll_depth',
      at: Date.UTC(2026, 11, 19, 10, 0, 0),
      visitor_id: 'visitor-1',
      session_id: 'session-1',
      page_id: 'page-1',
      path: '/',
      locale: 'en',
      language: 'en',
      device: 'desktop',
      browser: 'Chrome',
      os: 'Linux',
      properties: { percent: 50, section: 'projects', unknown: 'x' },
      profile: { device_type: 'desktop', webdriver: false },
      acquisition: { referrer_host: 'google.com', campaign: { utm_source: 'newsletter' } },
    },
    server: {
      ip: '203.0.113.5',
      ip_version: 'IPv4',
      headers: { user_agent: 'Mozilla/5.0' },
      geo: { country: 'Yemen', country_code: 'YE', city: 'Sanaa' },
    },
  };
  const row = mapEvent(record);
  assertKnownColumns('visitor_events', row);
  assert.equal(row.event_id, record.event.id);
  assert.equal(row.event_name, 'scroll_depth');
  assert.equal(row.percent, 50);
  assert.equal(row.section, 'projects');
  assert.equal(row.country, 'Yemen');
  assert.equal(row.city, 'Sanaa');
  assert.equal(row.referrer_host, 'google.com');
  assert.equal(row.occurred_at, '2026-12-19T10:00:00.000Z');
  assert.deepEqual(row.properties_json, record.event.properties);
  assert.equal(mapEvent({ event: { name: 'no-id' } }), null);
});

test('mapRequest and mapContact produce deterministic ids and valid rows', () => {
  const request = {
    status_code: 200,
    server: {
      received_at: '2026-12-19T10:00:00.000Z',
      ip: '203.0.113.5',
      ip_version: 'IPv4',
      method: 'GET',
      path: '/',
      http_version: '1.1',
      tls: { encrypted: true, protocol: 'TLSv1.3' },
      headers: { user_agent: 'Mozilla/5.0', host: 'esmailx.com' },
      query: {},
      geo: { country: 'Yemen', city: 'Sanaa', isp: 'ISP', asn: 'AS1' },
    },
  };
  const row = mapRequest(request);
  assertKnownColumns('http_requests', row);
  assert.equal(row.status_code, 200);
  assert.equal(row.tls_encrypted, true);
  assert.equal(requestId(request), requestId(structuredClone(request)));
  assert.match(row.request_id, /^[a-f0-9]{40}$/);

  const contact = {
    received_at: '2026-12-19T10:00:00.000Z',
    contact: { name: 'Visitor', email: 'visitor@example.com', message: 'Hello', locale: 'en', page_url: '/ar/' },
    server: { ip: '203.0.113.5', headers: { visitor_cookie: 'cookie-1' }, geo: { country: 'Yemen', city: 'Sanaa' } },
  };
  const contactRow = mapContact(contact);
  assertKnownColumns('contact_submissions', contactRow);
  assert.equal(contactRow.email, 'visitor@example.com');
  assert.equal(contactId(contact), contactId(structuredClone(contact)));
});

test('mergeSession aggregates scroll, clicks, pages, profile and geo', () => {
  const base = {
    event: {
      id: 'evt-1',
      name: 'page_view',
      at: Date.UTC(2026, 11, 19, 10, 0, 0),
      visitor_id: 'visitor-1',
      session_id: 'session-1',
      path: '/',
      locale: 'en',
      profile: { device_type: 'desktop', os_name: 'Linux', browser_name: 'Chrome', screen_w: 1920, webdriver: false },
    },
    server: { ip: '203.0.113.5', ip_version: 'IPv4', geo: { country: 'Yemen', city: 'Sanaa', isp: 'ISP', asn: 'AS1' } },
  };
  let session = mergeSession(undefined, base);
  assertKnownColumns('visitor_sessions', session);
  assert.equal(session.page_views, 1);
  assert.equal(session.country, 'Yemen');

  session = mergeSession(session, {
    ...base,
    event: {
      ...base.event,
      id: 'evt-2',
      name: 'scroll_depth',
      at: Date.UTC(2026, 11, 19, 10, 0, 30),
      properties: { percent: 75 },
    },
  });
  session = mergeSession(session, {
    ...base,
    event: {
      ...base.event,
      id: 'evt-3',
      name: 'click',
      at: Date.UTC(2026, 11, 19, 10, 1, 5),
      properties: { target: 'contact' },
    },
  });
  assert.equal(session.page_views, 1);
  assert.equal(session.total_clicks, 1);
  assert.equal(session.max_scroll_pct, 75);
  assert.equal(session.duration_ms, 65_000);
  assert.equal(session.is_engaged_reader, true);
  assert.equal(session.has_hiring_intent, true);
  assert.equal(session.screen_w, 1920);
  assertKnownColumns('visitor_sessions', session);
});

test('mergeVisitor tracks first/last seen, visit count and last context', () => {
  const first = {
    event: {
      id: 'evt-1',
      name: 'page_view',
      at: Date.UTC(2026, 11, 19, 10, 0, 0),
      visitor_id: 'visitor-1',
      session_id: 'session-1',
      path: '/',
      locale: 'en',
      profile: { device_type: 'desktop', os_name: 'Linux', browser_name: 'Chrome', visit_count: 2, returning: true },
    },
    server: { geo: { country: 'Yemen', country_code: 'YE', city: 'Sanaa', isp: 'ISP' } },
  };
  const visitor = mergeVisitor(undefined, first);
  assertKnownColumns('visitors', visitor);
  assert.equal(visitor.visitor_id, 'visitor-1');
  assert.equal(visitor.visit_count, 2);
  assert.equal(visitor.is_returning, true);
  assert.equal(visitor.last_city, 'Sanaa');

  const updated = mergeVisitor(visitor, {
    ...first,
    event: {
      ...first.event,
      at: Date.UTC(2026, 11, 19, 12, 0, 0),
      path: '/ar/',
      locale: 'ar',
      profile: { device_type: 'mobile', os_name: 'Android', browser_name: 'Chrome', visit_count: 3, returning: true },
    },
    server: { geo: { country: 'Saudi Arabia', country_code: 'SA', city: 'Riyadh', isp: 'ISP2' } },
  });
  assert.equal(updated.visit_count, 3);
  assert.equal(updated.last_locale, 'ar');
  assert.equal(updated.last_path, '/ar/');
  assert.equal(updated.last_city, 'Riyadh');
  assert.equal(updated.first_seen_at, visitor.first_seen_at);
  assert.equal(visitor.visit_count, 2, 'mergeVisitor must not mutate previous snapshot');
  assertKnownColumns('visitors', updated);
});

test('mergeSession does not mutate snapshots, handles out-of-order events, preserves bot_risk, and counts real clicks/hiring intent', () => {
  const s1 = mergeSession(undefined, {
    event: {
      id: 'e1',
      name: 'page_view',
      at: 1_700_000_060_000,
      session_id: 's1',
      visitor_id: 'v1',
      path: '/',
      locale: 'en',
      profile: { webdriver: true, features: { webgpu: true } },
    },
    server: { headers: { user_agent: 'Mozilla/5.0' } },
  });
  assert.equal(s1.bot_risk, true);
  assert.equal(s1.page_views, 1);

  const s2 = mergeSession(s1, {
    event: {
      id: 'e2',
      name: 'project_open',
      at: 1_700_000_010_000,
      session_id: 's1',
      visitor_id: 'v1',
      path: '/',
      locale: 'en',
      properties: { target: 'fastaqim' },
    },
    server: { headers: { user_agent: 'Mozilla/5.0' } },
  });
  assert.equal(s1.total_clicks, 0, 'mergeSession must not mutate previous snapshot');
  assert.equal(s2.total_clicks, 1);
  assert.equal(s2.bot_risk, true, 'bot_risk must remain true across subsequent events');
  assert.equal(s2.duration_ms, 50_000);
  assert.ok(Date.parse(s2.ended_at) > Date.parse(s2.started_at));
  assert.equal(s2.has_hiring_intent, false);

  const s3 = mergeSession(s2, {
    event: {
      id: 'e3',
      name: 'contact_submit',
      at: 1_700_000_090_000,
      session_id: 's1',
      visitor_id: 'v1',
      path: '/',
      locale: 'en',
    },
    server: { headers: { user_agent: 'Mozilla/5.0' } },
  });
  assert.equal(s3.total_clicks, 2);
  assert.equal(s3.has_hiring_intent, true);
  assert.equal(s3.duration_ms, 80_000);
  assert.equal(s2.total_clicks, 1);
});
