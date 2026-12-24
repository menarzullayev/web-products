import { expect, type Page } from '@playwright/test';

export const PCT = '/percentage-calculator';
export async function open(page: Page, url: string) {
  await page.goto(url);
  if (await page.locator('#calculator').count()) await expect(page.locator('.calc[data-ready]')).toBeVisible();
  await expect(page.locator('html[data-chrome=ready]')).toBeAttached();
}
export const value = (page: Page) => page.locator('.result-value').first();
export const field = (page: Page, name: string) => page.locator(`#calculator [name="${name}"]`);
export async function panel(page: Page, view: 'theme' | 'settings' | 'history' | 'search' | 'language') {
  await page.locator(`[data-open=${view}]`).first().click();
  await expect(page.locator('dialog.panel')).toBeVisible();
  return page.locator('dialog.panel');
}
export const closePanel = async (page: Page) => {
  // Escape first empties a search box, so the button is used
  await page.locator('.panel-head button').click();
  await expect(page.locator('dialog.panel')).toHaveCount(0);
};
export const setting = (page: Page, name: string, v: string) => page.locator(`dialog [data-setting=${name}] [data-value="${v}"]`).click();
export const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
