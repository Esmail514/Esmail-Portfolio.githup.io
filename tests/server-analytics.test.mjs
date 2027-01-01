import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAnalyticsStore, extractClientIp, extractRequestMeta, ipVersion, isPrivateIp } from '../scripts/analytics-server.mjs';
import { buildAnalyticsReport } from '../scripts/analytics-insights.mjs';
import { createPortfolioServer } from '../scripts/serve.mjs';

test('extracts normalized IPv4/IPv6 client IP and classifies public vs private addresses', () => {
  assert.equal(extractClientIp({ headers: { 'cf-connecting-ip': '198.51.100.99', 'x-forwarded-for': '203.0.113.42, 10.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } }), '198.51.100.99');
  assert.equal(extractClientIp({ headers: { 'x-forwarded-for': '203.0.113.42, 10.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } }), '203.0.113.42');
  assert.equal(extractClientIp({ headers: {}, socket: { remoteAddress: '::ffff:198.51.100.7' } }), '198.51.100.7');
  assert.equal(ipVersion('203.0.113.42'), 'IPv4');
  assert.equal(ipVersion('2001:db8::1'), 'IPv6');
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('192.168.1.5'), true);
  assert.equal(isPrivateIp('203.0.113.42'), false);
});

test('extracts HTTP headers, Client Hints, Fetch metadata, TLS, and never logs raw Authorization values', () => {
  const req = {
    method: 'POST',
    httpVersion: '2.0',
    socket: { remoteAddress: '127.0.0.1', encrypted: false },
    headers: {
      host: 'esmail.dev',
      'x-forwarded-for': '203.0.113.10',
      'user-agent': 'Mozilla/5.0 Chrome/130.0',
      'accept-language': 'ar,en-US;q=0.9',
      'accept-encoding': 'gzip, br',
      referer: 'https://github.com/Esmail514',
      origin: 'https://esmail.dev',
      cookie: 'esmail_vid=vid-123; other=abc',
      authorization: 'Bearer super-secret-token',
      'x-forwarded-proto': 'https',
      'x-ssl-protocol': 'TLSv1.3',
      'sec-ch-ua': '"Chromium";v="130"',
      'sec-ch-ua-platform': '"Linux"',
      'sec-ch-ua-arch': '"x86"',
      'sec-fetch-site': 'same-origin',
    },
  };
  const meta = extractRequestMeta(req, new URL('https://esmail.dev/api/analytics?utm_source=github&token=hidden'), {
    requestBytes: 512,
    responseBytes: 64,
    requestCount: 3,
  });

  assert.equal(meta.ip, '203.0.113.10');
  assert.equal(meta.ip_version, 'IPv4');
  assert.equal(meta.http_version, '2.0');
  assert.equal(meta.tls.encrypted, true);
  assert.equal(meta.tls.protocol, 'TLSv1.3');
  assert.equal(meta.headers.has_authorization, true);
  assert.equal(JSON.stringify(meta).includes('super-secret-token'), false);
  assert.equal(meta.headers.visitor_cookie, 'vid-123');
  assert.equal(meta.headers.sec_ch_ua_platform, '"Linux"');
  assert.equal(meta.headers.sec_fetch_site, 'same-origin');
  assert.deepEqual(meta.query, { utm_source: 'github' });
  assert.equal(meta.request_bytes, 512);
  assert.equal(meta.request_count, 3);
});

test('self-hosted server ingests analytics non-blockingly with GeoIP enrichment, caches IP lookups, archives contacts, and serves protected reports', async () => {
  const workDir = await mkdtemp(join(tmpdir(), 'esmail-server-test-'));
  const staticDir = join(workDir, 'out');
  const dataDir = join(workDir, 'data');
  await mkdir(staticDir, { recursive: true });
  await writeFile(join(staticDir, 'index.html'), `<!doctype html><html><body>${'Portfolio '.repeat(200)}</body></html>`, 'utf8');
  await writeFile(join(staticDir, '404.html'), '<!doctype html><html><body>Not found</body></html>', 'utf8');

  let geoFetches = 0;
  const fetchedUrls = [];
  const mockFetch = async (url) => {
    fetchedUrls.push(String(url));
    geoFetches += 1;
    return {
      ok: true,
      json: async () => ({
        success: true,
        country: 'Saudi Arabia',
        country_code: 'SA',
        region: 'Riyadh',
        city: 'Riyadh',
        latitude: 24.7136,
        longitude: 46.6753,
        timezone: { id: 'Asia/Riyadh' },
        connection: { asn: 25019, isp: 'Saudi Telecom Company', org: 'STC' },
        security: { vpn: false, proxy: false, tor: false, hosting: false },
      }),
    };
  };

  const store = createAnalyticsStore({ dataDir, geoIpEnabled: true, fetchImpl: mockFetch });
  // X-Geo-* headers must be ignored by default (trustGeoHeaders defaults to false)
  const spoofGeo = await store.lookupGeoIp('198.51.100.201', { 'x-geo-country': 'SpoofedLand', 'x-geo-proxy': 'false' }, '127.0.0.1');
  assert.notEqual(spoofGeo.country, 'SpoofedLand');
  assert.ok(fetchedUrls.every(u => u.startsWith('https://')));
  geoFetches = 0;
  const { server } = createPortfolioServer({
    root: staticDir,
    adminToken: 'test-admin-secret',
    analyticsStore: store,
  });

  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. HTML page serves with Accept-CH and gzip compression
    const pageRes = await fetch(`${baseUrl}/`, {
      headers: { 'Accept-Encoding': 'gzip', 'X-Forwarded-For': '203.0.113.55' },
    });
    assert.equal(pageRes.status, 200);
    assert.match(pageRes.headers.get('accept-ch') || '', /Sec-CH-UA-Platform/);

    // 2. Analytics batch responds 202 immediately and deduplicates duplicate IDs
    const now = Date.now();
    const batchPayload = {
      schema_version: 2,
      events: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'page_view',
          at: now,
          visitor_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          session_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          page_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          path: '/',
          locale: 'en',
          language: 'en',
          device: 'desktop',
          browser: 'Chrome',
          os: 'Linux',
          properties: {},
          profile: { effective_type: '4g', downlink_mbps: 15, cpu_cores: 8, ram_gb: 16, screen_w: 1920, screen_h: 1080, color_scheme: 'dark', returning: false },
          acquisition: { referrer_host: 'github.com', campaign: { utm_source: 'github' } },
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'section_view',
          at: now + 100,
          visitor_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          session_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          page_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          path: '/',
          locale: 'en',
          language: 'en',
          device: 'desktop',
          browser: 'Chrome',
          os: 'Linux',
          properties: { target: 'experience' },
        },
        {
          id: '33333333-3333-4333-8333-333333333333',
          name: 'project_open',
          at: now + 200,
          visitor_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          session_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          page_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          path: '/',
          locale: 'en',
          language: 'en',
          device: 'desktop',
          browser: 'Chrome',
          os: 'Linux',
          properties: { target: 'fastaqim', x_pct: 50, y_pct: 40 },
        },
      ],
    };

    const ingest1 = await fetch(`${baseUrl}/api/analytics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.55' },
      body: JSON.stringify(batchPayload),
    });
    assert.equal(ingest1.status, 202);
    assert.equal((await ingest1.json()).accepted, 3);

    // Retry same batch -> 0 accepted due to server-side deduplication
    const ingestDup = await fetch(`${baseUrl}/api/analytics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.55' },
      body: JSON.stringify(batchPayload),
    });
    assert.equal(ingestDup.status, 202);
    assert.equal((await ingestDup.json()).accepted, 0);

    // 3. Voluntary contact submission archive
    const contactRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.55' },
      body: JSON.stringify({ name: 'Recruiter', email: 'hr@example.com', message: 'Great portfolio!', locale: 'en' }),
    });
    assert.equal(contactRes.status, 202);

    await store.flushDisk();
    // GeoIP lookup must be cached per IP (only 1 external lookup despite multiple requests!)
    assert.equal(geoFetches, 1);

    // 4. Protected report endpoint requires Bearer token
    const unauth = await fetch(`${baseUrl}/api/analytics/report`);
    assert.equal(unauth.status, 401);

    const authRes = await fetch(`${baseUrl}/api/analytics/report?days=7`, {
      headers: { Authorization: 'Bearer test-admin-secret' },
    });
    assert.equal(authRes.status, 200);
    const report = await authRes.json();

    assert.equal(report.overview.page_views, 1);
    assert.equal(report.overview.unique_visitors, 1);
    assert.equal(report.overview.contact_submissions, 1);
    assert.equal(report.network_and_geo.top_countries[0].key, 'Saudi Arabia');
    assert.equal(report.network_and_geo.top_cities[0].key, 'Riyadh, SA');
    assert.equal(report.network_and_geo.top_isps[0].key, 'Saudi Telecom Company');
    assert.equal(report.network_and_geo.top_asns[0].key, 'AS25019');
    assert.equal(report.inferred_insights.hiring_or_recruiter_intent_sessions, 1);
    assert.equal(report.inferred_insights.high_technical_profile_sessions, 1);

  // Check plaintext HTTP GeoIP fallback is gone even when HTTPS lookup fails
  const failUrls = [];
  const failStore = createAnalyticsStore({
    dataDir,
    geoIpEnabled: true,
    geoApiTemplate: 'http://insecure.example/{ip}',
    fetchImpl: async (url) => {
      failUrls.push(String(url));
      return { ok: false, json: async () => ({}) };
    },
  });
  await failStore.lookupGeoIp('198.51.100.202', {}, '127.0.0.1');
  assert.ok(failUrls.every(u => u.startsWith('https://')));
  assert.equal(failUrls.some(u => u.includes('ip-api.com')), false);
    const cliReport = await buildAnalyticsReport({ dataDir, days: 7 });
    assert.equal(cliReport.overview.page_views, 1);
  } finally {
    await new Promise(resolveClose => server.close(resolveClose));
    await rm(workDir, { recursive: true, force: true });
  }
});
