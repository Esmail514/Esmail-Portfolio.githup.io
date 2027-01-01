import { createHash, timingSafeEqual } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { createAnalyticsStore, extractClientIp, isPrivateIp } from './analytics-server.mjs';
import { buildAnalyticsReport } from './analytics-insights.mjs';
import {
  buildSecurityHeaders,
  createSecurityGuard,
  detectSecurityThreat,
  evaluateHostAndHttps,
  isSameOriginPost,
  parseCanonicalHost,
} from './security.mjs';

const DEFAULT_ROOT = fileURLToPath(new URL('../out/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.md', '.txt', '.xml', '.svg']);
const CLIENT_HINTS_HEADER =
  'Sec-CH-UA, Sec-CH-UA-Mobile, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version, Sec-CH-UA-Model, Sec-CH-UA-Arch, Sec-CH-UA-Bitness, Sec-CH-UA-Full-Version-List';
const BROTLI_OPTIONS = { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 9 } };
const GZIP_OPTIONS = { level: 9 };
const BODY_READ_TIMEOUT_MS = 10_000;

async function findFile(path) {
  for (const candidate of [path, `${path}.html`]) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return { path: candidate, mtimeMs: info.mtimeMs };
      if (info.isDirectory()) {
        const index = resolve(candidate, 'index.html');
        const indexInfo = await stat(index);
        if (indexInfo.isFile()) return { path: index, mtimeMs: indexInfo.mtimeMs };
      }
    } catch {
      /* Try the next static path. */
    }
  }
  return null;
}

function readJsonBody(request, maxBytes, timeoutMs = BODY_READ_TIMEOUT_MS) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };

    const failAndClose = (message, status) => {
      request.pause();
      done(rejectBody, Object.assign(new Error(message), { status, closeConnection: true }));
    };

    const timer = setTimeout(() => {
      failAndClose('Request timeout', 408);
    }, timeoutMs);

    request.on('data', chunk => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        failAndClose('Payload too large', 413);
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (settled) return;
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        done(resolveBody, { data: text ? JSON.parse(text) : null, bytes: total });
      } catch {
        done(rejectBody, Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    request.on('error', () => done(rejectBody, Object.assign(new Error('Stream error'), { status: 400 })));
    request.on('aborted', () => done(rejectBody, Object.assign(new Error('Request aborted'), { status: 400 })));
  });
}

function sendJsonError(request, response, baseSecHeaders, err) {
  const status = err?.status || 400;
  const headers = {
    ...baseSecHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  };
  if (err?.closeConnection) {
    headers.Connection = 'close';
    response.once('finish', () => request.destroy());
  }
  response.writeHead(status, headers);
  response.end(JSON.stringify({ error: err?.message || 'Bad request' }));
}

const SCRIPT_TAG_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const STYLE_TAG_RE = /<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi;

function sha256CspHash(body) {
  return `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
}

function extractCspHashes(html) {
  const scriptHashes = new Set();
  const styleHashes = new Set();
  let match;
  SCRIPT_TAG_RE.lastIndex = 0;
  while ((match = SCRIPT_TAG_RE.exec(html)) !== null) {
    const attrs = match[1] || '';
    const body = match[2] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const scriptType = (typeMatch?.[1] || typeMatch?.[2] || typeMatch?.[3] || '').trim().toLowerCase();
    if (scriptType === 'application/ld+json' || scriptType === 'application/json') continue;
    if (body.length > 0) scriptHashes.add(sha256CspHash(body));
  }
  STYLE_TAG_RE.lastIndex = 0;
  while ((match = STYLE_TAG_RE.exec(html)) !== null) {
    const body = match[1] || '';
    if (body.length > 0) styleHashes.add(sha256CspHash(body));
  }
  return { scriptHashes: [...scriptHashes], styleHashes: [...styleHashes] };
}

function parseAcceptEncoding(headerValue) {
  const weights = new Map();
  if (typeof headerValue !== 'string' || !headerValue.trim()) return weights;
  for (const rawPart of headerValue.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const [rawName, ...params] = part.split(';');
    const name = rawName.trim().toLowerCase();
    if (!name) continue;
    let q = 1;
    let valid = true;
    for (const param of params) {
      const m = param.trim().match(/^q\s*=\s*([0-9]+(?:\.[0-9]+)?)$/i);
      if (m) {
        q = Number(m[1]);
        if (!Number.isFinite(q) || q < 0 || q > 1) valid = false;
      }
    }
    if (valid) weights.set(name, q);
  }
  return weights;
}

function pickEncoding(acceptEncodingHeader, asset) {
  const weights = parseAcceptEncoding(acceptEncodingHeader);
  const wildcard = weights.has('*') ? weights.get('*') : 0;
  const brQ = asset.br ? (weights.has('br') ? weights.get('br') : wildcard) : 0;
  const gzQ = asset.gzip ? (weights.has('gzip') ? weights.get('gzip') : wildcard) : 0;
  if (brQ > 0 && brQ >= gzQ) return { encoding: 'br', body: asset.br, etag: asset.etagBr };
  if (gzQ > 0) return { encoding: 'gzip', body: asset.gzip, etag: asset.etagGzip };
  return { encoding: '', body: asset.raw, etag: asset.etag };
}

function matchesIfNoneMatch(headerValue, etag) {
  if (typeof headerValue !== 'string' || !headerValue.trim() || !etag) return false;
  const target = etag.replace(/^W\//, '');
  for (const raw of headerValue.split(',')) {
    const candidate = raw.trim();
    if (candidate === '*') return true;
    if (candidate.replace(/^W\//, '') === target) return true;
  }
  return false;
}

function checkBearerToken(authHeader, expectedToken) {
  if (!expectedToken || typeof authHeader !== 'string') return false;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const a = Buffer.from(match[1]);
  const b = Buffer.from(expectedToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

function hasAllowedJsonContentType(request, allowTextPlain = false) {
  const ct = String(request.headers['content-type'] || '').trim().toLowerCase();
  if (!ct) return true;
  if (ct.startsWith('application/json')) return true;
  if (allowTextPlain && ct.startsWith('text/plain')) return true;
  return false;
}

export function createPortfolioServer({
  root = DEFAULT_ROOT,
  basePath = process.env.NEXT_PUBLIC_BASE_PATH || '',
  adminToken = process.env.ANALYTICS_ADMIN_TOKEN || '',
  canonicalHost = parseCanonicalHost(process.env.CANONICAL_HOST || process.env.NEXT_PUBLIC_SITE_URL || ''),
  enforceHttps = process.env.ENFORCE_HTTPS !== 'false',
  analyticsStore = createAnalyticsStore(),
  securityGuard = createSecurityGuard(),
} = {}) {
  const normalizedBase = basePath.replace(/\/+$/, '');
  const trustProxy = analyticsStore.trustProxy !== false;
  const proxyOpts = {
    trustProxy,
    proxyMode: analyticsStore.proxyMode,
    trustedProxyIps: analyticsStore.trustedProxyIps,
  };
  const assetCache = new Map();
  const staticIndex = new Map();
  let indexPopulated = false;
  let preloadLinks = { en: '', ar: '', enSub: '', arSub: '' };

  async function loadCachedAsset(filePath, mtimeMs) {
    const cached = assetCache.get(filePath);
    if (cached && cached.mtimeMs === mtimeMs) return cached;

    const raw = await readFile(filePath);
    const ext = extname(filePath);
    const hash = createHash('sha1').update(raw).digest('base64url').slice(0, 16);
    const compressible = COMPRESSIBLE.has(ext) && raw.length >= 1024;
    const isHtml = ext === '.html';
    const cspHashes = isHtml ? extractCspHashes(raw.toString('utf8')) : null;
    const entry = {
      mtimeMs,
      ext,
      compressible,
      contentType: TYPES[ext] || 'application/octet-stream',
      etag: `"${hash}"`,
      etagBr: compressible ? `"${hash}-br"` : `"${hash}"`,
      etagGzip: compressible ? `"${hash}-gz"` : `"${hash}"`,
      scriptHashes: cspHashes?.scriptHashes,
      styleHashes: cspHashes?.styleHashes,
      raw,
      br: compressible ? brotliCompressSync(raw, BROTLI_OPTIONS) : null,
      gzip: compressible ? gzipSync(raw, GZIP_OPTIONS) : null,
    };
    if (!assetCache.has(filePath) && assetCache.size >= 400) {
      const oldestKey = assetCache.keys().next().value;
      if (oldestKey !== undefined) assetCache.delete(oldestKey);
    }
    assetCache.set(filePath, entry);
    return entry;
  }

  function stripBasePath(pathname) {
    if (!normalizedBase) return pathname || '/';
    if (pathname === normalizedBase) return '/';
    if (pathname.startsWith(`${normalizedBase}/`)) return pathname.slice(normalizedBase.length);
    return null;
  }

  function buildPreloadHeader(locale, includePortrait = true) {
    if (includePortrait) return locale === 'ar' ? preloadLinks.ar : preloadLinks.en;
    return locale === 'ar' ? preloadLinks.arSub : preloadLinks.enSub;
  }

  const server = createServer(async (request, response) => {
    try {
      const clientIp = extractClientIp(request, proxyOpts);
      const privateIp = isPrivateIp(clientIp);
      const rawUrl = request.url || '/';

      let urlObj;
      try {
        urlObj = new URL(rawUrl, `http://${request.headers.host || 'localhost'}`);
      } catch {
        securityGuard.recordStrike(clientIp, 2, privateIp);
        response.writeHead(400, { ...buildSecurityHeaders(), 'Cache-Control': 'no-store' }).end('Invalid request');
        return;
      }

      let pathname;
      try {
        pathname = decodeURIComponent(urlObj.pathname);
      } catch {
        securityGuard.recordStrike(clientIp, 2, privateIp);
        response.writeHead(400, { ...buildSecurityHeaders(), 'Cache-Control': 'no-store' }).end('Invalid URL');
        return;
      }

      const routePath = stripBasePath(pathname);

      // Health endpoint for systemd / Docker / Nginx probes (fast path, never throttled for loopback)
      if (routePath === '/api/health' && request.method === 'GET') {
        const body = JSON.stringify({ ok: true });
        response.writeHead(200, {
          ...buildSecurityHeaders(),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        });
        response.end(body);
        return;
      }

      // 1. Penalty box: immediately drop auto-banned scanner/attack IPs (0 disk I/O, 0 GeoIP)
      if (!privateIp) {
        const banState = securityGuard.checkBan(clientIp);
        if (banState.banned) {
          response.writeHead(429, {
            ...buildSecurityHeaders(),
            'Retry-After': String(banState.retryAfterSec),
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
            'Content-Length': '0',
          });
          response.end();
          if (banState.shouldLog) {
            analyticsStore.logSecurityEventAsync(request, urlObj, {
              statusCode: 429,
              responseBytes: 0,
              reason: 'ip_temp_banned',
            });
          }
          return;
        }

        // 2. General per-IP flood protection
        const rateState = securityGuard.checkGeneralRate(clientIp, privateIp);
        if (!rateState.allowed) {
          response.writeHead(429, {
            ...buildSecurityHeaders(),
            'Retry-After': String(rateState.retryAfterSec),
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
            'Content-Length': '0',
          });
          response.end();
          analyticsStore.logSecurityEventAsync(request, urlObj, {
            statusCode: 429,
            responseBytes: 0,
            reason: 'rate_limit_exceeded',
          });
          return;
        }
      }

      // 3. In-memory WAF: reject WordPress/.env/.git/PHP/traversal/hostile-UA probes with 0 disk syscalls
      const threat = detectSecurityThreat(pathname, String(request.headers['user-agent'] || ''), rawUrl);
      if (threat) {
        securityGuard.recordStrike(clientIp, 2, privateIp);
        response.writeHead(403, {
          ...buildSecurityHeaders(),
          'Cache-Control': 'public, max-age=3600',
          'X-Robots-Tag': 'noindex, nofollow',
          'Content-Length': '0',
        });
        response.end();
        analyticsStore.logSecurityEventAsync(request, urlObj, {
          statusCode: 403,
          responseBytes: 0,
          reason: threat,
        });
        return;
      }

      // 4. Strict Host, non-standard port rejection, www -> apex & HTTP -> HTTPS enforcement
      const hostPolicy = evaluateHostAndHttps(request, urlObj, {
        canonicalHost,
        ...proxyOpts,
        enforceHttps,
        clientIp,
      });
      if (hostPolicy.action === 'reject') {
        securityGuard.recordStrike(clientIp, 2, privateIp);
        response.writeHead(hostPolicy.status, {
          ...buildSecurityHeaders(),
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'Content-Length': '0',
        });
        response.end();
        analyticsStore.logSecurityEventAsync(request, urlObj, {
          statusCode: hostPolicy.status,
          responseBytes: 0,
          reason: hostPolicy.reason,
        });
        return;
      }
      if (hostPolicy.action === 'redirect') {
        response.writeHead(hostPolicy.status, {
          ...buildSecurityHeaders({ isHttps: true }),
          Location: hostPolicy.location,
          'Cache-Control': 'public, max-age=86400',
          'Content-Length': '0',
        });
        response.end();
        return;
      }

      const isHttps = hostPolicy.isHttps;
      const baseSecHeaders = buildSecurityHeaders({ isHttps });

      if (routePath === null) {
        response.writeHead(404, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'Content-Length': '0' }).end();
        return;
      }

      // Zero-latency analytics ingestion endpoint
      if (routePath === '/api/analytics') {
        if (request.method === 'OPTIONS') {
          response.writeHead(204, { ...baseSecHeaders, Allow: 'POST, OPTIONS', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        if (request.method !== 'POST') {
          response.writeHead(405, { ...baseSecHeaders, Allow: 'POST, OPTIONS', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        if (!isSameOriginPost(request, canonicalHost, { isHttps })) {
          securityGuard.recordStrike(clientIp, 2, privateIp);
          response.writeHead(403, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        if (!hasAllowedJsonContentType(request, true)) {
          response.writeHead(415, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        try {
          const { data, bytes } = await readJsonBody(request, 64 * 1024);
          const result = analyticsStore.ingestBatchAsync(request, urlObj, data, bytes);
          response.writeHead(result.status, {
            ...baseSecHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          });
          response.end(JSON.stringify({ accepted: result.accepted }));
        } catch (err) {
          sendJsonError(request, response, baseSecHeaders, err);
        }
        return;
      }

      // Voluntary contact form archive endpoint
      if (routePath === '/api/contact') {
        if (request.method !== 'POST') {
          response.writeHead(405, { ...baseSecHeaders, Allow: 'POST', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        if (!isSameOriginPost(request, canonicalHost, { isHttps })) {
          securityGuard.recordStrike(clientIp, 2, privateIp);
          response.writeHead(403, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        if (!hasAllowedJsonContentType(request, false)) {
          response.writeHead(415, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        try {
          const { data, bytes } = await readJsonBody(request, 16 * 1024);
          const result = analyticsStore.ingestContactAsync(request, urlObj, data, bytes);
          response.writeHead(result.status, {
            ...baseSecHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          });
          response.end(JSON.stringify({ saved: result.saved }));
        } catch (err) {
          sendJsonError(request, response, baseSecHeaders, err);
        }
        return;
      }

      // Protected analytics + offline inference report endpoint (with brute-force lockout)
      if (routePath === '/api/analytics/report') {
        if (request.method !== 'GET') {
          response.writeHead(405, { ...baseSecHeaders, Allow: 'GET', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        if (!adminToken) {
          response.writeHead(404, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).end();
          return;
        }
        const lockState = securityGuard.isAdminAuthLocked(clientIp);
        if (lockState.locked) {
          response.writeHead(429, {
            ...baseSecHeaders,
            'Retry-After': String(lockState.retryAfterSec),
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          }).end();
          return;
        }
        if (!checkBearerToken(request.headers.authorization, adminToken)) {
          securityGuard.recordAdminAuthFailure(clientIp);
          response.writeHead(401, {
            ...baseSecHeaders,
            'WWW-Authenticate': 'Bearer',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          }).end();
          return;
        }
        securityGuard.clearAdminAuthFailure(clientIp);
        const days = Math.min(365, Math.max(1, Number(urlObj.searchParams.get('days')) || 30));
        try {
          const report = await buildAnalyticsReport({ dataDir: analyticsStore.dataDir, days });
          const body = JSON.stringify(report);
          response.writeHead(200, {
            ...baseSecHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          });
          response.end(body);
        } catch {
          response.writeHead(500, {
            ...baseSecHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          });
          response.end(JSON.stringify({ error: 'Report generation failed' }));
        }
        return;
      }

      // Normalize duplicate/trailing slashes for portrait hotlink protection
      const normalizedRoute = routePath.replace(/\/+/g, '/').replace(/\/+$/, '') || '/';
      const isPortrait = normalizedRoute === '/imgs/Graduation.webp';

      // Block cross-site hotlinking of the personal portrait image
      if (isPortrait) {
        const fetchSite = String(request.headers['sec-fetch-site'] || '').toLowerCase();
        const referer = String(request.headers.referer || '');
        let foreignReferer = false;
        if (referer) {
          try {
            const refHost = new URL(referer).hostname.toLowerCase();
            const reqHost = String(request.headers.host || '').split(':')[0].toLowerCase();
            const allowed = new Set(
              [reqHost, `www.${reqHost}`, canonicalHost, canonicalHost ? `www.${canonicalHost}` : ''].filter(Boolean),
            );
            foreignReferer = Boolean(refHost && !allowed.has(refHost));
          } catch {
            foreignReferer = true;
          }
        }
        if (fetchSite === 'cross-site' || foreignReferer) {
          response.writeHead(403, {
            ...baseSecHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            Vary: 'Referer, Sec-Fetch-Site',
          });
          response.end('Forbidden');
          return;
        }
      }

      // Static portfolio assets
      if (!['GET', 'HEAD'].includes(request.method || '')) {
        response.writeHead(405, { ...baseSecHeaders, Allow: 'GET, HEAD' }).end();
        return;
      }

      try {
        const targetPath = resolve(root, `.${routePath}`);
        const rel = relative(root, targetPath);
        if (rel.startsWith('..') || isAbsolute(rel) || routePath.includes('\0')) {
          securityGuard.recordStrike(clientIp, 2, privateIp);
          response.writeHead(400, { ...baseSecHeaders, 'Cache-Control': 'no-store' }).end();
          return;
        }

        // Fast O(1) lookup from pre-warmed static index (0 disk syscalls on production traffic)
        let found = staticIndex.get(routePath) || null;
        if (!found && !indexPopulated) {
          found = await findFile(targetPath);
        }
        if (!found && indexPopulated && routePath.length > 1 && routePath.endsWith('/')) {
          const candidate = staticIndex.get(routePath.slice(0, -1)) || null;
          if (candidate && candidate.path.endsWith('/index.html')) {
            found = candidate;
          }
        }

        let resolved = found;
        let statusCode = 200;
        if (!resolved) {
          statusCode = 404;
          securityGuard.recordStrike(clientIp, 1, privateIp);
          resolved = staticIndex.get('/404.html') || {
            path: resolve(root, '404.html'),
            mtimeMs: (await stat(resolve(root, '404.html'))).mtimeMs,
          };
        }

        const asset = await loadCachedAsset(resolved.path, resolved.mtimeMs);
        const isHtml = asset.ext === '.html';
        const isImmutable = routePath.startsWith('/_next/static/');
        const isPublicSocialAsset =
          routePath.startsWith('/og/') ||
          routePath === '/apple-touch-icon.png' ||
          routePath === '/icon-192.png' ||
          routePath === '/icon-512.png' ||
          routePath === '/favicon.ico' ||
          routePath === '/icon.svg';
        const isMedia =
          routePath.startsWith('/imgs/') ||
          routePath.startsWith('/certificates/') ||
          isPublicSocialAsset;
        const isMeta =
          routePath === '/robots.txt' ||
          routePath === '/sitemap.xml' ||
          routePath === '/llms.txt' ||
          routePath === '/llms-full.txt' ||
          routePath === '/manifest.webmanifest' ||
          routePath.startsWith('/.well-known/');

        const cacheControl =
          statusCode === 404
            ? 'no-store'
            : isPortrait
              ? 'private, max-age=604800'
              : isImmutable
                ? 'public, max-age=31536000, immutable'
                : isHtml
                  ? 'public, max-age=60, stale-while-revalidate=86400'
                  : isMedia
                    ? 'public, max-age=604800, stale-while-revalidate=86400'
                    : isMeta
                      ? 'public, max-age=3600, stale-while-revalidate=86400'
                      : 'public, max-age=86400';

        const selected = pickEncoding(String(request.headers['accept-encoding'] || ''), asset);
        const headers = {
          ...buildSecurityHeaders({
            isHttps,
            isHtml,
            scriptHashes: asset.scriptHashes,
            styleHashes: asset.styleHashes,
          }),
          'Content-Type': asset.contentType,
          'Cache-Control': cacheControl,
          ETag: selected.etag,
        };

        if (asset.compressible) {
          headers.Vary = 'Accept-Encoding';
        }
        if (isPublicSocialAsset) {
          headers['Cross-Origin-Resource-Policy'] = 'cross-origin';
        }
        if (isPortrait) {
          headers['CDN-Cache-Control'] = 'no-store';
          headers.Vary = headers.Vary ? `${headers.Vary}, Referer, Sec-Fetch-Site` : 'Referer, Sec-Fetch-Site';
        }

        if (statusCode === 404) {
          headers['X-Robots-Tag'] = 'noindex, nofollow';
        } else if (isHtml) {
          headers['CDN-Cache-Control'] = 'public, max-age=300, stale-while-revalidate=86400';
          headers['Cloudflare-CDN-Cache-Control'] = 'public, max-age=300, stale-while-revalidate=86400';
          headers['Accept-CH'] = CLIENT_HINTS_HEADER;
          headers.Vary = 'Accept-Encoding';
          const isHome = normalizedRoute === '/' || normalizedRoute === '/ar';
          const linkHeader = buildPreloadHeader(routePath.startsWith('/ar') ? 'ar' : 'en', isHome);
          if (linkHeader) headers.Link = linkHeader;
        }

        if (statusCode === 200 && matchesIfNoneMatch(request.headers['if-none-match'], selected.etag)) {
          response.writeHead(304, headers).end();
          if (isHtml) analyticsStore.logPageRequestAsync(request, urlObj, { statusCode: 304, responseBytes: 0 });
          return;
        }

        if (selected.encoding) {
          headers['Content-Encoding'] = selected.encoding;
        }

        headers['Content-Length'] = selected.body.length;
        response.writeHead(statusCode, headers);
        response.end(request.method === 'HEAD' ? undefined : selected.body);

        // Non-blocking server-side HTTP & GeoIP logging for HTML page views (0ms impact on response)
        if (isHtml && request.method === 'GET') {
          analyticsStore.logPageRequestAsync(request, urlObj, { statusCode, responseBytes: selected.body.length });
        }
      } catch (err) {
        if (err?.code === 'ENOENT') {
          response.writeHead(404, { ...baseSecHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).end('Not Found');
        } else {
          response.writeHead(500, { ...baseSecHeaders, 'Cache-Control': 'no-store' }).end('Internal Server Error');
        }
      }
    } catch {
      if (!response.headersSent) {
        response.writeHead(500, { ...buildSecurityHeaders(), 'Cache-Control': 'no-store' }).end('Internal Server Error');
      } else {
        response.destroy();
      }
    }
  });

  // Harden HTTP timeouts & align keep-alive with Cloudflare Tunnel connection pooling
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 70_000;
  server.requestTimeout = 20_000;
  server.maxHeadersCount = 64;

  async function warmup() {
    staticIndex.clear();
    let enFontUrl = '';
    let arFontUrl = '';
    let hasPortrait = false;

    async function walk(dir, prefix = '') {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (staticIndex.size > 1000) return;
        const full = join(dir, entry.name);
        const relPath = `${prefix}/${entry.name}`;
        if (entry.isDirectory()) {
          await walk(full, relPath);
        } else if (entry.isFile()) {
          const info = await stat(full);
          const meta = { path: full, mtimeMs: info.mtimeMs };
          staticIndex.set(relPath, meta);
          if (entry.name === 'index.html') {
            const dirRoute = prefix ? `${prefix}/` : '/';
            staticIndex.set(dirRoute, meta);
            if (prefix) staticIndex.set(prefix, meta);
          } else if (entry.name.endsWith('.html')) {
            staticIndex.set(relPath.slice(0, -5), meta);
          }
          if (relPath === '/imgs/Graduation.webp') hasPortrait = true;
          if (!enFontUrl && /^\/_next\/static\/media\/nunito-latin-wght-normal\.[^/]+\.woff2$/.test(relPath)) {
            enFontUrl = relPath;
          }
          if (!arFontUrl && /^\/_next\/static\/media\/baloo-bhaijaan-2-arabic-wght-normal\.[^/]+\.woff2$/.test(relPath)) {
            arFontUrl = relPath;
          }
          // Pre-load & pre-compress text/HTML/CSS/JS/SVG/XML/TXT assets into RAM
          const ext = extname(full);
          if (COMPRESSIBLE.has(ext) && info.size <= 512 * 1024) {
            await loadCachedAsset(full, info.mtimeMs);
          }
        }
      }
    }

    await walk(root);
    indexPopulated = staticIndex.size > 0;

    const makeLink = (fontUrl, includePortrait) => {
      const parts = [];
      if (includePortrait && hasPortrait) parts.push(`<${normalizedBase}/imgs/Graduation.webp>; rel=preload; as=image; fetchpriority=high`);
      if (fontUrl) parts.push(`<${normalizedBase}${fontUrl}>; rel=preload; as=font; type=font/woff2; crossorigin`);
      return parts.join(', ');
    };
    preloadLinks = {
      en: makeLink(enFontUrl, true),
      ar: makeLink(arFontUrl, true),
      enSub: makeLink(enFontUrl, false),
      arSub: makeLink(arFontUrl, false),
    };
  }

  return { server, analyticsStore, securityGuard, warmup };
}

function isDirectEntry(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return pathToFileURL(realpathSync(process.argv[1])).href === pathToFileURL(realpathSync(fileURLToPath(metaUrl))).href;
  } catch {
    return metaUrl === pathToFileURL(process.argv[1]).href;
  }
}

// Direct CLI execution: `npm start`
if (isDirectEntry(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be between 1 and 65535.');
  }
  await stat(resolve(DEFAULT_ROOT, 'index.html')).catch(() => {
    throw new Error('Run npm run build before npm start.');
  });

  const { server, warmup } = createPortfolioServer({ root: DEFAULT_ROOT, basePath });
  await warmup();
  server.listen(port, host, () => {
    console.log(`Portfolio server listening on http://${host}:${port}${basePath}/`);
  });
}
