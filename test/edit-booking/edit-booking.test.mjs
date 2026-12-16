// Edit Booking (blocks/edit-booking): its additional services from the add-ons API
// (ppg-app/add-ons-list, scripts/add-ons.js fetchAddOns), on the local /en-uk/edit-booking page with
// a login token. GetOrderDetail, GetServices and add-ons-list are routed: the add-ons API with the
// stage's real answers (fixtures/: PRPRTY813 Gate 35, per unit; PRPRTY814 Gate 60, per person;
// 2 adults + 1 child, 2026-12-10), varied per request where a check needs it.
// Usage: node edit-booking.test.mjs [width]   (AXE_CORE=…/axe.min.js adds the axe check)
import { readFileSync } from 'node:fs';
import { PW, UA } from '../booking-widget/harness.mjs';

const { chromium } = await import(PW);
const HOST = process.env.BW_HOST || 'http://localhost:3000';
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const GATE35 = fixture('add-ons-list-prprty813.json');
const GATE60 = fixture('add-ons-list-prprty814.json');
// submitbookingchanges' answer, as the API gave it for the Singapore booking (its html: the
// source's Booking Summary with the change's price lines and its own script; token removed)
const CHANGED = fixture('submit-booking-changes-success.json');
// staging's confirmed summary after a successful Confirm (the page saved then,
// offline-pages/edit-booking at ade7477: Adult(s): 3x Shower, its price lines; token, cart and
// booking ids removed): rows that differ from the test bookings' choices, so they show where the
// summary's rows come from
const CONFIRMED = fixture('submit-booking-changes-confirmed.json');
// the same with the user's 2026-12-16 answer for a Service change (3 Hours): a discount under the
// Service Total ("10% Discount [PPL Pass]: - MYR 70.71") and that answer's amounts
const DISCOUNT = fixture('submit-booking-changes-discount.json');
// the booking API's (ppg-app's) own answer, as the user's branch page got it on 2026-12-16 (data,
// no html: amounts, products; cart and order ids replaced)
const DATA = fixture('submit-booking-changes-data.json');
const widths = process.argv[2] ? [Number(process.argv[2])] : [1440, 375];
const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`); };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const json = (body, status = 200) => ({
  status, contentType: 'application/json', headers: cors, body: JSON.stringify(body),
});
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const THIRD = /googletagmanager|adobedtm|netcore|facebook|stackadapt|yimg|hansel|consentag\.eu|ctnsnet|bing|denomatic|affilired|lkh\.plaza|cookielaw|hcaptcha|zdassets/;

// a JWT as the login API gives one (the browser checks its form and times, not its signature)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const TOKEN = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: 'test', name: 'Test Member', iat: now - 60, exp: now + 3600,
})}.${b64({ sig: 'x' })}`;
// the booking's day: a week ahead in Hong Kong
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(new Date(Date.now() + 7 * 864e5));
const XO = 'PRD3877';
const LUGGAGE = 'PRD3734';

/** GetOrderDetail's answer: a lounge visit (and its booked add-ons) at a Hong Kong lounge. */
function order({
  property, product, catalogue, addOns = [],
}) {
  const base = {
    propertyCode: property,
    iataCode: 'HKG',
    serviceCode: 'SRVC1619',
    startDate: `${DAY} 14:00:00`,
    shortLocation: 'Near Gate 35, Departures',
    locationName: 'Hong Kong International Airport',
    propertyName: 'Plaza Premium Lounge (Near Gate 35, Departures)',
    guestsCount: { adult: '2', child: '1' },
    propertyLeadTime: '1',
  };
  const price = (total) => ({ productTotalPrice: { totalPrice: total }, baseRate: [{ price: total, currency: 'HKD' }] });
  return {
    orderId: 'HKBC-TEST1',
    timeZone: '(GMT+8:00) Asia/Hong_Kong, Hong Kong Standard Time',
    serviceResponseCode: '200',
    orderItems: [
      {
        ...base,
        productCode: product,
        productDisplayName: 'Lounge Use - 3 Hours',
        serviceType: 'LOUNGE',
        catalogueCode: catalogue,
        quantity: 1,
        itemPriceDetails: price(1755),
      },
      ...addOns.map((a) => ({
        ...base,
        productCode: a.code,
        productDisplayName: a.name,
        serviceType: 'ADDON',
        basedOn: a.basedOn || 'Per Unit',
        quantity: a.quantity,
        // per person: its price groups with their counts (the adults and children it's for)
        itemPriceDetails: a.groups
          ? { productTotalPrice: { totalPrice: 250 }, baseRate: a.groups.map((g) => ({ currency: 'HKD', ...g })) }
          : price(108 * a.quantity),
      })),
    ],
  };
}

/**
 * GetServices: the lounge service with its products in no order (as the API): a 5-hour one, the
 * booked 3-hour one, a 3-hour bundle, and one without a duration.
 */
const services = (booked) => ({
  items: [{
    serviceCode: 'SRVC1619',
    serviceType: 'LOUNGE',
    availableProducts: [
      { productCode: 'PRD9998', displayName: 'Lounge Use - 5 Hours', durationInMinutes: 300 },
      { productCode: 'PRD9997', displayName: 'Lounge Use - 3 Hours & Shower - 30 Mins', durationInMinutes: 180 },
      { productCode: 'PRD9996', displayName: 'Lounge Pass' },
      { productCode: booked, displayName: 'Lounge Use - 3 Hours', durationInMinutes: 180 },
    ],
  }],
});

/**
 * The page with its routes. `addons(request, n)` answers the add-ons API's n-th call: a route
 * fulfilment (or a promise of one); by default the visit's fixture.
 */
async function open({
  width, booking, answer, addons, servicesAnswer, submitAnswer,
}) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, userAgent: UA });
  page.setDefaultTimeout(15000);
  page.errors = [];
  page.addonRequests = [];
  page.serviceRequests = [];
  page.submitRequests = [];
  page.detailRequests = [];
  page.warnings = [];
  page.on('console', (m) => { if (m.type() === 'warning') page.warnings.push(m.text()); });
  page.other = [];
  page.on('pageerror', (e) => page.errors.push(`pageerror ${e.message}`));
  await page.route(THIRD, (r) => r.abort());
  await page.route(/GetOrderDetail/, (r) => (r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: cors }) : r.fulfill(json(booking))));
  await page.route(/GetServices/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    page.serviceRequests.push({ url: r.request().url(), body: JSON.parse(r.request().postData()) });
    return r.fulfill(json(servicesAnswer || services(booking.orderItems[0].productCode)));
  });
  await page.route(/ppg-app\/add-ons-list/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const body = JSON.parse(r.request().postData());
    page.addonRequests.push(body);
    const given = addons ? await addons(body, page.addonRequests.length) : null;
    return r.fulfill(given || json(answer));
  });
  // the lounge's detail (its airport code, asked when the booking has none)
  await page.route(/GetPropertyDetail/, (r) => {
    page.detailRequests.push(r.request().url());
    return r.fulfill(json({ propertyDetail: { iataCode: 'hkg', propertyCode: 'PRPRTY813' } }));
  });
  // the booking change (Confirm): `submitAnswer(n)` answers the n-th (a fulfilment, a promise of
  // one, or 'abort'); by default the sample's success, after a short wait
  await page.route(/submitbookingchanges/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    page.submitRequests.push({ body: JSON.parse(r.request().postData()), auth: r.request().headers().authorization || '' });
    const given = submitAnswer ? await submitAnswer(page.submitRequests.length) : null;
    if (given === 'abort') return r.abort();
    await wait(600);
    return r.fulfill(given || json(CHANGED));
  });
  // the old placeholder and sample (nothing should ask for them now)
  await page.route(/GetAddOns|sample-addons\.json/, (r) => {
    page.other.push(r.request().url());
    return r.fulfill(json({ items: [] }));
  });
  await page.addInitScript((t) => localStorage.setItem('token', t), TOKEN);
  await page.goto(`${HOST}/en-uk/edit-booking?bookingid=HKBC-TEST1`, { waitUntil: 'load', timeout: 60000 });
  await page.locator('.cookie-consent button').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForSelector('.edit-booking .edit-booking-body:not([hidden])', { timeout: 30000 });
  await page.waitForTimeout(1200);
  return page;
}

/**
 * The add-ons section: each row's name and its button's text, and the note; what each chosen row
 * shows (`details`), and the summary's Additional Services row.
 */
const section = (page) => page.evaluate(() => {
  const s = document.querySelector('.edit-booking-addons');
  const extra = [...document.querySelectorAll('.edit-booking-summary-row')].find((r) => /Additional/.test(r.textContent));
  return {
    hidden: s.hidden,
    rows: [...s.querySelectorAll('.edit-booking-addon')].map((li) => `${li.querySelector('.edit-booking-addon-name').textContent}|${li.querySelector('.edit-booking-addon-button').textContent}`),
    details: [...s.querySelectorAll('.edit-booking-addon.is-selected .edit-booking-addon-detail')].map((d) => d.innerText.replace(/\n/g, ' / ')),
    summary: extra && !extra.hidden ? [...extra.querySelectorAll('dd span')].map((x) => x.textContent) : [],
    note: s.querySelector('.edit-booking-addons-note')?.textContent.trim() || '',
  };
});
const rowNames = (s) => s.rows.map((r) => r.split('|')[0]);

/** Opens an add-on's popup (by its name). */
async function openAddOn(page, name) {
  await page.locator('.edit-booking-addon', { hasText: name }).locator('.edit-booking-addon-button').click();
  await page.waitForSelector('dialog.modal[open] .edit-booking-addon-people');
}
const popup = (page) => page.evaluate(() => {
  const d = document.querySelector('dialog.modal[open]');
  return {
    title: d.querySelector('h2')?.textContent,
    labels: [...d.querySelectorAll('.edit-booking-quantity-label')].map((l) => l.textContent),
    qty: [...d.querySelectorAll('.edit-booking-qty')].map((q) => Number(q.value || q.textContent)),
    // − and + are hidden at their limits (as the source's)
    minusHidden: [...d.querySelectorAll('.edit-booking-minus')].map((b) => b.hidden),
    plusHidden: [...d.querySelectorAll('.edit-booking-plus')].map((b) => b.hidden),
    total: d.querySelector('.edit-booking-total')?.textContent,
    unit: d.querySelector('.edit-booking-addon-unit')?.textContent || '',
    image: !!d.querySelector('.edit-booking-addon-image[src]'),
    name: d.querySelector('.edit-booking-addon-title')?.textContent || '',
    description: (d.querySelector('.edit-booking-addon-description')?.textContent || '').slice(0, 30),
    save: d.querySelector('.edit-booking-addon-save')?.textContent,
    message: d.querySelector('.edit-booking-quantity-message')?.textContent || '',
    allChecked: !!d.querySelector('.edit-booking-all input')?.checked,
  };
});
// (clicked from the page, also once hidden: the stepper keeps to its limits)
const step = (page, i, which, times = 1) => page.evaluate(([n, w, k]) => {
  const b = document.querySelectorAll('dialog.modal[open] .edit-booking-stepper')[n].querySelector(`.edit-booking-${w}`);
  for (let j = 0; j < k; j += 1) b.click();
}, [i, which, times]);
const plus = (page, i, times = 1) => step(page, i, 'plus', times);
const minus = (page, i, times = 1) => step(page, i, 'minus', times);
const closePopup = (page) => page.evaluate(() => document.querySelector('dialog.modal[open]')?.close());
// the form's time and service (also on phones, where the rows' popups set the same state)
const setTime = (page, time) => page.evaluate((t) => {
  const s = document.querySelector('.edit-booking-time select');
  s.value = t;
  s.dispatchEvent(new Event('change', { bubbles: true }));
}, time);
const setService = (page, code) => page.evaluate((c) => {
  const s = [...document.querySelectorAll('.edit-booking-form select')].find((x) => [...x.options].some((o) => o.value === c));
  s.value = c;
  s.dispatchEvent(new Event('change', { bubbles: true }));
}, code);

const gate35 = () => order({
  property: 'PRPRTY813',
  product: 'PRD3874',
  catalogue: 'PRD3874-Regular-PRPRTY813-LOUNGE-LCTN517-RTPLN3741',
  addOns: [{ code: XO, name: 'Plaza Premium Lounge XO Sauce (100g)', quantity: 1 }],
});
const soldOut = (answer, code) => {
  const a = structuredClone(answer);
  a.addons.forEach((x) => { if (x.productCode === code) x.availability = false; });
  return a;
};

for (const width of widths) {
  /* eslint-disable no-await-in-loop */
  // 1. Gate 35: the booked XO Sauce (1) and Luggage Wrapping on sale
  const page = await open({
    width,
    booking: gate35(),
    answer: GATE35,
    addons: async (body) => {
      // 16:00 nothing on sale; 19:00 slow (an older answer, ignored), 20:00 as usual; the 5-hour
      // product: Luggage Wrapping sold out
      if (body.startDateTime.endsWith('16:00:00')) return json({ ...GATE35, addons: [], addOnsCount: 0 });
      if (body.startDateTime.endsWith('19:00:00')) {
        await wait(2500);
        return json({ ...GATE35, addons: [] });
      }
      if (body.productCode === 'PRD9998') return json(soldOut(GATE35, LUGGAGE));
      return null;
    },
  });
  const first = page.addonRequests[0];
  check(`${width} the request: the booking's product, lounge, location (from its catalogue code), currency, service, airport, start and guests`, JSON.stringify(first) === JSON.stringify({
    productCode: 'PRD3874', locationCode: 'LCTN517', propertyCode: 'PRPRTY813', currencyCode: 'HKD', serviceCode: 'SRVC1619', iataCode: 'HKG', startDateTime: `${DAY} 14:00:00`, guests: { adult: 2, child: 1 },
  }), JSON.stringify(first));
  check(`${width} no call to the old GetAddOns placeholder or the sample file`, !page.other.length, page.other.join(' '));
  const serviceList = await page.evaluate(() => [...document.querySelectorAll('.edit-booking-form select')].map((x) => [...x.options].map((o) => o.textContent)).find((o) => o.some((t) => /Lounge/.test(t))));
  check(`${width} Service: sorted by durationInMinutes (a product before its bundle of the same length), one without it last`, JSON.stringify(serviceList) === JSON.stringify(['Lounge Use - 3 Hours', 'Lounge Use - 3 Hours & Shower - 30 Mins', 'Lounge Use - 5 Hours', 'Lounge Pass']), JSON.stringify(serviceList));
  // the date: Book Your Visit's picker (the source's calendar), on desktop under the date, on
  // phones in the row's popup; a day chosen sets the summary and asks for that day's add-ons
  const dayAfter = new Date(Date.parse(`${DAY}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const addOnsBefore = page.addonRequests.length;
  if (width >= 992) {
    await page.locator('.edit-booking-form .edit-booking-date-text').click();
    await page.waitForSelector('.edit-booking-date.is-open .edit-booking-calendar');
  } else {
    await page.locator('.edit-booking-rows .edit-booking-edit').first().click();
    await page.waitForSelector('dialog.modal[open] .edit-booking-date .edit-booking-calendar');
  }
  const calendar = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.edit-booking-calendar')].find((x) => x.getClientRects().length);
    return c && { title: c.querySelector('.edit-booking-calendar-title').textContent, days: c.querySelectorAll('td[data-date]').length, bg: getComputedStyle(c).backgroundColor };
  });
  check(`${width} the date picker: the source's calendar (a month, its days)`, calendar && /\d{4}/.test(calendar.title) && calendar.days >= 28, JSON.stringify(calendar));
  await page.locator(`.edit-booking-calendar:visible td[data-date="${dayAfter}"]`).click();
  if (width < 992) await page.locator('dialog.modal[open] .edit-booking-confirm').click();
  await page.waitForTimeout(800);
  const chosenDay = await page.evaluate(() => document.querySelector('.edit-booking-summary').textContent.match(/\d\d-[A-Z][a-z]{2}-\d{4}/)?.[0]);
  const [dy, dm, dd] = dayAfter.split('-');
  const expectDay = `${dd}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(dm) - 1]}-${dy}`;
  check(`${width} a day chosen: the summary shows it, the add-ons asked for it`, chosenDay === expectDay && page.addonRequests.length > addOnsBefore && page.addonRequests.at(-1).startDateTime.startsWith(dayAfter), JSON.stringify([chosenDay, expectDay, page.addonRequests.at(-1)?.startDateTime]));
  // (back to the booked day for the checks below)
  await page.evaluate((d) => {
    const input = document.querySelector('.edit-booking-form .edit-booking-date input[type="hidden"]');
    input.value = d;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, DAY);
  await page.waitForTimeout(800);
  const svc = page.serviceRequests[0];
  check(`${width} GetServices (ppg-app): the start, lounge, airport, location (from the catalogue code) and currency`, /ppg-app\/GetServices/.test(svc?.url) && JSON.stringify(svc.body) === JSON.stringify({
    startDateTime: `${DAY} 14:00:00`, propertyCode: 'PRPRTY813', iataCode: 'HKG', locationCode: 'LCTN517', currencyCode: 'HKD',
  }), JSON.stringify(svc));
  let s = await section(page);
  check(`${width} the list: the booked XO Sauce (Edit) and Luggage Wrapping on sale (Add)`, !s.hidden && s.rows.some((r) => /XO Sauce.*\|Edit$/.test(r)) && s.rows.some((r) => /Luggage Wrapping.*\|Add$/.test(r)) && s.rows.length === 2, JSON.stringify(s));

  // per unit, not booked: Luggage Wrapping, the booked lounge's plan (HKD 80.75); it opens at 1,
  // up to its stock (30, as the source's; the product's own limit 10 isn't used)
  await openAddOn(page, 'Luggage Wrapping');
  let p = await popup(page);
  check(`${width} Luggage Wrapping's popup: its name and description over the image, Quantity, its unit label; Add`, p.labels.join() === 'Quantity' && p.unit === 'Pieces' && p.image && p.description.length > 0 && /Luggage/.test(p.name) && p.save === 'Add', JSON.stringify(p));
  check(`${width} Luggage Wrapping opens at 1 (HKD 80.75), − shown (back to 0 allowed: not booked)`, p.qty[0] === 1 && p.total === 'HKD 80.75' && !p.minusHidden[0], JSON.stringify(p));
  await plus(page, 0, 40);
  p = await popup(page);
  check(`${width} Luggage Wrapping: + stops at the stock 30, + hidden, the limit said; total 30 × HKD 80.75 (no grouping)`, p.qty[0] === 30 && p.plusHidden[0] && p.total === 'HKD 2422.50' && /Maximum available quantity is 30/.test(p.message), JSON.stringify(p));
  await closePopup(page);
  // the booked XO Sauce (1): at least what's booked, up to its stock 15
  await openAddOn(page, 'XO Sauce');
  p = await popup(page);
  check(`${width} XO Sauce (booked 1): opens at 1, HKD 108.00, − hidden (not below what's booked), Edit`, p.qty[0] === 1 && p.total === 'HKD 108.00' && p.minusHidden[0] && p.save === 'Edit', JSON.stringify(p));
  await minus(page, 0, 2);
  await plus(page, 0, 20);
  p = await popup(page);
  check(`${width} XO Sauce: − does nothing at 1; + stops at the stock 15`, p.qty[0] === 15 && p.plusHidden[0], JSON.stringify(p));
  await closePopup(page);
  // add 2 Luggage Wrapping: Submit & Review lists it
  await openAddOn(page, 'Luggage Wrapping');
  await plus(page, 0, 1);
  await page.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await page.waitForTimeout(300);
  s = await section(page);
  await page.locator('.edit-booking-submit').click();
  await page.waitForSelector('dialog.modal[open] .edit-booking-changes');
  const changes = await page.evaluate(() => [...document.querySelectorAll('dialog.modal[open] .edit-booking-changes li')].map((li) => li.textContent));
  check(`${width} added 2 Luggage Wrapping: its row says Edit; Submit & Review lists "0 → 2"`, s.rows.some((r) => /Luggage Wrapping.*\|Edit$/.test(r)) && changes.some((c) => /Luggage Wrapping.*0 → 2/.test(c)), JSON.stringify([s.rows, changes]));
  check(`${width} the rows show what's chosen ("1x XO…", "2x Luggage…"); the summary's Additional Services lists both`, s.details.some((d) => /^1x .*XO Sauce/.test(d)) && s.details.some((d) => /^2x .*Luggage Wrapping/.test(d)) && s.summary.length === 2, JSON.stringify(s));
  await closePopup(page);

  // a time change asks again with the new start
  let n = page.addonRequests.length;
  await setTime(page, '1500');
  await page.waitForTimeout(800);
  check(`${width} time 15:00: asked again with the new start`, page.addonRequests.length === n + 1 && page.addonRequests.at(-1).startDateTime === `${DAY} 15:00:00`, JSON.stringify(page.addonRequests.at(-1)));
  // the Service changed: asked again for its product; Luggage Wrapping sold out there leaves
  // (with its quantity), the booked XO Sauce stays
  n = page.addonRequests.length;
  await setService(page, 'PRD9998');
  await page.waitForTimeout(800);
  s = await section(page);
  check(`${width} Service changed: asked again for its product (PRD9998)`, page.addonRequests.length === n + 1 && page.addonRequests.at(-1).productCode === 'PRD9998', JSON.stringify(page.addonRequests.at(-1)));
  check(`${width} sold out there and not booked: Luggage Wrapping left out; the booked XO Sauce stays`, JSON.stringify(rowNames(s)) === JSON.stringify(['Plaza Premium Lounge XO Sauce (100g)']), JSON.stringify(s));
  const sum = await page.evaluate(() => document.querySelector('.edit-booking-summary').textContent);
  check(`${width} the summary no longer lists Luggage Wrapping`, !/Luggage/.test(sum), sum.slice(0, 200));
  // back to the booked product: Luggage Wrapping on sale again (Add: its quantity went with it)
  await setService(page, 'PRD3874');
  await page.waitForTimeout(800);
  s = await section(page);
  check(`${width} back to the booked product: Luggage Wrapping on sale again, at Add`, s.rows.some((r) => /Luggage Wrapping.*\|Add$/.test(r)), JSON.stringify(s));
  // 16:00, none on sale for a booking with add-ons: the note, the booked one kept
  await setTime(page, '1600');
  await page.waitForTimeout(800);
  s = await section(page);
  check(`${width} none on sale (16:00): the addonsUnavailable note, the booked XO Sauce kept`, /unable to process your modification/i.test(s.note) && JSON.stringify(rowNames(s)) === JSON.stringify(['Plaza Premium Lounge XO Sauce (100g)']), JSON.stringify(s));
  // an older answer after a newer request: ignored (19:00 slow with none, then 20:00)
  await setTime(page, '1900');
  await page.waitForTimeout(150);
  await setTime(page, '2000');
  await page.waitForTimeout(3200);
  s = await section(page);
  check(`${width} 19:00's slow answer (none) after 20:00's: ignored, 20:00's list stays`, !s.note && s.rows.some((r) => /Luggage Wrapping/.test(r)), JSON.stringify(s));
  check(`${width} no page errors`, !page.errors.length, page.errors.join(' | '));

  // axe on the add-ons section and an add-on's popup (this change's part of the page; the steps
  // band's contrast and the phone rows' list are older findings, outside it)
  if (process.env.AXE_CORE) {
    await page.addScriptTag({ path: process.env.AXE_CORE });
    const run = () => page.evaluate(async () => {
      // eslint-disable-next-line no-undef
      const r = await axe.run({ include: [['.edit-booking-addons'], ['dialog.modal[open]']] }, { runOnly: ['wcag2a', 'wcag2aa'] });
      return r.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join('; ')}`);
    });
    let violations = await run();
    await openAddOn(page, 'Luggage Wrapping');
    violations = violations.concat(await run());
    await closePopup(page);
    check(`${width} axe: no violations (the add-ons section, an add-on's popup)`, !violations.length, violations.join(' | '));
  }
  await page.close();

  // 2. the add-ons API down (a failure, asked twice): the booked add-on only
  const down = await open({
    width, booking: gate35(), answer: GATE35, addons: async () => json({ code: 500, error: 'There was an error processing your request.' }, 400),
  });
  s = await section(down);
  check(`${width} the add-ons API failing: the booked XO Sauce only`, JSON.stringify(rowNames(s)) === JSON.stringify(['Plaza Premium Lounge XO Sauce (100g)']) && !s.note, JSON.stringify(s));
  await down.close();

  // 2b. a booking without its airport code: GetServices asked with the location only (the API
  // takes either); a refusal (200 with an errorCode) keeps the booked service and is logged
  const noIata = gate35();
  noIata.orderItems.forEach((i) => { delete i.iataCode; });
  const refused = await open({
    width,
    booking: noIata,
    answer: GATE35,
    servicesAnswer: { errorCode: 'DCPE094', message: 'Either LocationCode or IATACode is mandatory' },
  });
  const asked = refused.serviceRequests[0]?.body || {};
  const serviceOptions = await refused.evaluate(() => [...document.querySelector('.edit-booking-form select:not(.edit-booking-time select)')?.options || []].map((o) => o.textContent));
  check(`${width} no airport code: GetServices asked with the location (LCTN517), no iataCode`, asked.locationCode === 'LCTN517' && !('iataCode' in asked), JSON.stringify(asked));
  check(`${width} GetServices refusing (200 DCPE094): the booked service kept, a console warning, no page error`, serviceOptions.join() === 'Lounge Use - 3 Hours' && refused.warnings.some((w) => /DCPE094/.test(w)) && !refused.errors.length, JSON.stringify([serviceOptions, refused.warnings]));
  await refused.close();

  // 3. Gate 60: per person (2 adults, 1 child), nothing booked
  const pp = await open({
    width,
    booking: order({ property: 'PRPRTY814', product: 'PRD3769', catalogue: 'PRD3769-Regular-PRPRTY814-LOUNGE-LCTN517-RTPLN3771' }),
    answer: GATE60,
  });
  s = await section(pp);
  check(`${width} Gate 60: Shower and Sakura (per person) on sale, at Add`, s.rows.length === 2 && s.rows.every((r) => r.endsWith('|Add')) && s.rows.some((r) => /Shower/.test(r)), JSON.stringify(s));
  await openAddOn(pp, 'Shower');
  p = await popup(pp);
  check(`${width} Shower's popup (not booked): Adults and Children, it opens at 1 adult (HKD 250.00), Add`, p.labels.join() === 'Adults,Children' && p.qty.join() === '1,0' && p.total === 'HKD 250.00' && p.save === 'Add', JSON.stringify(p));
  await pp.locator('dialog.modal[open] .edit-booking-all input').check();
  await pp.waitForTimeout(200);
  p = await popup(pp);
  check(`${width} All guests: 2 adults × HKD 250 + 1 child × HKD 250 = HKD 750.00 (the API's 500 for 2 adults, 250 for 1 child, split)`, p.qty.join() === '2,1' && p.total === 'HKD 750.00', JSON.stringify(p));
  // at most 2 children an adult: no adults, no children
  await minus(pp, 0, 2);
  p = await popup(pp);
  check(`${width} adults down to 0: children down to 0 too (at most 2 an adult), All guests unticked`, p.qty.join() === '0,0' && p.plusHidden[1] && !p.allChecked, JSON.stringify(p));
  await closePopup(pp);
  await openAddOn(pp, 'Sakura');
  await pp.locator('dialog.modal[open] .edit-booking-all input').check();
  await pp.waitForTimeout(200);
  p = await popup(pp);
  check(`${width} Sakura, All guests: 2 adults × HKD 108 + the child free = HKD 216.00`, p.qty.join() === '2,1' && p.total === 'HKD 216.00', JSON.stringify(p));
  const request = pp.addonRequests[0];
  check(`${width} Gate 60's request: its product and lounge, the guests`, request.productCode === 'PRD3769' && request.propertyCode === 'PRPRTY814' && request.guests.adult === 2 && request.guests.child === 1, JSON.stringify(request));
  check(`${width} no page errors (per person)`, !pp.errors.length, pp.errors.join(' | '));
  await pp.close();

  // 4. Gate 60 with the Shower booked for 1 adult (its price group's count): not below that
  const ppBooked = await open({
    width,
    booking: order({
      property: 'PRPRTY814',
      product: 'PRD3769',
      catalogue: 'PRD3769-Regular-PRPRTY814-LOUNGE-LCTN517-RTPLN3771',
      addOns: [{
        code: 'PRD3356', name: 'Shower', quantity: 1, basedOn: 'Per Person', groups: [{ groups: 'adult', count: 1, price: 250 }],
      }],
    }),
    answer: GATE60,
  });
  s = await section(ppBooked);
  check(`${width} booked Shower: its row shows "Adult(s):1x …" (Edit), the summary "Adult(s): 1x …"`, s.details.some((d) => /^Adult\(s\):1x /.test(d)) && s.summary.some((x) => /^Adult\(s\): 1x /.test(x)) && s.rows.some((r) => /\|Edit$/.test(r)), JSON.stringify(s));
  await openAddOn(ppBooked, s.rows.find((r) => /\|Edit$/.test(r)).split('|')[0]);
  p = await popup(ppBooked);
  check(`${width} booked Shower's popup: 1 adult, − hidden (not below what's booked), Edit`, p.qty.join() === '1,0' && p.minusHidden[0] && p.save === 'Edit', JSON.stringify(p));
  await plus(ppBooked, 1, 1);
  await ppBooked.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await ppBooked.waitForTimeout(300);
  s = await section(ppBooked);
  check(`${width} plus a child, saved: the row shows both groups, the summary too`, s.details.some((d) => /Adult\(s\):1x .* \/ Child\(ren\):1x /.test(d)) && s.summary.length === 2, JSON.stringify(s));
  check(`${width} no page errors (per person, booked)`, !ppBooked.errors.length, ppBooked.errors.join(' | '));
  await ppBooked.close();

  // 5. Confirm (submitbookingchanges), Gate 35: XO Sauce up to 2, Luggage Wrapping added then
  // taken back to 0 (left out), Confirm pressed twice
  const answers = [];
  const ok = await open({
    width, booking: gate35(), answer: GATE35, submitAnswer: (n) => answers[n - 1] || null,
  });
  const changeAndReview = async () => {
    await ok.locator('.edit-booking-submit').click();
    await ok.waitForSelector('dialog.modal[open] .edit-booking-send');
  };
  const pressConfirm = (times = 1) => ok.evaluate((k) => {
    const b = document.querySelector('dialog.modal[open] .edit-booking-send');
    for (let i = 0; i < k; i += 1) b.click();
  }, times);
  await openAddOn(ok, 'Luggage Wrapping');
  await minus(ok, 0, 1);
  await ok.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await openAddOn(ok, 'XO Sauce');
  await plus(ok, 0, 1);
  await ok.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await ok.waitForTimeout(300);
  await changeAndReview();
  const sendOn = await ok.evaluate(() => !document.querySelector('dialog.modal[open] .edit-booking-send').disabled);
  await pressConfirm(2);
  await ok.waitForTimeout(150);
  const busy = await ok.evaluate(() => ({
    loader: !!document.getElementById('spinner-overlay'),
    disabled: document.querySelector('.edit-booking-send').disabled,
  }));
  await ok.waitForTimeout(1500);
  const sentBody = ok.submitRequests[0]?.body || {};
  const [y, mo, d] = DAY.split('-');
  const dayApi = `${d}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(mo) - 1]}-${y}`;
  check(`${width} Confirm: on once something changed; pressed twice, one request; the loader and the button off while sending`, sendOn && ok.submitRequests.length === 1 && busy.loader && busy.disabled, JSON.stringify([sendOn, ok.submitRequests.length, busy]));
  check(`${width} the request: Bearer login, the booking, its day ("${dayApi}") and time, lounge, airport, guests, service and product`, /^Bearer \S+/.test(ok.submitRequests[0]?.auth) && JSON.stringify({ ...sentBody, AdditionalServices: undefined }) === JSON.stringify({
    OrderId: 'HKBC-TEST1', StartDate: dayApi, StartTime: '1400', JourneyDetails: null, CurrentLoungePropertyCode: 'PRPRTY813', IataCode: 'HKG', CurrentLoungeDate: dayApi, CurrentLoungeTime: '1400', CurrentLoungeAdultCount: 2, CurrentLoungeChildCount: 1, ServiceType: 'LOUNGE', ServiceCode: 'SRVC1619', ProductCode: 'PRD3874', ProductCodeCatalogueCode: '', PromoCode: '', AdditionalServices: undefined,
  }), JSON.stringify(sentBody));
  const xo = sentBody.AdditionalServices || [];
  check(`${width} the add-ons sent: XO Sauce per unit (2, its plan, service, no guests); Luggage Wrapping at 0 left out`, xo.length === 1 && xo[0].BasedOn === 'Per Unit' && xo[0].ServiceType === 'Per Unit' && xo[0].ServiceCode === 'SRVC1638' && /^PRD3877-/.test(xo[0].ProductCodeCatalogueCode) && xo[0].Quantity === 2 && xo[0].GuestsCount === null, JSON.stringify(xo));
  let after = await ok.evaluate(() => ({
    dialog: !!document.querySelector('dialog.modal[open]'),
    prices: [...document.querySelectorAll('.edit-booking-prices > div')].map((x) => [...x.children].map((c) => c.textContent).join('|')),
    checkout: document.querySelector('.edit-booking-checkout')?.textContent,
    submit: !document.querySelector('.edit-booking-submit').hidden,
    script: window.__stagingScriptRan === true || !!document.querySelector('.edit-booking script, .edit-booking-prices style'),
    staging: !!document.querySelector('#bookingsummarysection, .summary-subprice, [name="__RequestVerificationToken"]'),
    said: document.querySelector('.edit-booking-summary [aria-live]')?.textContent,
  }));
  check(`${width} accepted: the popup closed; the summary's price lines from the answer; Check Out; Submit & Review hidden`, !after.dialog && JSON.stringify(after.prices) === JSON.stringify(['Service Total:|MYR 771.05', 'Subtotal|MYR 1,413.59', 'Modification Fee|MYR 78.50', 'Paid|- MYR 1,092.32', 'Amount Payable|MYR 399.77']) && after.checkout === 'Check Out' && !after.submit, JSON.stringify(after));
  check(`${width} nothing of the answer's html on the page (no script run, no markup, no token); its message for screen readers`, !after.script && !after.staging && after.said === 'Booking updated successfully.', JSON.stringify(after));
  // a change after it: the price lines go, Submit & Review again; refused (success false): its
  // message over Submit & Review, the choices kept
  await setTime(ok, '1500');
  await ok.waitForTimeout(500);
  after = await ok.evaluate(() => ({ prices: document.querySelector('.edit-booking-prices').hidden, submit: !document.querySelector('.edit-booking-submit').hidden }));
  check(`${width} a change after it: the price lines and Check Out go, Submit & Review again`, after.prices && after.submit, JSON.stringify(after));
  answers[1] = json({ success: false, message: 'Modification is not allowed within 6 hours of the visit.' });
  await changeAndReview();
  await pressConfirm();
  await ok.waitForTimeout(1500);
  after = await ok.evaluate(() => ({
    result: document.querySelector('.edit-booking-result:not([hidden])')?.textContent,
    time: document.querySelector('.edit-booking-time select').value,
    submit: !document.querySelector('.edit-booking-submit').hidden,
    prices: document.querySelector('.edit-booking-prices').hidden,
  }));
  check(`${width} refused (success false): its message over Submit & Review; the choices kept`, after.result === 'Modification is not allowed within 6 hours of the visit.' && after.time === '1500' && after.submit && after.prices, JSON.stringify(after));
  // the API's own error text (`error`, no `message`: the booking system's refusal, as stage gave
  // it), and no answer: the site's error text
  answers[2] = json({
    details: { downstreamCode: 'BKNG001' }, error: 'OneTECO returned an invalid fetch_order_summary response', errorCode: 'INVALID_UPSTREAM_RESPONSE', step: 'fetch_order_summary', success: false,
  }, 502);
  await changeAndReview();
  await pressConfirm();
  await ok.waitForTimeout(1500);
  const http = await ok.evaluate(() => document.querySelector('.edit-booking-result:not([hidden])')?.textContent);
  answers[3] = 'abort';
  await changeAndReview();
  await pressConfirm();
  await ok.waitForTimeout(1500);
  const offline = await ok.evaluate(() => document.querySelector('.edit-booking-result:not([hidden])')?.textContent);
  check(`${width} the API's error text (502, \`error\` only) shown; no answer: the site's error text; the button back on`, http === 'OneTECO returned an invalid fetch_order_summary response' && /went wrong|try again/i.test(offline) && ok.submitRequests.length === 4, JSON.stringify([http, offline, ok.submitRequests.length]));
  check(`${width} no page errors (Confirm)`, !ok.errors.length, ok.errors.join(' | '));
  if (process.env.AXE_CORE) {
    await ok.addScriptTag({ path: process.env.AXE_CORE });
    answers[4] = null;
    await changeAndReview();
    // eslint-disable-next-line no-undef
    let v = await ok.evaluate(async () => (await axe.run({ include: [['dialog.modal[open]']] }, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => x.id));
    await pressConfirm();
    await ok.waitForTimeout(1500);
    // eslint-disable-next-line no-undef
    v = v.concat(await ok.evaluate(async () => (await axe.run({ include: [['.edit-booking-summary'], ['.edit-booking-result']] }, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => x.id)));
    check(`${width} axe: no violations (the confirmation, the price lines)`, !v.length, v.join(' | '));
  }
  await ok.close();

  // 5d. the confirmed booking's summary: before Confirm and while it's on its way, no price lines
  // and no Check Out; accepted, the summary's rows, lounge name and location are the answer's (the
  // confirmed booking's, here unlike the choices), then its price lines and Check Out (inactive:
  // nothing sent, holding the confirmed change); the same choice again keeps it; a change after it
  // brings back the choices' rows; refused: no Check Out; accepted without a summary to read: the
  // choices' rows, no price lines, Check Out
  const answers5d = [];
  const cf = await open({
    width, booking: gate35(), answer: GATE35,
    submitAnswer: async (n) => { await wait(800); return answers5d[n - 1] === undefined ? json(CONFIRMED) : answers5d[n - 1]; },
  });
  const summaryState = () => cf.evaluate(() => {
    const s = document.querySelector('.edit-booking-summary');
    return {
      name: s.querySelector('.edit-booking-summary-name:not([hidden])')?.textContent || '',
      location: s.querySelector('.edit-booking-summary-location')?.textContent || '',
      rows: [...s.querySelectorAll('.edit-booking-summary-row')].filter((r) => !r.hidden).map((r) => `${r.querySelector('dt').textContent} ${r.querySelector('dd').textContent}`),
      prices: [...s.querySelectorAll('.edit-booking-prices:not([hidden]) > div')].map((x) => [...x.children].map((c) => c.textContent).join('|')),
      checkout: s.querySelector('.edit-booking-prices:not([hidden]) .edit-booking-checkout') ? {
        text: s.querySelector('.edit-booking-checkout').textContent,
        disabled: s.querySelector('.edit-booking-checkout').disabled,
        aria: s.querySelector('.edit-booking-checkout').getAttribute('aria-disabled'),
      } : null,
      submit: !document.querySelector('.edit-booking-submit').hidden,
      confirmed: document.querySelector('.edit-booking').editBookingConfirmed?.() || null,
    };
  });
  await openAddOn(cf, 'XO Sauce');
  await plus(cf, 0, 1);
  await cf.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await cf.waitForTimeout(300);
  const before5d = await summaryState();
  check(`${width} before Confirm: no price lines, no Check Out, no lounge name; Submit & Review`, !before5d.prices.length && !before5d.checkout && !before5d.name && before5d.submit && !before5d.confirmed, JSON.stringify(before5d));
  await cf.locator('.edit-booking-submit').click();
  await cf.waitForSelector('dialog.modal[open] .edit-booking-send');
  await cf.locator('dialog.modal[open] .edit-booking-send').click();
  await cf.waitForTimeout(300);
  const sending5d = await summaryState();
  check(`${width} while Confirm is on its way: still no price lines or Check Out, the rows the choices'`, !sending5d.prices.length && !sending5d.checkout && JSON.stringify(sending5d.rows) === JSON.stringify(before5d.rows), JSON.stringify(sending5d));
  await cf.waitForTimeout(1800);
  const done5d = await summaryState();
  check(`${width} accepted: the rows are the confirmed booking's (the answer's: 24-Dec-2026, 1900 hrs, 4 Adult(s), Lounge Use - 2 Hours, Adult(s): 3x Shower - 30 Mins), its lounge name and location`, JSON.stringify(done5d.rows) === JSON.stringify(['Date: 24-Dec-2026', 'Time: 1900hrs', 'Guests: 4 Adult(s)', 'Services: Lounge Use - 2 Hours', 'Additional Services: Adult(s): 3x Shower - 30 Mins']) && done5d.name === 'Plaza Premium Lounge' && done5d.location === 'International Departures, Terminal 1, Singapore Changi Airport', JSON.stringify(done5d));
  check(`${width} accepted: the answer's price lines, then Check Out (inactive), Submit & Review hidden`, JSON.stringify(done5d.prices) === JSON.stringify(['Service Total:|MYR 771.05', 'Subtotal|MYR 1,734.86', 'Modification Fee|MYR 117.75', 'Paid|- MYR 1,413.59', 'Amount Payable|MYR 439.02']) && done5d.checkout?.text === 'Check Out' && done5d.checkout.disabled && done5d.checkout.aria === 'true' && !done5d.submit, JSON.stringify([done5d.prices, done5d.checkout, done5d.submit]));
  check(`${width} Check Out holds the confirmed change (the request sent and accepted), not the booking as it was`, JSON.stringify(done5d.confirmed) === JSON.stringify(cf.submitRequests[0]?.body) && done5d.confirmed?.AdditionalServices?.some((a) => /^PRD3877-/.test(a.ProductCodeCatalogueCode) && a.Quantity === 2), JSON.stringify(done5d.confirmed?.AdditionalServices));
  const sentBefore = cf.submitRequests.length;
  const urlBefore = cf.url();
  await cf.locator('.edit-booking-checkout').click({ force: true });
  await cf.waitForTimeout(500);
  check(`${width} Check Out clicked: nothing sent, still on the page`, cf.submitRequests.length === sentBefore && cf.url() === urlBefore, JSON.stringify([cf.submitRequests.length, cf.url()]));
  const confirmedHtml = await cf.evaluate(() => window.__stagingScriptRan === true || !!document.querySelector('#bookingsummarysection, .summary-attribute, .summary-subprice, [name="__RequestVerificationToken"], .edit-booking script'));
  check(`${width} nothing of the confirmed answer's html on the page (no script run, no markup, no token)`, !confirmedHtml);
  // the same time chosen again: still the confirmed change
  await setTime(cf, '1400');
  await cf.waitForTimeout(400);
  const same5d = await summaryState();
  check(`${width} the same choice again: still confirmed (its rows, price lines, Check Out)`, JSON.stringify(same5d.rows) === JSON.stringify(done5d.rows) && same5d.checkout && !same5d.submit, JSON.stringify(same5d));
  // a change after it: back to the choices' rows, no lounge name, no price lines or Check Out
  await setTime(cf, '1500');
  await cf.waitForTimeout(400);
  const reset5d = await summaryState();
  const timeRow = (rows) => rows.find((r) => r.startsWith('Time:'));
  check(`${width} a change after it: the rows the choices' again (the new time), the booking's location, no lounge name, price lines or Check Out; Submit & Review`, timeRow(reset5d.rows) === 'Time: 1500hrs' && JSON.stringify(reset5d.rows.filter((r) => !r.startsWith('Time:'))) === JSON.stringify(before5d.rows.filter((r) => !r.startsWith('Time:'))) && reset5d.location === before5d.location && !reset5d.name && !reset5d.prices.length && !reset5d.checkout && reset5d.submit && !reset5d.confirmed, JSON.stringify(reset5d));
  // refused: no Check Out, the rows the choices'
  answers5d[1] = json({ success: false, message: 'Modification is not allowed within 6 hours of the visit.' });
  await cf.locator('.edit-booking-submit').click();
  await cf.waitForSelector('dialog.modal[open] .edit-booking-send');
  await cf.locator('dialog.modal[open] .edit-booking-send').click();
  await cf.waitForTimeout(1800);
  const refused5d = await summaryState();
  check(`${width} refused: no price lines or Check Out, the choices' rows, Submit & Review`, !refused5d.prices.length && !refused5d.checkout && timeRow(refused5d.rows) === 'Time: 1500hrs' && refused5d.submit && !refused5d.confirmed, JSON.stringify(refused5d));
  // accepted without a summary to read (html empty): the choices' rows, no price lines, Check Out
  answers5d[2] = json({ success: true, message: 'Booking updated successfully.', html: '' });
  await cf.locator('.edit-booking-submit').click();
  await cf.waitForSelector('dialog.modal[open] .edit-booking-send');
  await cf.locator('dialog.modal[open] .edit-booking-send').click();
  await cf.waitForTimeout(1800);
  const bare5d = await summaryState();
  check(`${width} accepted with no summary in the answer: the choices' rows, no price lines, Check Out (the site's label), Submit & Review hidden, a warning`, JSON.stringify(bare5d.rows) === JSON.stringify(reset5d.rows) && !bare5d.prices.length && bare5d.checkout?.text === 'Check Out' && !bare5d.submit && JSON.stringify(bare5d.confirmed) === JSON.stringify(cf.submitRequests[2]?.body) && cf.warnings.some((w) => /no summary to show/.test(w)), JSON.stringify([bare5d, cf.warnings.slice(-2)]));
  check(`${width} no page errors (confirmed summary)`, !cf.errors.length, cf.errors.join(' | '));
  if (process.env.AXE_CORE) {
    answers5d[3] = json(CONFIRMED);
    await setTime(cf, '1430');
    await cf.waitForTimeout(400);
    await cf.locator('.edit-booking-submit').click();
    await cf.waitForSelector('dialog.modal[open] .edit-booking-send');
    await cf.locator('dialog.modal[open] .edit-booking-send').click();
    await cf.waitForTimeout(1800);
    await cf.addScriptTag({ path: process.env.AXE_CORE });
    // eslint-disable-next-line no-undef
    const v = await cf.evaluate(async () => (await axe.run({ include: [['.edit-booking-summary']] }, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join('; ')}`));
    check(`${width} axe: no violations (the confirmed summary)`, !v.length, v.join(' | '));
  }
  await cf.close();

  // 5e. an answer that comes after Confirm: the add-ons read again for a new time, slower than the
  // Confirm, with another price plan for the chosen XO Sauce. The visitor's choices haven't
  // changed, so the confirmed summary stays (it went before: the request's price plan differed)
  const latePlan = JSON.parse(JSON.stringify(GATE35).replaceAll('RTPLN3858', 'RTPLN9999'));
  let slowNext = false;
  const late = await open({
    width, booking: gate35(), answer: GATE35,
    addons: async () => {
      if (!slowNext) return null;
      slowNext = false;
      await wait(3000);
      return json(latePlan);
    },
    submitAnswer: async () => json(DISCOUNT),
  });
  await openAddOn(late, 'XO Sauce');
  await plus(late, 0, 1);
  await late.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await late.waitForTimeout(300);
  slowNext = true;
  await setTime(late, '1500');
  await late.waitForTimeout(200);
  await late.locator('.edit-booking-submit').click();
  await late.waitForSelector('dialog.modal[open] .edit-booking-send');
  await late.locator('dialog.modal[open] .edit-booking-send').click();
  await late.waitForTimeout(1500);
  const lateState = () => late.evaluate(() => ({
    prices: document.querySelectorAll('.edit-booking-prices:not([hidden]) > .edit-booking-price').length,
    checkout: !!document.querySelector('.edit-booking-prices:not([hidden]) .edit-booking-checkout'),
    submit: !document.querySelector('.edit-booking-submit').hidden,
  }));
  const lateBefore = await lateState();
  await late.waitForTimeout(3500);
  const lateAfter = await lateState();
  const lateCodes = late.addonRequests.length;
  check(`${width} an add-ons answer after Confirm (another price plan, the same choices): the confirmed summary stays (price lines, Check Out)`, lateBefore.prices === 4 && lateBefore.checkout && lateAfter.prices === 4 && lateAfter.checkout && !lateAfter.submit && lateCodes >= 2, JSON.stringify([lateBefore, lateAfter, lateCodes]));
  const discount = await late.evaluate(() => [...document.querySelectorAll('.edit-booking-prices > div')].map((d) => ({
    cls: d.className, text: [...d.children].map((c) => c.textContent).join('|'), color: d.querySelector('.edit-booking-price-amount') && getComputedStyle(d.querySelector('.edit-booking-price-amount')).color,
  })));
  check(`${width} the answer's discount under the Service Total (its amount maroon), then the price lines`, JSON.stringify(discount.map((d) => d.text)) === JSON.stringify(['Service Total:|MYR 707.05', '10% Discount [PPL Pass]:|- MYR 70.71', 'Subtotal|MYR 1,600.15', 'Modification Fee|MYR 274.75', 'Paid|- MYR 1,413.59', 'Amount Payable|MYR 461.31']) && /is-discount/.test(discount[1]?.cls) && discount[1]?.color === 'rgb(104, 18, 53)', JSON.stringify(discount));
  check(`${width} no page errors (an answer after Confirm)`, !late.errors.length, late.errors.join(' | '));
  await late.close();

  // 5f. the booking API's own answer (data, no html), as the branch page gets it: the price lines
  // from its amounts (the changed service's base price, its discounts, Subtotal, Modification Fee,
  // Paid, Amount Payable) in the site's words, the lounge's name (the booking's, without its
  // place), the rows the choices' (what was sent); then the same with a discount on the service
  const withDiscount = JSON.parse(JSON.stringify(DATA));
  withDiscount.products[0].itemPriceDetails.discounts = [{ name: '10% Discount [PPL Pass]', value: 70.71 }];
  const dataAnswers = [json(DATA), json(withDiscount)];
  const da = await open({
    width, booking: gate35(), answer: GATE35, submitAnswer: async (n) => dataAnswers[n - 1] || null,
  });
  const priceLines = () => da.evaluate(() => [...document.querySelectorAll('.edit-booking-prices:not([hidden]) > div')].map((x) => [...x.children].map((c) => c.textContent).join('|')));
  await openAddOn(da, 'XO Sauce');
  await plus(da, 0, 1);
  await da.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await da.waitForTimeout(300);
  const daBefore = await da.evaluate(() => [...document.querySelectorAll('.edit-booking-summary-row')].filter((r) => !r.hidden).map((r) => r.textContent));
  await da.locator('.edit-booking-submit').click();
  await da.waitForSelector('dialog.modal[open] .edit-booking-send');
  await da.locator('dialog.modal[open] .edit-booking-send').click();
  await da.waitForTimeout(1800);
  const daState = await da.evaluate(() => ({
    name: document.querySelector('.edit-booking-summary-name:not([hidden])')?.textContent || '',
    rows: [...document.querySelectorAll('.edit-booking-summary-row')].filter((r) => !r.hidden).map((r) => r.textContent),
    checkout: document.querySelector('.edit-booking-prices:not([hidden]) .edit-booking-checkout')?.textContent || '',
    submit: !document.querySelector('.edit-booking-submit').hidden,
  }));
  const daPrices = await priceLines();
  check(`${width} the booking API's data answer: Service Total, Subtotal, Modification Fee, Paid, Amount Payable from its amounts ("MYR 1,734.86")`, JSON.stringify(daPrices) === JSON.stringify(['Service Total:|MYR 771.05', 'Subtotal|MYR 1,734.86', 'Modification Fee|MYR 117.75', 'Paid|- MYR 1,413.59', 'Amount Payable|MYR 439.02']), JSON.stringify(daPrices));
  check(`${width} the data answer: the lounge's name (without its place), the rows the choices', Check Out, Submit & Review hidden, no warning`, daState.name === 'Plaza Premium Lounge' && JSON.stringify(daState.rows) === JSON.stringify(daBefore) && daState.checkout === 'Check Out' && !daState.submit && !da.warnings.some((w) => /no summary to show/.test(w)), JSON.stringify([daState, da.warnings.slice(-1)]));
  // a discount on the changed service (a new time, confirmed again)
  await setTime(da, '1500');
  await da.waitForTimeout(500);
  await da.locator('.edit-booking-submit').click();
  await da.waitForSelector('dialog.modal[open] .edit-booking-send');
  await da.locator('dialog.modal[open] .edit-booking-send').click();
  await da.waitForTimeout(1800);
  const daDiscount = await priceLines();
  check(`${width} the data answer with a discount: its name and "- amount" under the Service Total`, JSON.stringify(daDiscount) === JSON.stringify(['Service Total:|MYR 771.05', '10% Discount [PPL Pass]:|- MYR 70.71', 'Subtotal|MYR 1,734.86', 'Modification Fee|MYR 117.75', 'Paid|- MYR 1,413.59', 'Amount Payable|MYR 439.02']), JSON.stringify(daDiscount));
  check(`${width} no page errors (the data answer)`, !da.errors.length, da.errors.join(' | '));
  await da.close();

  // 5b. a booking without its airport code: Confirm sends the lounge's (its detail's, asked once)
  const bare = gate35();
  bare.orderItems.forEach((i) => { delete i.iataCode; });
  const noAirport = await open({ width, booking: bare, answer: GATE35 });
  await setTime(noAirport, '1500');
  await noAirport.waitForTimeout(500);
  await noAirport.locator('.edit-booking-submit').click();
  await noAirport.waitForSelector('dialog.modal[open] .edit-booking-send');
  await noAirport.locator('dialog.modal[open] .edit-booking-send').click();
  await noAirport.waitForTimeout(1500);
  const sentIata = noAirport.submitRequests[0]?.body.IataCode;
  check(`${width} no airport code in the booking: Confirm sends the lounge's (its detail's, asked once, PRPRTY813 → HKG)`, sentIata === 'HKG' && noAirport.detailRequests.length === 1 && /propertyCode=PRPRTY813/.test(noAirport.detailRequests[0]), JSON.stringify([sentIata, noAirport.detailRequests]));
  const withAirport = ok.detailRequests?.length ?? 0;
  check(`${width} a booking with its airport code: no detail asked`, withAirport === 0, String(withAirport));
  await noAirport.close();

  // 5c. GetOrderDetail (ppg-app) answering the booking system's "record not found" (BKNG001: not
  // this member's booking): the notFound text, no form
  const notMine = await browser.newPage({ viewport: { width, height: 900 }, userAgent: UA });
  notMine.setDefaultTimeout(15000);
  await notMine.route(THIRD, (r) => r.abort());
  const orderUrls = [];
  await notMine.route(/GetOrderDetail/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    orderUrls.push(r.request().url());
    return r.fulfill(json({ error: { code: 'UPSTREAM_REQUEST_REJECTED', details: { downstreamCode: 'BKNG001', downstreamService: 'ONETECO', downstreamStatus: 404 }, message: 'OneTECO rejected the request' } }, 404));
  });
  await notMine.addInitScript((t) => localStorage.setItem('token', t), TOKEN);
  await notMine.goto(`${HOST}/en-uk/edit-booking?bookingid=HKBC-TEST1`, { waitUntil: 'load', timeout: 60000 });
  await notMine.waitForSelector('.edit-booking-message:not([hidden])', { timeout: 30000 });
  const notMineState = await notMine.evaluate(() => ({
    message: document.querySelector('.edit-booking-message').textContent,
    form: !document.querySelector('.edit-booking-body')?.hidden,
  }));
  check(`${width} GetOrderDetail on ppg-app; BKNG001 (not this member's booking): the notFound text, no form`, /ppg-app\/GetOrderDetail/.test(orderUrls[0]) && /find this booking/i.test(notMineState.message) && !notMineState.form, JSON.stringify([orderUrls[0], notMineState]));
  await notMine.close();

  // 6. per person, booked (the Shower for 1 adult), a child added: GuestsCount as text, Quantity 0;
  // a refused login (401): logged out, home
  const pp2 = await open({
    width,
    booking: order({
      property: 'PRPRTY814',
      product: 'PRD3769',
      catalogue: 'PRD3769-Regular-PRPRTY814-LOUNGE-LCTN517-RTPLN3771',
      addOns: [{
        code: 'PRD3356', name: 'Shower', quantity: 1, basedOn: 'Per Person', groups: [{ groups: 'adult', count: 1, price: 250 }],
      }],
    }),
    answer: GATE60,
    submitAnswer: () => ({ status: 401, contentType: 'application/json', headers: cors, body: '{"error":"Unauthorized"}' }),
  });
  s = await section(pp2);
  await openAddOn(pp2, s.rows.find((r) => /\|Edit$/.test(r)).split('|')[0]);
  await plus(pp2, 1, 1);
  await pp2.locator('dialog.modal[open] .edit-booking-addon-save').click();
  await pp2.locator('.edit-booking-submit').click();
  await pp2.waitForSelector('dialog.modal[open] .edit-booking-send');
  await Promise.all([
    pp2.waitForURL((u) => !/edit-booking/.test(u.pathname), { timeout: 15000 }).catch(() => {}),
    pp2.locator('dialog.modal[open] .edit-booking-send').click(),
  ]);
  const shower = pp2.submitRequests[0]?.body.AdditionalServices?.[0] || {};
  check(`${width} per person: GuestsCount { Adult: "1", Child: "1" } as text, Quantity 0, BasedOn and ServiceType "Per Person"`, JSON.stringify(shower.GuestsCount) === '{"Adult":"1","Child":"1"}' && shower.Quantity === 0 && shower.BasedOn === 'Per Person' && /person/i.test(shower.ServiceType), JSON.stringify(shower));
  // (the test's own start script puts the token back on the home page, so only the address)
  const gone = await pp2.evaluate(() => window.location.pathname);
  check(`${width} a refused login (401): logged out and home`, gone === '/en-uk/', gone);
  await pp2.close();
  /* eslint-enable no-await-in-loop */
}
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
