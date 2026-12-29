import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAnalyticsStore, extractRequestMeta } from '../scripts/analytics-server.mjs';
import { createPortfolioServer } from '../scripts/serve.mjs';
import {
  buildSecurityHeaders,
  createSecurityGuard,
  detectForwardedScheme,
  detectSecurityThreat,
  evaluateHostAndHttps,
  isSameOriginPost,
} from '../scripts/security.mjs';
import { mapEvent } from '../scripts/projectos/schema.mjs';
import { referrerHost } from '../src/lib/analytics-model.mjs';

test('detectSecurityThreat blocks exploit probes and hostile scanners while allowing legitimate routes', () => {
  const blockedPaths = [
    '/wp-admin/install.php',
    '/wp-login.php',
    '/xmlrpc.php',
    '/blog/wp-includes/wlwmanifest.xml',
    '/wp2/wp-includes/wlwmanifest.xml',
    '/.env',
    '/.env.local',
    '/backend/.env',
    '/.git/config',
    '/.git/HEAD',
    '/.htaccess',
    '/.DS_Store',
    '/phpinfo.php',
    '/info.php',
    '/shell.aspx',
    '/backup.sql',
    '/site.zip',
    '/@vite/client',
    '/_next/image',
    '/phpmyadmin/',
    '/actuator/health',
    '/../../etc/passwd',
  ];
  for (const path of blockedPaths) {
    assert.ok(detectSecurityThreat(path, 'Mozilla/5.0'), `expected threat for ${path}`);
  }

  assert.equal(detectSecurityThreat('/', 'http://esmailx.com/wp-admin/install.php?step=1'), 'hostile_user_agent');
  assert.equal(detectSecurityThreat('/', 'sqlmap/1.7'), 'hostile_user_agent');
  assert.equal(detectSecurityThreat('/', 'Nikto/2.5'), 'hostile_user_agent');
  assert.equal(detectSecurityThreat('/%2e%2e/etc/passwd', 'Mozilla/5.0', '/%2e%2e/etc/passwd'), 'path_traversal');

  const allowedPaths = [
    '/',
    '/ar/',
    '/imgs/Graduation.webp',
    '/certificates/etl-airflow-kafka.pdf',
    '/_next/static/media/nunito-latin-wght-normal.abc123.woff2',
    '/robots.txt',
    '/sitemap.xml',
    '/favicon.ico',
    '/icon.svg',
    '/.well-known/security.txt',
    '/api/health',
    '/api/analytics',
    '/api/contact',
    '/api/analytics/report',
  ];
  for (const path of allowedPaths) {
    assert.equal(detectSecurityThreat(path, 'Mozilla/5.0 (compatible; Googlebot/2.1)'), null, `unexpected block for ${path}`);
  }
});

test('evaluateHostAndHttps rejects non-standard ports, enforces canonical host and HTTPS, and prevents open redirects', () => {
  const opts = { canonicalHost: 'esmailx.com', trustProxy: true, enforceHttps: true };

  // Non-standard ports rejected with 421
  for (const badHost of ['esmailx.com:8080', 'www.esmailx.com:8443', 'esmailx.com:2096', 'evil.example']) {
    const res = evaluateHostAndHttps(
      { method: 'GET', headers: { host: badHost, 'x-forwarded-proto': 'https' }, socket: {} },
      new URL('http://localhost/'),
      opts,
    );
    assert.equal(res.action, 'reject', `expected reject for ${badHost}`);
    assert.equal(res.status, 421);
  }

  // www -> apex 301 redirect with sanitized leading slashes (no open redirect)
  const wwwRes = evaluateHostAndHttps(
    { method: 'GET', headers: { host: 'www.esmailx.com', 'x-forwarded-proto': 'https' }, socket: {} },
    new URL('http://www.esmailx.com//evil.com/path?utm_source=github'),
    opts,
  );
  assert.equal(wwwRes.action, 'redirect');
  assert.equal(wwwRes.status, 301);
  assert.equal(wwwRes.location, 'https://esmailx.com/evil.com/path?utm_source=github');

  // HTTP -> HTTPS 301 redirect using cf-visitor
  const httpRes = evaluateHostAndHttps(
    { method: 'GET', headers: { host: 'esmailx.com', 'cf-visitor': '{"scheme":"http"}' }, socket: {} },
    new URL('http://esmailx.com/ar/'),
    opts,
  );
  assert.equal(httpRes.action, 'redirect');
  assert.equal(httpRes.status, 301);
  assert.equal(httpRes.location, 'https://esmailx.com/ar/');

  // Loopback allowed without redirect
  const loopbackRes = evaluateHostAndHttps(
    { method: 'GET', headers: { host: '127.0.0.1:3050' }, socket: {} },
    new URL('http://127.0.0.1:3050/'),
    opts,
  );
  assert.equal(loopbackRes.action, 'allow');

  // Canonical HTTPS allowed
  const okRes = evaluateHostAndHttps(
    { method: 'GET', headers: { host: 'esmailx.com', 'cf-visitor': '{"scheme":"https"}' }, socket: {} },
    new URL('http://esmailx.com/'),
    opts,
  );
  assert.equal(okRes.action, 'allow');
  assert.equal(okRes.isHttps, true);
});

test('detectForwardedScheme, same-origin checks, security headers, self-referral stripping, and section_view mapping', () => {
  assert.equal(detectForwardedScheme({ headers: { 'cf-visitor': '{"scheme":"https"}' }, socket: {} }), 'https');
  assert.equal(detectForwardedScheme({ headers: { 'x-forwarded-proto': 'http' }, socket: {} }), 'http');

  assert.equal(
    isSameOriginPost({ headers: { host: 'esmailx.com', origin: 'https://esmailx.com', 'sec-fetch-site': 'same-origin' } }, 'esmailx.com'),
    true,
  );
  assert.equal(
    isSameOriginPost({ headers: { host: 'esmailx.com', origin: 'https://attacker.evil', 'sec-fetch-site': 'cross-site' } }, 'esmailx.com'),
    false,
  );
  assert.equal(
    isSameOriginPost({ headers: { host: 'esmailx.com', origin: 'null' } }, 'esmailx.com'),
    false,
  );

  const httpsHtmlHeaders = buildSecurityHeaders({ isHttps: true, isHtml: true });
  assert.match(httpsHtmlHeaders['Strict-Transport-Security'], /max-age=31536000/);
  assert.match(httpsHtmlHeaders['Content-Security-Policy'], /upgrade-insecure-requests/);
  assert.equal(httpsHtmlHeaders['X-Frame-Options'], 'DENY');
  assert.equal(httpsHtmlHeaders['Cross-Origin-Opener-Policy'], 'same-origin');

  const httpHtmlHeaders = buildSecurityHeaders({ isHttps: false, isHtml: true });
  assert.equal(httpHtmlHeaders['Strict-Transport-Security'], undefined);
  assert.doesNotMatch(httpHtmlHeaders['Content-Security-Policy'], /upgrade-insecure-requests/);

  // Self-referral stripping
  assert.equal(referrerHost('https://esmailx.com/ar/', 'esmailx.com'), '');
  assert.equal(referrerHost('https://www.esmailx.com/', 'esmailx.com'), '');
  assert.equal(referrerHost('https://github.com/Esmail514', 'esmailx.com'), 'github.com');

  // Cloudflare TLS extraction
  const meta = extractRequestMeta(
    {
      method: 'GET',
      httpVersion: '1.1',
      socket: { remoteAddress: '127.0.0.1', encrypted: false },
      headers: {
        host: 'esmailx.com',
        'cf-connecting-ip': '203.0.113.88',
        'cf-visitor': '{"scheme":"https"}',
        'cf-ray': 'abc123-FRA',
      },
    },
    new URL('https://esmailx.com/'),
  );
  assert.equal(meta.tls.encrypted, true);
  assert.equal(meta.tls.protocol, 'TLS (Cloudflare)');

  // section_view populates section directly from target
  const mapped = mapEvent({
    event: {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'section_view',
      at: Date.now(),
      properties: { target: 'projects' },
    },
  });
  assert.equal(mapped.section, 'projects');
});

test('server enforces WAF, penalty-box auto-ban, host/HTTPS rules, CSRF protection, contact honeypot, admin lockout, and Link preloads', async () => {
  const workDir = await mkdtemp(join(tmpdir(), 'esmail-security-test-'));
  const staticDir = join(workDir, 'out');
  const dataDir = join(workDir, 'data');
  await mkdir(join(staticDir, 'ar'), { recursive: true });
  await mkdir(join(staticDir, 'imgs'), { recursive: true });
  await mkdir(join(staticDir, '_next', 'static', 'media'), { recursive: true });
  await writeFile(join(staticDir, 'index.html'), `<!doctype html><html><body>${'Home '.repeat(300)}</body></html>`, 'utf8');
  await writeFile(join(staticDir, 'ar', 'index.html'), `<!doctype html><html><body>${'Arabic '.repeat(300)}</body></html>`, 'utf8');
  await writeFile(join(staticDir, '404.html'), '<!doctype html><html><body>Not found</body></html>', 'utf8');
  await writeFile(join(staticDir, 'imgs', 'Graduation.webp'), Buffer.from('RIFF....WEBP'));
  await writeFile(join(staticDir, '_next', 'static', 'media', 'nunito-latin-wght-normal.test123.woff2'), Buffer.from('wOF2'));
  await writeFile(join(staticDir, '_next', 'static', 'media', 'baloo-bhaijaan-2-arabic-wght-normal.test456.woff2'), Buffer.from('wOF2'));

  let geoFetches = 0;
  const mockFetch = async () => {
    geoFetches += 1;
    return { ok: false, json: async () => ({}) };
  };

  const store = createAnalyticsStore({ dataDir, geoIpEnabled: true, fetchImpl: mockFetch });
  const guard = createSecurityGuard({ banThreshold: 6, authFailMax: 3 });
  const { server, warmup } = createPortfolioServer({
    root: staticDir,
    adminToken: 'top-secret-token',
    canonicalHost: 'esmailx.com',
    analyticsStore: store,
    securityGuard: guard,
  });
  await warmup();

  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Pre-warmed English page includes Link preloads, CDN cache headers, and security headers
    const enRes = await fetch(`${baseUrl}/`, {
      headers: { 'X-Forwarded-For': '198.51.100.10', 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(enRes.status, 200);
    assert.match(enRes.headers.get('link') || '', /Graduation\.webp.*rel=preload/);
    assert.match(enRes.headers.get('link') || '', /nunito-latin-wght-normal\.test123\.woff2.*rel=preload/);
    assert.match(enRes.headers.get('cdn-cache-control') || '', /max-age=300/);
    assert.equal(enRes.headers.get('x-frame-options'), 'DENY');
    assert.match(enRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);

    // Arabic page preloads Baloo Arabic font
    const arRes = await fetch(`${baseUrl}/ar/`, {
      headers: { 'X-Forwarded-For': '198.51.100.10', 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(arRes.status, 200);
    assert.match(arRes.headers.get('link') || '', /baloo-bhaijaan-2-arabic-wght-normal\.test456\.woff2/);

    const geoBeforeAttacks = geoFetches;

    // 2. Exploit probes return instant 403 (0 bytes) and trigger 0 external GeoIP calls
    for (const probe of ['/wp-admin/install.php', '/.env', '/.git/config']) {
      const res = await fetch(`${baseUrl}${probe}`, {
        headers: { 'CF-Connecting-IP': '203.0.113.200', 'CF-IPCountry': 'SG' },
      });
      assert.equal(res.status, 403);
      assert.equal((await res.text()).length, 0);
    }
    assert.equal(geoFetches, geoBeforeAttacks, 'blocked probes must never trigger external GeoIP fetches');

    // 3. After 3 probes (6 strikes >= banThreshold=6), scanner IP is auto-banned even on "/"
    const bannedRes = await fetch(`${baseUrl}/`, {
      headers: { 'CF-Connecting-IP': '203.0.113.200', 'CF-IPCountry': 'SG' },
    });
    assert.equal(bannedRes.status, 429);
    assert.ok(Number(bannedRes.headers.get('retry-after')) > 0);

    // 4. Cross-site POST to /api/analytics and /api/contact blocked with 403
    const csrfRes = await fetch(`${baseUrl}/api/analytics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.11',
        Origin: 'https://evil.example',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ events: [] }),
    });
    assert.equal(csrfRes.status, 403);

    // 5. Contact honeypot & invalid email rejected with 400
    const honeyRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.12' },
      body: JSON.stringify({ name: 'Bot', email: 'bot@example.com', message: 'Buy crypto now spam!', _honey: 'filled' }),
    });
    assert.equal(honeyRes.status, 400);

    const badEmailRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.12' },
      body: JSON.stringify({ name: 'Test User', email: 'not-an-email', message: 'Valid length message here.' }),
    });
    assert.equal(badEmailRes.status, 400);

    // 6. Admin report brute-force lockout after 3 invalid attempts
    for (let i = 0; i < 3; i += 1) {
      const badAuth = await fetch(`${baseUrl}/api/analytics/report`, {
        headers: { Authorization: 'Bearer wrong-token', 'CF-Connecting-IP': '198.51.100.50' },
      });
      assert.equal(badAuth.status, 401);
    }
    const lockedAuth = await fetch(`${baseUrl}/api/analytics/report`, {
      headers: { Authorization: 'Bearer top-secret-token', 'CF-Connecting-IP': '198.51.100.50' },
    });
    assert.equal(lockedAuth.status, 429);

    // 7. Loopback health check requests are not logged into requests-*.ndjson
    const healthPage = await fetch(`${baseUrl}/`, { headers: { 'X-Health-Check': '1' } });
    assert.equal(healthPage.status, 200);

    // 8. Real HTTP Host / non-standard port / www / HTTP->HTTPS enforcement
    const rawReq = (path, headers) =>
      new Promise((resolveReq, rejectReq) => {
        const req = http.request({ host: '127.0.0.1', port, path, method: 'GET', headers }, res => {
          res.resume();
          res.on('end', () => resolveReq({ status: res.statusCode, headers: res.headers }));
        });
        req.on('error', rejectReq);
        req.end();
      });

    const port8080 = await rawReq('/', { Host: 'esmailx.com:8080', 'CF-Connecting-IP': '198.51.100.70' });
    assert.equal(port8080.status, 421);

    const wwwRedir = await rawReq('/ar/?utm_source=test', {
      Host: 'www.esmailx.com',
      'CF-Visitor': '{"scheme":"https"}',
      'CF-Connecting-IP': '198.51.100.71',
    });
    assert.equal(wwwRedir.status, 301);
    assert.equal(wwwRedir.headers.location, 'https://esmailx.com/ar/?utm_source=test');

    const httpRedir = await rawReq('/', {
      Host: 'esmailx.com',
      'CF-Visitor': '{"scheme":"http"}',
      'CF-Connecting-IP': '198.51.100.72',
    });
    assert.equal(httpRedir.status, 301);
    assert.equal(httpRedir.headers.location, 'https://esmailx.com/');

    // Exploit probe over plain HTTP gets 403 immediately (not 301 redirect)
    const httpProbe = await rawReq('/wp-admin/install.php', {
      Host: 'esmailx.com',
      'CF-Visitor': '{"scheme":"http"}',
      'CF-Connecting-IP': '198.51.100.73',
    });
    assert.equal(httpProbe.status, 403);

    await store.flushDisk();
    const files = await readdir(dataDir);
    const reqFile = files.find(f => f.startsWith('requests-'));
    assert.ok(reqFile);
    const lines = (await readFile(join(dataDir, reqFile), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
    assert.equal(lines.some(r => r.server?.ip === '127.0.0.1'), false);
    const sgBlocked = lines.find(r => r.server?.ip === '203.0.113.200' && r.status_code === 403);
    assert.ok(sgBlocked);
    assert.equal(sgBlocked.server.geo.country_code, 'SG');
  } finally {
    await new Promise(resolveClose => server.close(resolveClose));
    await rm(workDir, { recursive: true, force: true });
  }
});
