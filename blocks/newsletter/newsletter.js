import { getMetadata } from '../../scripts/aem.js';
import { buildForm, isFieldValid } from '../../scripts/forms.js';

/*
 * The newsletter form's fields: the keys sent and the source's rules. The authoring only gives each
 * field's label, placeholder, required and error texts (see README).
 */
const FIELDS = {
  firstName: { type: 'text', key: 'firstName', settings: { rule: 'name', 'max length': 200 } },
  lastName: { type: 'text', key: 'lastName', settings: { rule: 'name', 'max length': 100 } },
  email: {
    type: 'email', key: 'email', required: true, settings: { 'max length': 200, width: 'full' },
  },
  isAgree: {
    type: 'checkbox', key: 'isAgree', required: true, settings: { 'value type': 'boolean' },
  },
};

/**
 * The newsletter API's request body: the email and the names ('' when not filled in); the consent
 * is asked for on the page, as the source's, but not sent.
 * @param {object} values The form's values by key
 * @returns {{email: string, firstName: string, lastName: string}}
 */
function payload(values) {
  return { email: values.email, firstName: values.firstName || '', lastName: values.lastName || '' };
}

/**
 * Puts the button in the email field, as the source's arrow; its text stays as its name for
 * screen readers.
 * @param {HTMLFormElement} form
 */
function arrowInEmail(form) {
  const submit = form.querySelector('.form-submit');
  const button = submit?.querySelector('button');
  const wrap = form.querySelector('.form-field[data-key="email"] .form-control-wrap');
  if (!button || !wrap) return;
  button.className = 'newsletter-submit';
  wrap.append(button);
  submit.remove();
}

/**
 * The `form` option's button, as the source's Subscribe Newsletter page: disabled (grey) until
 * every field is valid (both names, the email and the consent), then the maroon button. Left alone
 * while the form is sending; checked again after a reset or a refusal, once the form's own handling
 * has put the button back.
 * @param {HTMLFormElement} form
 */
function submitWhenValid(form) {
  const button = form.querySelector('.form-submit button');
  if (!button) return;
  const update = () => {
    if (form.hasAttribute('aria-busy')) return;
    button.disabled = ![...form.querySelectorAll('.form-field')].every(isFieldValid);
  };
  const later = () => setTimeout(update);
  ['input', 'change', 'submit'].forEach((type) => form.addEventListener(type, update));
  ['reset', 'forms:error'].forEach((type) => form.addEventListener(type, later));
  update();
}

/**
 * Decorates the Newsletter block: the source's newsletter band, authored once in the footer page
 * and shown above the footer on every page. A maroon panel with the heading and copy (one-cell rows
 * before the first field) on the left and the form on the right: one authored row per field
 * (Field | Label | Placeholder | Required | Error) and the rows submit / success / error; the
 * button is an arrow in the email field. Sent to the newsletter API (subscribenewsletter): the
 * email and the names. The `form` option (Newsletter (form)) is the source's Subscribe Newsletter
 * page form instead: white, labels above the fields, the Submit button under them, disabled until
 * they're valid. A page with the metadata `hide-newsletter` true (the metadata sheet's column, or
 * the page's own) has no band (a `form` block stays: it's the page's own form).
 * @param {Element} block The Newsletter block element
 */
export default function decorate(block) {
  const section = block.closest('.section');
  // `form`: the source's Subscribe Newsletter page form, in the page's content: no panel, the
  // button (maroon) under the fields, disabled until they're valid
  const formOption = block.classList.contains('form');
  if (!formOption && getMetadata('hide-newsletter').toLowerCase() === 'true') {
    const wrapper = block.parentElement;
    (wrapper?.classList.contains('newsletter-wrapper') ? wrapper : block).remove();
    // the section goes too when nothing but its settings is left (so the footer has no empty band)
    const rest = section ? [...section.children]
      .filter((child) => !child.matches('.section-metadata, .section-metadata-wrapper')) : [];
    if (section && !rest.length) section.remove();
    return;
  }

  // in the footer page (loaded while the page's footer is), the band goes above the dark footer,
  // out of the footer's own bands; in a page's content it stays where it's authored
  const footer = document.querySelector('body > footer');
  if (section && !block.isConnected && footer?.querySelector('.footer[data-block-status="loading"]')) {
    footer.prepend(section);
  }

  const { form, intro } = buildForm(block, {
    fields: FIELDS,
    action: 'newsletter',
    payload,
    defaultWidth: 'half',
    intro: true,
    ...(formOption ? { submit: { classes: ['primary'] } } : {}),
  });
  if (formOption) {
    submitWhenValid(form);
    block.replaceChildren(...(intro ? [intro] : []), form);
    return;
  }
  arrowInEmail(form);
  const panel = document.createElement('div');
  panel.className = 'newsletter-panel';
  panel.append(...(intro ? [intro] : []), form);
  block.replaceChildren(panel);
}
