import { createHash, timingSafeEqual } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { createAnalyticsStore } from './analytics-server.mjs';
import { buildAnalyticsReport } from './analytics-insights.mjs';

const DEFAULT_ROOT = fileURLToPath(new URL('../out/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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

const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.txt', '.xml', '.svg']);
const CLIENT_HINTS_HEADER =
  'Sec-CH-UA, Sec-CH-UA-Mobile, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version, Sec-CH-UA-Model, Sec-CH-UA-Arch, Sec-CH-UA-Bitness, Sec-CH-UA-Full-Version-List';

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

function readJsonBody(request, maxBytes) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    request.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        rejectBody(Object.assign(new Error('Payload too large'), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolveBody({ data: text ? JSON.parse(text) : null, bytes: total });
      } catch {
        rejectBody(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    request.on('error', () => rejectBody(Object.assign(new Error('Stream error'), { status: 400 })));
  });
}

function checkBearerToken(authHeader, expectedToken) {
  if (!expectedToken || typeof authHeader !== 'string') return false;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const a = Buffer.from(match[1]);
  const b = Buffer.from(expectedToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createPortfolioServer({
  root = DEFAULT_ROOT,
  basePath = process.env.NEXT_PUBLIC_BASE_PATH || '',
  adminToken = process.env.ANALYTICS_ADMIN_TOKEN || '',
  analyticsStore = createAnalyticsStore(),
} = {}) {
  const normalizedBase = basePath.replace(/\/+$/, '');
  const assetCache = new Map();

  async function loadCachedAsset(filePath, mtimeMs) {
    const cached = assetCache.get(filePath);
    if (cached && cached.mtimeMs === mtimeMs) return cached;

    const raw = await readFile(filePath);
    const ext = extname(filePath);
    const etag = `"${createHash('sha1').update(raw).digest('base64url').slice(0, 16)}"`;
    const compressible = COMPRESSIBLE.has(ext) && raw.length >= 1024;
    const entry = {
      mtimeMs,
      ext,
      contentType: TYPES[ext] || 'application/octet-stream',
      etag,
      raw,
      br: compressible ? brotliCompressSync(raw) : null,
      gzip: compressible ? gzipSync(raw) : null,
    };
    if (assetCache.size > 300) assetCache.clear();
    assetCache.set(filePath, entry);
    return entry;
  }

  function stripBasePath(pathname) {
    if (!normalizedBase) return pathname || '/';
    if (pathname === normalizedBase) return '/';
    if (pathname.startsWith(`${normalizedBase}/`)) return pathname.slice(normalizedBase.length);
    return null;
  }

  const server = createServer(async (request, response) => {
    let urlObj;
    try {
      urlObj = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    } catch {
      response.writeHead(400).end('Invalid request');
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(urlObj.pathname);
    } catch {
      response.writeHead(400).end('Invalid URL');
      return;
    }

    const routePath = stripBasePath(pathname);
    if (routePath === null) {
      response.writeHead(404).end();
      return;
    }

    // Health endpoint for systemd / Docker / Nginx probes
    if (routePath === '/api/health' && request.method === 'GET') {
      const body = JSON.stringify({ ok: true });
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(body);
      return;
    }

    // Zero-latency analytics ingestion endpoint
    if (routePath === '/api/analytics') {
      if (request.method === 'OPTIONS') {
        response.writeHead(204, { Allow: 'POST, OPTIONS' }).end();
        return;
      }
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST, OPTIONS' }).end();
        return;
      }
      try {
        const { data, bytes } = await readJsonBody(request, 64 * 1024);
        const result = analyticsStore.ingestBatchAsync(request, urlObj, data, bytes);
        response.writeHead(result.status, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        response.end(JSON.stringify({ accepted: result.accepted }));
      } catch (err) {
        const status = err?.status || 400;
        response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: err?.message || 'Bad request' }));
      }
      return;
    }

    // Voluntary contact form archive endpoint
    if (routePath === '/api/contact') {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST' }).end();
        return;
      }
      try {
        const { data, bytes } = await readJsonBody(request, 16 * 1024);
        const result = analyticsStore.ingestContactAsync(request, urlObj, data, bytes);
        response.writeHead(result.status, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        response.end(JSON.stringify({ saved: result.saved }));
      } catch (err) {
        const status = err?.status || 400;
        response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: err?.message || 'Bad request' }));
      }
      return;
    }

    // Protected analytics + offline inference report endpoint
    if (routePath === '/api/analytics/report') {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' }).end();
        return;
      }
      if (!adminToken) {
        response.writeHead(404).end();
        return;
      }
      if (!checkBearerToken(request.headers.authorization, adminToken)) {
        response.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end();
        return;
      }
      const days = Math.min(365, Math.max(1, Number(urlObj.searchParams.get('days')) || 30));
      const report = await buildAnalyticsReport({ dataDir: analyticsStore.dataDir, days });
      const body = JSON.stringify(report);
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(body);
      return;
    }

    // Block cross-site hotlinking of the personal portrait image
    if (routePath === '/imgs/Graduation.webp') {
      const fetchSite = String(request.headers['sec-fetch-site'] || '').toLowerCase();
      const referer = String(request.headers.referer || '');
      let foreignReferer = false;
      if (referer) {
        try {
          const refHost = new URL(referer).hostname;
          const reqHost = String(request.headers.host || '').split(':')[0];
          foreignReferer = Boolean(reqHost && refHost && refHost !== reqHost && refHost !== `www.${reqHost}`);
        } catch {
          foreignReferer = true;
        }
      }
      if (fetchSite === 'cross-site' || foreignReferer) {
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Forbidden');
        return;
      }
    }

    // Static portfolio assets
    if (!['GET', 'HEAD'].includes(request.method || '')) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    try {
      const targetPath = resolve(root, `.${routePath}`);
      const rel = relative(root, targetPath);
      if (rel.startsWith('..') || isAbsolute(rel) || routePath.includes('\0')) {
        response.writeHead(400).end();
        return;
      }

      const found = await findFile(targetPath);
      const fallbackPath = resolve(root, '404.html');
      const resolved = found || { path: fallbackPath, mtimeMs: (await stat(fallbackPath)).mtimeMs };
      const statusCode = found ? 200 : 404;
      const asset = await loadCachedAsset(resolved.path, resolved.mtimeMs);

      const isHtml = asset.ext === '.html';
      const isImmutable = routePath.startsWith('/_next/static/');
      const isMedia = routePath.startsWith('/imgs/') || routePath.startsWith('/certificates/') || routePath.startsWith('/fonts/');
      const cacheControl = isImmutable
        ? 'public, max-age=31536000, immutable'
        : isHtml
          ? 'public, max-age=0, must-revalidate'
          : isMedia
            ? 'public, max-age=604800, stale-while-revalidate=86400'
            : 'public, max-age=86400';

      const headers = {
        'Content-Type': asset.contentType,
        'Cache-Control': cacheControl,
        ETag: asset.etag,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Frame-Options': 'SAMEORIGIN',
      };

      if (isHtml) {
        headers['Accept-CH'] = CLIENT_HINTS_HEADER;
        headers.Vary = 'Accept-Encoding';
      }

      if (statusCode === 200 && request.headers['if-none-match'] === asset.etag) {
        response.writeHead(304, headers).end();
        if (isHtml) analyticsStore.logPageRequestAsync(request, urlObj, { statusCode: 304, responseBytes: 0 });
        return;
      }

      const acceptEncoding = String(request.headers['accept-encoding'] || '');
      let body = asset.raw;
      if (asset.br && acceptEncoding.includes('br')) {
        body = asset.br;
        headers['Content-Encoding'] = 'br';
        headers.Vary = 'Accept-Encoding';
      } else if (asset.gzip && acceptEncoding.includes('gzip')) {
        body = asset.gzip;
        headers['Content-Encoding'] = 'gzip';
        headers.Vary = 'Accept-Encoding';
      }

      headers['Content-Length'] = body.length;
      response.writeHead(statusCode, headers);
      response.end(request.method === 'HEAD' ? undefined : body);

      // Non-blocking server-side HTTP & GeoIP logging for HTML page views (0ms impact on response)
      if (isHtml && request.method === 'GET') {
        analyticsStore.logPageRequestAsync(request, urlObj, { statusCode, responseBytes: body.length });
      }
    } catch {
      response.writeHead(400).end('Invalid request');
    }
  });

  async function warmup() {
    for (const rel of ['index.html', 'ar/index.html', '404.html']) {
      try {
        const full = resolve(root, rel);
        const info = await stat(full);
        if (info.isFile()) await loadCachedAsset(full, info.mtimeMs);
      } catch {
        /* Optional warmup file. */
      }
    }
  }

  return { server, analyticsStore, warmup };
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
  const host = process.env.HOST || '0.0.0.0';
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
