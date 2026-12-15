/*
 * A phone field's dial-code list, as the source's guest checkout (intl-tel-input 25.0.1 with
 * `countrySearch: false`, `showFlags: false`, `separateDialCode: true`): a button with the code
 * opens the list of countries, each by its full name with its code ("Hong Kong SAR China +852").
 * Typing a name (within a second of each letter, spaces too) moves to the first country it starts
 * with; Enter or a click chooses it. ↑ ↓ Home End move, Escape and Tab close, as does a click
 * outside. On narrow screens (500px and less) the list fills the screen over a dimmed page, as the
 * source's. The phone field's own select stays its value (checks, linked country, reset, what's
 * sent): the list chooses its option and tells the form (`change`).
 */
import { translate } from './i18n.js';

let count = 0;

// how long a typed name waits for its next letter (the source's second)
const TYPING_MS = 1000;
// the screens where the list fills the screen (the source's fullscreen popup)
const FULLSCREEN = '(width <= 500px)';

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
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * A name for matching what's typed: lower case, accents off ("Åland" → "aland").
 * @param {string} text
 * @returns {string}
 */
function fold(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * An option's country name and code ("Hong Kong SAR China +852" → name, "+852").
 * @param {HTMLOptionElement} option
 * @returns {{name: string, code: string}}
 */
function partsOf(option) {
  const code = option.value;
  const text = option.textContent.trim();
  const name = text.endsWith(code) ? text.slice(0, -code.length).trim() : text;
  return { name, code };
}

/**
 * Turns a phone field's code select into the source's dial-code list.
 * @param {{select: HTMLSelectElement, button: HTMLButtonElement, popupHost: HTMLElement,
 *   number?: HTMLInputElement, prefix: string}} options The field's select; the button that
 *   shows the code (the caller's, in its own look); where the list goes (e.g. the phone pill); the
 *   number (focused after a choice, as the source's); the class prefix (`checkout-dial`)
 * @returns {{close: () => void}}
 */
export default function attachDialList({
  select, button, popupHost, number, prefix,
}) {
  count += 1;
  const id = `${prefix}-list-${count}`;
  const popup = el('div', `${prefix}-popup`);
  popup.hidden = true;
  const list = el('ul', `${prefix}-options`);
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', translate('formPhoneCode'));
  popup.append(list);
  popupHost.append(popup);

  // the select is the value only: the list is the control
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  button.type = 'button';
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', id);

  let items = [];
  let active = -1;
  let typed = '';
  let typedTimer;

  // the button's name and tooltip: the country chosen
  const describe = () => {
    const option = select.selectedOptions[0];
    const { name, code } = option?.value ? partsOf(option) : { name: '', code: '' };
    button.title = name;
    const label = [translate('formPhoneCode'), name && `${name} ${code}`].filter(Boolean);
    button.setAttribute('aria-label', label.join(': '));
  };

  // the list from the select's options (again when they change)
  const build = () => {
    items = [...select.options].map((option, index) => ({ option, index }))
      .filter(({ option }) => option.value)
      .map(({ option, index }) => {
        const { name, code } = partsOf(option);
        const li = el('li', `${prefix}-option`);
        li.id = `${id}-${index}`;
        li.setAttribute('role', 'option');
        li.dataset.index = String(index);
        li.append(el('span', `${prefix}-name`, name), el('span', `${prefix}-code`, code));
        return { li, index, key: fold(name) };
      });
    list.replaceChildren(...items.map((item) => item.li));
  };

  const isOpen = () => !popup.hidden;

  /**
   * Highlights an item (the keys' and the pointer's), scrolled into the list's view.
   * @param {number} at Its place in the list
   * @param {boolean} [scroll]
   */
  const highlight = (at, scroll = true) => {
    if (!items.length) return;
    active = Math.max(0, Math.min(items.length - 1, at));
    items.forEach((item, i) => item.li.classList.toggle('is-active', i === active));
    const { li } = items[active];
    button.setAttribute('aria-activedescendant', li.id);
    if (!scroll) return;
    const top = li.offsetTop;
    const bottom = top + li.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  };

  const close = (refocus = false) => {
    if (!isOpen()) return;
    popup.hidden = true;
    popup.classList.remove('is-fullscreen');
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    typed = '';
    if (refocus) button.focus();
  };

  const open = () => {
    if (isOpen() || select.disabled) return;
    if (!items.length) build();
    popup.classList.toggle('is-fullscreen', window.matchMedia(FULLSCREEN).matches);
    popup.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    // the chosen country highlighted, in view
    const chosen = items.findIndex((item) => item.index === select.selectedIndex);
    list.scrollTop = 0;
    highlight(chosen > -1 ? chosen : 0);
  };

  /**
   * Chooses an item: the select's option, the form told; the list closes and the number has the
   * focus, as the source's.
   * @param {number} at
   */
  const choose = (at) => {
    const item = items[at];
    if (!item) return;
    close();
    if (select.selectedIndex !== item.index) {
      select.selectedIndex = item.index;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    (number || button).focus();
  };

  // typing a name: the first country it starts with (the letters within a second of each other)
  const search = (key) => {
    clearTimeout(typedTimer);
    typed += key.toLowerCase();
    typedTimer = setTimeout(() => { typed = ''; }, TYPING_MS);
    const wanted = fold(typed);
    const found = items.findIndex((item) => item.key.startsWith(wanted));
    if (found > -1) highlight(found);
  };

  button.addEventListener('click', () => (isOpen() ? close() : open()));
  button.addEventListener('keydown', (e) => {
    const letter = e.key.length === 1 && /\p{L}/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey;
    // (a space continues a typed name: "hong kong", "united k")
    const space = e.key === ' ' && typed;
    if (!isOpen()) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) || letter) {
        e.preventDefault();
        open();
        if (letter) search(e.key);
      }
      return;
    }
    const moves = {
      ArrowDown: () => highlight(active + 1),
      ArrowUp: () => highlight(active - 1),
      Home: () => highlight(0),
      End: () => highlight(items.length - 1),
      PageDown: () => highlight(active + 5),
      PageUp: () => highlight(active - 5),
    };
    if (moves[e.key]) {
      e.preventDefault();
      moves[e.key]();
    } else if (letter || space) {
      e.preventDefault();
      search(e.key);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(active);
    } else if (e.key === 'Escape') {
      // (only the list closes, not a dialog around the form)
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'Tab') {
      close();
    }
  });
  // (the pointer's moves only: a list scrolled by the keys under a still pointer keeps the keys'
  // choice)
  list.addEventListener('pointermove', (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) highlight(items.findIndex((item) => item.li === li), false);
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) choose(items.findIndex((item) => item.li === li));
  });
  // a click outside the list (on the dimmed page, on phones) closes it
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !list.contains(e.target) && !button.contains(e.target)) close();
  });
  // the select's options (they arrive later) and its choice (the linked country's, a reset)
  select.addEventListener('forms:options', () => { build(); describe(); });
  select.addEventListener('change', describe);
  select.closest('form')?.addEventListener('reset', () => setTimeout(describe));
  // the form's checks focus the field's controls: the list's button stands for the select
  select.addEventListener('focus', () => button.focus());
  describe();
  return { close };
}
