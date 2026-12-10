// The cart read's login token (scripts/cart.js refreshCart): GET ?cartId= carries
// `Authorization: Bearer <jwt>` while the stored login token (localStorage `token`) hasn't expired,
// read at each request (a new login's at once); none for a guest or an expired token. A token the
// service refuses (401, as stage's TKNEXP001) fails the read (no second read without it).
// The cart's other calls (POST, PUT, DELETE) carry no token, as before. On the home page, with the
// cart API routed (passes, as the stage keeps them) and the cart functions called in the page.
// Usage: node auth-header.test.mjs [width]
import { readFileSync } from 'node:fs';
import { open, PW } from '../booking-widget/harness.mjs';

const { chromium } = await import(PW);
const PASS_CART = JSON.parse(readFileSync(new URL('./fixtures/cart-pass.json', import.meta.url), 'utf8'));
const widths = process.argv[2] ? [Number(process.argv[2])] : [1440, 375];
const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` — ${info}` : ''}`); };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': '*' };
const json = (body, status = 200) => ({
  status, contentType: 'application/json', headers: cors, body: JSON.stringify(body),
});
const THIRD = /googletagmanager|adobedtm|netcore|facebook|stackadapt|yimg|hansel|consentag\.eu|ctnsnet|bing|denomatic|affilired|lkh\.plaza|cookielaw|hcaptcha/;
const A = 'PRD3705-Regular-PRPRTY1235-GFTCRD-LCTN517-RTPLN3518';
const B = 'PRD3903-Regular-PRPRTY1235-GFTCRD-LCTN517-RTPLN3890';

// a JWT as the login API gives one (the browser checks its form and times, not its signature)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, expIn) => {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    sub, name: `Test ${sub}`, iat: now - 60, exp: now + expIn,
  })}.${b64({ sig: sub })}`;
};
const TOKEN_A = jwt('a', 3600);
const FUTURE = `${new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10)} 20:00:00`;
const CART_MODULE = '/scripts/cart.js';
const TOKEN_B = jwt('b', 3600);
const EXPIRED = jwt('old', -60);

/** The cart API, as the stage keeps it: carts by id, each call's method and Authorization. */
function cartService() {
  const carts = new Map();
  const calls = [];
  let made = 0;
  let refuse = '';
  const read = (id) => {
    const cart = carts.get(id);
    const template = PASS_CART.products[0];
    return {
      ...structuredClone(PASS_CART),
      cartId: id,
      currency: cart.currency,
      products: cart.products.map((p, i) => ({
        ...structuredClone(template),
        cartItemId: `CRT_ITM_${i}`,
        catalogueCode: p.catalogueCode,
        quantity: Number(p.quantity),
        // (still to come: a line whose start has passed is dropped)
        startDate: p.startDate || FUTURE,
      })),
    };
  };
  const route = async (r) => {
    const req = r.request();
    const method = req.method();
    if (method === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const id = new URL(req.url()).searchParams.get('cartId');
    const auth = req.headers().authorization || '';
    calls.push({ method, auth });
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    if (method === 'POST') {
      made += 1;
      carts.set(`CRT_A${made}`, { currency: body.currency, products: body.products });
      return r.fulfill(json({ cartId: `CRT_A${made}` }));
    }
    if (method === 'PUT') {
      carts.set(id, { currency: body.currency, products: body.products });
      return r.fulfill(json({ cartId: id }));
    }
    if (method === 'DELETE') {
      carts.delete(id);
      return r.fulfill(json({ code: '200', description: 'Success' }));
    }
    // (stage's answer to a token it doesn't take)
    if (refuse && auth === `Bearer ${refuse}`) {
      return r.fulfill(json({ error: { code: 'UPSTREAM_REQUEST_REJECTED', details: { downstreamCode: 'TKNEXP001', downstreamStatus: 401 }, message: 'OneTECO rejected the request' } }, 401));
    }
    if (!carts.has(id)) return r.fulfill(json({ errorCode: 'BKNG001', message: 'Cart not found' }));
    return r.fulfill(json(read(id)));
  };
  return {
    carts, calls, route, refuseToken: (t) => { refuse = t; },
  };
}

for (const width of widths) {
  const service = cartService();
  service.carts.set('CRT_PAGE', { currency: 'USD', products: [{ catalogueCode: A, quantity: '1' }] });
  // eslint-disable-next-line no-await-in-loop
  const page = await open(browser, {
    width,
    path: '/en-uk/',
    extraRoute: async (p) => {
      await p.route(THIRD, (r) => r.abort());
      await p.route(/ppg-app\/cart(\?|$)/, service.route);
      // a cart this tab hasn't read: the page reads it on load (a guest: no token)
      await p.addInitScript(() => {
        if (sessionStorage.getItem('auth-test-started')) return;
        sessionStorage.setItem('auth-test-started', '1');
        localStorage.removeItem('token');
        localStorage.setItem('ppl-cart-id', JSON.stringify({
          id: 'CRT_PAGE', expires: Date.now() + 20 * 3600e3, changed: Date.now(), count: 1, codes: [],
        }));
      });
    },
  });
  /* eslint-disable no-await-in-loop */
  await page.waitForTimeout(1500);
  const gets = () => service.calls.filter((c) => c.method === 'GET');
  check(`${width} guest: the page's cart read has no Authorization`, gets().length >= 1 && gets().every((c) => !c.auth), JSON.stringify(gets()));

  // the cart functions, as the page's own module
  const refresh = () => page.evaluate(async (module) => {
    const { refreshCart } = await import(module);
    const cart = await refreshCart();
    return cart ? cart.lines.map((l) => l.catalogueCode) : null;
  }, CART_MODULE);
  const setToken = (token) => page.evaluate((t) => {
    if (t) localStorage.setItem('token', t); else localStorage.removeItem('token');
  }, token);
  const lastGet = () => gets().at(-1);

  let n = gets().length;
  let lines = await refresh();
  check(`${width} guest, refreshCart: no Authorization, the cart read`, gets().length === n + 1 && !lastGet().auth && lines?.[0] === A, JSON.stringify([lastGet(), lines]));

  await setToken(TOKEN_A);
  lines = await refresh();
  check(`${width} logged in (an unexpired token): Authorization: Bearer <token>`, lastGet().auth === `Bearer ${TOKEN_A}` && lines?.[0] === A, lastGet().auth.slice(0, 40));

  await setToken(TOKEN_B);
  lines = await refresh();
  check(`${width} a new login on the same page: the next read sends the new token`, lastGet().auth === `Bearer ${TOKEN_B}`, lastGet().auth.slice(0, 40));

  await setToken(EXPIRED);
  lines = await refresh();
  check(`${width} a token past its expiry (the page left open): no Authorization, the cart read`, !lastGet().auth && lines?.[0] === A, JSON.stringify(lastGet()));

  await setToken('not-a-jwt');
  lines = await refresh();
  check(`${width} a broken token: no Authorization`, !lastGet().auth && lines?.[0] === A, JSON.stringify(lastGet()));

  // the service refuses the token (401, TKNEXP001): the read fails (no second read without it);
  // the cart and the login stay as they were
  await setToken(TOKEN_A);
  service.refuseToken(TOKEN_A);
  n = gets().length;
  const refused = await page.evaluate(async (module) => {
    const { refreshCart } = await import(module);
    try {
      await refreshCart();
      return { threw: false };
    } catch (error) {
      return { threw: true, status: error.status };
    }
  }, CART_MODULE);
  const asked = gets().slice(n);
  const state = await page.evaluate(() => ({ token: localStorage.getItem('token'), id: JSON.parse(localStorage.getItem('ppl-cart-id') || 'null')?.id }));
  check(`${width} the token refused (401): the read fails with status 401, asked once (with the token, not again without), the cart and the login kept`, refused.threw && refused.status === 401 && asked.length === 1 && asked[0].auth === `Bearer ${TOKEN_A}` && state.token === TOKEN_A && state.id === 'CRT_PAGE', JSON.stringify({ refused, asked, state }));
  service.refuseToken('');

  // the other cart calls (logged in): no Authorization, as before
  const before = service.calls.length;
  const result = await page.evaluate(async ([a, b, module]) => {
    const cart = await import(module);
    await cart.deleteCart();
    const added = await cart.addToCart({
      type: 'pass', catalogueCode: a, currency: 'USD', name: 'Pass A', price: 99,
    });
    const more = await cart.addToCart({
      type: 'pass', catalogueCode: b, currency: 'USD', name: 'Pass B', price: 199,
    });
    const removed = await cart.removeFromCart(a);
    const last = await cart.removeFromCart(b);
    return [added.status, more.status, removed?.status, last?.status];
  }, [A, B, CART_MODULE]);
  const others = service.calls.slice(before);
  const byMethod = (m) => others.filter((c) => c.method === m);
  check(`${width} POST, PUT and DELETE (logged in): made, changed and deleted, none with Authorization`, byMethod('POST').length >= 1 && byMethod('PUT').length >= 1 && byMethod('DELETE').length >= 1 && ['POST', 'PUT', 'DELETE'].every((m) => byMethod(m).every((c) => !c.auth)), JSON.stringify({ result, others }));
  check(`${width} the GETs after them still carry the token`, byMethod('GET').length >= 1 && byMethod('GET').every((c) => c.auth === `Bearer ${TOKEN_A}`), JSON.stringify(byMethod('GET')));
  const errors = page.errors.filter((e) => !/Failed to load resource|ERR_|net::|section-metadata|icons?\b/i.test(e));
  check(`${width} no page errors`, !errors.length, errors.join(' | '));
  /* eslint-enable no-await-in-loop */
  // eslint-disable-next-line no-await-in-loop
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
