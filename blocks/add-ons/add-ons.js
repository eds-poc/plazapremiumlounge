import { addOnsRequest, fetchAddOns } from '../../scripts/add-ons.js';
import { formatAmount } from '../../scripts/cart-summary.js';
import { getCart, onCartChange } from '../../scripts/cart-state.js';
import { readCart, setAddon, upgradeLounge } from '../../scripts/cart.js';
import { trackCartAdd, trackCartRemove } from '../../scripts/gtag-datalayer.js';
import { translate } from '../../scripts/i18n.js';
import { openModal } from '../../scripts/modal-dialog.js';
import { buildFeatures, loadPropertyCardStyles } from '../../scripts/property-card.js';
import { safeHtml } from '../../scripts/properties.js';
import { hideLoader, showLoader } from '../../scripts/scripts.js';

/*
 * Add-ons: the source's Book Your Visit "Additional Services" and "Upgrade Your Lounge
 * Experience", what can be added to the cart's lounge visit or what it can become
 * (scripts/add-ons.js: the booking system's add-ons API).
 * - Each add-on: its name and Add, which opens its pop-up (its description and image, the quantity
 *   from 1 to its maximum, the service total, Add); one in the cart shows "2x …" and Remove (after
 *   the source's confirmation). Per-person add-ons aren't shown yet (none in the API's answers).
 * - Each upgrade: a card (the lounge's photo, name and location, the price for the visit's guests,
 *   the product, the lounge's features, Learn more, Upgrade); Upgrade asks the source's "Smart
 *   choice!" confirmation, then the cart's lounge becomes the upgrade (Book Your Visit's
 *   `add-ons:upgrade`: the visit's date and time saved with it, then the page again, as staging's).
 * Both follow the visit's date and time chosen on the page (Book Your Visit's
 * `book-your-visit:change`); while the service is asked again, the shown ones wait (aria-busy).
 * Nothing to offer, no lounge in the cart, or the service failing: the block takes no space.
 */

/**
 * The block's texts (Key | Text rows), and what shows without a row.
 * @returns {Object<string, string>}
 */
function defaultTexts() {
  return {
    title: 'Additional Services',
    add: 'Add',
    remove: 'Remove',
    quantity: 'Quantity',
    total: 'Service total',
    failed: 'Unable to add service. Please try again.',
    upgradetitle: 'Upgrade Your Lounge Experience',
    upgradeintro: 'Get a relaxing ambiance, personalised service, exquisite dining at Plaza Premium First',
    upgrade: translate('addOnsUpgrade'),
    soldout: translate('addOnsSoldOut'),
    unavailable: translate('addOnsUnavailable'),
    error: translate('addOnsError'),
    nowsoldout: translate('addOnsNowSoldOut'),
    onlyleft: translate('addOnsOnlyLeft'),
    pricechanged: translate('addOnsPriceChanged'),
    learnmore: translate('addOnsLearnMore'),
    upgradeconfirmtitle: 'Smart choice!',
    upgradeconfirm: 'You have chosen to upgrade to {name}.',
    upgradeproceed: 'Please confirm to proceed.',
    upgradefailed: 'An error occurred. Please try again.',
  };
}

let count = 0;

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
 * The block's authored texts (Key | Text rows).
 * @param {Element} block
 * @returns {Object<string, string>}
 */
function readTexts(block) {
  const texts = defaultTexts();
  [...block.children].forEach((row) => {
    const [keyCell, valueCell] = row.children;
    const key = keyCell?.textContent.trim().toLowerCase().replace(/\s+/g, '');
    if (key in texts && valueCell?.textContent.trim()) texts[key] = valueCell.textContent.trim();
  });
  return texts;
}

/**
 * A button.
 * @param {string} label
 * @param {string} className
 * @returns {HTMLButtonElement}
 */
function button(label, className) {
  const b = el('button', className, label);
  b.type = 'button';
  return b;
}

/**
 * Decorates the Add-ons block.
 * @param {Element} block
 */
export default function decorate(block) {
  count += 1;
  const uid = `add-ons-${count}`;
  const texts = readTexts(block);
  const wrapper = block.closest('.add-ons-wrapper') || block;
  const title = el('h2', 'add-ons-title', texts.title);
  title.id = `${uid}-title`;
  const list = el('ul', 'add-ons-list');
  list.setAttribute('aria-labelledby', title.id);
  // the upgrades: their heading with its line, then the cards
  const upgradesBox = el('section', 'add-ons-upgrades');
  const upgradesTitle = el('h2', 'add-ons-upgrades-title', texts.upgradetitle);
  upgradesTitle.id = `${uid}-upgrades-title`;
  upgradesBox.setAttribute('aria-labelledby', upgradesTitle.id);
  const upgradesList = el('ul', 'add-ons-upgrades-list');
  upgradesBox.append(upgradesTitle, el('p', 'add-ons-upgrades-intro', texts.upgradeintro), upgradesList);
  // the add-ons (their own panel on phones, as the source's) and the upgrades
  const services = el('div', 'add-ons-services');
  // while the service is first asked (placeholder rows; "Loading…" for screen readers), or when it
  // failed: its message and Try again
  const status = el('div', 'add-ons-status');
  status.setAttribute('role', 'status');
  // (focus goes back to the title when Try again is pressed and the button goes)
  title.tabIndex = -1;
  services.append(title, list, status);
  block.replaceChildren(services, upgradesBox);
  wrapper.hidden = true;

  let items = [];
  let upgrades = [];
  // ready (the answer shown), loading (the service asked), failed (it couldn't be read)
  let phase = 'ready';
  // the add-ons service's last request (the visit's lounge, start and guests), for the re-check
  let asking = null;
  let start = '';
  let asked = 0;

  // the cart's lounge; in the block library, its sample visit only (the author's own cart is
  // neither shown nor changed there)
  const library = window.location.pathname.includes('/docs/library/');
  let fromPage = null;
  const lounge = () => (library ? fromPage?.line
    : getCart()?.lines.find((l) => l.kind !== 'pass')) || null;
  // a cart's add-on and a listed one: the same product (its price plan can be another one at
  // another time, e.g. another lounge's in stock), else the same catalogue code
  const same = (addon, item) => (addon.productCode && addon.productCode === item.productCode)
    || addon.catalogueCode === item.catalogueCode;
  const inCart = (item) => (lounge()?.addons || []).find((a) => same(a, item));
  // the cart's add-ons the service's answer doesn't list (not offered at the chosen time)
  const unlisted = () => (lounge()?.addons || [])
    .filter((a) => !items.some((item) => same(a, item)));

  /**
   * Saves an add-on's quantity (0 takes it out), behind the site's loader.
   * @param {Object} item
   * @param {number} quantity
   * @returns {Promise<boolean>}
   */
  const save = async (item, quantity) => {
    // (the block library's sample: nothing saved, the pop-up closes)
    if (library) return true;
    showLoader();
    // the cart as it is: a removed add-on is gone after (for GA4's remove_from_cart)
    const cartBeforeSave = getCart();
    try {
      const result = await setAddon({
        catalogueCode: item.catalogueCode, name: item.name, quantity,
      });
      const saved = result.status === 'updated';
      // GA4's add_to_cart for an add-on put in, with it alone, as the cart has it after;
      // remove_from_cart for one taken out, as the cart had it
      const cartOfIt = quantity > 0 ? result.cart : cartBeforeSave;
      const line = saved && cartOfIt?.lines.find((l) => l.kind !== 'pass');
      const addon = line?.addons?.find((a) => a.catalogueCode === item.catalogueCode);
      if (addon && quantity > 0) {
        trackCartAdd(result.cart, [{ line, quantity, addon }], 'view_cart_page');
      } else if (addon) {
        trackCartRemove(cartBeforeSave, [{ line, quantity: addon.quantity, addon }]);
      }
      return saved;
    } finally {
      hideLoader();
    }
  };

  /**
   * An add-on's pop-up: its name, description and image, the quantity (1 to its maximum) with the
   * service total, then Add.
   * @param {Object} item
   * @param {HTMLElement} trigger
   */
  /**
   * The add-on as the service has it now (asked fresh, not the answer kept: its stock may have
   * gone since the list showed), with the list drawn again from that answer once the pop-up closes.
   * When the service can't be read, the add-on as shown (`unchecked`: the cart then decides).
   * @param {Object} item
   * @param {HTMLDialogElement} dialog
   * @returns {Promise<{item: Object|null, unchecked?: boolean}>} item null: no longer offered
   */
  const recheck = async (item, dialog) => {
    if (library || !asking) return { item, unchecked: true };
    try {
      const found = await fetchAddOns(asking, { fresh: true });
      items = found.addons.filter((x) => !x.perPerson);
      ({ upgrades } = found);
      // (redrawn after the pop-up: its trigger stays for the focus to go back to)
      // eslint-disable-next-line no-use-before-define
      dialog?.addEventListener('close', () => render(), { once: true });
      return { item: items.find((x) => x.productCode === item.productCode) || null };
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('add-ons: the stock could not be checked again; the cart decides', error);
      return { item, unchecked: true };
    }
  };

  const openAdd = (item, trigger) => {
    let quantity = 1;
    const box = el('div', 'add-ons-popup');
    // (the dialog's title, for screen readers: its bar shows only the close, as the source's)
    const heading = el('h2', 'visually-hidden', item.name);
    const name = el('p', 'add-ons-popup-name', item.name);
    const description = el('div', 'add-ons-popup-description');
    description.append(safeHtml(item.description, { blocks: true }));
    box.append(heading, name, description);
    if (item.image) {
      const img = el('img', 'add-ons-popup-image');
      img.src = item.image;
      img.alt = '';
      img.loading = 'lazy';
      // (an image that doesn't load leaves no gap)
      img.addEventListener('error', () => img.remove());
      box.append(img);
    }
    const qtyRow = el('div', 'add-ons-popup-quantity');
    const qtyId = `${uid}-qty-${item.productCode}`;
    const label = el('label', 'add-ons-popup-label', texts.quantity);
    label.htmlFor = qtyId;
    const stepper = el('div', 'add-ons-stepper');
    const minus = button('−', 'add-ons-step add-ons-minus');
    const plus = button('+', 'add-ons-step add-ons-plus');
    minus.setAttribute('aria-label', `${texts.quantity} −`);
    plus.setAttribute('aria-label', `${texts.quantity} +`);
    const input = el('input', 'add-ons-qty');
    input.id = qtyId;
    input.type = 'text';
    input.inputMode = 'numeric';
    input.readOnly = true;
    input.value = '1';
    stepper.append(minus, input, plus);
    qtyRow.append(label, stepper);
    const foot = el('div', 'add-ons-popup-foot');
    const total = el('p', 'add-ons-popup-total');
    const amount = el('strong', 'add-ons-popup-amount');
    total.append(`${texts.total}: `, amount);
    total.setAttribute('aria-live', 'polite');
    const add = button(texts.add, 'add-ons-popup-add');
    const error = el('p', 'add-ons-popup-error');
    error.setAttribute('role', 'alert');
    foot.append(total, add);
    box.append(qtyRow, foot, error);
    const update = () => {
      input.value = String(quantity);
      amount.textContent = formatAmount(item.price * quantity, item.currency);
      minus.disabled = quantity <= 1;
      plus.disabled = quantity >= item.max;
    };
    minus.addEventListener('click', () => { quantity = Math.max(1, quantity - 1); update(); });
    plus.addEventListener('click', () => { quantity = Math.min(item.max, quantity + 1); update(); });
    update();
    openModal({
      key: `${uid}-${item.catalogueCode}-${Date.now()}`,
      trigger,
      content: () => Object.assign([box], { styles: ['add-ons-modal'] }),
    }).then((dialog) => {
      add.addEventListener('click', async () => {
        error.textContent = '';
        add.disabled = true;
        // the stock again first, as it may have gone since the list showed (behind the loader)
        showLoader();
        const { item: now, unchecked } = await recheck(item, dialog);
        hideLoader();
        if (!unchecked) {
          // sold out (or no longer offered) meanwhile: said, nothing saved, Add and + off
          if (!now || now.soldOut) {
            error.textContent = texts.nowsoldout;
            plus.disabled = true;
            minus.disabled = true;
            return;
          }
          // fewer left than chosen: the quantity brought down to them, said; Add again to add
          if (quantity > now.max) {
            item.max = now.max;
            quantity = now.max;
            update();
            error.textContent = texts.onlyleft.replace('{n}', now.max);
            add.disabled = false;
            return;
          }
          // another price meanwhile: the new one shown; Add again to add at it (the same price
          // under another price plan, e.g. another lounge's in stock: that one, without a word)
          if (now.price !== item.price) {
            Object.assign(item, {
              price: now.price,
              currency: now.currency,
              catalogueCode: now.catalogueCode,
              max: now.max,
            });
            update();
            error.textContent = texts.pricechanged;
            add.disabled = false;
            return;
          }
          Object.assign(item, { catalogueCode: now.catalogueCode, max: now.max });
          update();
        }
        const ok = await save(item, quantity);
        add.disabled = false;
        if (ok) dialog?.close();
        else error.textContent = texts.failed;
      });
    });
  };

  /**
   * The source's remove confirmation: "Would you like to remove this order from the shopping
   * cart?" with the add-on's name, Cancel and Yes.
   * @param {Object} item
   * @param {HTMLElement} trigger
   */
  const openRemove = (item, trigger) => {
    const box = el('div', 'add-ons-confirm');
    box.append(el('p', 'add-ons-confirm-text', translate('cartRemoveConfirm')), el('p', 'add-ons-confirm-name', item.name));
    const actions = el('div', 'add-ons-confirm-actions');
    const cancel = button(translate('cartCancel'), 'button primary add-ons-cancel');
    const yes = button(translate('cartYes'), 'button secondary add-ons-yes');
    actions.append(cancel, yes);
    box.append(actions);
    openModal({
      key: `${uid}-remove-${item.catalogueCode}-${Date.now()}`,
      trigger,
      content: () => Object.assign([box], { styles: ['add-ons-modal', 'add-ons-confirm-modal'] }),
    }).then((dialog) => {
      cancel.addEventListener('click', () => dialog?.close());
      yes.addEventListener('click', async () => {
        dialog?.close();
        await save(item, 0);
      });
    });
  };

  /**
   * The source's upgrade confirmation: "Smart choice!", "You have chosen to upgrade to {lounge -
   * product}. Please confirm to proceed.", Cancel and Confirm. Confirm: Book Your Visit saves the
   * visit as the upgrade and loads the page again (`add-ons:upgrade`); without it on the page, the
   * cart's lounge alone becomes the upgrade. In the block library, nothing is saved.
   * @param {Object} item The upgrade
   * @param {HTMLElement} trigger
   */
  const openUpgrade = (item, trigger) => {
    const box = el('div', 'add-ons-confirm add-ons-upgrade-confirm');
    const choice = [item.name, item.product].filter(Boolean).join(' - ');
    const [before, after = ''] = texts.upgradeconfirm.split('{name}');
    const message = el('p', 'add-ons-confirm-text');
    message.append(before, el('strong', 'add-ons-confirm-choice', choice), after);
    const error = el('p', 'add-ons-popup-error');
    error.setAttribute('role', 'alert');
    box.append(el('h2', '', texts.upgradeconfirmtitle), message, el('p', 'add-ons-confirm-text', texts.upgradeproceed), error);
    const actions = el('div', 'add-ons-confirm-actions');
    const cancel = button(translate('cartCancel'), 'button primary add-ons-cancel');
    const yes = button(translate('cartConfirm'), 'button secondary add-ons-yes');
    actions.append(cancel, yes);
    box.append(actions);
    openModal({
      key: `${uid}-upgrade-${item.catalogueCode}-${Date.now()}`,
      trigger,
      content: () => Object.assign([box], { styles: ['add-ons-modal', 'add-ons-confirm-modal', 'add-ons-upgrade-modal'] }),
    }).then((dialog) => {
      cancel.addEventListener('click', () => dialog?.close());
      yes.addEventListener('click', async () => {
        error.textContent = '';
        if (library) {
          dialog?.close();
          return;
        }
        yes.disabled = true;
        const event = new CustomEvent('add-ons:upgrade', {
          cancelable: true, detail: { catalogueCode: item.catalogueCode, upgrade: item },
        });
        document.dispatchEvent(event);
        let result;
        if (event.defaultPrevented && event.detail.result) {
          // Book Your Visit: { ok } (it then loads the page again), or { ok: false, message }
          result = await event.detail.result;
        } else {
          showLoader();
          const saved = await upgradeLounge({ catalogueCode: item.catalogueCode, start });
          hideLoader();
          result = { ok: saved.status === 'updated' };
          if (result.ok) dialog?.close();
        }
        yes.disabled = false;
        if (!result?.ok) error.textContent = result?.message || texts.upgradefailed;
      });
    });
  };

  /**
   * An upgrade's card, as the source's: the lounge's photo; its name with its location, and the
   * price; the product; the lounge's features (the first five, "+N more"); Learn more (the
   * lounge's description); Upgrade.
   * @param {Object} item
   * @param {number} index
   * @returns {HTMLLIElement}
   */
  const upgradeCard = (item, index) => {
    const li = el('li', 'add-ons-upgrade');
    const photo = el('div', 'add-ons-upgrade-photo');
    if (item.image) {
      const img = el('img', 'add-ons-upgrade-image');
      img.src = item.image;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove());
      photo.append(img);
    }
    const body = el('div', 'add-ons-upgrade-body');
    const top = el('div', 'add-ons-upgrade-top');
    const name = el('h3', 'add-ons-upgrade-name', item.name);
    if (item.place) name.append(el('span', 'add-ons-upgrade-place', item.place));
    // (the price as the source's card: "HKD 1110.00", no thousands separator)
    const price = Number.isFinite(item.price) ? item.price.toFixed(2) : '';
    top.append(name, el('p', 'add-ons-upgrade-price', [item.currency, price].filter(Boolean).join(' ')));
    body.append(top, el('p', 'add-ons-upgrade-product', item.product));
    // the features under a dashed line (the line also without features, as the source's); the
    // tags flow as words, a space apart
    const features = el('div', 'add-ons-upgrade-features');
    if (item.features.length) {
      const tags = buildFeatures(item.features.map((label) => ({ label })), `${uid}-upgrade-${index}-features`);
      [...tags.children].slice(1).forEach((tag) => tag.before(' '));
      features.append(tags);
    }
    body.append(features);
    if (item.description) {
      const more = button(texts.learnmore, 'add-ons-upgrade-learn');
      const details = el('div', 'add-ons-upgrade-description');
      details.id = `${uid}-upgrade-${index}-details`;
      details.hidden = true;
      details.append(safeHtml(item.description, { blocks: true }));
      more.setAttribute('aria-expanded', 'false');
      more.setAttribute('aria-controls', details.id);
      more.addEventListener('click', () => {
        details.hidden = !details.hidden;
        more.setAttribute('aria-expanded', String(!details.hidden));
      });
      body.append(more, details);
    }
    const choose = button(texts.upgrade, 'add-ons-upgrade-button');
    choose.setAttribute('aria-label', `${texts.upgrade}: ${[item.name, item.product].filter(Boolean).join(' - ')}`);
    choose.setAttribute('aria-haspopup', 'dialog');
    choose.addEventListener('click', () => openUpgrade(item, choose));
    body.append(choose);
    li.append(photo, body);
    return li;
  };

  /**
   * A placeholder row while the add-ons are first asked for: the name's and the button's places,
   * shimmering (the site's .skeleton), as the rows to come.
   * @returns {HTMLLIElement}
   */
  const placeholder = () => {
    const li = el('li', 'add-ons-item add-ons-placeholder');
    li.setAttribute('aria-hidden', 'true');
    li.append(el('span', 'skeleton add-ons-bone add-ons-bone-name'), el('span', 'skeleton add-ons-bone add-ons-bone-button'));
    return li;
  };

  const render = () => {
    status.replaceChildren();
    // the service failed: the add-ons' title, the message and Try again; no upgrades
    if (phase === 'failed') {
      list.replaceChildren();
      const again = button(translate('propertyRetry'), 'button secondary add-ons-retry');
      again.addEventListener('click', () => {
        title.focus({ preventScroll: true });
        // eslint-disable-next-line no-use-before-define
        load();
      });
      status.append(el('p', 'add-ons-message', texts.error), again);
      services.hidden = false;
      upgradesBox.hidden = true;
      wrapper.hidden = false;
      return;
    }
    // first asked (nothing shown yet): placeholder rows under the title
    if (phase === 'loading' && !items.length && !upgrades.length) {
      list.replaceChildren(placeholder(), placeholder());
      status.append(el('span', 'visually-hidden', translate('propertyLoading')));
      services.hidden = false;
      upgradesBox.hidden = true;
      wrapper.hidden = false;
      return;
    }
    const rows = items.map((item) => {
      const added = inCart(item);
      const li = el('li', `add-ons-item${added ? ' is-added' : ''}`);
      const text = el('div', 'add-ons-item-text');
      text.append(el('span', 'add-ons-item-name', item.name));
      if (added) text.append(el('span', 'add-ons-item-detail', `${added.quantity}x ${item.name}`));
      // sold out (and not in the cart): Sold Out in place of Add, greyed and off, as PPL2 staging's
      // sold-out button; one in the cart keeps its Remove
      if (item.soldOut && !added) {
        li.classList.add('is-sold-out');
        const sold = button(texts.soldout, 'add-ons-item-button is-sold-out');
        sold.disabled = true;
        sold.setAttribute('aria-label', `${texts.soldout}: ${item.name}`);
        li.append(text, sold);
        return li;
      }
      const b = button(added ? texts.remove : texts.add, 'add-ons-item-button');
      b.setAttribute('aria-label', `${added ? texts.remove : texts.add}: ${item.name}`);
      if (!added) b.setAttribute('aria-haspopup', 'dialog');
      // (Remove: the cart's own add-on, its catalogue code as the cart has it)
      b.addEventListener('click', () => (added
        ? openRemove({ ...item, catalogueCode: added.catalogueCode }, b) : openAdd(item, b)));
      li.append(text, b);
      return li;
    });
    // the cart's add-ons not offered at the chosen time: still listed, "Not available at this
    // time", with Remove (Check Out stops on them, see Book Your Visit)
    const away = phase === 'ready' ? unlisted() : [];
    away.forEach((addon) => {
      const li = el('li', 'add-ons-item is-added is-unavailable');
      const text = el('div', 'add-ons-item-text');
      text.append(
        el('span', 'add-ons-item-name', addon.name),
        el('span', 'add-ons-item-detail', `${addon.quantity}x ${addon.name}`),
        el('span', 'add-ons-item-note', texts.unavailable),
      );
      const b = button(texts.remove, 'add-ons-item-button');
      b.setAttribute('aria-label', `${texts.remove}: ${addon.name}`);
      b.addEventListener('click', () => openRemove({ catalogueCode: addon.catalogueCode, name: addon.name }, b));
      li.append(text, b);
      rows.push(li);
    });
    list.replaceChildren(...rows);
    upgradesList.replaceChildren(...upgrades.map(upgradeCard));
    services.hidden = !rows.length;
    upgradesBox.hidden = !upgrades.length;
    wrapper.hidden = !rows.length && !upgrades.length;
    // (a cart change while the service is asked again: the buttons stay off)
    if (block.getAttribute('aria-busy')) block.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  };

  // the add-ons and upgrades for the lounge visit (its start as chosen on the page): the latest
  // answer shown; the ones shown meanwhile wait (busy: their buttons off)
  const load = async () => {
    const line = lounge();
    if (!line) {
      items = [];
      upgrades = [];
      phase = 'ready';
      render();
      return;
    }
    asked += 1;
    const mine = asked;
    const cart = library ? fromPage?.cart : getCart();
    const request = addOnsRequest({ ...line, start: start || line.start }, cart);
    asking = request;
    block.setAttribute('aria-busy', 'true');
    // (a failure's message, or nothing shown yet: the placeholder rows meanwhile)
    if (phase === 'failed') {
      items = [];
      upgrades = [];
    }
    phase = 'loading';
    render();
    block.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const found = await fetchAddOns(request);
      if (mine !== asked) return;
      // (per-person add-ons aren't shown yet)
      items = found.addons.filter((item) => !item.perPerson);
      ({ upgrades } = found);
      if (upgrades.length) await loadPropertyCardStyles();
      phase = 'ready';
    } catch (error) {
      if (mine !== asked) return;
      // eslint-disable-next-line no-console
      console.error('add-ons: the add-ons could not be read', error);
      items = [];
      upgrades = [];
      // the service refusing the request (e.g. a start already past): nothing to offer, as Try
      // again can't help; any other failure: the message and Try again
      phase = error.invalid ? 'ready' : 'failed';
    }
    block.removeAttribute('aria-busy');
    render();
  };

  // Book Your Visit's Check Out to another start: the cart's add-ons not offered then (not listed,
  // or sold out), when this block's answer is that start's (`answered`); else it can't tell
  document.addEventListener('book-your-visit:check-add-ons', (e) => {
    if (library || phase !== 'ready' || asking?.startDateTime !== e.detail?.start) return;
    e.detail.answered = true;
    const soldOut = (lounge()?.addons || [])
      .filter((a) => items.some((item) => item.soldOut && same(a, item)));
    e.detail.unavailable = [...unlisted(), ...soldOut].map((a) => a.name);
  });

  document.addEventListener('book-your-visit:change', (e) => {
    if (e.detail?.line) fromPage = e.detail;
    const next = e.detail?.start || '';
    if (next === start) return;
    start = next;
    load();
  });
  let loaded = false;
  onCartChange(() => {
    if (!loaded && lounge()) {
      loaded = true;
      load();
    } else render();
  });
  if (lounge()) {
    loaded = true;
    load();
  } else if (library) {
    // the block library on its own (no Book Your Visit block, no cart): its sample visit
    fetch(`${window.hlx?.codeBasePath || ''}/blocks/book-your-visit/library-cart.json`)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json) => {
        if (!json || fromPage) return;
        const cart = readCart(json);
        const line = cart.lines.find((l) => l.kind !== 'pass');
        // (the sample's visit tomorrow at its time: the service takes only a start to come)
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: line?.timeZone || undefined })
          .format(new Date(Date.now() + 864e5));
        fromPage = { cart, line: line && { ...line, start: `${day}${line.start.slice(10)}` } };
        load();
      })
      .catch(() => {});
  }
}
