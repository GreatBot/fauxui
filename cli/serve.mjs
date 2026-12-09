// Local static server for the stage: the project root at /, the fauxui runtime at /@fauxui/.
// Listens on 127.0.0.1 only.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const core = resolve(fileURLToPath(new URL('../core', import.meta.url)));

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/** Resolves a URL path inside dir; null if it escapes dir. */
function inside(dir, path) {
  const file = resolve(join(dir, path));
  const rel = relative(dir, file);
  return rel.startsWith('..') || isAbsolute(rel) ? null : file;
}

export function serve(root, port = 4410, { index = 'stage.html' } = {}) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const path = decodeURIComponent(url.pathname);
    // The stage page may live in a subfolder: redirect so its relative URLs resolve.
    if (path === '/') return res.writeHead(302, { Location: `/${index.replaceAll('\\', '/')}${url.search}` }).end();
    let file = path.startsWith('/@fauxui/') ? inside(core, path.slice('/@fauxui/'.length)) : inside(root, path);
    if (file && path.endsWith('/')) file = join(file, 'index.html');
    if (!file) return res.writeHead(404).end();
    try {
      const info = await stat(file);
      const type = types[extname(file).toLowerCase()] || 'application/octet-stream';
      const body = await readFile(file);
      const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
      if (range) {
        const a = Number(range[1]);
        const b = range[2] ? Number(range[2]) : info.size - 1;
        res.writeHead(206, {
          'Content-Type': type,
          'Content-Range': `bytes ${a}-${b}/${info.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': b - a + 1,
        });
        res.end(body.subarray(a, b + 1));
      } else {
        res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
        res.end(body);
      }
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
