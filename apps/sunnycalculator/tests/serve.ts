import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

/**
 * Serves a build the way Cloudflare Pages does: clean addresses, the _headers file and the 404 page.
 * `node tests/serve.ts <port> <folder>`. The real rules are checked by the smoke test on the live site.
 */
const [port = '4321', folder = 'dist'] = process.argv.slice(2);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};
const rules: { path: RegExp; lines: string[] }[] = [];
for (const line of readFileSync(join(folder, '_headers'), 'utf8').split('\n'))
  // Rules for a whole address concern previews only
  if (line.startsWith('https://')) rules.push({ path: /^$/, lines: [] });
  else if (line.startsWith('/')) rules.push({ path: new RegExp(`^${line.replace(/[.]/g, '\\.').replace('*', '.*')}$`), lines: [] });
  else if (line.trim()) rules.at(-1)!.lines.push(line.trim());
const isFile = (p: string) => existsSync(p) && statSync(p).isFile();

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname);
  for (const r of rules)
    if (r.path.test(path))
      // Removals first, as Cloudflare does
      for (const l of [...r.lines].sort((a, b) => Number(b.startsWith('! ')) - Number(a.startsWith('! '))))
        if (l.startsWith('! ')) res.removeHeader(l.slice(2));
        else res.setHeader(l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim());
  if (path === '/cdn-cgi/trace') return void res.writeHead(404).end();
  const base = join(folder, path);
  if (path !== '/' && !path.endsWith('/') && isFile(join(base, 'index.html'))) return void res.writeHead(307, { Location: `${path}/` }).end();
  const file = [base, `${base}.html`, join(base, 'index.html')].find(isFile) ?? join(folder, '404.html');
  res.writeHead(file.endsWith('404.html') ? 404 : 200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(Number(port), '127.0.0.1');
