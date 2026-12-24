import { describe, expect, it } from 'vitest';
import { adFiles, readAds } from '../../src/ads.ts';

const SITE = 'https://calc.test';
const json = JSON.stringify([{ id: 'net', personalised: true, slots: { box: '<b>x</b>' }, popunder: 'https://p.test/a.js' }]);
describe('ad settings', () => {
  it.each([SITE, `${SITE}/`, 'https://ads.calc.test', 'https://CALC.test/ads'])('refuses an ad address on the site itself: %s', (url) => expect(() => readAds(json, url, SITE, false)).toThrow(/must not be the address of the site/));
  it('refuses a site below the ad address', () => expect(() => readAds(json, 'https://calc.test', 'https://www.calc.test', false)).toThrow(/must not/));
  it('refuses ads without an address, and unknown sizes', () => {
    expect(() => readAds(json, '', SITE, false)).toThrow(/PUBLIC_ADS_URL/);
    expect(() => readAds(json.replace('"box"', '"top"'), 'https://ads.test', SITE, false)).toThrow(/slots/);
  });
  it('keeps the popunder off without its switch', () => {
    expect(readAds(json, 'https://ads.test', SITE, false).list[0]!.popunder).toBeUndefined();
    expect(readAds(json, 'https://ads.test', SITE, true).list[0]!.popunder).toBe('https://p.test/a.js');
  });
  it('no ads: no address needed', () => expect(readAds('', undefined, SITE, false)).toEqual({ list: [], origin: '' }));
  it('only our own pages may frame the ad pages', () => {
    const files = adFiles(readAds(json, 'https://ads.test', SITE, false).list, [SITE]);
    expect(Object.keys(files).sort()).toEqual(['404.html', '_headers', 'net-box.html', 'robots.txt']);
    expect(files._headers).toContain(`frame-ancestors ${SITE}\n`);
    expect(files._headers).toContain('X-Robots-Tag: noindex');
    expect(files['net-box.html']).toContain('<b>x</b>');
  });
});
