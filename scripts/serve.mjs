import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../out/', import.meta.url));
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
const port = Number(process.env.PORT || 3000);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.pdf': 'application/pdf',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
};

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
await stat(resolve(root, 'index.html')).catch(() => { throw new Error('Run npm run build before npm start.'); });

async function findFile(path) {
  for (const candidate of [path, `${path}.html`]) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
      if (info.isDirectory()) {
        const index = resolve(candidate, 'index.html');
        if ((await stat(index)).isFile()) return index;
      }
    } catch { /* Try the next static path. */ }
  }
}

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    let pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (basePath) {
      if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) {
        response.writeHead(404).end();
        return;
      }
      pathname = pathname.slice(basePath.length);
    }
    const path = resolve(root, `.${pathname || '/'}`);
    const relativePath = relative(root, path);
    if (relativePath.startsWith('..') || isAbsolute(relativePath) || pathname.includes('\0')) {
      response.writeHead(400).end();
      return;
    }
    const file = await findFile(path);
    const contentPath = file || resolve(root, '404.html');
    const content = await readFile(contentPath);
    response.writeHead(file ? 200 : 404, {
      'Content-Type': types[extname(contentPath)] || 'application/octet-stream',
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch {
    response.writeHead(400).end('Invalid request');
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Static preview: http://127.0.0.1:${port}${basePath}/`));
