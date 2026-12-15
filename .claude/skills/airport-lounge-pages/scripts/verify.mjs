#!/usr/bin/env node
// The built pages on the local preview, with the workspace's lounge index, served at their real
// addresses (the local preview serves workspace pages under /content/): the airport page's cards and
// their View links, each lounge page's lounge and head. One page at a time.
// Usage: PLAYWRIGHT=<playwright index.mjs> node verify.mjs --plan <plan.json> [--host http://localhost:3000] [--content content] [--width 1440]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const plan = JSON.parse(readFileSync(opt('plan'), 'utf8'));
const host = opt('host', 'http://localhost:3000');
const content = opt('content', 'content');
const width = Number(opt('width', '1440'));
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const index = readFileSync(join(content, 'lounge-index.json'), 'utf8');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const THIRD = /googletagmanager|adobedtm|netcore|facebook|stackadapt|yimg|hansel|consentag\.eu|ctnsnet|bing|denomatic|affilired|lkh\.plaza|cookielaw|hcaptcha|zdassets/;
const ours = new Set([plan.city.eds, plan.airport.eds, ...plan.lounges.filter((l) => l.status === 'ok').map((l) => l.eds)]);
const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`); };

async function open(path) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, userAgent: UA });
  page.setDefaultTimeout(30000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route(THIRD, (r) => r.abort());
  await page.route((url) => url.pathname === '/lounge-index.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: index }));
  await page.route((url) => ours.has(url.pathname), async (r) => {
    const resp = await r.fetch({ url: `${host}/content${new URL(r.request().url()).pathname}` });
    return r.fulfill({ response: resp, body: await resp.text(), headers: { ...resp.headers(), 'content-type': 'text/html; charset=utf-8' } });
  });
  await page.goto(`${host}${path}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.property-detail h1, .property-detail-message, .property-list-cards, .property-list-message')].some((n) => n.textContent.trim()), null, { timeout: 60000 }).catch(() => {});
  // (the stage services sometimes take 12–60 s: the listing's or the lounge's own Try again)
  for (let i = 0; i < 2; i += 1) {
    const retry = page.locator('.property-list-message button, .property-detail-message button');
    // eslint-disable-next-line no-await-in-loop
    if (!await retry.count()) break;
    // eslint-disable-next-line no-await-in-loop
    await retry.first().click();
    // eslint-disable-next-line no-await-in-loop
    await page.waitForSelector('.property-list-cards, .property-detail h1', { timeout: 45000 }).catch(() => {});
  }
  await page.waitForTimeout(1200);
  return page;
}

/* eslint-disable no-await-in-loop */
let page = await open(plan.airport.eds);
const links = await page.evaluate(() => [...document.querySelectorAll('.property-list-cards > li a.button')].map((a) => a.getAttribute('href')));
const coded = plan.lounges.filter((l) => l.status === 'ok' && l.code);
// (no city code, or no lounge in the service: no cards to expect)
if (plan.city.code && coded.length) check(`airport page ${plan.airport.eds}: cards with View buttons`, links.length > 0, `${links.length} buttons`);
else console.log(`skip   airport page ${plan.airport.eds}: ${links.length} cards (no city code or no coded lounge)`);
const liveCodes = plan.codes === 'live';
plan.lounges.filter((l) => l.status === 'ok').forEach((l) => {
  if (!l.code) { console.log(`skip   ${l.slug}: built without a code`); return; }
  if (liveCodes) {
    // (the cards carry the services' codes, the index the live ones: they can't meet)
    console.log(`skip   ${l.slug} (${l.code}): live code — the cards link by the services' codes, so this card opens the template page`);
    return;
  }
  check(`  ${l.slug} (${l.code}): its card links to its page`, links.some((h) => h.startsWith(`${l.eds}?propertycode=${l.code}`)), links.find((h) => h.includes(l.code)) || 'no card');
});
check('  no page errors', !page.errors.length, page.errors.join(' | '));
await page.close();
for (const l of plan.lounges.filter((x) => x.status === 'ok' && x.code)) {
  page = await open(l.eds);
  const s = await page.evaluate(() => ({ name: document.querySelector('.property-detail h1')?.textContent.replace(/\s+/g, ' ').trim() || '', search: location.search, title: document.title, message: document.querySelector('.property-detail-message')?.textContent.trim() || '' }));
  check(`lounge page ${l.slug}: ${l.code} from the index, its lounge shown, its title`, s.search.startsWith(`?propertycode=${l.code}`) && s.name && s.title === l.title, JSON.stringify(s).slice(0, 200));
  // (a live code is another lounge in the services: show which one the page shows)
  if (liveCodes) console.log(`note   ${l.slug}: with the live code ${l.code} the services show "${s.name}" (expected "${l.title}")`);
  await page.close();
}
/* eslint-enable no-await-in-loop */
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
