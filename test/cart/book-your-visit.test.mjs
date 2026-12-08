// Book Your Visit (blocks/book-your-visit) and its Add-ons (blocks/add-ons) on the local
// /en-uk/book-your-visit page, with the booking system's cart routed: GET answers the lounge cart
// fixture (fixtures/cart.json: PRPRTY816, its start as the test sets it, Hong Kong's time zone)
// with the add-on lines the PUTs gave it; PUT keeps the products it's sent. The add-ons API
// (ppg-app/add-ons-list) is routed: its real answer for a Hong Kong lounge (fixtures/
// add-ons-list.json, asked for PRPRTY813), by default with PRPRTY813 read as the booked PRPRTY816.
// Usage: node book-your-visit.test.mjs
import { readFileSync } from 'node:fs';
import { PW, UA } from '../booking-widget/harness.mjs';

const { chromium } = await import(PW);
const HOST = process.env.BW_HOST || 'http://localhost:3000';
const LOUNGE = JSON.parse(readFileSync(new URL('./fixtures/cart.json', import.meta.url), 'utf8'));
const PASS = JSON.parse(readFileSync(new URL('./fixtures/cart-pass.json', import.meta.url), 'utf8'));
const ADDONS_RAW = readFileSync(new URL('./fixtures/add-ons-list.json', import.meta.url), 'utf8');
// the add-ons API's answer: as asked (for PRPRTY813), or for the booked lounge (PRPRTY816)
const addonsList = (booked = true) => JSON.parse(booked ? ADDONS_RAW.replaceAll('PRPRTY813', 'PRPRTY816') : ADDONS_RAW);
const THIRD = /googletagmanager|adobedtm|netcore|facebook|stackadapt|yimg|hansel|consentag\.eu|ctnsnet|bing|denomatic|affilired|lkh\.plaza|cookielaw|hcaptcha/;
const TZ = 'Asia/Hong_Kong';
const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`); };
const json = (body, status = 200) => ({
  status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body),
});
// Hong Kong's today and its date in `days`
const hkDate = (days = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + days * 864e5));
const SAKURA = 'PRD3876-Add-On-PRPRTY816-LOUNGE-LCTN517-RTPLN3860';
const XO = 'PRD3877-Add-On-PRPRTY817-LOUNGE-LCTN517-RTPLN3861';
// the upgrade: Plaza Premium First Gate 35's 3 hours, its lowest price plan (of four)
const UPGRADE = 'PRD3138-Regular-PRPRTY817-LOUNGE-LCTN517-RTPLN3464';
// the site's own errors: not the local navigation and footer copies' (their section-metadata,
// icons), the tags', nor the lounge detail service's answer (it falls back)
const ownErrors = (errors) => errors.filter((e) => !/section-metadata|Failed to load resource|ERR_|net::|icons?\b/i.test(e));

/**
 * The cart service: the lounge (`start`), with the add-on lines the PUTs give; `fail` answers a
 * method with a 500 instead.
 */
function cartService({
  start = `${hkDate(7)} 15:00:00`, fail = {}, cart = 'lounge', patch,
} = {}) {
  const api = { gets: 0, puts: [] };
  let lounge = { catalogueCode: LOUNGE.products[0].catalogueCode, startDate: start };
  let addons = [];
  const answer = () => {
    if (cart === 'pass') return { ...structuredClone(PASS), cartId: 'CRT_TEST' };
    const a = structuredClone(LOUNGE);
    a.cartId = 'CRT_TEST';
    a.products[0].startDate = lounge.startDate;
    // (an upgrade: the lounge line's product as put)
    a.products[0].catalogueCode = lounge.catalogueCode;
    // (a lounge of other words, e.g. the upgrade's)
    if (patch) Object.assign(a.products[0], patch);
    a.products[0].timeZone = '(GMT+8:00) Asia/Hong_Kong, China Standard Time';
    addons.forEach((p, i) => a.products.push({
      ...structuredClone(LOUNGE.products[0]),
      cartItemId: `CRT_ITM_A${i}`,
      productType: 'Add-On',
      serviceCode: 'SRVC1638',
      catalogueCode: p.catalogueCode,
      productCode: p.catalogueCode.split('-')[0],
      productDisplayName: p.catalogueCode.startsWith('PRD3876') ? 'Plaza Premium Lounge Sakura Shrimp Spice (50g)' : 'Plaza Premium Lounge XO Sauce (100g)',
      quantity: Number(p.quantity),
      startDate: p.startDate,
      itemPriceDetails: { productTotalPrice: { totalPrice: 108 * Number(p.quantity), totalBasePrice: 108 * Number(p.quantity) }, discounts: [] },
    }));
    return a;
  };
  const route = async (r) => {
    const req = r.request();
    const method = req.method();
    if (method === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    await new Promise((res) => { setTimeout(res, method === 'GET' ? 120 : 300); });
    if (fail[method]) return r.fulfill(json({ error: 'down' }, 500));
    if (method === 'PUT') {
      const body = JSON.parse(req.postData());
      api.puts.push(body);
      [lounge] = body.products;
      addons = body.products.slice(1);
      return r.fulfill(json({ cartId: 'CRT_TEST' }));
    }
    api.gets += 1;
    return r.fulfill(json(answer()));
  };
  return { api, route };
}

/**
 * The page with the routed cart (`cart: null`: no cart kept). `addonsAnswer`: the add-ons API's
 * answer (a route fulfilment, or a function of the call's number and request giving one); by
 * default the fixture for the booked lounge, after `addonsDelay` ms.
 */
async function open({
  width = 1440, height = 900, path = '/en-uk/book-your-visit', service = cartService(), cart = true,
  addonsAnswer, addonsDelay = 150,
} = {}) {
  const page = await browser.newPage({ viewport: { width, height }, userAgent: UA });
  page.setDefaultTimeout(15000);
  page.errors = [];
  page.addonCalls = 0;
  page.addonRequests = [];
  page.on('pageerror', (e) => page.errors.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(`console ${m.text().slice(0, 200)}`); });
  await page.route(THIRD, (r) => r.abort());
  await page.route(/ppg-app\/cart(\?|$)/, service.route);
  await page.route(/ppg-app\/add-ons-list/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    page.addonCalls += 1;
    const body = JSON.parse(r.request().postData() || 'null');
    page.addonRequests.push(body);
    const delay = typeof addonsDelay === 'function' ? addonsDelay(page.addonCalls) : addonsDelay;
    await new Promise((res) => { setTimeout(res, delay); });
    const answer = typeof addonsAnswer === 'function' ? addonsAnswer(page.addonCalls, body) : addonsAnswer;
    return r.fulfill(answer || json(addonsList()));
  });
  // the checkout (where Check Out goes): a blank page
  await page.route(/\/guest-checkout$/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>checkout</body></html>' }));
  if (cart) {
    await page.addInitScript(() => localStorage.setItem('ppl-cart-id', JSON.stringify({
      id: 'CRT_TEST', expires: Date.now() + 20 * 3600e3, changed: Date.now(), count: 1, codes: [],
    })));
  }
  page.api = service.api;
  await page.goto(`${HOST}${path}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2500);
  return page;
}

const state = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const t = (s) => q(s)?.textContent.replace(/\s+/g, ' ').trim() || '';
  return {
    url: `${window.location.pathname}${window.location.search}`,
    blocks: [...document.querySelectorAll('main .block')].map((b) => `${b.classList[0]}:${b.dataset.blockStatus}`),
    badge: t('.book-your-visit-lounge .checkout-badge-label'),
    name: t('.book-your-visit-name'),
    place: t('.book-your-visit-place'),
    date: t('.book-your-visit-date-text'),
    time: q('.book-your-visit-time-select')?.value,
    locked: [...document.querySelectorAll('.book-your-visit-locked')].map((i) => `${i.value}|${i.disabled}|${i.readOnly}`),
    labels: [...document.querySelectorAll('.book-your-visit-fields .book-your-visit-label')].map((l) => l.textContent.trim()),
    back: q('main .title.back a')?.getAttribute('href'),
    summary: t('.book-your-visit-summary'),
    checkOut: t('.book-your-visit-summary .checkout-payment'),
    addons: [...document.querySelectorAll('.add-ons-list:not([hidden]) .add-ons-item')].map((i) => i.innerText.replace(/\s+/g, ' ').trim()),
    addonsUnderForm: !!q('.book-your-visit-main .add-ons-wrapper'),
    addonsShown: !!q('.add-ons-wrapper') && !q('.add-ons-wrapper').hidden,
    upgrades: [...document.querySelectorAll('.add-ons-upgrades:not([hidden]) .add-ons-upgrade')].map((i) => ({
      name: i.querySelector('.add-ons-upgrade-name')?.innerText.replace(/\s+/g, ' ').trim(),
      price: i.querySelector('.add-ons-upgrade-price')?.textContent,
      product: i.querySelector('.add-ons-upgrade-product')?.innerText,
      tags: [...i.querySelectorAll('.property-card-tag')].map((tag) => tag.textContent.trim()),
      image: i.querySelector('.add-ons-upgrade-image')?.getAttribute('src') || '',
      button: i.querySelector('.add-ons-upgrade-button')?.textContent,
    })),
    upgradesTitle: t('.add-ons-upgrades:not([hidden]) .add-ons-upgrades-title'),
    error: q('.book-your-visit-error')?.hidden ? '' : t('.book-your-visit-error'),
    count: JSON.parse(localStorage.getItem('ppl-cart-id') || 'null')?.count,
  };
});

// 1. the page (1440): its blocks, the lounge, the date and time, the locked fields, the summary,
// the back link, the add-ons under the form
{
  const page = await open();
  const s = await state(page);
  check('the page: Booking Steps, Title (back), Book Your Visit, Add-ons, all loaded', JSON.stringify(s.blocks) === JSON.stringify(['booking-steps:loaded', 'title:loaded', 'book-your-visit:loaded', 'add-ons:loaded']), JSON.stringify(s.blocks));
  check('the lounge: Departures badge, its name and location', /departures/i.test(s.badge) && s.name === 'Plaza Premium Lounge' && s.place === 'Near Gate 1, Departures, Hong Kong International Airport', JSON.stringify([s.badge, s.name, s.place]));
  check('Date and Time from the cart (a week ahead, 1500)', /^\d{2}-\w{3}-\d{4}$/.test(s.date) && s.time === '1500', JSON.stringify([s.date, s.time]));
  check('Adult(s), Child(ren), Service Details shown and locked', JSON.stringify(s.locked) === JSON.stringify(['1|true|true', '0|true|true', 'Lounge Use - 5 Hours|true|true']), JSON.stringify(s.locked));
  check('the labels (authored)', JSON.stringify(s.labels) === JSON.stringify(['Date', 'Time', 'Adult(s)', 'Child(ren) Complimentary for under 2 years old', 'Service Details']), JSON.stringify(s.labels));
  check('the back arrow: the lounge page with the visit', s.back === `/en-uk/find/lounge?propertycode=PRPRTY816&currency=HKD&date=${hkDate(7)}&time=1500`, s.back);
  check('the Booking Summary: the lounge, the totals, the promo code, Check Out', /Booking Summary/.test(s.summary) && /HKD 787\.50/.test(s.summary) && /PROMO CODE/i.test(s.summary) && s.checkOut === 'Check Out', s.summary.slice(0, 200));
  const req = page.addonRequests[0];
  check('the add-ons API asked once, with the cart\'s lounge: product, location, property, currency, service, airport, start, guests (no promo code)', page.addonCalls === 1 && JSON.stringify(req) === JSON.stringify({
    productCode: 'PRD3341', locationCode: 'LCTN517', propertyCode: 'PRPRTY816', currencyCode: 'HKD', serviceCode: 'SRVC1619', iataCode: 'HKG', startDateTime: `${hkDate(7)} 15:00:00`, guests: { adult: 1, child: 0 },
  }), JSON.stringify([page.addonCalls, req]));
  check('the add-ons under the form: Sakura and XO Sauce (their display names)', s.addonsUnderForm && JSON.stringify(s.addons) === JSON.stringify(['Plaza Premium Lounge Sakura Shrimp Spice (50g) Add', 'Plaza Premium Lounge XO Sauce (100g) Add']), JSON.stringify(s.addons));
  const [up] = s.upgrades;
  check('the upgrade card: "Upgrade Your Lounge Experience", Plaza Premium First Near Gate 35, the lowest plan HKD 881.82, the product, 5 tags + "+3 more", the upgrade\'s own photo, Upgrade', s.upgrades.length === 1 && s.upgradesTitle === 'Upgrade Your Lounge Experience' && up.name === 'Plaza Premium First Near Gate 35, West Hall' && up.price === 'HKD 881.82' && /LOUNGE USE - 3 HOURS/i.test(up.product) && up.tags.length === 6 && up.tags[0] === 'Baggage Storage Service' && up.tags[5] === '+3 more' && /Screenshot%202026-07-14%20155449_product_3138\.png$/.test(up.image) && up.button === 'Upgrade', JSON.stringify(s.upgrades));
  check('no page errors from the site\'s code', !ownErrors(page.errors).length, ownErrors(page.errors).join(' | '));

  // 2. the add-on pop-up: its price, 1 to 10, Add → the cart's lounge with the add-on
  await page.locator('.add-ons-item-button').first().click();
  await page.waitForSelector('dialog.add-ons-modal[open]');
  const pop = () => page.evaluate(() => {
    const d = document.querySelector('dialog.add-ons-modal[open]');
    return d && {
      qty: d.querySelector('.add-ons-qty').value, total: d.querySelector('.add-ons-popup-amount').textContent, minus: d.querySelector('.add-ons-minus').disabled, plus: d.querySelector('.add-ons-plus').disabled, name: d.querySelector('.add-ons-popup-name').textContent, title: d.querySelector('.modal-title')?.textContent,
    };
  });
  let p = await pop();
  check('pop-up: the name, quantity 1 (− off), HKD 108.00 (the booked lounge\'s price)', p.name === 'Plaza Premium Lounge Sakura Shrimp Spice (50g)' && p.title === p.name && p.qty === '1' && p.minus && p.total === 'HKD 108.00', JSON.stringify(p));
  for (let i = 0; i < 12; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await page.locator('dialog.add-ons-modal[open] .add-ons-plus').click({ force: true });
  }
  p = await pop();
  check('pop-up: + stops at 10 (the product\'s maximum, under its 15 in stock), the total 10 × 108', p.qty === '10' && p.plus && /^HKD 1,?080\.00$/.test(p.total), JSON.stringify(p));
  for (let i = 0; i < 8; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await page.locator('dialog.add-ons-modal[open] .add-ons-minus').click();
  }
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForFunction(() => !document.querySelector('dialog.add-ons-modal[open]'), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(800);
  const put = page.api.puts.at(-1);
  check('Add: one PUT with the lounge and Sakura ×2 at the lounge\'s start', page.api.puts.length === 1 && put.products.length === 2 && put.products[1].catalogueCode === SAKURA && put.products[1].quantity === '2' && put.products[1].startDate === put.products[0].startDate, JSON.stringify(put?.products));
  let s2 = await state(page);
  check('after Add: the row (as live\'s) the name, "2x name" and Remove, the summary\'s Additional Services, the count 3', s2.addons[0] === 'Plaza Premium Lounge Sakura Shrimp Spice (50g) 2x Plaza Premium Lounge Sakura Shrimp Spice (50g) Remove' && /Additional Services: ?2x Plaza Premium Lounge Sakura/.test(s2.summary) && s2.count === 3, JSON.stringify([s2.addons, s2.count, s2.summary.match(/.{40}Additional.{60}/)?.[0]]));

  // 3. Remove: the confirmation, Yes → the lounge alone
  await page.locator('.add-ons-item.is-added .add-ons-item-button').click();
  await page.waitForSelector('dialog.add-ons-confirm-modal[open]');
  const confirmText = await page.locator('dialog.add-ons-confirm-modal[open] .add-ons-confirm').innerText();
  await page.locator('dialog.add-ons-confirm-modal[open] .add-ons-yes').click();
  await page.waitForTimeout(1500);
  s2 = await state(page);
  check('Remove: "Would you like to remove this order from the shopping cart?" + the name; Yes: a PUT with the lounge alone, the row back to Add', /Would you like to remove this order from the shopping cart\?/.test(confirmText) && /Sakura/.test(confirmText) && page.api.puts.at(-1).products.length === 1 && /Add$/.test(s2.addons[0]) && s2.count === 1, JSON.stringify([confirmText, page.api.puts.at(-1).products.length, s2.addons]));

  // 4. a time change, then Check Out: the visit saved (PUT with the new start), then the checkout
  const before = page.addonCalls;
  await page.locator('.book-your-visit-time-select').selectOption('1700');
  await page.waitForTimeout(800);
  check('a time change: the add-ons asked again (for the new start)', page.addonCalls > before, `${before} → ${page.addonCalls}`);
  await page.locator('.book-your-visit-summary .checkout-payment').click();
  await page.waitForURL(/guest-checkout/, { timeout: 15000 }).catch(() => {});
  check('Check Out after a change: a PUT with the new start, then the checkout', page.api.puts.at(-1).products[0].startDate === `${hkDate(7)} 17:00:00` && /\/en-uk\/guest-checkout$/.test(page.url()), JSON.stringify([page.api.puts.at(-1).products[0].startDate, page.url()]));
  await page.close();
}

// 4b. XO Sauce: no price of the booked lounge's (the answer as asked, for PRPRTY813), so the first
// in stock (PRPRTY817's, HKD 108.00), as live
{
  const page = await open({ addonsAnswer: json(addonsList(false)) });
  await page.locator('.add-ons-item-button').nth(1).click();
  await page.waitForSelector('dialog.add-ons-modal[open]');
  const total = await page.locator('dialog.add-ons-modal[open] .add-ons-popup-amount').textContent();
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForTimeout(1500);
  const put = page.api.puts.at(-1);
  check('XO Sauce: HKD 108.00 (the first lounge in stock), its Add puts that lounge\'s code', total === 'HKD 108.00' && put?.products[1]?.catalogueCode === XO && put.products[1].quantity === '1', JSON.stringify([total, put?.products[1]]));
  await page.close();
}

// 4c. the stock: the maximum is what's in stock when less than the product's; an add-on not
// available, or without a price in stock, shows Sold Out (greyed, off, no pop-up), as PPL2 staging's;
// one in the cart keeps its Remove
{
  const few = addonsList();
  few.addons[0].prices.find((x) => x.catalogueCode === SAKURA).availableInventory = 3;
  few.addons[1].availability = false;
  let page = await open({ addonsAnswer: json(few) });
  await page.locator('.add-ons-item-button').first().click();
  await page.waitForSelector('dialog.add-ons-modal[open]');
  for (let i = 0; i < 5; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await page.locator('dialog.add-ons-modal[open] .add-ons-plus').click({ force: true });
  }
  const qty = await page.locator('dialog.add-ons-modal[open] .add-ons-qty').inputValue();
  let s = await state(page);
  check('stock: + stops at 3 (3 in stock, under the 10 allowed)', qty === '3', qty);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const sold = await page.evaluate(() => {
    const row = document.querySelectorAll('.add-ons-item')[1];
    const b = row?.querySelector('.add-ons-item-button');
    const c = b && getComputedStyle(b);
    return row && {
      text: b.textContent, disabled: b.disabled, label: b.getAttribute('aria-label'), popup: b.getAttribute('aria-haspopup'), row: row.classList.contains('is-sold-out'), bg: c.backgroundColor, color: c.color, cursor: c.cursor,
    };
  });
  check('availability false (XO Sauce): listed, "Sold Out" in place of Add, off, greyed (black 30%, white), no pop-up', s.addons.length === 2 && sold?.text === 'Sold Out' && sold.disabled && sold.row && sold.label === 'Sold Out: Plaza Premium Lounge XO Sauce (100g)' && !sold.popup && /^(rgba\(0, 0, 0, 0\.3\)|color\(srgb 0 0 0 \/ 0\.3\))$/.test(sold.bg) && sold.color === 'rgb(255, 255, 255)' && sold.cursor === 'not-allowed', JSON.stringify([s.addons, sold]));
  await page.locator('.add-ons-item').nth(1).locator('.add-ons-item-button').click({ force: true });
  await page.waitForTimeout(500);
  check('a click on Sold Out: no pop-up, nothing saved', !(await page.locator('dialog.add-ons-modal[open]').count()) && !page.api.puts.length, String(page.api.puts.length));
  await page.close();
  const none = addonsList();
  none.addons.forEach((a) => a.prices.forEach((x) => { x.isInventoryAvailable = false; }));
  page = await open({ addonsAnswer: json(none) });
  s = await state(page);
  check('stock: no price in stock → every add-on Sold Out, the upgrade still shown', s.addons.length === 2 && s.addons.every((a) => /Sold Out$/.test(a)) && s.upgrades.length === 1 && s.addonsShown, JSON.stringify([s.addons, s.upgrades.length]));
  await page.close();
  // an add-on in the cart that's then sold out: its Remove stays (it can still be taken out)
  const later = addonsList();
  later.addons[0].prices.forEach((x) => { x.isInventoryAvailable = false; });
  page = await open({ addonsAnswer: (n, body) => json(body.startDateTime.endsWith('17:00:00') ? later : addonsList()) });
  await page.locator('.add-ons-item-button').first().click();
  await page.waitForSelector('dialog.add-ons-modal[open]');
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForTimeout(1500);
  await page.locator('.book-your-visit-time-select').selectOption('1700');
  await page.waitForTimeout(1500);
  s = await state(page);
  check('in the cart, then sold out at another time: its row keeps "2x"/Remove, not Sold Out', /Remove$/.test(s.addons[0]) && !/Sold Out/.test(s.addons[0]), JSON.stringify(s.addons));
  await page.close();
}

// 4c2. the pop-up's Add checks the stock again first (the service asked fresh): sold out meanwhile
// (said, nothing saved, the row Sold Out once closed), fewer left (the quantity brought down, said,
// Add again adds them), another price (shown, Add again adds at it), the check failing (added: the
// cart decides)
{
  const addTwo = async (page) => {
    await page.locator('.add-ons-item-button').first().click();
    await page.waitForSelector('dialog.add-ons-modal[open]');
    await page.locator('dialog.add-ons-modal[open] .add-ons-plus').click();
    const calls = page.addonCalls;
    await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
    await page.waitForTimeout(1500);
    return calls;
  };
  const popup = (page) => page.evaluate(() => {
    const d = document.querySelector('dialog.add-ons-modal[open]');
    return d && {
      error: d.querySelector('.add-ons-popup-error').textContent, qty: d.querySelector('.add-ons-qty').value, total: d.querySelector('.add-ons-popup-amount').textContent, add: d.querySelector('.add-ons-popup-add').disabled, plus: d.querySelector('.add-ons-plus').disabled,
    };
  });
  const changed = (change) => (n) => {
    if (n === 1) return undefined;
    const answer = addonsList();
    change(answer.addons[0].prices.find((x) => x.catalogueCode === SAKURA), answer.addons[0]);
    return json(answer);
  };
  // sold out meanwhile
  let page = await open({ addonsAnswer: changed((price, addon) => { addon.prices.forEach((x) => { x.isInventoryAvailable = false; }); }) });
  let calls = await addTwo(page);
  let p = await popup(page);
  check('Add, sold out meanwhile: the service asked again, "Sorry, this service has just sold out.", nothing saved, Add and + off', page.addonCalls === calls + 1 && p?.error === 'Sorry, this service has just sold out.' && p.add && p.plus && !page.api.puts.length, JSON.stringify([page.addonCalls - calls, p, page.api.puts.length]));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const s = await state(page);
  check('…closed: its row shows Sold Out', /Sold Out$/.test(s.addons[0]), JSON.stringify(s.addons));
  await page.close();
  // fewer left than chosen
  page = await open({ addonsAnswer: changed((price) => { price.availableInventory = 1; }) });
  calls = await addTwo(page);
  p = await popup(page);
  check('Add 2, 1 left meanwhile: "Only 1 left for this time.", the quantity 1 (+ off), nothing saved', p?.error === 'Only 1 left for this time.' && p.qty === '1' && p.plus && !p.add && !page.api.puts.length, JSON.stringify([p, page.api.puts.length]));
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForTimeout(1500);
  check('…Add again: one PUT with Sakura ×1', page.api.puts.length === 1 && page.api.puts[0].products[1]?.quantity === '1' && !(await page.locator('dialog.add-ons-modal[open]').count()), JSON.stringify(page.api.puts[0]?.products));
  await page.close();
  // another price meanwhile
  page = await open({ addonsAnswer: changed((price) => { price.totalPrice = 120; }) });
  calls = await addTwo(page);
  p = await popup(page);
  check('Add, another price meanwhile: "The price has changed…", the new total (2 × 120), nothing saved', p?.error === 'The price has changed. Please check it and add again.' && /^HKD 240\.00$/.test(p.total) && !page.api.puts.length, JSON.stringify([p, page.api.puts.length]));
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForTimeout(1500);
  check('…Add again: one PUT with Sakura ×2', page.api.puts.length === 1 && page.api.puts[0].products[1]?.quantity === '2', JSON.stringify(page.api.puts[0]?.products));
  await page.close();
  // the booked lounge's price gone, another lounge's in stock at the same price: added at it, no word
  page = await open({ addonsAnswer: changed((price) => { price.isInventoryAvailable = false; }) });
  calls = await addTwo(page);
  check('Add, the booked lounge\'s price gone, another\'s in stock at the same price: added with that one\'s code, no message', page.api.puts.length === 1 && page.api.puts[0].products[1]?.catalogueCode === 'PRD3876-Add-On-PRPRTY817-LOUNGE-LCTN517-RTPLN3862' && page.api.puts[0].products[1].quantity === '2', JSON.stringify(page.api.puts[0]?.products));
  await page.close();
  // the check failing: added anyway (the cart decides)
  page = await open({ addonsAnswer: (n) => (n === 1 ? undefined : json({ error: 'down' }, 500)) });
  calls = await addTwo(page);
  check('Add, the check failing (down): added anyway, one PUT (the cart decides)', page.api.puts.length === 1 && page.api.puts[0].products[1]?.catalogueCode === SAKURA && page.addonCalls > calls, JSON.stringify([page.addonCalls - calls, page.api.puts[0]?.products]));
  await page.close();
}

// 4c3. an add-on in the cart, then another time: not offered then (its row kept, "Not available
// at this time", Remove; Check Out stops, naming it, until it's removed), or offered under another
// lounge's price plan (still shown as added, Remove takes the cart's own one out), or sold out then
// (Check Out stops)
{
  const addSakura = async (page) => {
    await page.locator('.add-ons-item-button').first().click();
    await page.waitForSelector('dialog.add-ons-modal[open]');
    await page.locator('dialog.add-ons-modal[open] .add-ons-plus').click();
    await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
    await page.waitForTimeout(1500);
  };
  const at17 = (change) => (n, body) => {
    if (!body.startDateTime.endsWith('17:00:00')) return undefined;
    const answer = addonsList();
    change(answer);
    return json(answer);
  };
  const toTime = async (page, t) => {
    await page.locator('.book-your-visit-time-select').selectOption(t);
    await page.waitForTimeout(1500);
  };
  const checkOut = async (page) => {
    await page.locator('.book-your-visit-summary .checkout-payment').click();
    await page.waitForTimeout(1200);
  };
  // not offered at 17:00
  let page = await open({ addonsAnswer: at17((a) => { a.addons = a.addons.filter((x) => x.productCode !== 'PRD3876'); }) });
  await addSakura(page);
  await toTime(page, '1700');
  let s = await state(page);
  check('in the cart, not offered at the new time: its row kept, "2x …", "Not available at this time", Remove', s.addons.length === 2 && /2x Plaza Premium Lounge Sakura Shrimp Spice \(50g\) Not available at this time Remove$/.test(s.addons[1] || s.addons[0]) && /Sakura/.test(s.summary), JSON.stringify(s.addons));
  let puts = page.api.puts.length;
  await checkOut(page);
  s = await state(page);
  check('…Check Out: stops, "Not available at the chosen time: Plaza Premium Lounge Sakura Shrimp Spice (50g). Please remove it or choose another time.", nothing saved', s.error === 'Not available at the chosen time: Plaza Premium Lounge Sakura Shrimp Spice (50g). Please remove it or choose another time.' && page.api.puts.length === puts && /book-your-visit/.test(s.url), JSON.stringify([s.error, page.api.puts.length - puts]));
  await page.locator('.add-ons-item.is-unavailable .add-ons-item-button').click();
  await page.waitForSelector('dialog.add-ons-confirm-modal[open]');
  await page.locator('dialog.add-ons-confirm-modal[open] .add-ons-yes').click();
  await page.waitForTimeout(1500);
  s = await state(page);
  check('…Remove: a PUT without it, its row gone', page.api.puts.at(-1).products.length === 1 && s.addons.length === 1 && !/Sakura/.test(s.addons.join()), JSON.stringify([page.api.puts.at(-1).products, s.addons]));
  puts = page.api.puts.length;
  await page.locator('.book-your-visit-summary .checkout-payment').click();
  await page.waitForURL(/guest-checkout/, { timeout: 15000 }).catch(() => {});
  check('…Check Out then: the new start saved, the checkout', page.api.puts.length === puts + 1 && page.api.puts.at(-1).products[0].startDate === `${hkDate(7)} 17:00:00` && /guest-checkout$/.test(page.url()), JSON.stringify([page.api.puts.at(-1)?.products, page.url()]));
  await page.close();
  // offered at 17:00 under another lounge's price plan (the booked lounge's out of stock)
  page = await open({ addonsAnswer: at17((a) => { a.addons[0].prices.find((x) => x.catalogueCode === SAKURA).isInventoryAvailable = false; }) });
  await addSakura(page);
  await toTime(page, '1700');
  s = await state(page);
  check('in the cart, another price plan at the new time: still shown as added ("2x …", Remove), not Add again', /2x Plaza Premium Lounge Sakura Shrimp Spice \(50g\) Remove$/.test(s.addons[0]) && !/Not available/.test(s.addons[0]), JSON.stringify(s.addons));
  await page.locator('.add-ons-item.is-added .add-ons-item-button').first().click();
  await page.waitForSelector('dialog.add-ons-confirm-modal[open]');
  await page.locator('dialog.add-ons-confirm-modal[open] .add-ons-yes').click();
  await page.waitForTimeout(1500);
  check('…Remove: the cart\'s own one taken out (a PUT with the lounge alone)', page.api.puts.at(-1).products.length === 1, JSON.stringify(page.api.puts.at(-1).products));
  await page.close();
  // sold out at 17:00
  page = await open({ addonsAnswer: at17((a) => { a.addons[0].prices.forEach((x) => { x.isInventoryAvailable = false; }); }) });
  await addSakura(page);
  await toTime(page, '1700');
  puts = page.api.puts.length;
  await checkOut(page);
  s = await state(page);
  check('in the cart, sold out at the new time: its Remove kept; Check Out stops, naming it', /Remove$/.test(s.addons[0]) && /^Not available at the chosen time: Plaza Premium Lounge Sakura Shrimp Spice \(50g\)\./.test(s.error) && page.api.puts.length === puts, JSON.stringify([s.addons, s.error]));
  await page.close();
}

// 4d. the service: nothing to offer, its refusal (one call), a passing error (asked once more),
// down (the block takes no space; the page works); a time change waits (busy, buttons off)
{
  let page = await open({
    addonsAnswer: json({
      addons: [], upsell: [], addOnsCount: 0, upsellCount: 0, entity: 'addOns',
    }),
  });
  let s = await state(page);
  check('the service: nothing to offer → the block takes no space', !s.addonsShown && !s.addons.length && !s.upgrades.length, JSON.stringify([s.addonsShown, s.addons]));
  await page.close();
  page = await open({ addonsAnswer: json({ details: 'Invalid input data', errorCode: 'DCPE002', message: 'invalid productCode' }) });
  s = await state(page);
  check('the service refuses the request (DCPE002, a 200) → asked once, no space taken', page.addonCalls === 1 && !s.addonsShown, JSON.stringify([page.addonCalls, s.addonsShown]));
  await page.close();
  page = await open({ addonsAnswer: json({ error: { code: 'UPSTREAM_REQUEST_REJECTED', details: { downstreamCode: 'DCPE090', downstreamMessage: 'Start Date Time Must Be Greater Than Current Date And Time.' }, message: 'OneTECO rejected the request' } }, 400) });
  s = await state(page);
  check('the service refuses the start (a 400 DCPE090) → asked once, no space taken', page.addonCalls === 1 && !s.addonsShown, JSON.stringify([page.addonCalls, s.addonsShown]));
  await page.close();
  page = await open({ addonsAnswer: (n) => (n === 1 ? json({ code: 'x', error: 'There was an error processing your request.' }, 400) : undefined) });
  s = await state(page);
  check('a passing error (400) → asked once more, the add-ons shown', page.addonCalls === 2 && s.addons.length === 2, JSON.stringify([page.addonCalls, s.addons.length]));
  await page.close();
  // down: the message and Try again (the site's secondary button) under the add-ons' title; Try
  // again asks again (twice, the passing-error retry) and shows the add-ons
  let down = true;
  page = await open({ addonsAnswer: () => (down ? json({ error: 'down' }, 500) : undefined) });
  s = await state(page);
  const failedBox = await page.evaluate(() => {
    const box = document.querySelector('.add-ons-status');
    return {
      text: box?.querySelector('.add-ons-message')?.textContent, retry: box?.querySelector('button.add-ons-retry.button.secondary')?.textContent, role: box?.getAttribute('role'), title: !!document.querySelector('.add-ons-services:not([hidden]) .add-ons-title'), upgrades: document.querySelector('.add-ons-upgrades')?.hidden,
    };
  });
  check('the service down → two calls, then "We couldn’t load the additional services." + Try again under the title (status), no upgrades; Check Out still there', page.addonCalls === 2 && s.addonsShown && failedBox.text === 'We couldn’t load the additional services.' && failedBox.retry === 'Try again' && failedBox.role === 'status' && failedBox.title && failedBox.upgrades && s.checkOut === 'Check Out' && !ownErrors(page.errors).filter((e) => !/add-ons: the add-ons could not be read/.test(e)).length, JSON.stringify([page.addonCalls, failedBox, ownErrors(page.errors)]));
  down = false;
  await page.locator('.add-ons-retry').click();
  await page.waitForTimeout(1200);
  s = await state(page);
  const focused = await page.evaluate(() => document.activeElement?.className);
  check('Try again: asked again, the add-ons and upgrade shown, the message gone, focus on the title', page.addonCalls === 3 && s.addons.length === 2 && s.upgrades.length === 1 && !(await page.locator('.add-ons-message').count()) && focused === 'add-ons-title', JSON.stringify([page.addonCalls, s.addons, focused]));
  await page.close();
  // first asked: two placeholder rows (shimmering, hidden from screen readers) and "Loading…" for
  // them under the title, then the add-ons; a lounge with none: the placeholders, then no space
  page = await open({ addonsDelay: 4000 });
  const loading = await page.evaluate(() => ({
    shown: !document.querySelector('.add-ons-wrapper')?.hidden,
    rows: [...document.querySelectorAll('.add-ons-list .add-ons-placeholder')].map((r) => `${r.getAttribute('aria-hidden')}:${r.querySelectorAll('.skeleton').length}`),
    sr: document.querySelector('.add-ons-status .visually-hidden')?.textContent,
    busy: document.querySelector('.add-ons')?.getAttribute('aria-busy'),
    upgrades: document.querySelector('.add-ons-upgrades')?.hidden,
  }));
  check('first load (a slow answer): the title, two placeholder rows, "Loading…" for screen readers, busy, no upgrades yet', loading.shown && JSON.stringify(loading.rows) === JSON.stringify(['true:2', 'true:2']) && loading.sr === 'Loading…' && loading.busy === 'true' && loading.upgrades, JSON.stringify(loading));
  await page.waitForTimeout(4000);
  s = await state(page);
  check('…then the add-ons in their place, no placeholders left', s.addons.length === 2 && !(await page.locator('.add-ons-placeholder').count()) && !(await page.locator('.add-ons-status .visually-hidden').count()), JSON.stringify(s.addons));
  await page.close();
  page = await open({ addonsDelay: (n) => (n === 1 ? 150 : 2500) });
  await page.locator('.book-your-visit-time-select').selectOption('1700');
  await page.waitForTimeout(400);
  const busy = await page.evaluate(() => ({ busy: document.querySelector('.add-ons').getAttribute('aria-busy'), off: [...document.querySelectorAll('.add-ons button')].every((b) => b.disabled) }));
  await page.waitForTimeout(3000);
  const after = await page.evaluate(() => ({ busy: document.querySelector('.add-ons').getAttribute('aria-busy'), on: [...document.querySelectorAll('.add-ons-item-button, .add-ons-upgrade-button')].every((b) => !b.disabled) }));
  check('a time change: the shown ones wait (aria-busy, buttons off), then the new answer (for 17:00) with the buttons on', busy.busy === 'true' && busy.off && after.busy === null && after.on && page.addonRequests.at(-1).startDateTime === `${hkDate(7)} 17:00:00`, JSON.stringify([busy, after, page.addonRequests.at(-1)?.startDateTime]));
  // the same time again: not asked again
  const calls = page.addonCalls;
  await page.locator('.book-your-visit-time-select').selectOption('1500');
  await page.waitForTimeout(400);
  await page.locator('.book-your-visit-time-select').selectOption('1700');
  await page.waitForTimeout(400);
  check('times chosen again: their answers kept (one call for 15:00, none for 17:00)', page.addonCalls === calls, `${calls} → ${page.addonCalls}`);
  await page.close();
}

// 4e. an upgrade: Learn more, Upgrade → "Smart choice!" → Confirm: one PUT (the upgrade's code, the
// chosen time, the guests; an added add-on of the original lounge taken out), then Book Your Visit again (as PPL2 staging's,
// not the checkout), the cart read again; Cancel: nothing; a failure
{
  let page = await open();
  await page.locator('.add-ons-upgrade-learn').click();
  const learn = await page.evaluate(() => ({ open: document.querySelector('.add-ons-upgrade-learn').getAttribute('aria-expanded'), text: document.querySelector('.add-ons-upgrade-description:not([hidden])')?.textContent || '' }));
  check('Learn more: the lounge\'s description', learn.open === 'true' && /An Elevated Lounge Experience/.test(learn.text), JSON.stringify(learn).slice(0, 200));
  // an add-on first
  await page.locator('.add-ons-item-button').first().click();
  await page.waitForSelector('dialog.add-ons-modal[open]');
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForTimeout(1500);
  await page.locator('.book-your-visit-time-select').selectOption('1800');
  await page.waitForTimeout(600);
  await page.locator('.add-ons-upgrade-button').click();
  await page.waitForSelector('dialog.add-ons-upgrade-modal[open]');
  const text = await page.locator('dialog.add-ons-upgrade-modal[open]').innerText();
  check('Upgrade: "Smart choice!", "You have chosen to upgrade to Plaza Premium First - Lounge Use - 3 Hours.", "Please confirm to proceed.", Cancel / Confirm', /Smart choice!/.test(text) && /You have chosen to upgrade to Plaza Premium First - Lounge Use - 3 Hours\./.test(text) && /Please confirm to proceed\./.test(text) && /Cancel/.test(text) && /Confirm/.test(text), text.replace(/\s+/g, ' '));
  const puts = page.api.puts.length;
  await page.locator('dialog.add-ons-upgrade-modal[open] .add-ons-cancel').click();
  await page.waitForTimeout(300);
  check('Cancel: closed, nothing saved', page.api.puts.length === puts && !(await page.locator('dialog.add-ons-upgrade-modal[open]').count()), String(page.api.puts.length));
  await page.locator('.add-ons-upgrade-button').click();
  await page.waitForSelector('dialog.add-ons-upgrade-modal[open]');
  const { gets } = page.api;
  let reloaded = false;
  page.once('load', () => { reloaded = true; });
  await page.locator('dialog.add-ons-upgrade-modal[open] .add-ons-yes').click();
  await page.waitForEvent('load', { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('.book-your-visit-name', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const put = page.api.puts.at(-1);
  const after = await state(page);
  check('Confirm: one PUT — the upgrade\'s code, the chosen 18:00, the guests, the original lounge\'s add-on taken out — then Book Your Visit again (not the checkout), the cart read again', page.api.puts.length === puts + 1 && put.products[0].catalogueCode === UPGRADE && put.products[0].startDate === `${hkDate(7)} 18:00:00` && put.products[0].guestsCount.adult === '1' && put.products.length === 1 && reloaded && /\/en-uk\/book-your-visit$/.test(new URL(page.url()).pathname) && page.api.gets > gets && !after.error && after.addonsShown, JSON.stringify([put?.products, page.url(), reloaded, gets, page.api.gets]));
  await page.close();
  page = await open({ service: cartService({ fail: { PUT: true } }) });
  await page.locator('.add-ons-upgrade-button').click();
  await page.waitForSelector('dialog.add-ons-upgrade-modal[open]');
  await page.locator('dialog.add-ons-upgrade-modal[open] .add-ons-yes').click();
  await page.waitForTimeout(2000);
  const err = await page.locator('dialog.add-ons-upgrade-modal[open] .add-ons-popup-error').textContent().catch(() => '');
  check('a failed upgrade: "An error occurred. Please try again." in the confirmation, the page stays', err === 'An error occurred. Please try again.' && /book-your-visit/.test(page.url()), JSON.stringify([err, page.url()]));
  await page.close();
}

// 4f. the Departures badge after an upgrade: a lounge whose location names no side (Plaza Premium
// First, "Near Gate 1, East Hall") gets it from the booking system's note ("… the Departures Level …");
// a note naming neither (or both): no badge
{
  const badges = (page) => page.evaluate(() => [...document.querySelectorAll('.book-your-visit-lounge .checkout-badge, .book-your-visit-summary .checkout-badge')].map((b) => b.className));
  const upgraded = {
    propertyDisplayName: 'Plaza Premium First ', propertyName: 'Plaza Premium First  (Near Gate 1, East Hall)', shortLocation: 'Near Gate 1, East Hall', disclaimer: 'This lounge is located in the restricted area of the Departures Level near Gate 1.',
  };
  let page = await open({ service: cartService({ patch: upgraded }) });
  let s = await state(page);
  let b = await badges(page);
  check('after an upgrade (East Hall, no side in the location): the Departures badge from the note, at the lounge and in the summary', s.name === 'Plaza Premium First' && s.place === 'Near Gate 1, East Hall, Hong Kong International Airport' && b.length >= 2 && b.every((c) => /checkout-badge-departure/.test(c)) && /Departures Lounge/i.test(s.badge), JSON.stringify([s.name, s.place, b, s.badge]));
  await page.close();
  page = await open({ service: cartService({ patch: { ...upgraded, disclaimer: 'Open to departing and arriving passengers: departures and arrivals.' } }) });
  b = await badges(page);
  check('a note naming both sides (or neither): no badge', !b.length, JSON.stringify(b));
  await page.close();
  page = await open({ service: cartService({ patch: { ...upgraded, disclaimer: '' } }) });
  b = await badges(page);
  s = await state(page);
  check('no note, no side in the location: no badge, the page otherwise as usual', !b.length && s.name === 'Plaza Premium First' && s.checkOut === 'Check Out', JSON.stringify([b, s.name]));
  await page.close();
}

// 5. Check Out without a change: no PUT, the checkout; a failed save: the error, the page stays
{
  let page = await open();
  await page.locator('.book-your-visit-summary .checkout-payment').click();
  await page.waitForURL(/guest-checkout/, { timeout: 15000 }).catch(() => {});
  check('Check Out unchanged: no PUT, the checkout', !page.api.puts.length && /guest-checkout$/.test(page.url()), page.url());
  await page.close();
  page = await open({ service: cartService({ fail: { PUT: true } }) });
  await page.locator('.book-your-visit-time-select').selectOption('1800');
  await page.locator('.book-your-visit-summary .checkout-payment').click();
  await page.waitForTimeout(2000);
  const s = await state(page);
  check('a failed save: "An error occurred. Please try again.", the page stays', s.error === 'An error occurred. Please try again.' && /book-your-visit/.test(s.url), JSON.stringify([s.error, s.url]));
  await page.close();
}

// 6. today at the lounge: the times before now + an hour + 15 minutes (onto the next half hour) off
{
  const page = await open({ service: cartService({ start: `${hkDate(0)} 00:00:00` }) });
  const info = await page.evaluate(() => {
    const options = [...document.querySelectorAll('.book-your-visit-time-select option')];
    return { value: document.querySelector('.book-your-visit-time-select').value, firstOn: options.find((o) => !o.disabled)?.value || '', off: options.filter((o) => o.disabled).length };
  });
  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date()).split(':').map(Number);
  const later = now[0] * 60 + now[1] + 60 + 15;
  const first = later % 30 ? later + (30 - (later % 30)) : later + 30;
  const expected = first >= 1440 ? '' : `${String(Math.floor(first / 60)).padStart(2, '0')}${String(first % 60).padStart(2, '0')}`;
  check('today: the first time on is the half hour after now + 1 h + 15 min (Hong Kong), chosen; the earlier ones off', info.firstOn === expected && info.value === expected && info.off === first / 30, JSON.stringify({ ...info, expected }));
  await page.close();
}

// 7. a failed add: the pop-up says so and stays
{
  const page = await open({ service: cartService({ fail: { PUT: true } }) });
  await page.locator('.add-ons-item-button').first().click();
  await page.waitForSelector('dialog.add-ons-modal[open]');
  await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
  await page.waitForTimeout(1500);
  const err = await page.locator('dialog.add-ons-modal[open] .add-ons-popup-error').textContent().catch(() => '');
  check('a failed add: "Unable to add service. Please try again." in the pop-up', err === 'Unable to add service. Please try again.', err);
  await page.close();
}

// 8. phones (375): the list with Edit, the date pop-up, the promo field once, the bar, no summary card
{
  const page = await open({ width: 375, height: 812 });
  const info = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('.book-your-visit-phone-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()),
    promo: document.querySelectorAll('.checkout-promo-input').length,
    fields: getComputedStyle(document.querySelector('.book-your-visit-fields')).display,
    card: getComputedStyle(document.querySelector('.book-your-visit-summary')).display,
    bar: document.querySelector('.book-your-visit-bar')?.innerText.replace(/\s+/g, ' ').trim(),
    barFixed: getComputedStyle(document.querySelector('.book-your-visit-bar')).position,
    wide: document.documentElement.scrollWidth > 375,
  }));
  check('375: Date and Time with Edit, Guests, Services; one promo field; the fields and the card hidden', info.rows.length === 4 && /Edit$/.test(info.rows[0]) && /Edit$/.test(info.rows[1]) && /Guests:/.test(info.rows[2]) && info.promo === 1 && info.fields === 'none' && info.card === 'none', JSON.stringify(info));
  check('375: the bar fixed at the bottom: Subtotal HKD 787.50, HKD 875.00 struck, Confirm & Proceed; nothing wider than the screen', info.barFixed === 'fixed' && /Subtotal HKD 787\.50 HKD 875\.00 CONFIRM & PROCEED/i.test(info.bar) && !info.wide, info.bar);
  await page.locator('.book-your-visit-edit').first().click();
  await page.waitForSelector('dialog.book-your-visit-modal[open]');
  const day = await page.locator('dialog.book-your-visit-modal[open] td[data-date]:not([aria-disabled="true"])').nth(10).getAttribute('data-date');
  await page.locator(`dialog.book-your-visit-modal[open] td[data-date="${day}"]`).click();
  await page.locator('dialog.book-your-visit-modal[open] .book-your-visit-confirm').click();
  await page.waitForTimeout(600);
  const row = await page.locator('.book-your-visit-phone-row').first().innerText();
  const [y, m, dd] = day.split('-');
  const mon = new Date(`${day}T00:00:00Z`).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  check('375: Date\'s Edit → the calendar, a day, Confirm → the list shows it', row.includes(`${dd}-${mon}-${y}`) && !!m, `${row} vs ${day}`);
  await page.close();
}

// 9. no cart, or a cart of passes: the homepage
{
  let page = await open({ cart: false });
  check('no cart: the homepage', /\/en-uk\/$/.test(new URL(page.url()).pathname), page.url());
  await page.close();
  page = await open({ service: cartService({ cart: 'pass' }) });
  await page.waitForTimeout(1500);
  check('a cart of passes: the homepage', /\/en-uk\/$/.test(new URL(page.url()).pathname), page.url());
  await page.close();
}

// 10. the other languages: their texts
for (const [lang, title, checkout] of [['zh-cn', '日期', '结账'], ['zh-hk', '日期', '結帳'], ['ja-jp', '日付', 'チェックアウト'], ['pt-br', 'Data', 'Finalizar Compra']]) {
  // eslint-disable-next-line no-await-in-loop
  const page = await open({ path: `/${lang}/book-your-visit` });
  // eslint-disable-next-line no-await-in-loop
  const s = await state(page);
  const upgrade = {
    'zh-cn': '升级', 'zh-hk': '升級', 'ja-jp': 'アップグレード', 'pt-br': 'Upgrade',
  }[lang];
  check(`${lang}: the page in its language (${title}, ${checkout}, ${upgrade}), the add-ons and upgrade`, s.labels[0] === title && s.checkOut === checkout && s.addons.length === 2 && s.upgrades[0]?.button === upgrade && s.back.startsWith(`/${lang}/find/lounge?`), JSON.stringify([s.labels[0], s.checkOut, s.addons.length, s.upgrades[0]?.button, s.back]));
  // eslint-disable-next-line no-await-in-loop
  await page.close();
}

// 10b. the block library: the sample visit (no cart there), no leaving, nothing saved; an
// author's own cart neither shown nor changed (the header's mini cart still reads it)
for (const [name, cart] of [['book-your-visit', false], ['add-ons', false], ['add-ons', true]]) {
  // eslint-disable-next-line no-await-in-loop
  const page = await open({ path: `/docs/library/blocks/${name}`, cart });
  // eslint-disable-next-line no-await-in-loop
  const s = await state(page);
  if (name === 'add-ons') {
    // eslint-disable-next-line no-await-in-loop
    await page.locator('.add-ons-item-button').first().click();
    // eslint-disable-next-line no-await-in-loop
    await page.waitForSelector('dialog.add-ons-modal[open]');
    // eslint-disable-next-line no-await-in-loop
    await page.locator('dialog.add-ons-modal[open] .add-ons-popup-add').click();
    // eslint-disable-next-line no-await-in-loop
    await page.waitForTimeout(800);
  }
  // eslint-disable-next-line no-await-in-loop
  const closed = await page.evaluate(() => !document.querySelector('dialog.add-ons-modal[open]'));
  const shown = name === 'book-your-visit'
    ? s.name === 'Plaza Premium Lounge' && /Check Out/.test(s.checkOut) && s.locked.length === 3
    : s.addons.length === 2 && closed;
  // (the add-ons API asked for the sample visit's lounge, on a bookable day: today or later)
  const asked = page.addonRequests[0];
  const real = name === 'book-your-visit' || (asked?.propertyCode === 'PRPRTY816' && asked.startDateTime.slice(0, 10) >= hkDate(0) && s.upgrades.length === 1);
  check(`library ${name}${cart ? ' (with an author\'s cart)' : ''}: the sample visit (the add-ons API asked for its lounge), the page stays, nothing saved${cart ? '' : ' or read'}`, shown && real && /docs\/library/.test(s.url) && !page.api.puts.length && (cart || !page.api.gets), JSON.stringify([s.name, s.addons, asked, s.url, page.api.puts.length, page.api.gets]));
  // eslint-disable-next-line no-await-in-loop
  await page.close();
}

// 11. axe (1440 and 375)
if (process.env.AXE_CORE) {
  for (const width of [1440, 375]) {
    // eslint-disable-next-line no-await-in-loop
    const page = await open({ width, height: 900 });
    // eslint-disable-next-line no-await-in-loop
    await page.addScriptTag({ path: process.env.AXE_CORE });
    // eslint-disable-next-line no-await-in-loop
    const violations = await page.evaluate(async () => {
      // eslint-disable-next-line no-undef
      const r = await axe.run({ include: [['main .book-your-visit'], ['main .add-ons']] }, { runOnly: ['wcag2a', 'wcag2aa'] });
      return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`);
    });
    check(`${width} axe: no violations`, !violations.length, violations.join(' | '));
    // eslint-disable-next-line no-await-in-loop
    await page.close();
  }
}

await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
