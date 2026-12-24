import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { closePanel, field, open, panel, PCT, setting, stored, value } from './helpers.ts';

test('theme changes at once, survives a reload and never changes the address', async ({ page }) => {
  const sheets: string[] = [];
  page.on('request', (r) => r.url().endsWith('.css') && sheets.push(r.url().split('/').pop()!.split('.')[0]!));
  await open(page, PCT);
  expect(sheets.filter((s) => s !== 'Layout' && s !== 'motion')).toEqual(['bento']);
  await panel(page, 'theme');
  await setting(page, 'theme', 'swiss');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'swiss');
  await setting(page, 'mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  sheets.length = 0;
  await page.reload();
  // Set by the head script, before any module runs
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'swiss');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  expect(sheets.filter((s) => s !== 'Layout' && s !== 'motion')).toEqual(['swiss']);
  expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe(PCT);
});

test('look settings apply live', async ({ page }) => {
  await open(page, PCT);
  await panel(page, 'settings');
  const html = page.locator('html');
  for (const [name, v, attr, seen] of [['accent', '3', 'data-accent', '3'], ['text', 'xlarge', 'data-text', 'xlarge'], ['density', 'compact', 'data-density', 'compact'], ['contrast', 'on', 'data-contrast', 'high'], ['motion', 'on', 'data-motion', 'reduced']] as const) {
    await setting(page, name, v);
    await expect(html).toHaveAttribute(attr, seen);
  }
  // Touch targets stay at least 44 px in compact density
  await closePanel(page);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, .field-input, select, .header-actions a')].filter((e) => (e as HTMLElement).offsetParent).map((e) => [e.getBoundingClientRect(), e.className] as const).filter(([r]) => r.height < 43.5 || (r.width < 43.5)).map(([r, c]) => `${c} ${r.width}x${r.height}`));
  expect(small).toEqual([]);
  await panel(page, 'settings');
  page.once('dialog', (d) => d.accept());
  await page.locator('[data-act=reset-all]').click();
  await expect(html).toHaveAttribute('data-text', 'normal');
  await expect(html).toHaveAttribute('data-accent', '0');
});

test('system mode, contrast and motion are followed', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce', contrast: 'more' });
  await open(page, PCT);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-mode', 'dark');
  await expect(html).toHaveAttribute('data-motion', 'reduced');
  await expect(html).toHaveAttribute('data-contrast', 'high');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-mode', 'light');
});

test('number format, decimals and currency change what is shown, not the result', async ({ page }) => {
  await open(page, PCT);
  await field(page, 'num').fill('12345.678');
  await expect(value(page)).toHaveText('1,851.8517');
  await panel(page, 'settings');
  await setting(page, 'format', 'comma');
  await expect(field(page, 'num')).toHaveValue('12345,678');
  await expect(value(page)).toHaveText('1.851,8517');
  await setting(page, 'decimals', '2');
  await expect(value(page)).toHaveText('≈1.851,85');
  await setting(page, 'decimals', '4');
  await expect(value(page)).toHaveText('1.851,8517');
  await closePanel(page);
  await open(page, '/tip-calculator');
  await expect(value(page)).toContainText('$');
  const digits = (await value(page).innerText()).replace(/\D/g, '');
  await panel(page, 'settings');
  await setting(page, 'currency', '€');
  await expect(value(page)).toContainText('€');
  expect((await value(page).innerText()).replace(/\D/g, '')).toBe(digits);
});

test('switching units converts typed values and comes back unchanged', async ({ page }) => {
  await open(page, '/bmi-calculator');
  await page.locator('.units [data-units=metric]').click();
  await field(page, 'weight').fill('82.5');
  await field(page, 'height').fill('181');
  const before = await value(page).innerText();
  await page.locator('.units [data-units=imperial]').click();
  await expect(field(page, 'weight')).toHaveValue('181.881');
  await expect(field(page, 'height')).toHaveValue('5');
  await expect(field(page, 'height_in')).toHaveValue('11.26');
  await page.locator('.units [data-units=metric]').click();
  await expect(field(page, 'weight')).toHaveValue('82.5');
  await expect(value(page)).toHaveText(before);
});

test('shortcuts work, and never while typing', async ({ page }) => {
  await open(page, PCT);
  await page.locator('h1').click();
  await page.keyboard.press('7');
  await expect(field(page, 'pct')).toBeFocused();
  await expect(field(page, 'pct')).toHaveValue('7');
  await page.keyboard.press('/');
  await expect(page.locator('dialog.panel')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.locator('h1').click();
  await page.keyboard.press('Escape');
  await expect(field(page, 'pct')).toHaveValue('15');
  await page.locator('h1').click();
  await page.keyboard.press('/');
  await expect(page.locator('dialog input[type=search]')).toBeFocused();
  await page.keyboard.type('mortg');
  await expect(page.locator('dialog .list li')).toHaveCount(1);
  await closePanel(page);
  await panel(page, 'settings');
  await setting(page, 'shortcuts', 'off');
  await closePanel(page);
  await page.locator('h1').click();
  await page.keyboard.press('/');
  await expect(page.locator('dialog.panel')).toHaveCount(0);
});

test('vibration is offered only where it exists; sound can be switched on', async ({ page, browserName }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, PCT);
  await panel(page, 'settings');
  await expect(page.locator('[data-setting=vibration]')).toHaveCount(browserName === 'webkit' ? 0 : 1);
  await setting(page, 'sound', 'on');
  await closePanel(page);
  await page.locator('[data-mode=is]').click();
  expect(errors).toEqual([]);
});

test('without browser storage the calculator works and the panel says so', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await open(page, PCT);
  await field(page, 'num').fill('200');
  await expect(value(page)).toHaveText('30');
  await panel(page, 'settings');
  await expect(page.locator('dialog [role=alert]')).toBeVisible();
  await setting(page, 'mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

test('full storage does not break anything', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await open(page, PCT);
  await field(page, 'num').fill('200');
  await page.waitForTimeout(1700);
  await expect(value(page)).toHaveText('30');
  await panel(page, 'settings');
  await expect(page.locator('dialog [role=alert]')).toBeVisible();
});

test('corrupted storage is ignored', async ({ page }) => {
  await page.addInitScript(() => {
    for (const k of ['settings', 'fav', 'order', 'history', 'folders', 'last', 'start']) localStorage.setItem(`wp.${k}`, k === 'settings' ? '{"theme":"<img src=x>","mode":7}' : k === 'fav' ? '{bad' : '[{"id":1},null,"<b>"]');
  });
  await open(page, PCT);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'bento');
  await expect(value(page)).toHaveText('36');
  await panel(page, 'history');
  await expect(page.locator('.history li')).toHaveCount(0);
  await open(page, '/');
  await expect(page.locator('#cards > li')).toHaveCount(31);
});

test('last values return; health values are never kept', async ({ page }) => {
  await open(page, PCT);
  await field(page, 'num').fill('500');
  await page.waitForTimeout(1700);
  await page.reload();
  await expect(field(page, 'num')).toHaveValue('500');
  await open(page, '/bmi-calculator');
  await field(page, 'weight').fill('91');
  await page.waitForTimeout(1700);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/bmi|\\"91\\"/);
  await page.reload();
  await expect(page.locator('.calc[data-ready]')).toBeVisible();
  await expect(field(page, 'weight')).not.toHaveValue('91');
  await open(page, PCT);
  await panel(page, 'settings');
  await setting(page, 'remember', 'off');
  await closePanel(page);
  await field(page, 'num').fill('777');
  await page.waitForTimeout(1700);
  expect(JSON.stringify(await stored(page, 'wp.history'))).not.toContain('777');
});

test('history: name, note, folder, reopen, delete, clear, limit', async ({ page }) => {
  await open(page, PCT);
  await field(page, 'num').fill('500');
  await page.keyboard.press('Enter');
  const dialog = await panel(page, 'history');
  await expect(dialog.locator('.history > li')).toHaveCount(1);
  await dialog.locator('[data-act=new-folder]').click();
  await dialog.locator('#folder-new').fill('Work <b>');
  await dialog.locator('#folder-new').press('Enter');
  await dialog.locator('details summary').click();
  await dialog.locator('input[name=name]').fill('Rent <script>');
  await dialog.locator('textarea[name=note]').fill('=1+1');
  await dialog.locator('details select[name=folder]').selectOption('Work <b>');
  // The calculation is saved a moment later and redraws the list: what is being typed must stay
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('wp:store', { detail: 'history' })));
  await page.waitForTimeout(100);
  await expect(dialog.locator('input[name=name]')).toHaveValue('Rent <script>');
  await expect(dialog.locator('details select[name=folder]')).toHaveValue('Work <b>');
  await dialog.locator('details form button').click();
  await expect(dialog.locator('.history strong')).toHaveText('Rent <script>');
  // 60 more loose entries: 50 stay, and so does the one in the folder
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('wp.history')!);
    for (let i = 0; i < 60; i++) list.push({ ...list[0], id: `x${i}`, folder: undefined, name: undefined, at: i });
    localStorage.setItem('wp.history', JSON.stringify(list));
  });
  await closePanel(page);
  await field(page, 'num').fill('600');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await stored(page, 'wp.history'))[0].values.num).toBe('600');
  const list = await stored(page, 'wp.history');
  expect(list.filter((e: { folder?: string }) => !e.folder)).toHaveLength(50);
  expect(list.filter((e: { folder?: string }) => e.folder)).toHaveLength(1);
  await field(page, 'num').fill('1');
  await panel(page, 'history');
  await dialog.locator('#folder-filter').selectOption('Work <b>');
  await expect(dialog.locator('.history > li')).toHaveCount(1);
  await dialog.locator('.history a').click();
  // What was filed stays as it was, whatever was typed afterwards
  await expect(field(page, 'num')).toHaveValue('500');
  await panel(page, 'history');
  const before = await dialog.locator('.history > li').count();
  await dialog.locator('[data-act=delete]').first().click();
  await expect(dialog.locator('.history > li')).toHaveCount(before - 1);
  page.once('dialog', (d) => d.accept());
  await dialog.locator('[data-act=clear-history]').click();
  await expect(dialog.locator('.history > li')).toHaveCount(0);
});

test('favourites come first and cards can be moved by keyboard and pointer', async ({ page }) => {
  await open(page, '/age-calculator');
  await page.locator('[data-star]').click();
  await expect(page.locator('[data-star]')).toHaveAttribute('aria-pressed', 'true');
  await open(page, '/');
  const order = () => page.locator('#cards > li').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.id!));
  expect((await order())[0]).toBe('age');
  await page.locator('[data-arrange]').click();
  const second = page.locator('#cards > li').nth(1);
  const id = (await order())[1]!;
  await second.locator('.card-move button').nth(1).focus();
  await page.keyboard.press('Enter');
  expect((await order())[2]).toBe(id);
  await page.keyboard.press('Enter');
  expect((await order())[3]).toBe(id);
  const [a, b] = [await page.locator('#cards > li').nth(1).boundingBox(), await page.locator('#cards > li').nth(2).boundingBox()];
  const dragged = (await order())[1]!;
  await page.mouse.move(a!.x + 30, a!.y + 30);
  await page.mouse.down();
  await page.mouse.move(b!.x + b!.width / 2, b!.y + 40, { steps: 6 });
  await page.mouse.up();
  const after = await order();
  expect(after.indexOf(dragged)).toBeGreaterThan(1);
  await page.reload();
  expect(await order()).toEqual(after);
  await page.locator('[data-filter=health]').click();
  await expect(page.locator('#cards > li:visible')).toHaveCount(3);
});

test('export and import move everything; bad files are refused', async ({ page, browser }) => {
  await open(page, PCT);
  await field(page, 'num').fill('500');
  await page.keyboard.press('Enter');
  await page.locator('[data-star]').click();
  await panel(page, 'settings');
  await setting(page, 'theme', 'editorial');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=export]').click()]);
  const text = readFileSync(await file.path(), 'utf8');
  expect(JSON.parse(text)).toMatchObject({ format: 'web-products', version: 1, favourites: ['percentage'] });

  const other = await browser.newPage({ baseURL: new URL(page.url()).origin });
  await open(other, PCT);
  const dialog = await panel(other, 'settings');
  const load = (body: string) => other.locator('#import-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  let asked = 0;
  other.on('dialog', (d) => (asked++, d.accept()));
  for (const bad of ['', 'not json', '[]', '{"format":"other"}', JSON.stringify({ format: 'web-products', version: 2 }), `{"format":"web-products","version":1,"x":"${'a'.repeat(2_000_001)}"}`]) {
    await load(bad);
    await expect(dialog.locator('[role=status]')).toContainText('cannot be read');
  }
  expect(asked).toBe(0);
  const dirty = JSON.parse(text);
  Object.assign(dirty, { evil: 1, favourites: ['percentage', '<img>', 5, '../x'], history: [...dirty.history, { id: 'bad id', calc: 'x' }] });
  dirty.settings.theme = 'swiss';
  dirty.settings.unknown = 'x';
  await load(JSON.stringify(dirty));
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'swiss');
  expect(asked).toBe(1);
  expect(await stored(other, 'wp.fav')).toEqual(['percentage']);
  expect(await stored(other, 'wp.history')).toHaveLength(1);
  expect(await stored(other, 'wp.settings')).not.toHaveProperty('unknown');
  await other.close();
});
