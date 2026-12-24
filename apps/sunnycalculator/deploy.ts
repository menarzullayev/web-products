import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

/**
 * Sends dist to Cloudflare Pages. `node deploy.ts` is production, `node deploy.ts <branch>` a preview.
 * After production it reports new and changed pages to IndexNow, which passes them on to Bing, Yandex and others.
 * `node deploy.ts --all-pages` deploys and reports every open page.
 * A build that lost its variables would close the site to search engines, so production refuses it; `--allow-removal` insists.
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

/** What must not disappear by accident: search engines, their verification codes, analytics. */
const marks = (home: string, sitemap: string) => [
  ...(sitemap.includes('<loc>') ? ['open to search engines'] : []),
  ...[...home.matchAll(/<meta name="(google-site-verification|yandex-verification|msvalidate\.01|monetag)"/g)].map((m) => m[1]!),
  ...(/"ga":"G-/.test(home) ? ['Google Analytics'] : []),
  ...(/"ads":\[\{/.test(home) ? ['ads'] : []),
];
if (branch === 'main' && !process.argv.includes('--allow-removal')) {
  const text = async (p: string) => {
    const r = await fetch(site + p, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`${site}${p} answers ${r.status}, so the build cannot be compared with the live site`);
    return r.text();
  };
  const now = marks(readFileSync('dist/index.html', 'utf8'), readFileSync('dist/sitemap.xml', 'utf8'));
  const lost = marks(await text('/'), await text('/sitemap.xml')).filter((m) => !now.includes(m));
  if (lost.length) throw new Error(`Not deployed. The live site has, and this build lacks: ${lost.join(', ')}. Check the build variables`);
  console.log(`Kept: ${now.join(', ')}`);
}

const send = (folder: string, project: string) => {
  const run = spawnSync('pnpm', ['exec', 'wrangler', 'pages', 'deploy', folder, '--project-name', project, '--branch', branch], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (run.status !== 0) process.exit(run.status ?? 1);
};
// First the ad pages, on an address of their own, so that the site never points at pages that are not there yet
if (branch === 'main' && existsSync('dist-ads')) send('dist-ads', 'sunnycalculator-ads');
send('dist', 'sunnycalculator');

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
