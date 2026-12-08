// eslint-disable-next-line import/no-cycle
import { PAGE_VIEW, pushEvent, setPageDetails } from '../../scripts/adobe-datalayer.js';
import { buildForm } from '../../scripts/forms.js';

/*
 * The contact us form's fields: the keys sent and the source's rules. The authoring only gives each
 * field's label, placeholder (and the dropdowns' options), required and error texts (see README).
 */
const FIELDS = {
  // the countries (GetCountries), sent as their countryCode; the authored "Others" stays last
  location: {
    type: 'select',
    key: 'location',
    required: true,
    settings: { source: 'countries', value: 'countryCode', 'keep last option': '' },
  },
  typeOfEnquiry: { type: 'select', key: 'typeOfEnquiry', required: true },
  title: { type: 'select', key: 'title' },
  firstName: {
    type: 'text', key: 'firstName', required: true, settings: { 'max length': 200 },
  },
  lastName: {
    type: 'text', key: 'lastName', required: true, settings: { 'max length': 200 },
  },
  // the contact number: numbers only (the number keypad on phones), at most 12, no country code
  contactNumber: {
    type: 'tel', key: 'contactNumber', required: true, settings: { rule: 'digits', 'max length': 12 },
  },
  countryOfResidence: {
    type: 'country', key: 'countryOfResidence', required: true, settings: { 'value type': 'number' },
  },
  // the second column starts here
  email: {
    type: 'email', key: 'email', required: true, newColumn: true, settings: { 'max length': 200 },
  },
  bookingReference: { type: 'text', key: 'bookingReference', settings: { 'max length': 200 } },
  message: { type: 'textarea', key: 'message', settings: { rows: 12 } },
  subscribeNewsletter: { type: 'checkbox', key: 'subscribeNewsletter', settings: { 'value type': 'boolean' } },
  consent: {
    type: 'checkbox', key: 'consent', required: true, settings: { 'value type': 'boolean' },
  },
};

// the contact-us API's form type and channel, and the captcha token's key in the body
const FORM_TYPE = 'CONTACT_US';
const CHANNEL = 'B2C';
const CAPTCHA_TOKEN = 'captchaToken';
// the fields the API has no key for, as lines at the top of its notes (their shown text)
const NOTE_LINES = [
  ['location', 'Lounge'],
  ['countryOfResidence', 'Country of residence'],
  ['title', 'Title'],
  ['bookingReference', 'Booking reference'],
];

/**
 * The contact-us API's body: the name (first and last) as `name` and `fullName`, the Type of
 * Enquiry as `inquiryCategory` and `subject`, the message as `notes` (after the lounge, country,
 * title and booking reference lines) and `message`, the captcha token, the form type and channel.
 * @param {object} values The form's values (collectValues), with the captcha token
 * @param {HTMLFormElement} form
 * @returns {object}
 */
function payload(values, form) {
  const text = (value) => (value === undefined || value === null ? '' : String(value).trim());
  // a dropdown's chosen text (the lounge's and the country's name, not their code or id)
  const shown = (key) => {
    const select = form.querySelector(`select[name="${key}"]`);
    return select?.value ? text(select.selectedOptions[0]?.textContent) : text(values[key]);
  };
  const name = [values.firstName, values.lastName].map(text).filter(Boolean).join(' ');
  const enquiry = text(values.typeOfEnquiry);
  const message = text(values.message);
  const lines = NOTE_LINES.map(([key, label]) => [label, shown(key)])
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`);
  return {
    formType: FORM_TYPE,
    name,
    fullName: name,
    email: text(values.email),
    phone: text(values.contactNumber),
    inquiryCategory: enquiry,
    subject: enquiry,
    notes: [...lines, ...(lines.length && message ? [''] : []), message].join('\n'),
    message,
    captchaToken: text(values[CAPTCHA_TOKEN]),
    channel: CHANNEL,
  };
}

/**
 * The data layer's "page load" page view for the contact us page: the page's name and site
 * section, an empty booking ID (no booking when the page opens) and the form's first step.
 */
function trackPageLoad() {
  // the page's name and site section, for this event and every one after it
  const pageName = 'contact us';
  setPageDetails({
    pageName,
    siteSection: 'home',
  });
  pushEvent(PAGE_VIEW, 'page load', {
    web: {
      webPageDetails: {
        name: pageName,
      },
    },
    _plazapremiumloungemanagementli: {
      bookingInfo: {
        bookingId: '',
      },
      formDetails: {
        formName: pageName,
        formStepName: `${pageName} start`,
      },
    },
  });
}

/**
 * The data layer's link click for Submit, as the form is sent (every field valid and the captcha
 * ticked): an empty booking ID and the form's submit step.
 */
function trackSubmit() {
  const formName = 'contact us';
  const eventName = `${formName} submit`;
  pushEvent('web.webInteraction.linkClicks', eventName, {
    web: {
      webInteraction: {
        name: eventName,
        type: 'other',
        linkClicks: {
          value: 1,
        },
      },
    },
    _plazapremiumloungemanagementli: {
      bookingInfo: {
        bookingId: '',
      },
      formDetails: {
        formName,
        formStepName: eventName,
      },
    },
  });
}

/**
 * Decorates the Contact Form block: the contact us form (the source /en-uk/contact-us). One
 * authored row per field (Field | Label | Placeholder | Required | Error), one-cell rows as text,
 * and the rows submit / success / error, and captcha (its Error cell: the message when the box
 * isn't ticked). Two columns from 768px (Email Address starts the second), a captcha before the
 * button (scripts/captcha.js), sent to the contact endpoint.
 * @param {Element} block The Contact Form block element
 */
export default function decorate(block) {
  const { form } = buildForm(block, {
    fields: FIELDS,
    action: 'contact',
    payload,
    captcha: { key: CAPTCHA_TOKEN },
    submit: { classes: ['secondary', 'large', 'full-width'] },
  });
  block.replaceChildren(form);
  // the data layer's "page load", once the form is shown
  trackPageLoad();
  // the data layer's Submit click, as the form is sent (forms:submit comes after the checks)
  form.addEventListener('forms:submit', trackSubmit);
}
