// Passes only for a logged-in member (the passes service's isStLoginMandatory) on the passes page,
// with routed answers: the passes from fixtures/passes.json with Global 5-Visit Pass marked as
// login-only, the cart API as passes.test.mjs emulates it (its lines carry each pass's flag), and
// the profile read refused quietly. A login is a stand-in token, stored as the login form stores it
// before its page reload. Checks: a guest's Add to Cart (a card, and a Learn more pop-up) opens the
// login modal and adds nothing; closed, the pass is forgotten; logged in after it, the pass goes in
// and the mini cart opens; a logged-in member adds at once; a logout takes only the login-only
// passes out (a PUT with the others, or a DELETE when nothing else is left); other passes don't
// ask for a login; an expired login found on page load takes them out too. Usage:
// node login-only-pass.test.mjs
import { readFileSync } from 'node:fs';
import { open, PW } from '../booking-widget/harness.mjs';

const { chromium } = await import(PW);
const PASSES = JSON.parse(readFileSync(new URL('./fixtures/passes.json', import.meta.url), 'utf8'));
const PASS_CART = JSON.parse(readFileSync(new URL('./fixtures/cart-pass.json', import.meta.url), 'utf8'));
const PATH = '/en-uk/airport-lounge-passes';
// the pass marked as login-only, and one that isn't
const LOGIN_ONLY = 'Global 5-Visit Pass';
const OPEN_PASS = 'Global 2-Visit Pass';
PASSES.items.forEach((item) => { item.isStLoginMandatory = item.productDisplayName.trim() === LOGIN_ONLY; });
const KEPT_KEY = 'ppl-cart-after-login';
const browser = await chromium.launch();
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`); };
const json = (body, status = 200) => ({
  status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof body === 'string' ? body : JSON.stringify(body),
});
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
// a price's catalogue code → its pass and amount
const PRICES = new Map(PASSES.items.flatMap((item) => item.prices.map((p) => [p.catalogueCode, { item, amount: p.totalPrice }])));
// a stand-in login: a JWT with an expiry an hour ahead (the browser can't check its signature)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ firstName: 'Test', lastName: 'Member', exp: Math.floor(Date.now() / 1000) + 3600 })}.c2ln`;

/** The cart service (as passes.test.mjs's): each line carries its pass's isStLoginMandatory. */
function cartService() {
  const carts = new Map();
  const api = {
    posts: [], puts: [], gets: [], deletes: [], carts,
  };
  let made = 0;
  const read = (id) => {
    const cart = carts.get(id);
    const answer = structuredClone(PASS_CART);
    answer.cartId = id;
    answer.currency = cart.currency;
    answer.products = cart.products.map((p, i) => {
      const { item, amount } = PRICES.get(p.catalogueCode);
      const line = structuredClone(PASS_CART.products[0]);
      const quantity = Number(p.quantity);
      Object.assign(line, {
        cartItemId: `CRT_ITM_${i}`, catalogueCode: p.catalogueCode, productCode: item.productCode, productDisplayName: item.productDisplayName, productName: item.productName, quantity, startDate: p.startDate, isStLoginMandatory: item.isStLoginMandatory,
      });
      line.itemPriceDetails.productTotalPrice.totalPrice = amount * quantity;
      return line;
    });
    const total = answer.products.reduce((sum, p) => sum + p.itemPriceDetails.productTotalPrice.totalPrice, 0);
    Object.assign(answer.cartTotalPrice, { totalBasePrice: total, totalPrice: total });
    return answer;
  };
  const route = async (r) => {
    const req = r.request();
    const method = req.method();
    if (method === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const id = new URL(req.url()).searchParams.get('cartId');
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    ({
      POST: api.posts, PUT: api.puts, GET: api.gets, DELETE: api.deletes,
    })[method].push(body || req.url());
    await wait(method === 'GET' ? 150 : 300);
    if (method === 'POST') {
      made += 1;
      const cartId = `CRT_L${made}`;
      carts.set(cartId, { currency: body.currency, products: body.products });
      return r.fulfill(json({ cartId }));
    }
    if (method === 'PUT') {
      if (!carts.has(id)) return r.fulfill(json({ errorCode: 'BKNG001', message: 'Cart not found' }));
      carts.set(id, { currency: body.currency, products: body.products });
      return r.fulfill(json({ cartId: id }));
    }
    if (method === 'DELETE') {
      carts.delete(id);
      return r.fulfill(json({ code: '200', description: 'Success' }));
    }
    if (!carts.has(id)) return r.fulfill(json({ errorCode: 'BKNG001', message: 'Cart not found' }));
    return r.fulfill(json(read(id)));
  };
  return { api, route };
}

/** The passes page with the routed services; `login`: a stored login before the page's scripts. */
async function openPasses({ service = cartService(), login = false, width = 1440 } = {}) {
  const page = await open(browser, {
    width,
    path: PATH,
    extraRoute: async (p) => {
      // the cookie banner already answered (scripts/cookie-consent.js), so it doesn't cover the page
      await p.context().addCookies([{ name: 'CMSCookieLevel', value: '1000', url: 'http://localhost:3000' }]);
      if (login) await p.addInitScript((t) => { if (!sessionStorage.getItem('logged')) { sessionStorage.setItem('logged', '1'); localStorage.setItem('token', t); } }, TOKEN);
      await p.route(/ppg-app\/GetProductPasses/, (r) => {
        const code = r.request().postDataJSON()?.productCode;
        const items = code ? PASSES.items.filter((i) => i.productCode === code) : PASSES.items;
        return r.fulfill(json({ ...PASSES, count: items.length, items }));
      });
      await p.route(/ppg-app\/cart(\?|$)/, service.route);
      await p.route(/app_demo\/GetProfile/, (r) => r.fulfill(json({ serviceResponseCode: '401' }, 401)));
    },
  });
  page.api = service.api;
  await page.waitForFunction(() => document.querySelectorAll('.pass-finder button[data-pass-add]').length >= 5, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  return page;
}

const codes = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.pass-finder button[data-pass-add]')]
  .map((b) => [b.dataset.passName.replace(/[\u200b-\u200d\ufeff]/g, '').trim(), b.dataset.catalogueCode])));
const state = (page) => page.evaluate((key) => ({
  login: !!document.querySelector('dialog.modal[open] input[type="password"]'),
  mini: !!document.querySelector('dialog.mini-cart-modal[open]'),
  miniLines: [...document.querySelectorAll('dialog.mini-cart-modal[open] .mini-cart-name')].map((n) => n.textContent.replace(/[\u200b-\u200d\ufeff]/g, '').trim()),
  kept: JSON.parse(sessionStorage.getItem(key) || 'null')?.item?.catalogueCode || null,
  stored: (JSON.parse(sessionStorage.getItem('ppl-cart') || 'null')?.lines || []).map((l) => l.catalogueCode),
  token: !!localStorage.getItem('token'),
  path: window.location.pathname,
}), KEPT_KEY);
const passFinderAdd = (page, code) => page.locator(`.pass-finder button[data-pass-add][data-catalogue-code="${code}"]`).first();
const loginModal = (page) => page.waitForSelector('dialog.modal[open] input[type="password"]', { timeout: 15000 }).then(() => true, () => false);
const closeModal = async (page) => {
  await page.locator('dialog.modal[open] .modal-close').first().click();
  await page.waitForTimeout(500);
};
// the login form's own steps after a good login: the token stored, then the page reloaded
const logIn = async (page) => {
  await page.evaluate((t) => localStorage.setItem('token', t), TOKEN);
  await page.reload({ waitUntil: 'load', timeout: 60000 });
};
const cartCodes = (api) => [...api.carts.values()].map((c) => c.products.map((p) => p.catalogueCode));

// 1. a guest: Add to Cart on the login-only pass opens the login modal; nothing goes in; closed,
// the pass is forgotten; again, then logged in: the pass goes in and the mini cart opens
{
  const page = await openPasses();
  const { [LOGIN_ONLY]: B, [OPEN_PASS]: A } = await codes(page);
  await passFinderAdd(page, B).click();
  const modal = await loginModal(page);
  let s = { ...(await state(page)), modal };
  check('guest, a login-only pass (Pass Finder card): the login modal, nothing added, the pass kept', s.modal && !page.api.posts.length && s.kept === B && !s.mini, JSON.stringify(s));
  await closeModal(page);
  s = await state(page);
  check('…the modal closed without logging in: the pass forgotten, still nothing added', !s.login && !s.kept && !page.api.posts.length, JSON.stringify(s));
  await passFinderAdd(page, B).click();
  await loginModal(page);
  await logIn(page);
  await page.waitForSelector('dialog.mini-cart-modal[open]', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(500);
  s = await state(page);
  check('…again, then logged in (the page reloaded): the pass goes in (one POST), the mini cart opens with it, nothing kept', page.api.posts.length === 1 && page.api.posts[0].products?.[0]?.catalogueCode === B && s.mini && s.miniLines.includes(LOGIN_ONLY) && !s.kept, JSON.stringify({ s, posts: page.api.posts.length }));
  // a pass without the flag, logged in: in at once
  await page.locator('dialog.mini-cart-modal[open] .modal-close').click();
  await page.waitForTimeout(400);
  await passFinderAdd(page, A).click();
  await page.waitForSelector('dialog.mini-cart-modal[open]', { timeout: 20000 });
  await page.waitForTimeout(400);
  check('…another pass (no flag): added at once (PUT with both)', page.api.puts.length >= 1 && JSON.stringify(cartCodes(page.api)) === JSON.stringify([[B, A]]), JSON.stringify(cartCodes(page.api)));
  // logout (the account menu's): only the login-only pass leaves the cart, then home
  const puts = page.api.puts.length;
  await Promise.all([
    page.waitForURL(/\/en-uk\/?$/, { timeout: 30000 }),
    page.evaluate(() => import('../../../../../../scripts/auth.js').then((m) => m.logout())),
  ]);
  await page.waitForTimeout(800);
  s = await state(page);
  check('logout: the login-only pass taken out (one PUT with the other pass only), then home, logged out', page.api.puts.length === puts + 1 && JSON.stringify(cartCodes(page.api)) === JSON.stringify([[A]]) && !s.token && s.path.startsWith('/en-uk'), JSON.stringify({ carts: cartCodes(page.api), s }));
  await page.close();
}

// 2. a guest from a Learn more pop-up: the login modal in its place, the pass kept
{
  const page = await openPasses();
  const { [LOGIN_ONLY]: B } = await codes(page);
  await page.locator(`.pass-finder button[data-catalogue-code="${B}"]`).locator('xpath=preceding-sibling::button[contains(@class, "pass-finder-learn")]').click();
  await page.waitForSelector('dialog.pass-modal[open]', { timeout: 10000 });
  const look = await page.evaluate(() => {
    const d = document.querySelector('dialog.pass-modal[open]');
    const b = d.querySelector('.pass-modal-add');
    return {
      exclusive: d.classList.contains('pass-modal-exclusive'), label: b.textContent, panel: getComputedStyle(d.querySelector('.modal-content')).backgroundColor, rule: !!d.querySelector('.pass-modal-rule'),
    };
  });
  check('Learn more of a login-only pass: the dark pop-up (navy), no dashed line, "Exclusive To Smart Traveller Only"', look.exclusive && look.panel === 'rgb(0, 38, 57)' && !look.rule && look.label === 'Exclusive To Smart Traveller Only', JSON.stringify(look));
  await page.locator('dialog.pass-modal[open] .pass-modal-add').click();
  const modal = await loginModal(page);
  const s = await state(page);
  check('guest, Learn more\'s Add to Cart: the login modal, the pass kept, nothing added', modal && s.kept === B && !page.api.posts.length, JSON.stringify(s));
  await page.close();
}

// 3. logged in already: the login-only pass goes in at once; logout with only it: the cart deleted
{
  const page = await openPasses({ login: true });
  const { [LOGIN_ONLY]: B } = await codes(page);
  await passFinderAdd(page, B).click();
  await page.waitForSelector('dialog.mini-cart-modal[open]', { timeout: 20000 }).catch(() => {});
  let s = await state(page);
  check('logged in: the login-only pass added at once (no login modal), the mini cart open', page.api.posts.length === 1 && s.mini && !s.login, JSON.stringify(s));
  await Promise.all([
    page.waitForURL(/\/en-uk\/?$/, { timeout: 30000 }),
    page.evaluate(() => import('../../../../../../scripts/auth.js').then((m) => m.logout())),
  ]);
  await page.waitForTimeout(800);
  s = await state(page);
  check('logout with only the login-only pass: the cart deleted (DELETE), logged out', page.api.deletes.length === 1 && !page.api.carts.size && !s.token, JSON.stringify({ deletes: page.api.deletes.length, carts: cartCodes(page.api), s }));
  await page.close();
}

// 3b. an expired login, found on page load: the login-only pass taken out too, then home
{
  const page = await openPasses({ login: true });
  const { [LOGIN_ONLY]: B } = await codes(page);
  await passFinderAdd(page, B).click();
  await page.waitForSelector('dialog.mini-cart-modal[open]', { timeout: 20000 }).catch(() => {});
  // the login runs out (an expiry a minute ago); the next page load finds it
  const expired = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ firstName: 'Test', lastName: 'Member', exp: Math.floor(Date.now() / 1000) - 60 })}.c2ln`;
  await page.evaluate((t) => localStorage.setItem('token', t), expired);
  await Promise.all([
    page.waitForURL(/\/en-uk\/?$/, { timeout: 30000 }),
    page.reload({ waitUntil: 'commit' }),
  ]);
  await page.waitForTimeout(800);
  const s = await state(page);
  check('an expired login on page load: the login-only pass taken out (the cart deleted), then home, logged out', page.api.deletes.length === 1 && !page.api.carts.size && !s.token && s.path.startsWith('/en-uk'), JSON.stringify({ deletes: page.api.deletes.length, carts: cartCodes(page.api), s }));
  await page.close();
}

// 4. a guest, a pass without the flag: added as before (no login modal); logout-free
{
  const page = await openPasses();
  const { [OPEN_PASS]: A } = await codes(page);
  await passFinderAdd(page, A).click();
  await page.waitForSelector('dialog.mini-cart-modal[open]', { timeout: 20000 }).catch(() => {});
  const s = await state(page);
  check('guest, a pass without the flag: added at once, no login modal', page.api.posts.length === 1 && s.mini && !s.login && !s.kept, JSON.stringify(s));
  await page.close();
}

await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
