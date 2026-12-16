/*
 * A lounge booking's add-ons and upgrades (Book Your Visit's Additional Services and "Upgrade Your
 * Lounge Experience"): what can be added to the cart's lounge visit, or what it can become, read
 * from the booking system's add-ons API (scripts/endpoints.js `addOnsList`), ready to show.
 *
 * The request is built from the cart's lounge line (`addOnsRequest`): { productCode, locationCode,
 * propertyCode, currencyCode, serviceCode, iataCode, startDateTime "YYYY-MM-DD HH:mm:ss",
 * guests: { adult, child } }. The answer: `{ addons: [...], upsell: [...], addOnsCount,
 * upsellCount, entity: "addOns" }` (blocks/add-ons/README.md).
 *
 * - An add-on has its prices, one per lounge (its catalogue code names the lounge:
 *   PRD3876-Add-On-PRPRTY813-…); the one shown is the booked lounge's when there is one in stock,
 *   else the first in stock, as the source's page (`pickPrice`).
 * - An upgrade (`upsell`, another lounge or a longer stay) can have several price plans; the one
 *   shown and put in the cart is the lowest in stock (`pickUpgradePrice`; the booking team's own
 *   rule is still to be confirmed). Its totalPrice is for the request's guests, as the cart then
 *   charges it.
 */
import apiUrl from './endpoints.js';

const TIMEOUT_MS = 20000;
// the answers already read on this page, by request (a time chosen again isn't asked again)
const answers = new Map();

/**
 * The text a field holds, trimmed.
 * @param {*} value
 * @returns {string}
 */
function text(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * The add-ons request for the cart's lounge line, as the add-ons API takes it.
 * @param {Object} line The cart's lounge line (scripts/cart.js readLine), its `start` as chosen
 * @param {{currency?: string}} cart
 * @returns {{productCode: string, locationCode: string, propertyCode: string,
 *   currencyCode: string, serviceCode: string, iataCode: string, startDateTime: string,
 *   guests: {adult: number, child: number}}}
 */
export function addOnsRequest(line, cart = {}) {
  return {
    productCode: text(line?.productCode),
    locationCode: text(line?.locationCode),
    propertyCode: text(line?.propertyCode),
    currencyCode: text(cart.currency),
    serviceCode: text(line?.serviceCode),
    iataCode: text(line?.iataCode),
    startDateTime: text(line?.start),
    guests: {
      adult: Number.parseInt(line?.adults, 10) || 1,
      child: Number.parseInt(line?.children, 10) || 0,
    },
  };
}

/**
 * One POST of the request to the add-ons API. Rejects on an HTTP error, a time-out, or the
 * service's error answer; a rejection says whether it's the request's fault (`invalid`):
 * - the request refused: { errorCode, message } as a 200 (e.g. DCPE002 "invalid productCode"), or
 *   a 400 { error: { code: "UPSTREAM_REQUEST_REJECTED", details: { downstreamCode: "DCPE090",
 *   downstreamMessage, … } } } (e.g. a start already past)
 * - a passing failure: a 400 { code, error: "There was an error processing your request." }
 * @param {Object} request See addOnsRequest
 * @returns {Promise<Object>}
 */
async function postAddOns(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(apiUrl('addOnsList'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    const json = await resp.json().catch(() => null);
    const refusal = json?.errorCode ? json : json?.error?.details?.downstreamCode && json.error;
    if (refusal) {
      const code = refusal.errorCode || refusal.details.downstreamCode;
      const message = refusal.message || refusal.details?.downstreamMessage || '';
      throw Object.assign(new Error(`${code}: ${message}`), { invalid: true });
    }
    if (!resp.ok || !json || json.error) throw new Error(`HTTP ${resp.status}`);
    return json;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The add-ons API's answer for a request, read once per page and request. The service sometimes
 * answers a request it takes with a passing error ("There was an error processing your request."):
 * asked once more then; its refusal of the request isn't. A failure isn't kept (Try again asks
 * again); a refusal is, as the same request gets the same one. `fresh`: asked again whatever was
 * kept (the stock now, e.g. before an add), the new answer kept in its place.
 * @param {Object} request See addOnsRequest
 * @param {boolean} [fresh]
 * @returns {Promise<Object>}
 */
function requestAddOns(request, fresh = false) {
  const key = JSON.stringify(request);
  if (fresh) answers.delete(key);
  if (!answers.has(key)) {
    const asked = postAddOns(request)
      .catch((error) => {
        if (error.invalid) throw error;
        return postAddOns(request);
      })
      .catch((error) => {
        if (!error.invalid) answers.delete(key);
        throw error;
      });
    answers.set(key, asked);
  }
  return answers.get(key);
}

/**
 * Whether a price can be offered: a catalogue code, a total (after the rate plan's discounts) and
 * stock.
 * @param {Object} p
 * @returns {boolean}
 */
function inStock(p) {
  return !!text(p?.catalogueCode)
    && Number.isFinite(Number(p?.totalPrice))
    && p?.isInventoryAvailable !== false
    && (p?.availableInventory === undefined || Number(p.availableInventory) > 0);
}

/**
 * The price an add-on shows, as the source's page: the booked lounge's (its property code in the
 * catalogue code) when it has one in stock, else the first one in stock.
 * @param {Object[]} prices The add-on's prices
 * @param {string} propertyCode The booked lounge's
 * @returns {Object|undefined}
 */
export function pickPrice(prices, propertyCode) {
  const usable = (prices || []).filter(inStock);
  const own = propertyCode && usable.find((p) => text(p.catalogueCode).includes(`-${propertyCode}-`));
  return own || usable[0];
}

/**
 * The price plan an upgrade shows and puts in the cart: the lowest in stock (above 0; the service
 * prices a request without guests at 0). The answer lists the plans in no fixed order.
 * @param {Object[]} prices The upgrade's prices
 * @returns {Object|undefined}
 */
export function pickUpgradePrice(prices) {
  const usable = (prices || []).filter((p) => inStock(p) && Number(p.totalPrice) > 0);
  const lowest = (low, p) => (!low || Number(p.totalPrice) < Number(low.totalPrice) ? p : low);
  return usable.reduce(lowest, undefined);
}

/**
 * An image's address as a browser takes it (the service's paths can hold spaces).
 * @param {string} path
 * @returns {string}
 */
function imageUrl(path) {
  const value = text(path);
  if (!/^https?:\/\//i.test(value)) return '';
  try {
    return encodeURI(decodeURI(value));
  } catch {
    return encodeURI(value);
  }
}

/**
 * The first image of a list, by its sequence when it has one (else as listed).
 * @param {Object[]} images
 * @returns {string}
 */
function firstImage(images) {
  const list = (Array.isArray(images) ? images : [])
    .map((image, i) => ({ image, order: Number.parseInt(image?.sequence, 10) || i + 1 }))
    .filter(({ image }) => text(image?.path))
    .sort((a, b) => a.order - b.order);
  return imageUrl(list[0]?.image.path);
}

/**
 * A price's currency (its adult rate's, else its first rate's).
 * @param {Object} price
 * @returns {string}
 */
function currencyOf(price) {
  const rates = Array.isArray(price?.baseRate) ? price.baseRate : [];
  const rate = rates.find((r) => r?.groups === 'adult') || rates[0];
  return text(rate?.currency).toUpperCase();
}

/**
 * The price a sold-out add-on is shown with (no price in stock): the booked lounge's, else the
 * first, whatever their stock (a catalogue code and a total).
 * @param {Object[]} prices
 * @param {string} propertyCode
 * @returns {Object|undefined}
 */
function pickSoldOutPrice(prices, propertyCode) {
  const priced = (prices || []).filter((p) => text(p?.catalogueCode)
    && Number.isFinite(Number(p?.totalPrice)));
  const own = propertyCode && priced.find((p) => text(p.catalogueCode).includes(`-${propertyCode}-`));
  return own || priced[0];
}

/**
 * A per-person price's price for one guest of a group (`adult`, `child`): the group's rate is
 * for all its guests in the request (2 adults: twice one's), so it's split by their number; a
 * group with no guests answers 0. Rounded to the cent.
 * @param {Object} price The add-on's price plan
 * @param {string} group
 * @param {number} count The request's guests of that group
 * @returns {number}
 */
function perGuest(price, group, count) {
  const rates = Array.isArray(price?.baseRate) ? price.baseRate : [];
  const amount = Number(rates.find((r) => r?.groups === group)?.price);
  if (!(count > 0) || !Number.isFinite(amount)) return 0;
  return Math.round((amount / count) * 100) / 100;
}

/**
 * One add-on as the page shows it, or null without a price at all. An add-on not available
 * (`availability` false) or without a price in stock (`isInventoryAvailable` false, or no
 * `availableInventory` left) is sold out (`soldOut`: shown, not selectable, its maximum 0).
 * Besides: its `basedOn` and `serviceType` as the service writes them, its stock (`stock`, the
 * price plan's `availableInventory`, undefined when not given)
 * and the product's own limit (`limit`, `masNoOfProductsAllowed`), and a per-person add-on's
 * price for one adult and one child (`adultPrice`, `childPrice`: its rates split by the
 * request's guests, see perGuest; 0 per unit).
 * @param {Object} item The service's add-on
 * @param {string} propertyCode The booked lounge's
 * @param {{adult?: number, child?: number}} [guests] The request's guests
 * @returns {Object|null}
 */
export function readAddOn(item, propertyCode, guests = {}) {
  const available = item?.availability !== false && pickPrice(item?.prices, propertyCode);
  const price = available || pickSoldOutPrice(item?.prices, propertyCode);
  if (!price) return null;
  const soldOut = !available;
  const amount = Number(price.totalPrice);
  const inventory = Number(price.availableInventory);
  const max = soldOut ? 0 : Number(item.masNoOfProductsAllowed) || 1;
  const perPerson = /person/i.test(text(item.basedOn) || text(item.serviceType));
  return {
    productCode: text(item.productCode),
    name: text(item.productDisplayName) || text(item.productName),
    description: String(item.shortProductDescription || item.productDescription || '').trim(),
    image: firstImage(item.images),
    serviceCode: text(item.serviceCode),
    serviceName: text(item.serviceDisplayName) || text(item.serviceName),
    sequence: Number.isFinite(Number(item.serviceSequence))
      ? Number(item.serviceSequence) : Infinity,
    // "Per Unit" (a quantity) or "Per Person"
    perPerson,
    // (as the service writes them, for a booking change: e.g. "Per Person", "Per Person")
    basedOn: text(item.basedOn),
    serviceType: text(item.serviceType),
    quantityLabel: text(item.quantityLabel),
    soldOut,
    // (at most what the product allows and what's in stock; 0 sold out)
    max: Number.isFinite(inventory) && inventory > 0 ? Math.min(max, inventory) : max,
    stock: Number.isFinite(inventory) ? Math.max(0, inventory) : undefined,
    limit: Number(item.masNoOfProductsAllowed) || undefined,
    catalogueCode: text(price.catalogueCode),
    price: amount,
    adultPrice: perPerson ? perGuest(price, 'adult', Number(guests.adult) || 0) : 0,
    childPrice: perPerson ? perGuest(price, 'child', Number(guests.child) || 0) : 0,
    currency: currencyOf(price),
    flightRequired: item.isFlightNumberMandatory === true,
    loginRequired: item.isStLoginMandatory === true,
  };
}

/**
 * One upgrade as the page shows it (the lounge it's at: its photo, name, location, features and
 * description; the product; the price for the visit's guests), or null without an available price.
 * @param {Object} item The service's upsell
 * @returns {Object|null}
 */
export function readUpgrade(item) {
  if (item?.availability === false) return null;
  const price = pickUpgradePrice(item?.prices);
  if (!price) return null;
  const catalogueCode = text(price.catalogueCode);
  // the lounge: the one its catalogue code names (PRD3138-Regular-PRPRTY817-…), else the first
  const code = catalogueCode.match(/-(PRPRTY\d+)-/i)?.[1] || '';
  const properties = (Array.isArray(item.locations) ? item.locations : [])
    .flatMap((l) => (Array.isArray(l?.properties) ? l.properties : []));
  const lounge = properties.find((p) => text(p?.code) === code) || properties[0] || {};
  return {
    productCode: text(item.productCode),
    product: text(item.productDisplayName) || text(item.productName),
    catalogueCode,
    price: Number(price.totalPrice),
    currency: currencyOf(price),
    perPerson: /person/i.test(text(item.basedOn) || text(item.serviceType)),
    propertyCode: text(lounge.code) || code,
    name: text(lounge.propertyDisplayName) || text(lounge.name),
    place: text(lounge.shortLocation),
    // the upgrade's own photo (as the source's card), else its lounge's
    image: firstImage(item.images) || firstImage(lounge.images),
    features: (Array.isArray(lounge.featureList) ? lounge.featureList : [])
      .map(text).filter(Boolean),
    description: String(lounge.description || '').trim(),
  };
}

/**
 * The add-ons and upgrades for the cart's lounge visit, ready to show (the add-ons in the service's
 * order of services, the upgrades as listed). Rejects when the service can't be read.
 * @param {Object} request See addOnsRequest
 * @param {{fresh?: boolean}} [options] `fresh`: the service asked again (not the answer kept)
 * @returns {Promise<{addons: Object[], upgrades: Object[]}>}
 */
export async function fetchAddOns(request, { fresh = false } = {}) {
  const answer = await requestAddOns(request, fresh);
  const items = Array.isArray(answer?.addons) ? answer.addons : [];
  const upsell = Array.isArray(answer?.upsell) ? answer.upsell : [];
  return {
    addons: items
      .map((item, order) => ({
        order, addOn: readAddOn(item, request.propertyCode, request.guests),
      }))
      .filter(({ addOn }) => addOn)
      .sort((a, b) => (a.addOn.sequence - b.addOn.sequence) || (a.order - b.order))
      .map(({ addOn }) => addOn),
    upgrades: upsell.map(readUpgrade).filter(Boolean),
  };
}
