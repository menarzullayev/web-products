import { expect, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
test('Scientific and Graphing are usable within 2.5 s on simulated 4G', async ({ browser }) => {
  test.setTimeout(90_000);
  for (const [url, id, text, shown] of [['/scientific-calculator', '#line-1', '6×7', '.line-result output'], ['/graphing-calculator', '#curve-1', 'x+3', 'canvas[data-painted]']] as const) {
    const runs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      // Usable: the page answers to typing, measured inside the page from the start of the visit
      await page.goto(url, { waitUntil: 'commit' });
      await page.locator('.calc[data-ready]').waitFor();
      if (id === '#curve-1') await page.locator(shown).waitFor();
      runs.push(await page.evaluate(() => performance.now()));
      if (id === '#line-1') {
        await page.locator(id).fill(text);
        await expect(page.locator(shown).first()).toHaveText('42');
      }
      await context.close();
    }
    console.log(url, runs.map(Math.round).join(', '));
    expect(runs.sort((a, b) => a - b)[1]!, url).toBeLessThan(2500);
  }
});
test('Largest Contentful Paint is under 1.5 s on simulated 4G', async ({ browser }) => {
  test.setTimeout(90_000);
  const results: Record<string, number> = {};
  for (const url of ['/percentage-calculator', '/loan-calculator', '/ru/inzhenernyj-kalkulyator', '/']) {
    const runs: number[] = [];
    let shift = 0;
    for (let i = 0; i < 3; i++) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      // Lighthouse's "slow 4G" throughput and round trip, on a CPU four times slower
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      const m = await page.evaluate(() => new Promise<{ lcp: number; cls: number }>((done) => {
        let cls = 0;
        new PerformanceObserver((l) => l.getEntries().forEach((e) => { const s = e as unknown as { value: number; hadRecentInput: boolean }; if (!s.hadRecentInput) cls += s.value; })).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((l) => setTimeout(() => done({ lcp: l.getEntries().at(-1)!.startTime, cls }), 50)).observe({ type: 'largest-contentful-paint', buffered: true });
      }));
      runs.push(m.lcp);
      shift = Math.max(shift, m.cls);
      await context.close();
    }
    results[url] = Math.round(runs.sort((a, b) => a - b)[1]!);
    expect(shift, `layout shift ${url}`).toBeLessThan(0.1);
  }
  console.log(JSON.stringify(results));
  for (const [url, lcp] of Object.entries(results)) expect(lcp, url).toBeLessThan(1500);
});
