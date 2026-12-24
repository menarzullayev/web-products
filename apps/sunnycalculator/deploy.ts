import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

/**
 * Sends dist to Cloudflare Pages. `node deploy.ts` is production, `node deploy.ts <branch>` a preview.
 * After production it reports new and changed pages to IndexNow, which passes them on to Bing, Yandex and others.
 * `node deploy.ts --all-pages` deploys and reports every open page.
 */
const all = process.argv.includes('--all-pages');
const branch = process.argv.slice(2).find((a) => !a.startsWith('-')) ?? 'main';
if (!/^[\w-]+$/.test(branch)) throw new Error('A branch name may hold letters, digits, - and _ only');
const built = JSON.parse(readFileSync('dist/pages.json', 'utf8')) as { versions: Record<string, string> };
const site = /<link rel="canonical" href="(https:\/\/[^/"]+)/.exec(readFileSync('dist/index.html', 'utf8'))![1]!;
const live = async () => {
  const r = await fetch(`${site}/pages.json`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  return r.ok ? ((await r.json()) as { versions?: Record<string, string> }).versions ?? {} : {};
};
const before = await live().catch(() => ({}) as Record<string, string>);

const run = spawnSync('pnpm', ['exec', 'wrangler', 'pages', 'deploy', 'dist', '--project-name', 'sunnycalculator', '--branch', branch], { stdio: 'inherit', shell: process.platform === 'win32' });
if (run.status !== 0) process.exit(run.status ?? 1);

const keyFile = readdirSync('dist').find((f) => /^[a-z0-9-]{8,128}\.txt$/.test(f) && readFileSync(`dist/${f}`, 'utf8') === f.slice(0, -4));
const changed = Object.keys(built.versions).filter((p) => all || before[p] !== built.versions[p]);
if (branch !== 'main' || !keyFile || !existsSync('dist/sitemap.xml') || !changed.length) console.log(`IndexNow: nothing to report (${branch}, ${changed.length} changed pages)`);
else {
  // The pages have to be there before anyone is told about them
  for (let i = 0; ; i++) {
    const now = await live().catch(() => ({}) as Record<string, string>);
    const key = await fetch(`${site}/${keyFile}`).then((r) => (r.ok ? r.text() : ''), () => '');
    if (key === keyFile.slice(0, -4) && changed.every((p) => now[p] === built.versions[p])) break;
    if (i === 24) throw new Error('IndexNow: the new pages did not appear within two minutes');
    await new Promise((r) => setTimeout(r, 5000));
  }
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(site).host, key: keyFile.slice(0, -4), keyLocation: `${site}/${keyFile}`, urlList: changed.map((p) => site + p) }),
  });
  console.log(`IndexNow: ${changed.length} pages reported, answer ${r.status} ${await r.text()}`);
  // The site is live at this point; a refused report must not look like a failed deployment
  if (!r.ok) console.log('::warning::IndexNow did not accept the list');
}
