import apiUrl from '../../scripts/endpoints.js';
import { fetchAddOns } from '../../scripts/add-ons.js';
import { fetchJson, getToken } from '../../scripts/utility.js';
import { getApiLanguage } from '../../scripts/properties.js';
import { authHeaders, logout } from '../../scripts/auth.js';
import { hideLoader, showLoader } from '../../scripts/scripts.js';
import { translate } from '../../scripts/i18n.js';
import { openModal } from '../../scripts/modal-dialog.js';
import buildBookingSteps from '../../scripts/booking-steps.js';
import buildDatePicker from '../../scripts/date-picker.js';
import safeDescription from '../../scripts/safe-description.js';
import {
  bookingId, bookingLoader, dayText, fetchOrder, groupItems, itemPrice, orderCurrency,
  readTexts,
} from '../../scripts/bookings.js';
import { formatAmount } from '../../scripts/cart-summary.js';

let count = 0;
// how long the lounge's detail (its airport code) may take; it often answers in under a second
const DETAIL_TIMEOUT_MS = 15000;

/**
 * Creates an element with an optional class name and text.
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

/**
 * A button with a class and text.
 * @param {string} className
 * @param {string} text
 * @returns {HTMLButtonElement}
 */
function button(className, text) {
  const node = el('button', className, text);
  node.type = 'button';
  return node;
}

/**
 * The lounge's time zone from the booking ("(GMT+8:00) Asia/Hong_Kong, Hong Kong Standard Time"),
 * or '' (then the visitor's own).
 * @param {object} order
 * @returns {string}
 */
function loungeZone(order) {
  const zone = String(order.timeZone || '').match(/[A-Za-z]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?/)?.[0] || '';
  try {
    if (zone) new Intl.DateTimeFormat('en', { timeZone: zone }).format();
    return zone;
  } catch {
    return '';
  }
}

/**
 * Today and the time now at the lounge: { day: '2026-11-30', minutes: 960 }.
 * @param {string} zone
 * @returns {{day: string, minutes: number}}
 */
function loungeNow(zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    ...(zone ? { timeZone: zone } : {}),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: (+parts.hour) * 60 + (+parts.minute) };
}

// the half-hour start times, as the source: 0000 to 2330
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}${i % 2 ? '30' : '00'}`);

/**
 * A time ("1630") as minutes in the day.
 * @param {string} time
 * @returns {number}
 */
function minutesOf(time) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(2));
}

/**
 * A day (YYYY-MM-DD) as the booking change API takes it, in English whatever the page's language:
 * "24-Dec-2026".
 * @param {string} iso
 * @returns {string}
 */
function apiDay(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])));
  return `${m[3]}-${month}-${m[1]}`;
}

/**
 * The confirmed booking change's summary from the API's answer: its `html` (the source's Booking
 * Summary for the change) read with a parser that runs and loads nothing (no script, style or
 * image), and only the texts taken:
 * - the lounge's name and location (`.summary-header h5`, `.summary-loc`)
 * - its rows (`.summary-attribute`: the label, then each value, a time without its "hrs" tag):
 *   Date, Time, Guests, Services, Additional Services
 * - the Service Total and the lines under it in its box (a discount: "10% Discount [PPL Pass]:"),
 *   then each price line (Subtotal, Modification Fee, Paid, Amount Payable…)
 * - Check Out's label (`.reserve-now-btn`)
 * Null when the answer has none of these.
 * @param {string} html
 * @returns {{name: string, location: string, rows: {label: string, values: string[]}[],
 *   total: {label: string, amount: string}|null,
 *   totalLines: {label: string, amount: string, discount: boolean}[],
 *   lines: {label: string, amount: string}[], cta: string}|null}
 */
function readChangeSummary(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const clean = (node) => (node?.textContent || '').replace(/\s+/g, ' ').trim();
  const line = (row) => ({
    label: clean(row.querySelector(':scope > span')),
    amount: clean(row.querySelector('.summary-subtotal-amt')),
  });
  // a value without its tags (the time's "hrs")
  const own = (b) => [...b.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent).join(' ').replace(/\s+/g, ' ')
    .trim();
  const rows = [...doc.querySelectorAll('.summary-attribute')].map((row) => ({
    label: clean(row.querySelector(':scope > span')),
    values: [...row.querySelectorAll('b')].map(own).filter(Boolean),
  })).filter((row) => row.values.length);
  const totalRow = doc.querySelector('.summary-total');
  const total = totalRow ? line(totalRow) : null;
  // the lines under the Service Total in its box, e.g. a discount ("10% Discount [PPL Pass]:",
  // "- MYR 70.71", `.summary-exclusive-discount`)
  const totalLines = [...doc.querySelectorAll('.summaryTotal-wrapper > div:not(.summary-total)')]
    .map((row) => ({ ...line(row), discount: /discount/i.test(row.className) }))
    .filter((l) => l.label && l.amount);
  const lines = [...doc.querySelectorAll('.summary-subprice')].map(line)
    .filter((l) => l.label && l.amount);
  const name = clean(doc.querySelector('.summary-header h5'));
  const location = clean(doc.querySelector('.summary-loc'));
  if (!lines.length && !total?.amount && !totalLines.length && !rows.length && !name
    && !location) return null;
  return {
    name,
    location,
    rows,
    total: total?.amount ? total : null,
    totalLines,
    lines,
    cta: clean(doc.querySelector('.reserve-now-btn')),
  };
}

/**
 * The confirmed booking change's price lines from the booking API's answer as data (ppg-app's:
 * `{ success, currency, products, newTotal, modificationFee, amountAlreadyPaid, amountPayable,
 * … }`, no `html`), in the source's lines and order:
 * - Service Total: the changed service's base price (the `products` entry with the change's
 *   product code, else the first: `itemPriceDetails.productTotalPrice.totalBasePrice`, else its
 *   `itemTotalPrice`), then its discounts (`itemPriceDetails.discounts`: `name`, `value`, as the
 *   cart's), "- " before them
 * - Subtotal (`newTotal`, else `totalPrice`), Modification Fee (`modificationFee`, else
 *   `totalModificationCharge`), Paid (`amountAlreadyPaid`, "- " before it), Amount Payable
 *   (`amountPayable`): each when the answer has it
 * The amounts as the source's ("MYR 1,734.86"), the labels the site's translations. Null when the
 * answer has none of these.
 * @param {Object} answer
 * @param {string} productCode The change's product (its request's `ProductCode`)
 * @returns {{name: string, location: string, rows: [], total: {label: string, amount: string}|null,
 *   totalLines: {label: string, amount: string, discount: boolean}[],
 *   lines: {label: string, amount: string}[], cta: string}|null}
 */
function readChangeTotals(answer, productCode) {
  const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const first = (...values) => values.map(num).find(Number.isFinite) ?? NaN;
  const currency = String(answer?.currency || '').trim();
  const money = (v) => formatAmount(v, currency);
  const products = Array.isArray(answer?.products) ? answer.products : [];
  const service = products.find((p) => String(p?.productCode || '') === productCode) || products[0];
  const base = first(
    service?.itemPriceDetails?.productTotalPrice?.totalBasePrice,
    service?.itemTotalPrice,
  );
  const totalLines = (service?.itemPriceDetails?.discounts || [])
    .map((d) => ({ label: String(d?.name || '').trim(), value: num(d?.value) }))
    .filter((d) => d.label && Number.isFinite(d.value) && d.value > 0)
    .map((d) => ({ label: `${d.label}:`, amount: `- ${money(d.value)}`, discount: true }));
  const lines = [
    [translate('propertySubtotal'), first(answer?.newTotal, answer?.totalPrice)],
    [translate('editBookingModificationFee'), first(answer?.modificationFee, answer?.totalModificationCharge)],
    [translate('editBookingPaid'), first(answer?.amountAlreadyPaid), true],
    [translate('editBookingAmountPayable'), first(answer?.amountPayable)],
  ].filter(([, v]) => Number.isFinite(v))
    .map(([label, v, minus]) => ({ label, amount: minus ? `- ${money(v)}` : money(v) }));
  if (!lines.length && !Number.isFinite(base)) return null;
  return {
    name: '',
    location: '',
    rows: [],
    total: Number.isFinite(base) ? { label: `${translate('cartServiceTotal')}:`, amount: money(base) } : null,
    totalLines,
    lines,
    cta: '',
  };
}

/**
 * A summary label as compared ("Additional Services:" and "additional services" are the same).
 * @param {string} label
 * @returns {string}
 */
function labelKey(label) {
  return String(label || '').toLowerCase().replace(/[\s:：]/g, '');
}

/**
 * A POST to an API endpoint (JSON both ways): its answer, or a rejection when it fails, answers an
 * error or is cancelled.
 * @param {string} name An endpoints.js key
 * @param {object} body
 * @param {AbortSignal} signal
 * @returns {Promise<object>}
 */
function postJson(name, body, signal) {
  return fetch(apiUrl(name), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  }).then((res) => {
    if (!res.ok) throw new Error(`${name} ${res.status}`);
    return res.json();
  });
}

/**
 * Decorates the Edit Booking block: a member's booking to change (the source Edit Your Booking
 * page), from GetOrderDetail for the address's `bookingid`, with the member's login token: the
 * date, the start time and the service (the lounge's products for that time, GetServices), and
 * the additional services (the booked ones and the ones on sale for that time and service, the
 * add-ons API), with a
 * summary that follows the choices. Once something changed, Submit & Review Changes asks for a
 * confirmation; saving waits for the booking change API (the confirmation's button stays
 * disabled). Authors write the texts (Key | Text rows, see README).
 * @param {Element} block The Edit Booking block element
 */
export default function decorate(block) {
  const texts = readTexts(block);
  const text = (key) => texts.get(key.toLowerCase())?.textContent.trim() || '';
  const link = (key) => texts.get(key.toLowerCase())?.querySelector('a[href]');

  // the booking steps band, the current step (authored in bold) highlighted
  // (scripts/booking-steps.js, styles/booking-steps.css)
  const band = buildBookingSteps(texts.get('steps'), { label: text('heading'), phoneStep: text('phoneStep') });

  // the title, after the arrow back to the bookings list
  const heading = el('h1', 'edit-booking-title');
  const back = link('back');
  if (back) {
    const arrow = el('a', 'edit-booking-back');
    arrow.href = back.href;
    arrow.setAttribute('aria-label', back.textContent.trim() || back.href);
    heading.append(arrow);
  }
  heading.append(text('heading'));

  const message = el('p', 'edit-booking-message');
  message.setAttribute('role', 'status');
  message.hidden = true;
  const body = el('div', 'edit-booking-body');
  body.hidden = true;
  block.replaceChildren(band, heading, message, body);

  const showMessage = (content, retry) => {
    message.replaceChildren(content);
    if (retry) {
      const again = button('edit-booking-retry', translate('formRetry'));
      again.addEventListener('click', retry);
      message.append(' ', again);
    }
    message.hidden = false;
  };
  const orderId = bookingId();
  if (!orderId) {
    showMessage(text('notFound'));
    return;
  }
  // no login: the page's login check is already sending the visitor home
  if (!getToken()) return;

  /**
   * Builds the page from the GetOrderDetail answer.
   * @param {object} order
   */
  const fill = (order) => {
    const items = Array.isArray(order.orderItems) ? order.orderItems : [];
    const visit = groupItems(items)[0] || { main: items[0] || {}, addOns: [] };
    const { main: item, addOns: booked } = visit;
    // the booking's currency (its prices', else its payment's; else the order's own fields): the
    // services and add-ons ask in it (GetServices refuses a request without one)
    const currency = orderCurrency(order) || String(order.currencyCode || order.currency
      || item.currencyCode || '');
    const zone = loungeZone(order);
    // the lounge's airport code: the booking's own, else its lounge's detail's (GetPropertyDetail,
    // asked once): a booking doesn't always carry it, and the booking change needs it
    let airport = String(item.iataCode || '').trim().toUpperCase();
    const airportReady = (() => {
      if (airport || !item.propertyCode) return Promise.resolve(airport);
      const url = apiUrl('propertyDetail');
      url.searchParams.set('propertyCode', String(item.propertyCode));
      url.searchParams.set('currencyCode', currency || 'USD');
      url.searchParams.set('languageCode', getApiLanguage());
      return fetchJson(url.href, DETAIL_TIMEOUT_MS).then((json) => {
        airport = String(json?.propertyDetail?.iataCode || '').trim().toUpperCase();
        return airport;
      }).catch((error) => {
        // eslint-disable-next-line no-console
        console.warn('edit-booking: the lounge\'s airport code could not be read', error);
        return '';
      });
    })();
    const leadMinutes = (Number(item.propertyLeadTime) || 1) * 60;
    const start = String(item.startDate || '').match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    const guests = item.guestsCount || {};
    const adults = Number(guests.adult) || 0;
    const children = Number(guests.child) || 0;
    const address = [item.shortLocation, item.locationName].map((p) => String(p || '').trim()).filter(Boolean).join(', ');
    // the services to choose from: the booked one until GetServices answers for the time
    const bookedService = { code: item.productCode || 'booked', name: item.productDisplayName || item.productName || '' };
    let services = [bookedService];

    // the additional services by product code: the booked ones (their price as booked), then the
    // ones on sale for the chosen time and service (the add-ons API: their prices, stock,
    // description and image)
    const addOnCode = (addOn) => addOn.productCode || addOn.productDisplayName;
    const isPerPerson = (basedOn) => /person/i.test(String(basedOn || ''));
    const catalog = new Map(booked.map((addOn) => {
      const qty = Number(addOn.quantity) || 1;
      const rates = addOn.itemPriceDetails?.baseRate || [];
      const rate = (group) => {
        const r = rates.find((x) => x.groups === group);
        return r && Number(r.count) ? Number(r.price) / Number(r.count) : 0;
      };
      return [addOnCode(addOn), {
        name: addOn.productDisplayName || addOn.productName || '',
        basedOn: addOn.basedOn || '',
        unitPrice: itemPrice(addOn) / qty,
        adultPrice: rate('adult'),
        childPrice: rate('child'),
        // (for the booking change, until the add-ons API gives its own)
        serviceType: addOn.serviceType || '',
        serviceCode: addOn.serviceCode || '',
        catalogueCode: addOn.catalogueCode || '',
        booked: true,
      }];
    }));
    let addOnsUnavailable = false;

    // how much of an add-on is booked: per unit its quantity; per person the adults and children
    // it's for (its price groups' counts, else its quantity as adults)
    const bookedAmount = (addOn) => {
      const qty = Number(addOn.quantity) || 1;
      if (!isPerPerson(addOn.basedOn)) return { qty, adult: 0, child: 0 };
      const rates = addOn.itemPriceDetails?.baseRate || [];
      const countOf = (group) => Number(rates.find((x) => x.groups === group)?.count) || 0;
      const adult = countOf('adult');
      const child = countOf('child');
      if (adult || child) return { qty: 0, adult, child };
      return { qty: 0, adult: Math.min(qty, adults) || qty, child: 0 };
    };

    // the booking as booked, and as the visitor changes it (each add-on: { qty } per unit,
    // { adult, child } per person)
    const original = {
      day: start?.[1] || '',
      time: start?.[2] ? `${start[2]}${start[3]}` : '',
      service: bookedService.code,
      addOns: new Map(booked.map((addOn) => [addOnCode(addOn), bookedAmount(addOn)])),
    };
    const state = { ...original, addOns: new Map(original.addOns) };
    const serviceName = (code) => [...services, bookedService].find((x) => x.code === code)?.name || '';
    const guestsText = (withChildren) => [
      adults ? `${adults} ${text('adults') || ''}`.trim() : '',
      children || withChildren ? `${children} ${text('children') || ''}`.trim() : '',
    ].filter(Boolean).join(', ');

    // the times that can still be booked on a day: from today, the lounge's lead time (1 hour) on
    const bookable = (day, time) => {
      const now = loungeNow(zone);
      if (day < now.day) return false;
      return day > now.day || minutesOf(time) >= now.minutes + leadMinutes;
    };
    const timeSelect = (className) => {
      const select = el('select', className);
      TIMES.forEach((time) => {
        const option = el('option', '', time);
        option.value = time;
        select.append(option);
      });
      return select;
    };
    const fitTimes = (select, day) => {
      [...select.options].forEach((option) => { option.disabled = !bookable(day, option.value); });
    };
    const serviceSelects = [];
    const fillServices = (select) => {
      select.replaceChildren(...services.map((x) => {
        const option = el('option', '', x.name);
        option.value = x.code;
        return option;
      }));
    };
    const serviceSelect = (className) => {
      const select = el('select', className);
      fillServices(select);
      serviceSelects.push(select);
      return select;
    };
    const field = (label, control, className = '') => {
      count += 1;
      const wrap = el('div', `form-field edit-booking-field ${className}`.trim());
      const name = el('label', 'form-label', label);
      // (the field's own control: an input, a list, or the date's button)
      const own = 'input:not([type="hidden"]), select, button';
      const target = control.matches(own) ? control : control.querySelector(own);
      if (target) {
        target.id = target.id || `edit-booking-${count}`;
        name.htmlFor = target.id;
      }
      wrap.append(name, control);
      return wrap;
    };
    // the day picker, as Book Your Visit's (scripts/date-picker.js): the day as the source writes
    // it ("01-Dec-2026"), the source's calendar under it (from the lounge's today); always open in
    // the phones' popup
    const dayPicker = (name) => buildDatePicker({
      name, value: state.day, min: loungeNow(zone).day, format: dayText, prefix: 'edit-booking',
    });

    const main = el('div', 'edit-booking-main');
    const intro = texts.get('intro');
    if (intro) {
      const introBox = el('div', 'edit-booking-intro');
      introBox.append(...[...intro.childNodes].map((n) => n.cloneNode(true)));
      main.append(introBox);
    }

    // the lounge, an accordion (as the source's): its name and address fold its details away
    const lounge = el('div', 'edit-booking-lounge');
    const toggle = button('edit-booking-toggle');
    toggle.setAttribute('aria-expanded', 'true');
    // the lounge as the source names it: "Plaza Premium First (Near Gate 35, West Hall)"
    const loungeName = String(item.propertyName || '').trim() || [
      String(item.propertyDisplayName || '').trim(),
      item.shortLocation ? `(${String(item.shortLocation).trim()})` : '',
    ].filter(Boolean).join(' ');
    // (the summary's, once a change is confirmed: the lounge without its place, "Plaza Premium
    // Lounge", as the source's summary: its display name, else its name without the "(…)")
    const summaryName = String(item.propertyDisplayName || '').trim()
      || loungeName.replace(/\s*\([^)]*\)\s*$/, '');
    toggle.append(
      el('span', 'edit-booking-lounge-name', loungeName),
      el('span', 'edit-booking-lounge-address', address),
    );
    lounge.append(toggle);
    const panel = el('div', 'edit-booking-panel');
    count += 1;
    panel.id = `edit-booking-panel-${count}`;
    toggle.setAttribute('aria-controls', panel.id);
    // opening and folding slide, as the source's (its height from where it is to its full height
    // or to 0; at once with reduced motion). A click mid-slide turns it back from where it is
    const settle = () => {
      panel.classList.remove('is-sliding');
      panel.style.height = '';
      panel.classList.toggle('is-collapsed', toggle.getAttribute('aria-expanded') !== 'true');
    };
    panel.addEventListener('transitionend', (e) => {
      if (e.target === panel && e.propertyName === 'height') settle();
    });
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        settle();
        return;
      }
      const from = panel.classList.contains('is-collapsed') ? 0 : panel.getBoundingClientRect().height;
      panel.classList.remove('is-collapsed');
      panel.classList.add('is-sliding');
      panel.style.height = `${from}px`;
      // the start height applied before the end one, so the change slides
      // eslint-disable-next-line no-unused-expressions
      panel.offsetHeight;
      panel.style.height = open ? `${panel.scrollHeight}px` : '0px';
    });

    // from 992px: the form
    const form = el('form', 'form-fields edit-booking-form');
    form.addEventListener('submit', (e) => e.preventDefault());
    const date = dayPicker('date');
    // (the date's button in the form's pill, as the other fields)
    date.trigger.classList.add('form-input');
    const time = timeSelect('form-input form-select');
    const timeWrap = el('div', 'edit-booking-time');
    timeWrap.append(time, el('span', 'edit-booking-hrs', text('hours')));
    const guestPill = (value) => el('output', 'edit-booking-count', value);
    const childLabel = el('span', '', text('children'));
    const service = serviceSelect('form-input form-select');
    form.append(
      field(text('date'), date.element, 'width-half'),
      field(text('time'), timeWrap, 'width-half'),
      field(text('adults'), guestPill(adults), 'width-half'),
      field(text('children'), guestPill(children), 'width-half'),
      field(text('service'), service, 'width-half new-row'),
    );
    // the children's note in its label ("Complimentary for under 2 years old")
    const childField = form.children[3].querySelector('.form-label');
    if (text('childrenNote')) {
      childField.replaceChildren(childLabel, ' ', el('span', 'edit-booking-note', text('childrenNote')));
    }

    // below 992px: the choices as rows, each with Edit (a popup)
    const rows = el('dl', 'edit-booking-rows');
    const row = (label, editable) => {
      const line = el('div', 'edit-booking-row');
      const value = el('dd', 'edit-booking-row-value');
      line.append(el('dt', '', label), value);
      let edit;
      if (editable) {
        edit = button('edit-booking-edit', text('edit'));
        line.append(edit);
      }
      rows.append(line);
      return { value, edit };
    };
    const rowDate = row(text('summaryDate') || text('date'), true);
    const rowTime = row(text('summaryTime') || text('time'), true);
    const rowGuests = row(text('summaryGuests'), false);
    const rowService = row(text('summaryServices') || text('service'), true);
    // the details in a box of their own (its spacing kept while the panel's height slides)
    const panelBody = el('div', 'edit-booking-panel-body');
    panelBody.append(form, rows);
    panel.append(panelBody);
    lounge.append(panel);
    main.append(lounge);

    // the additional services: a title over a line, then one row per add-on with Add or Edit
    const extras = el('section', 'edit-booking-addons');
    const addOnList = el('ul', 'edit-booking-addon-list');
    const addOnNote = el('div', 'edit-booking-addons-note');
    const addOnActions = new Map();
    main.append(extras);

    // the booking change's refusal (the API's message, else the `saveError` text), over Submit &
    // Review as the source's
    const result = el('p', 'edit-booking-result');
    result.setAttribute('role', 'alert');
    result.hidden = true;
    const submit = button('button primary edit-booking-submit', text('submit'));
    submit.hidden = true;
    main.append(result, submit);

    // the summary, following the choices; once a change is confirmed, the confirmed booking's (the
    // answer's: the lounge's name and location, the rows)
    const summary = el('aside', 'edit-booking-summary');
    // (the lounge's name: only the confirmed answer's, as the source's, whose summary has it then)
    const sumName = el('p', 'edit-booking-summary-name');
    sumName.hidden = true;
    const sumLocation = el('p', 'edit-booking-summary-location', address);
    summary.append(el('h2', 'edit-booking-summary-title', text('summary')), sumName, sumLocation);
    const summaryRows = el('dl', 'edit-booking-summary-rows');
    const summaryRow = (label) => {
      const line = el('div', 'edit-booking-summary-row');
      const value = el('dd');
      line.append(el('dt', '', label), value);
      summaryRows.append(line);
      return value;
    };
    const sumDate = summaryRow(text('summaryDate'));
    const sumTime = summaryRow(text('summaryTime'));
    const sumGuests = summaryRow(text('summaryGuests'));
    const sumServices = summaryRow(text('summaryServices'));
    // the add-ons chosen, on their own row (as the source's "Additional Services:")
    const sumAddOns = summaryRow(translate('cartAdditionalServices'));
    summary.append(summaryRows);
    // after a confirmed change: its price lines (the API's: Service Total, Subtotal, Modification
    // Fee, Paid, Amount Payable…) and Check Out
    const prices = el('div', 'edit-booking-prices');
    prices.hidden = true;
    const said = el('p', 'visually-hidden');
    said.setAttribute('aria-live', 'polite');
    summary.append(prices, said);

    const timeValue = (value, node) => {
      node.replaceChildren(value);
      if (value && text('hours')) node.append(el('span', 'edit-booking-unit', text('hours')));
    };
    const NONE = { qty: 0, adult: 0, child: 0 };
    const amountOf = (code, map = state.addOns) => ({ ...NONE, ...map.get(code) });
    // how many: the quantity, or the adults and children together
    const qtyOf = (code, map = state.addOns) => {
      const { qty, adult, child } = amountOf(code, map);
      return qty + adult + child;
    };
    const sameAmount = (a, b) => a.qty === b.qty && a.adult === b.adult && a.child === b.child;
    const changed = () => state.day !== original.day || state.time !== original.time
      || state.service !== original.service
      || [...catalog.keys()]
        .some((code) => !sameAmount(amountOf(code), amountOf(code, original.addOns)));
    // what the visitor chose: the day, time and product, and each add-on's amount (none left
    // out). A confirmed change stays confirmed while these stay: an answer that comes after
    // Confirm (the add-ons or services read again, a price plan or the booked product's code
    // filled in) doesn't undo it
    const choiceKey = () => JSON.stringify([
      state.day,
      state.time,
      state.service === 'booked' ? String(item.productCode || '') : state.service,
      [...catalog.keys()].filter((code) => qtyOf(code) > 0).sort()
        .map((code) => [code, amountOf(code)]),
    ]);
    // an add-on's lines as the source writes them: "2x Name" per unit; per person one line a
    // group, "Adult(s):1x Name" (`spaced`, the summary's: "Adult(s): 1x Name")
    const amountLines = (code, map = state.addOns, spaced = false) => {
      const entry = catalog.get(code);
      const { qty, adult, child } = amountOf(code, map);
      if (!entry) return [];
      if (!isPerPerson(entry.basedOn)) return qty > 0 ? [`${qty}x ${entry.name}`] : [];
      const gap = spaced ? ' ' : '';
      return [[text('adults'), adult], [text('children'), child]]
        .filter(([, n]) => n > 0)
        .map(([label, n]) => `${label}:${gap}${n}x ${entry.name}`);
    };
    const addOnNodes = () => [...catalog.keys()]
      .flatMap((code) => amountLines(code, state.addOns, true))
      .map((line) => el('span', 'edit-booking-service', line));

    // the summary's rows from the confirmed change's answer (in its order: Date, Time, Guests,
    // Services, Additional Services; matched by label, else by place), a row it doesn't have
    // keeping the choices' value; its lounge name and location
    const SUMMARY_ROWS = [
      [sumDate, (values) => values[0]],
      [sumTime, (values, node) => timeValue(values[0], node)],
      [sumGuests, (values) => values.join(', ')],
      [sumServices, (values) => values.map((v) => el('span', 'edit-booking-service', v))],
      [sumAddOns, (values) => values.map((v) => el('span', 'edit-booking-service', v))],
    ];
    const showConfirmedRows = (answerSummary) => {
      const { name = '', location = '', rows: answerRows = [] } = answerSummary || {};
      sumName.textContent = name;
      sumName.hidden = !name;
      if (location) sumLocation.textContent = location;
      SUMMARY_ROWS.forEach(([node, show], index) => {
        const label = labelKey(node.previousElementSibling?.textContent);
        const answerRow = answerRows.find((r) => labelKey(r.label) === label)
          || (answerRows.length === SUMMARY_ROWS.length ? answerRows[index] : null);
        if (!answerRow) return;
        const shown = show(answerRow.values, node);
        if (shown !== undefined) node.replaceChildren(...[shown].flat());
        node.parentElement.hidden = false;
      });
    };

    // the page from the state: the form, the rows, the summary, the add-ons and Submit
    const refresh = () => {
      // a change after a confirmed one: the confirmed summary, its price lines and Check Out go,
      // Submit & Review again (the source's; its old price lines stay, these follow the choices)
      // eslint-disable-next-line no-use-before-define
      if (confirmed && confirmed.choice !== choiceKey()) clearConfirmed();
      if (date.input.value !== state.day) date.update({ value: state.day });
      fitTimes(time, state.day);
      time.value = state.time;
      serviceSelects.forEach((select) => { select.value = state.service; });
      rowDate.value.textContent = dayText(state.day);
      timeValue(state.time, rowTime.value);
      rowGuests.value.textContent = guestsText(true);
      rowService.value.textContent = serviceName(state.service);
      sumDate.textContent = dayText(state.day);
      timeValue(state.time, sumTime);
      sumGuests.textContent = guestsText(false);
      sumServices.replaceChildren(el('span', 'edit-booking-service', serviceName(state.service)));
      const chosen = addOnNodes();
      sumAddOns.replaceChildren(...chosen);
      sumAddOns.parentElement.hidden = !chosen.length;
      // each add-on's row: chosen (its amount shown, the source's selected look) or not; Edit once
      // booked or chosen, else Add
      addOnActions.forEach((action, code) => {
        const li = action.closest('.edit-booking-addon');
        const lines = amountLines(code);
        li?.classList.toggle('is-selected', lines.length > 0);
        li?.querySelector('.edit-booking-addon-detail')?.replaceChildren(...lines.flatMap((line, i) => (i ? [el('br'), line] : [line])));
        action.textContent = catalog.get(code)?.booked || qtyOf(code) > 0 ? text('edit') : text('add');
      });
      sumName.hidden = true;
      sumLocation.textContent = address;
      // the confirmed booking's summary (the answer's), while the change is the confirmed one
      // eslint-disable-next-line no-use-before-define
      if (confirmed) showConfirmedRows(confirmed.summary);
      // eslint-disable-next-line no-use-before-define
      submit.hidden = !changed() || !!confirmed;
    };

    /**
     * A popup (the site's modal): its title, its content, and a Confirm button.
     * @param {string} key
     * @param {string} title
     * @param {() => Node[]} nodes Its content, built on the first open (the modal is kept)
     * @param {HTMLElement} trigger
     * @param {{hiddenTitle?: boolean, styles?: string[]}} [options] hiddenTitle: the title for
     *   screen readers only (its bar shows just the close); styles: the dialog's classes
     */
    const popup = (key, title, nodes, trigger, options = {}) => openModal({
      key: `edit-booking-${key}-${orderId}`,
      trigger,
      content: () => {
        // the modal sits outside the block: its content in a box of the block's own (the form
        // styles for its fields)
        const box = el('div', 'form-fields edit-booking-popup');
        box.append(el('h2', options.hiddenTitle ? 'visually-hidden' : '', title), ...nodes());
        return Object.assign([box], { styles: options.styles });
      },
    });
    const confirmButton = (onConfirm) => {
      const ok = button('button primary edit-booking-confirm', text('confirm'));
      ok.addEventListener('click', () => {
        onConfirm();
        ok.closest('dialog')?.close();
      });
      return ok;
    };

    /**
     * A − value + stepper as the source's: a warm grey pill, − and + hidden at its limits (focus
     * moves to what's left).
     * @param {string} label
     * @returns {{line: HTMLElement, set: (value: number, min: number, max: number) => void,
     *   get: () => number, wrap: HTMLElement}}
     */
    const stepper = (label) => {
      const line = el('div', 'edit-booking-quantity');
      const name = el('span', 'edit-booking-quantity-label', label);
      count += 1;
      name.id = `edit-booking-qty-label-${count}`;
      const wrap = el('div', 'edit-booking-stepper');
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-labelledby', name.id);
      const minus = button('edit-booking-step edit-booking-minus', '−');
      const plus = button('edit-booking-step edit-booking-plus', '+');
      minus.setAttribute('aria-label', translate('propertyFewer', { group: label }));
      plus.setAttribute('aria-label', translate('propertyMoreOf', { group: label }));
      const value = el('output', 'edit-booking-qty', 0);
      value.tabIndex = -1;
      let now = 0;
      let low = 0;
      let high = 0;
      const set = (n, min = low, max = high) => {
        low = min;
        high = Math.max(min, max);
        now = Math.max(low, Math.min(high, n));
        value.value = String(now);
        const focused = document.activeElement;
        minus.hidden = now <= low;
        plus.hidden = now >= high;
        // a hidden button's focus goes to the other, else the value
        if (focused?.hidden && (focused === minus || focused === plus)) {
          const other = focused === minus ? plus : minus;
          (other.hidden ? value : other).focus();
        }
      };
      const step = (by) => {
        set(now + by);
        wrap.dispatchEvent(new CustomEvent('edit-booking:step', { bubbles: true, detail: { by } }));
      };
      minus.addEventListener('click', () => step(-1));
      plus.addEventListener('click', () => step(1));
      wrap.append(minus, value, plus);
      line.append(name, wrap);
      return {
        line, wrap, set, get: () => now,
      };
    };

    /**
     * An add-on's popup (built on its first open), as the source's: its name, description and
     * image, the quantity (per unit: from what's booked up to the stock) or the adults and children
     * it's for (per person: from what's booked up to the booking's guests, at most 2 children an
     * adult, with All Guests), the service total, and Edit or Add. A message under the quantity
     * says when its limit is reached.
     * @param {string} code
     * @returns {() => void} opens it
     */
    const addOnPopups = new Map();
    const addOnPopup = (code) => {
      if (addOnPopups.has(code)) return addOnPopups.get(code);
      const entry = catalog.get(code);
      const perPerson = isPerPerson(entry.basedOn);
      const lines = perPerson
        ? [stepper(translate('editBookingAddOnAdults')), stepper(translate('editBookingAddOnChildren'))]
        : [stepper(text('quantity'))];
      const quantities = el('div', 'edit-booking-quantities');
      quantities.append(...lines.map((l) => l.line));
      const note = el('p', 'edit-booking-quantity-message');
      note.setAttribute('role', 'alert');
      let noteTimer;
      const say = (words, brief = false) => {
        clearTimeout(noteTimer);
        note.textContent = words;
        if (brief) noteTimer = setTimeout(() => { note.textContent = ''; }, 3000);
      };
      const all = el('label', 'form-check-label edit-booking-all');
      const allBox = el('input', 'form-check-input');
      allBox.type = 'checkbox';
      all.prepend(allBox, ` ${text('allGuests')}`);

      // the limits: per person the booked adults and children at least, the booking's adults
      // (at most 9) and at most 2 children an adult (and the booking's children, at most 9); per
      // unit the booked quantity at least, the stock at most (no limit when it isn't known)
      const asBooked = () => amountOf(code, original.addOns);
      const adultMax = () => Math.min(adults, 9);
      const childMax = (adult) => Math.min(children, 2 * adult, 9);
      const unitMax = () => (entry.stock === undefined
        ? Infinity : Math.max(entry.stock, asBooked().qty));
      const setPeople = (adult, child) => {
        lines[0].set(adult, asBooked().adult, adultMax());
        lines[1].set(child, asBooked().child, childMax(lines[0].get()));
        allBox.checked = lines[0].get() === adultMax() && lines[1].get() === childMax(adultMax());
      };

      // the total as the source shows it: the currency and the amount with 2 decimals (per unit at
      // least one unit's price)
      const total = el('b', 'edit-booking-total');
      const updateTotal = () => {
        const amount = perPerson
          ? lines[0].get() * entry.adultPrice + lines[1].get() * entry.childPrice
          : (lines[0].get() || 1) * entry.unitPrice;
        total.textContent = `${entry.currency || currency} ${amount.toFixed(2)}`;
      };
      quantities.addEventListener('edit-booking:step', (e) => {
        if (perPerson) {
          setPeople(lines[0].get(), lines[1].get());
        } else if (e.detail.by > 0 && lines[0].get() >= unitMax()) {
          say(translate('editBookingMaxQuantity', { n: unitMax() }), true);
        } else say('');
        updateTotal();
      });
      allBox.addEventListener('change', () => {
        // (as the source's: ticking chooses every guest; unticking changes nothing)
        if (allBox.checked) setPeople(adultMax(), childMax(adultMax()));
        updateTotal();
      });

      const head = el('div', 'edit-booking-addon-head');
      const title = el('p', 'edit-booking-addon-title', entry.name);
      const description = el('div', 'edit-booking-addon-description');
      head.append(title, description);
      const image = el('img', 'edit-booking-addon-image');
      image.alt = entry.name;
      // (an image that doesn't load leaves no gap)
      image.addEventListener('error', () => { image.hidden = true; });
      const unit = el('p', 'edit-booking-addon-unit');
      const people = el('div', 'edit-booking-addon-people');
      people.append(quantities);
      if (perPerson && text('allGuests')) people.append(all);
      people.append(note);
      const save = button('edit-booking-addon-save');
      const foot = el('div', 'edit-booking-addon-foot');
      const totalLine = el('p', 'edit-booking-total-line');
      totalLine.append(el('span', '', text('serviceTotal')), ' ', total);
      totalLine.setAttribute('aria-live', 'polite');
      foot.append(totalLine, save);
      save.addEventListener('click', () => {
        if (!perPerson && lines[0].get() < asBooked().qty) {
          say(translate('editBookingMinQuantity', { n: asBooked().qty }));
          return;
        }
        state.addOns.set(code, perPerson
          ? { qty: 0, adult: lines[0].get(), child: lines[1].get() }
          : { qty: lines[0].get(), adult: 0, child: 0 });
        refresh();
        save.closest('dialog')?.close();
      });
      const open = () => {
        // the details as the latest answer gives them
        title.textContent = entry.name;
        description.replaceChildren(safeDescription(entry.description || ''));
        description.hidden = !entry.description;
        image.hidden = !entry.image;
        if (entry.image && image.getAttribute('src') !== entry.image) image.src = entry.image;
        unit.textContent = entry.unitLabel || '';
        unit.hidden = !entry.unitLabel;
        say('');
        // what's chosen so far; a new add-on starts at 1 (per person 1 adult)
        const chosen = amountOf(code);
        const fresh = qtyOf(code) === 0 && !entry.booked;
        if (perPerson) {
          setPeople(fresh ? Math.min(1, adultMax()) : chosen.adult, fresh ? 0 : chosen.child);
        } else lines[0].set(chosen.qty || 1, asBooked().qty, unitMax());
        save.textContent = entry.booked || qtyOf(code) > 0 ? text('edit') : text('add');
        updateTotal();
        popup(`addon-${code}`, entry.name, () => [head, image, unit, people, foot], addOnActions.get(code), {
          hiddenTitle: true, styles: ['edit-booking-addon-modal'],
        });
      };
      addOnPopups.set(code, open);
      return open;
    };

    // the add-ons' rows (the section shows when there are add-ons, or the note that they can't be
    // changed)
    const renderAddOns = () => {
      addOnActions.clear();
      addOnList.replaceChildren(...[...catalog].map(([code, entry]) => {
        const li = el('li', 'edit-booking-addon');
        const action = button('edit-booking-addon-button');
        action.addEventListener('click', () => addOnPopup(code)());
        addOnActions.set(code, action);
        // its name, what's chosen ("Adult(s):1x Shower - 30 Mins", filled in by refresh) and
        // Add or Edit
        li.append(el('span', 'edit-booking-addon-name', entry.name), el('span', 'edit-booking-addon-detail'), action);
        return li;
      }));
      // the note as authored (its link to customer service kept)
      const note = addOnsUnavailable ? texts.get('addonsunavailable') : null;
      addOnNote.replaceChildren(...[...(note?.childNodes || [])].map((n) => n.cloneNode(true)));
      extras.replaceChildren(el('h2', 'edit-booking-addons-title', text('additionalService')), el('hr'));
      if (note) extras.append(addOnNote);
      extras.append(addOnList);
      extras.hidden = !catalog.size && !note;
    };

    const startOf = () => `${state.day} ${state.time.slice(0, 2)}:${state.time.slice(2)}:00`;
    // the booking's location (the add-ons request's): its own field, else the one its catalogue
    // code names (PRD3341-Regular-PRPRTY816-LOUNGE-LCTN517-RTPLN3480); the API takes none too
    const locationCode = String(item.locationCode || '').trim()
      || String(item.catalogueCode || '').match(/-(LCTN\d+)-/i)?.[1] || '';

    // the add-ons on sale for the chosen day, time and service (the add-ons API, as Book Your
    // Visit: scripts/add-ons.js), for the booking's guests. An older answer that comes after a
    // newer request is ignored. The booked ones and those on sale are listed; one sold out and
    // not booked isn't. On a failure the list stays as it is (the booked add-ons)
    let addOnsAsked = 0;
    const loadAddOns = () => {
      addOnsAsked += 1;
      const asked = addOnsAsked;
      const productCode = state.service === 'booked' ? String(item.productCode || '') : state.service;
      fetchAddOns({
        productCode,
        locationCode,
        propertyCode: String(item.propertyCode || ''),
        currencyCode: currency,
        serviceCode: String(item.serviceCode || ''),
        iataCode: airport,
        startDateTime: startOf(),
        guests: { adult: adults, child: children },
      }).then(({ addons }) => {
        if (asked !== addOnsAsked) return;
        const list = addons.filter((x) => x.productCode
          && (!x.soldOut || catalog.get(x.productCode)?.booked));
        // the ones on sale before, not booked and no longer on sale, leave (and their quantity)
        [...catalog].forEach(([code, entry]) => {
          if (!entry.booked && !list.some((x) => x.productCode === code)) {
            catalog.delete(code);
            state.addOns.delete(code);
            addOnPopups.delete(code);
          }
        });
        list.forEach((x) => {
          const entry = catalog.get(x.productCode) || { booked: false };
          Object.assign(entry, {
            name: x.name || entry.name || x.productCode,
            basedOn: x.basedOn || (x.perPerson ? 'Per Person' : 'Per Unit'),
            // (the booking change's: as the service writes them)
            serviceType: x.serviceType || entry.serviceType || '',
            serviceCode: x.serviceCode || entry.serviceCode || '',
            // (per unit: the plan's price for one; per person: one adult's and one child's)
            unitPrice: x.perPerson ? (entry.unitPrice || 0) : x.price,
            adultPrice: x.perPerson ? x.adultPrice : (entry.adultPrice || 0),
            childPrice: x.perPerson ? x.childPrice : (entry.childPrice || 0),
            stock: x.soldOut ? 0 : x.stock,
            limit: x.limit,
            currency: x.currency,
            description: x.description,
            image: x.image,
            unitLabel: x.quantityLabel,
            // (for the booking change, when its API is in)
            catalogueCode: x.catalogueCode,
          });
          catalog.set(x.productCode, entry);
        });
        // none on sale for a booking with add-ons: the source's note that they can't be changed
        addOnsUnavailable = !list.length && booked.length > 0;
        renderAddOns();
        refresh();
      }).catch(() => { /* the booked add-ons only */ });
    };

    // the lounge's products for the chosen day and time (a newer request cancels an older one),
    // and its add-ons. On a failure the lists stay as they are (the booked service, the booked
    // add-ons)
    let pending;
    const loadOptions = () => {
      pending?.abort();
      pending = new AbortController();
      const { signal } = pending;
      const startDateTime = startOf();
      // the lounge: its property, and its airport or its location (the API takes either; the
      // booking may give only the location, in its catalogue code)
      const where = {
        propertyCode: String(item.propertyCode || ''),
        ...(airport ? { iataCode: airport } : {}),
        ...(locationCode ? { locationCode } : {}),
        currencyCode: currency,
      };
      const atBooking = state.day === original.day && state.time === original.time;

      postJson('propertyServices', { startDateTime, ...where }, signal).then((json) => {
        // a refusal comes as a 200 with an errorCode (or an error): said in the console, the
        // list kept (as the source's, which keeps its list)
        if (json?.errorCode || json?.error) {
          const why = json.message || json.error?.details?.downstreamMessage
            || json.error?.message || json.error;
          throw new Error(`GetServices ${json.errorCode || json.error?.code || ''}: ${why}`);
        }
        const list = Array.isArray(json?.items) ? json.items : [];
        const match = list.find((x) => x.serviceCode && x.serviceCode === item.serviceCode)
          || list.find((x) => String(x.serviceType).toUpperCase() === 'LOUNGE');
        // the API lists them in no fixed order: by length of stay (durationInMinutes), shortest
        // first, as Property Detail (a product before its bundle of the same length); those
        // without a duration after them, in the API's order
        const durationOf = (p) => {
          const n = Number(p.durationInMinutes);
          return Number.isFinite(n) && n > 0 ? n : Infinity;
        };
        const products = (match?.availableProducts || [])
          .filter((p) => p.productCode)
          .map((p, i) => ({
            code: p.productCode, name: p.displayName || p.productCode, minutes: durationOf(p), i,
          }))
          .sort((a, b) => (a.minutes === b.minutes ? 0 : a.minutes - b.minutes)
            || (Number.isFinite(a.minutes) ? a.name.length - b.name.length : 0)
            || a.i - b.i)
          .map(({ code, name }) => ({ code, name }));
        // the booked product stays on the list at the booked time
        if (atBooking && !products.some((p) => p.code === bookedService.code)) {
          products.unshift(bookedService);
        }
        if (!products.length) return;
        services = products;
        const before = state.service;
        if (!services.some((p) => p.code === state.service)) state.service = services[0].code;
        serviceSelects.forEach(fillServices);
        refresh();
        // the service moved to another product: its add-ons
        if (state.service !== before) loadAddOns();
      }).catch((error) => {
        // the list as it is
        // eslint-disable-next-line no-console
        if (!signal.aborted) console.warn('edit-booking: the services could not be loaded', error);
      });

      loadAddOns();
    };
    // the service changed (the form or the phone's popup): its add-ons
    const setService = (value) => {
      if (value === state.service) return;
      state.service = value;
      refresh();
      loadAddOns();
    };

    // a day changed: a start time no longer bookable moves to the first that is
    const setDay = (day) => {
      if (!day) return;
      state.day = day;
      if (!bookable(day, state.time)) {
        state.time = TIMES.find((t) => bookable(day, t)) || state.time;
      }
      refresh();
      loadOptions();
    };
    const setTime = (value) => {
      state.time = value;
      refresh();
      loadOptions();
    };

    date.input.addEventListener('change', () => setDay(date.input.value));
    time.addEventListener('change', () => setTime(time.value));
    service.addEventListener('change', () => setService(service.value));

    // the phone popups: date, time, service
    // (the phones' date: the day as text over the calendar, always open; Confirm applies it)
    const popDate = dayPicker('phone-date');
    popDate.element.classList.add('edit-booking-date-inline');
    rowDate.edit.addEventListener('click', () => {
      popDate.update({ value: state.day, min: loungeNow(zone).day });
      popup('date', text('date'), () => [
        popDate.element, confirmButton(() => setDay(popDate.input.value)),
      ], rowDate.edit, { styles: ['edit-booking-date-modal'] });
    });
    const popTime = timeSelect('form-input form-select');
    rowTime.edit.addEventListener('click', () => {
      fitTimes(popTime, state.day);
      popTime.value = state.time;
      popup('time', text('time'), () => [
        field(text('time'), popTime), confirmButton(() => setTime(popTime.value)),
      ], rowTime.edit);
    });
    const popService = serviceSelect('form-input form-select');
    rowService.edit.addEventListener('click', () => {
      popService.value = state.service;
      const title = text('lengthOfStay') || text('service');
      popup('service', title, () => [
        field(title, popService),
        confirmButton(() => setService(popService.value)),
      ], rowService.edit);
    });

    /**
     * The booking change (the API's `submitbookingchanges`), as the source's page sends it: the
     * booking, its chosen day, time and Service, the guests, and each add-on with something chosen
     * (per unit its quantity; per person its adults and children, as text).
     * @returns {Object}
     */
    const changeRequest = () => ({
      OrderId: orderId,
      StartDate: apiDay(state.day),
      StartTime: state.time,
      JourneyDetails: null,
      CurrentLoungePropertyCode: String(item.propertyCode || ''),
      IataCode: airport,
      CurrentLoungeDate: apiDay(state.day),
      CurrentLoungeTime: state.time,
      CurrentLoungeAdultCount: adults,
      CurrentLoungeChildCount: children,
      ServiceType: String(item.serviceType || ''),
      ServiceCode: String(item.serviceCode || ''),
      ProductCode: state.service === 'booked' ? String(item.productCode || '') : state.service,
      ProductCodeCatalogueCode: '',
      PromoCode: '',
      AdditionalServices: [...catalog].filter(([code]) => qtyOf(code) > 0).map(([code, entry]) => {
        const perPerson = isPerPerson(entry.basedOn);
        const { qty, adult, child } = amountOf(code);
        return {
          BasedOn: entry.basedOn || (perPerson ? 'Per Person' : 'Per Unit'),
          ServiceType: entry.serviceType || '',
          ServiceCode: entry.serviceCode || '',
          ProductCodeCatalogueCode: entry.catalogueCode || '',
          Quantity: perPerson ? 0 : qty,
          GuestsCount: perPerson ? { Adult: String(adult), Child: String(child) } : null,
        };
      }),
    });

    // the confirmed change while the page shows it: its request as sent and accepted (`request`,
    // what Check Out goes on with: the confirmed change, not the booking as it was), the choices
    // it was made from (`choice`, choiceKey: a change of these undoes it) and the answer's summary
    // (`summary`, null when the answer had none to read)
    let confirmed = null;
    const clearConfirmed = () => {
      confirmed = null;
      prices.replaceChildren();
      prices.hidden = true;
      summary.classList.remove('is-confirmed');
    };
    // its price lines in the summary, then Check Out (inactive until its API is known: the
    // confirmed request kept on it; the optional `checkoutPending` text under it)
    const showConfirmed = (change) => {
      const line = (l, className) => {
        const priceRow = el('div', className);
        priceRow.append(el('span', 'edit-booking-price-label', l.label), el('span', 'edit-booking-price-amount', l.amount));
        // (an amount taken off, e.g. what was paid: as the source's, in maroon)
        if (/^\s*-/.test(l.amount)) priceRow.classList.add('is-deduction');
        return priceRow;
      };
      const nodes = [];
      if (change?.total) nodes.push(line(change.total, 'edit-booking-price-total'));
      // (under the total, in its box: a discount, its amount maroon, as the source's)
      nodes.push(...(change?.totalLines || []).map((l) => {
        const subRow = line(l, 'edit-booking-price-sub');
        subRow.classList.remove('is-deduction');
        subRow.classList.toggle('is-discount', l.discount);
        return subRow;
      }));
      nodes.push(...(change?.lines || []).map((l) => line(l, 'edit-booking-price')));
      const checkout = button('button primary edit-booking-checkout', change?.cta || translate('cartCheckout'));
      checkout.disabled = true;
      checkout.setAttribute('aria-disabled', 'true');
      // (an optional note while Check Out has no action yet: `checkoutPending`, also its
      // description)
      if (text('checkoutPending')) {
        const note = el('p', 'edit-booking-checkout-note', text('checkoutPending'));
        note.id = `${orderId}-checkout-note`;
        checkout.setAttribute('aria-describedby', note.id);
        nodes.push(checkout, note);
      } else {
        nodes.push(checkout);
      }
      prices.replaceChildren(...nodes);
      prices.hidden = false;
      summary.classList.add('is-confirmed');
    };
    // the confirmed change Check Out goes on with (for its API, once known): the request as sent
    // and accepted
    block.editBookingConfirmed = () => (confirmed ? JSON.parse(confirmed.request) : null);
    const showResult = (words) => {
      result.textContent = words;
      result.hidden = !words;
      if (words) {
        const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        result.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
      }
    };

    // Submit & Review Changes: the changes, old → new, to confirm; Confirm sends them
    const changesList = el('ul', 'edit-booking-changes');
    const cancel = button('button secondary edit-booking-cancel', text('cancel'));
    cancel.addEventListener('click', () => cancel.closest('dialog')?.close());
    const send = button('button primary edit-booking-send', text('confirm'));
    const actions = el('p', 'edit-booking-confirm-actions');
    actions.append(cancel, send);
    const confirmNodes = [
      el('p', 'edit-booking-confirm-text', text('confirmText')),
      changesList,
      actions,
    ];

    // Confirm: the change sent once (a second press while it's on its way does nothing), behind
    // the site's loader. Accepted: the popup closes and the summary shows its price lines and
    // Check Out. Refused (the API's `success` false, its `message` or `error`), failed or
    // unanswered: the popup closes and that text (else the `saveError` text, else the site's)
    // shows over Submit & Review, the choices kept.
    // A refused login (401, 403) logs out
    let sending = false;
    send.addEventListener('click', async () => {
      if (sending || !changed()) return;
      sending = true;
      send.disabled = true;
      const popupBox = send.closest('.modal-content');
      popupBox?.setAttribute('aria-busy', 'true');
      showLoader();
      showResult('');
      // (the airport code first, when it's still being read)
      await airportReady;
      const request = changeRequest();
      // (what was chosen when it was sent)
      const choice = choiceKey();
      let answer = null;
      let refused = false;
      try {
        const res = await fetch(apiUrl('submitBookingChanges'), {
          method: 'POST',
          headers: { ...authHeaders(), 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(request),
        });
        if ([401, 403].includes(res.status)) {
          refused = true;
          logout();
          return;
        }
        answer = await res.json().catch(() => null);
        if (!res.ok) answer = { ...answer, success: false };
      } catch {
        answer = null;
      } finally {
        if (!refused) {
          hideLoader();
          popupBox?.removeAttribute('aria-busy');
          sending = false;
          send.disabled = false;
          send.closest('dialog')?.close();
        }
      }
      // accepted: the confirmed booking's summary and Check Out. The answer's `html` (the source's
      // Booking Summary: its rows, its price lines) when it has one; else its data (ppg-app's:
      // the amounts, the rows staying the choices', what was sent), the lounge named as the
      // source's summary names it (the booking's lounge). An answer with neither still confirms
      // the change: the choices' rows, no price lines, Check Out
      if (answer?.success === true) {
        const change = readChangeSummary(answer.html)
          || readChangeTotals(answer, request.ProductCode);
        if (change && !change.name) change.name = summaryName;
        if (!change) {
          // eslint-disable-next-line no-console
          console.warn('edit-booking: the change was saved, but its answer has no summary to show', answer);
        }
        confirmed = { request: JSON.stringify(request), choice, summary: change };
        showConfirmed(change);
        said.textContent = String(answer.message || '');
        refresh();
        return;
      }
      // eslint-disable-next-line no-console
      console.warn('edit-booking: the change was not saved', answer);
      // the API's own words: its `message`, else its `error` (a text, or `{ message }`)
      const why = [answer?.message, answer?.error?.message, answer?.error]
        .find((x) => typeof x === 'string' && x.trim());
      showResult(why?.trim() || text('saveError') || translate('formError'));
    });
    submit.addEventListener('click', () => {
      const lines = [];
      if (state.day !== original.day) lines.push([text('summaryDate'), dayText(original.day), dayText(state.day)]);
      if (state.time !== original.time) lines.push([text('summaryTime'), original.time, state.time]);
      if (state.service !== original.service) lines.push([text('summaryServices'), serviceName(original.service), serviceName(state.service)]);
      catalog.forEach((entry, code) => {
        const before = amountOf(code, original.addOns);
        const after = amountOf(code);
        if (sameAmount(before, after)) return;
        // per person: the adults and children ("2, 0 → 3, 1" as "Adult(s) 2, Child(ren) 0")
        const shown = (amount) => (isPerPerson(entry.basedOn)
          ? `${text('adults')} ${amount.adult}, ${text('children')} ${amount.child}`
          : amount.qty);
        lines.push([`${entry.name}:`, shown(before), shown(after)]);
      });
      changesList.replaceChildren(...lines.map(([label, before, after]) => {
        const li = el('li');
        li.append(el('span', 'edit-booking-change-label', label), ` ${before} → `, el('b', '', after));
        return li;
      }));
      send.disabled = sending || !changed();
      popup('confirm', text('confirmTitle'), () => confirmNodes, submit);
    });

    renderAddOns();
    refresh();
    loadOptions();
    const layout = el('div', 'edit-booking-layout');
    layout.append(main, summary);
    body.replaceChildren(layout);
    body.hidden = false;
  };

  // the site's full-page loader until the booking is in; a refused token logs out and goes home
  const loader = bookingLoader();
  const load = () => {
    loader.start();
    showMessage(text('loading'));
    block.setAttribute('aria-busy', 'true');
    fetchOrder(orderId)
      .then((order) => {
        if (!order) return;
        fill(order);
        message.hidden = true;
        block.removeAttribute('aria-busy');
        loader.done();
      })
      .catch((error) => {
        loader.done();
        block.removeAttribute('aria-busy');
        if (error.notFound) showMessage(text('notFound'));
        else showMessage(text('error'), load);
      });
  };
  load();
}
