import preact from '@astrojs/preact';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import { slimDecimal } from '@wp/calc/slim-decimal';
import { buildThemes } from '@wp/themes/build';
import type { AdNetwork } from '@wp/ui/site/trackers.ts';
import { finish } from './finish.ts';

buildThemes();
const env = loadEnv('production', import.meta.dirname, 'PUBLIC_');

/** The pages start their one calculator themselves, so Astro's own island code would only add weight. */
function preactWithoutIslands() {
  const base = preact();
  const setup = base.hooks['astro:config:setup']!;
  return { ...base, hooks: { ...base.hooks, 'astro:config:setup': (o: Parameters<typeof setup>[0]) => setup({ ...o, addRenderer: (r) => o.addRenderer({ ...r, clientEntrypoint: undefined }) }) } };
}

export default defineConfig({
  output: 'static',
  outDir: process.env.OUT_DIR ?? './dist',
  build: { format: 'preserve' },
  devToolbar: { enabled: false },
  integrations: [preactWithoutIslands(), finish(env.PUBLIC_INDEXING === 'on', { ga: env.PUBLIC_GA_ID ?? '', cloudflare: env.PUBLIC_CF_BEACON ?? '', ads: (env.PUBLIC_ADS ? JSON.parse(env.PUBLIC_ADS) as AdNetwork[] : []).map((n) => (env.PUBLIC_POPUNDER === 'on' ? n : { ...n, popunder: undefined })) })],
  vite: { plugins: [slimDecimal(), tailwindcss()], build: { assetsInlineLimit: 0 }, environments: { client: { build: { modulePreload: false, rollupOptions: { output: { manualChunks: (id: string) => (/decimal\.js|[\\/]preact[\\/]|packages[\\/]calc[\\/]src[\\/]core[\\/](decimal|date|format|number|run|types|units|index)\.ts|calculator[\\/](Calculator|Fields|Icon|text)|ui[\\/]src[\\/](settings|values)|preload-helper/.test(id) ? 'base' : undefined) } } } } } },
});
