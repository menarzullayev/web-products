import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { TrackerConfig } from '@wp/ui/site/trackers.ts';

const fail = (message: string): never => {
  throw new Error(message);
};

/** After the build: the service worker with its file list, and the response headers. */
export function finish(indexing: boolean, trackers: TrackerConfig, adSite: Record<string, string>): AstroIntegration {
  return {
    name: 'finish',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const root = fileURLToPath(dir);
        const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => statSync(join(root, f)).isFile()).map((f) => `/${f.replaceAll('\\', '/')}`);
        const core = files.filter((f) => (/^\/_astro\/.*\.(js|css)$/.test(f) || /^\/(calculators|manifest)\./.test(f) || /^\/icon/.test(f) || f === '/start.html') && !f.endsWith('.map') && !/mathlive/.test(f));
        const html = files.filter((f) => f.endsWith('.html') && !/^\/(embed|404|start)/.test(f)).map((f) => f.replace(/(index)?\.html$/, ''));
        const pages: Record<string, string[]> = { en: [] };
        for (const p of html) (pages[/^\/([a-z]{2})\//.exec(p)?.[1] ?? 'en'] ??= []).push(p);
        // For the smoke test on the live site
        const first = (lang: string) => (JSON.parse(readFileSync(join(root, `calculators.${lang}.json`), 'utf8')) as { url: string }[])[0]!.url;
        const every = files.filter((f) => f.endsWith('.html') && f !== '/404.html').map((f) => f.replace(/(index)?\.html$/, ''));
        // What a reader sees of each open page, so that a deployment can tell search engines what has changed. Dates of the build do not count
        const open = [...readFileSync(join(root, 'sitemap.xml'), 'utf8').matchAll(/<loc>https?:\/\/[^/]+([^<]*)</g)].map((m) => m[1]!);
        const text = (p: string) => {
          const s = readFileSync(join(root, p.endsWith('/') ? `${p}index.html` : `${p}.html`), 'utf8');
          const main = /<main[^>]*>([^]*)<\/main>/.exec(s)![1]!.replace(/<div id="calculator">[^]*?<script type="application\/json" id="calculator-data">[^]*?<\/script>/, '').replace(/<section class="card (?:example|cite)[^]*?<\/section>/g, '');
          return /<title>[^<]*/.exec(s)![0] + /<meta name="description"[^>]*/.exec(s)![0] + main.replace(/<[^>]*>/g, ' ');
        };
        const versions = Object.fromEntries(open.map((p) => [p, createHash('sha256').update(text(p)).digest('hex').slice(0, 12)]));
        writeFileSync(join(root, 'pages.json'), JSON.stringify({ calculators: Object.fromEntries(Object.keys(pages).map((l) => [l, first(l)])), pages: every, versions }));
        // Without this the browser learns of each script only after the one before it has run
        const chunk = (name: string) => files.find((f) => new RegExp(`^/_astro/${name}\\.[\\w-]{8}\\.js$`).test(f));
        const parts = (f: string, seen = new Set<string>()): Set<string> => {
          if (seen.has(f)) return seen;
          seen.add(f);
          for (const [, next] of readFileSync(join(root, f), 'utf8').matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g)) parts(`/_astro/${next}`, seen);
          return seen;
        };
        for (const f of files.filter((x) => x.endsWith('.html'))) {
          const text = readFileSync(join(root, f), 'utf8');
          const id = /id="calculator-data">\{"id":"([\w-]+)"/.exec(text)?.[1];
          if (!id) continue;
          const view = { scientific: ['Notebook'], graphing: ['Graph'], basic: ['Keypad'], gpa: ['Rows'], grade: ['Rows'], percentage: ['Sentences'] }[id] ?? [];
          const own = [id, ...view].map((n) => chunk(n) ?? fail(`no script "${n}"`));
          const links = [...own.reduce((s, x) => parts(x, s), new Set<string>())].map((x) => `<link rel="modulepreload" href="${x}">`).join('');
          writeFileSync(join(root, f), text.replace('</head>', `${links}</head>`));
        }
        const hash = createHash('sha256');
        for (const f of [...core, ...files.filter((x) => x.endsWith('.html'))]) hash.update(f).update(readFileSync(join(root, f)));
        const sw = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
          .replace('__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)))
          .replace('__CORE__', JSON.stringify(core.map((f) => f.replace(/\.html$/, ''))))
          .replace('__PAGES__', JSON.stringify(pages));
        writeFileSync(join(root, 'sw.js'), sw);

        // Inline scripts are allowed one by one, by their hash
        const hashes = new Set<string>();
        for (const f of files.filter((x) => x.endsWith('.html')))
          for (const [, code] of readFileSync(join(root, f), 'utf8').matchAll(/<script>([^]*?)<\/script>/g)) hashes.add(`'sha256-${createHash('sha256').update(code!).digest('base64')}'`);
        const { ga, cloudflare, ads } = trackers;
        const popunder = ads.flatMap((n) => (n.popunder ? [new URL(n.popunder).origin, ...(n.hosts ?? [])] : []));
        const google = ga ? ['https://*.google-analytics.com', 'https://*.googletagmanager.com'] : [];
        const policy = (embed: boolean) => {
          const own = embed ? { script: [], connect: [], img: [] } : { script: [...(ga ? ['https://*.googletagmanager.com'] : []), ...(cloudflare ? ['https://static.cloudflareinsights.com'] : []), ...popunder], connect: [...google, ...(ga ? ['https://*.analytics.google.com'] : []), ...(cloudflare ? ['https://cloudflareinsights.com'] : []), ...popunder], img: google };
          return [
            "default-src 'none'",
            ["script-src 'self'", ...hashes, ...own.script].join(' '),
            // Colours and widths of charts are style attributes, and the maths field brings its own <style>
            "style-src 'self' 'unsafe-inline'",
            ["img-src 'self' data: blob:", ...own.img].join(' '),
            "font-src 'self'",
            ["connect-src 'self'", ...own.connect].join(' '),
            ["frame-src 'self'", ...(!embed && ads.length ? [trackers.adsOrigin] : [])].join(' '), "manifest-src 'self'", "worker-src 'self'", "form-action 'self'", "base-uri 'none'",
            // An embed may stand on any site, so it has no such line
            ...(embed ? [] : ["frame-ancestors 'none'"]),
          ].join('; ');
        };
        const headers = [
          '/*',
          `  Content-Security-Policy: ${policy(false)}`,
          '  Strict-Transport-Security: max-age=31536000',
          '  Permissions-Policy: accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()',
          '  X-Content-Type-Options: nosniff',
          '  Referrer-Policy: strict-origin-when-cross-origin',
          ...(indexing ? [] : ['  X-Robots-Tag: noindex']),
          '/embed/*',
          '  ! Content-Security-Policy',
          `  Content-Security-Policy: ${policy(true)}`,
          ...(indexing ? ['  X-Robots-Tag: noindex'] : []),
          ...(indexing ? ['/start', '  X-Robots-Tag: noindex'] : []),
          '/_astro/*',
          '  Cache-Control: public, max-age=31536000, immutable',
          '/sw.js',
          '  Cache-Control: no-cache',
          // Every deployment also has an address of its own; only the main one may ever be found
          ...(indexing ? ['https://:version.sunnycalculator.pages.dev/*', '  X-Robots-Tag: noindex'] : []),
        ];
        const long = headers.find((l) => l.length > 2000);
        if (long) fail(`_headers: Cloudflare ignores lines over 2000 characters: ${long.slice(0, 60)}`);
        writeFileSync(join(root, '_headers'), `${headers.join('\n')}\n`);

        // The ad pages are a site of their own, deployed beside this one
        const adRoot = `${root.replace(/[\\/]$/, '')}-ads`;
        rmSync(adRoot, { recursive: true, force: true });
        if (!ads.length) return;
        mkdirSync(adRoot);
        for (const [name, text] of Object.entries(adSite)) writeFileSync(join(adRoot, name), text);
      },
    },
  };
}
