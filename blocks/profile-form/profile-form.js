import {
  buildForm, fieldElement, findCountryByName, getCountries, showSuccessDialog,
} from '../../scripts/forms.js';
import apiUrl from '../../scripts/endpoints.js';
import { authHeaders, logout } from '../../scripts/auth.js';
import { getLanguage, translate } from '../../scripts/i18n.js';
import { hideLoader, showLoader } from '../../scripts/scripts.js';
import { trackAllError } from '../../scripts/gtag-datalayer.js';

// the updateMemberProfile API's channel for this site
const CHANNEL = 'ppl';

/*
 * The profile form's fields, each keyed by its GetProfile name. The authoring gives each field's
 * label, placeholder (and the dropdowns' options), required and error texts (see README).
 */
const FIELDS = {
  title: { type: 'select', key: 'salutation' },
  firstName: { type: 'text', key: 'firstName', settings: { readonly: '', 'max length': 300 } },
  lastName: { type: 'text', key: 'lastName', settings: { readonly: '', 'max length': 300 } },
  email: { type: 'email', key: 'userName', settings: { readonly: '', 'max length': 200 } },
  // the second box starts here
  phone: {
    type: 'phone',
    key: 'phone',
    newColumn: true,
    // the number: numbers only (the number keypad on phones), at most 12
    settings: {
      'prefix key': 'countryPhoneCode', 'prefix default': '+1 (US)', rule: 'digits', 'max length': 12,
    },
  },
  birthday: { type: 'text', key: 'dob', settings: { disabled: '', width: 'half' } },
  ageRange: { type: 'select', key: 'ageRange', settings: { width: 'half' } },
  countryOfResidence: { type: 'country', key: 'countryOfResidence' },
  nationality: { type: 'country', key: 'nationality' },
  isReceivePromotion: { type: 'checkbox', key: 'isReceivePromotion', settings: { 'value type': 'boolean' } },
};

/**
 * A date (and time) as given ("2027-12-31 23:59:59"), written in the page's language format and
 * never moved to another time zone (the answer gives none): the English pages as the live site
 * ("12/31/2027 11:59:59 PM"). Anything else is shown as given.
 * @param {*} value
 * @param {boolean} [withTime]
 * @returns {string}
 */
function formatDate(value, withTime = true) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return value ? String(value) : '';
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m;
  // the given wall-clock time, read and written as UTC so no time zone shifts it
  const date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  const lang = getLanguage();
  const locale = lang.startsWith('en') ? 'en-US' : lang;
  const day = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
  if (!withTime || m[4] === undefined) return day;
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', hour: 'numeric', minute: '2-digit', second: '2-digit',
  }).format(date);
  return `${day} ${time}`;
}

/**
 * The points and their expiry, e.g. "150 (valid until 12/31/2027 11:59:59 PM)".
 * @param {object} profile
 * @returns {string}
 */
function pointsText(profile) {
  if (profile.points === null || profile.points === undefined) return '';
  if (!profile.pointsExpiry) return String(profile.points);
  return translate('profilePoints', { points: profile.points, date: formatDate(profile.pointsExpiry) });
}

// rows shown as text, not fields: their GetProfile value
const DETAILS = {
  membershipNo: (profile) => profile.membershipID,
  points: (profile) => pointsText(profile),
};

/**
 * Selects the option whose value is `value`, if the dropdown has it.
 * @param {HTMLSelectElement} select
 * @param {*} value
 */
function selectValue(select, value) {
  if (select && value !== null && value !== undefined
    && [...select.options].some((o) => o.value === String(value))) select.value = String(value);
}

/**
 * Fills the form from the GetProfile answer: the fields, the text rows, and (once the countries
 * are in) the countries and the phone code.
 * @param {HTMLFormElement} form
 * @param {object} profile
 * @param {Map<string, HTMLElement>} details The text rows' value elements, by row name
 */
function fill(form, profile, details) {
  const control = (key) => fieldElement(form, key)?.querySelector('.form-input:not(.form-phone-code), .form-check-input');
  ['firstName', 'lastName', 'userName'].forEach((key) => {
    const input = control(key);
    if (input) input.value = profile[key] ?? '';
  });
  selectValue(control('salutation'), profile.salutation);
  selectValue(control('ageRange'), profile.ageRange);
  const birthday = control('dob');
  if (birthday) birthday.value = formatDate(profile.dob, false);
  const phone = control('phone');
  if (phone) phone.value = profile.phone ?? '';
  const promotion = control('isReceivePromotion');
  if (promotion) promotion.checked = profile.isReceivePromotion === true;
  details.forEach((value, name) => { value.textContent = DETAILS[name](profile) ?? ''; });

  // the countries (GetCountries) by name, and the phone code; after the lists are filled
  getCountries().then((countries) => {
    const byName = (name) => findCountryByName(countries, name);
    // a country from GetProfile's value: an id (1), a country code ("IN") or a name
    const find = (value) => {
      const text = String(value ?? '').trim();
      if (!text) return undefined;
      return countries.find((c) => String(c.countryId) === text)
        || countries.find((c) => String(c.countryCode || '').toUpperCase() === text.toUpperCase())
        || byName(text);
    };
    // the residence: its country code (countryOfResidence / residenceCountryCode, e.g. "IN"), else
    // its name (countryName)
    const residence = find(profile.countryOfResidence) || find(profile.residenceCountryCode)
      || byName(profile.countryName);
    selectValue(control('countryOfResidence'), residence?.countryId);
    // the nationality: its id (e.g. 1), else a name (nationalityName)
    const nationality = find(profile.nationality) || byName(profile.nationalityName);
    selectValue(control('nationality'), nationality?.countryId);
    const code = String(profile.countryPhoneCode ?? '').replace(/\D/g, '');
    const codeSelect = fieldElement(form, 'phone')?.querySelector('.form-phone-code');
    // a code several countries share (+1) keeps the default (+1 (US)) when it already is that code
    if (code && codeSelect && codeSelect.value !== `+${code}`) {
      selectValue(codeSelect, `+${code}`);
      codeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }).catch(() => { /* the fields show their own "couldn't load" with a retry */ });
}

/**
 * The updateMemberProfile API's body (ppg-app updateMemberProfile): the email (userName, not
 * editable), the title, the newsletter choice, the phone code's digits as a number ("+971" is
 * 971), the number, the country of residence and nationality as their ids (null without one), the
 * age range (null without one), the site's channel, and isAgree / isGDPR false.
 * @param {object} values The form's values (collectValues)
 * @returns {object}
 */
function payload(values) {
  const text = (value) => (value === undefined || value === null ? '' : String(value).trim());
  const id = (value) => (text(value) && Number.isFinite(Number(value)) ? Number(value) : null);
  const code = text(values.countryPhoneCode).replace(/\D/g, '');
  return {
    userName: text(values.userName),
    salutation: text(values.salutation),
    isReceivePromotion: values.isReceivePromotion === true,
    isAgree: false,
    isGDPR: false,
    countryPhoneCode: code ? Number(code) : null,
    phone: text(values.phone),
    channel: CHANNEL,
    countryOfResidence: id(values.countryOfResidence),
    ageRange: text(values.ageRange) || null,
    nationality: id(values.nationality),
  };
}

/**
 * Saves the profile (updateMemberProfile, with the login token). A refused token (401) logs out and
 * goes home. Resolves with the message for the top of the form: '' when saved (the block shows its
 * own message), else the API's refusal (as GA4's all_error too), the authored error or the site's.
 * @param {object} values The form's values
 * @param {string} errorText The authored `error` text, if any
 * @returns {Promise<{saved: boolean, message: string}>}
 */
async function saveProfile(values, errorText) {
  const res = await fetch(apiUrl('updateProfile'), {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload(values)),
  });
  if (res.status === 401) {
    logout();
    return { saved: false, message: '' };
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // an empty or non-JSON answer
  }
  // the ppg-app APIs' refusal: { error: { code, message, details: { downstreamMessage } } }
  const refusal = data?.error && typeof data.error === 'object' ? data.error : null;
  if (!res.ok || refusal || data?.success === false || Number(data?.serviceResponseCode) >= 400) {
    const message = refusal?.details?.downstreamMessage || refusal?.message
      || data?.serviceResponseMsg || data?.message || errorText || translate('profileSaveError');
    trackAllError(message, refusal?.details?.downstreamCode || refusal?.code || data?.errorCode || '');
    return { saved: false, message };
  }
  return { saved: true, message: '' };
}

/**
 * Decorates the Profile Form block: the member's profile form (the source Update Profile page),
 * filled from GetProfile with the logged-in token. Two boxes side by side (the one-cell rows before
 * the first field and before Contact Number are their titles), the membership number and points as
 * text, the newsletter checkbox and Save below. Save sends the profile to updateMemberProfile (see
 * saveProfile); the form keeps its values, and the `success` row (else the site's text) shows in a
 * "Thank you!" dialog.
 * @param {Element} block The Profile Form block element
 */
export default function decorate(block) {
  // the text rows (Field | Label): taken out before the form is built
  const detailRows = [...block.children]
    .filter((row) => DETAILS[row.children[0]?.textContent.trim()]);
  detailRows.forEach((row) => row.remove());
  // the authored success and error texts (rows success | text, error | text), if any
  const authored = (name) => [...block.children]
    .find((row) => row.children[0]?.textContent.trim() === name)?.children[1]?.textContent.trim() || '';
  const successText = authored('success');
  const errorText = authored('error');

  const message = document.createElement('p');
  message.className = 'profile-message';
  message.setAttribute('role', 'status');

  const { form } = buildForm(block, {
    fields: FIELDS,
    submit: { classes: ['primary'] },
    // Save: the profile to updateMemberProfile; a refusal's message shows at the top of the form
    // saved: the form keeps its values and a "Thank you!" dialog shows the message, as the source's
    onSubmit: async (values, sent) => {
      message.hidden = true;
      const { saved, message: refusal } = await saveProfile(values, errorText);
      if (saved) {
        const text = document.createTextNode(successText || translate('profileSaved'));
        showSuccessDialog(sent, [text], { title: translate('profileSavedTitle') });
      }
      return refusal;
    },
  });

  const [basic, optional] = form.querySelectorAll(':scope > .form-column');
  // the second box's title is the text row just before its first field
  if (basic?.lastElementChild?.matches('.form-content')) optional?.prepend(basic.lastElementChild);
  // each box in its own column (the source's .col-md-6 > .boxLiner)
  [basic, optional].filter(Boolean).forEach((box) => {
    const column = document.createElement('div');
    column.className = 'profile-form-column';
    box.replaceWith(column);
    column.append(box);
  });
  // the text rows, after the email field
  const details = new Map();
  const email = fieldElement(form, 'userName');
  [...detailRows].reverse().forEach((row) => {
    const name = row.children[0].textContent.trim();
    const item = document.createElement('div');
    item.className = 'profile-detail';
    const label = document.createElement('p');
    label.className = 'profile-detail-label';
    label.textContent = row.children[1]?.textContent.trim() || '';
    const value = document.createElement('p');
    value.className = 'profile-detail-value';
    item.append(label, value);
    details.set(name, value);
    if (email) email.after(item); else basic?.append(item);
  });
  // the phone code shown as the dial code alone ("+1", the source), the dropdown (still listing
  // the countries) invisible over it
  const codeSelect = fieldElement(form, 'phone')?.querySelector('.form-phone-code');
  if (codeSelect) {
    const code = document.createElement('span');
    code.className = 'profile-phone-code';
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    codeSelect.replaceWith(code);
    code.append(codeSelect, shown);
    const show = () => { shown.textContent = codeSelect.value; };
    codeSelect.addEventListener('change', show);
    // once the list is in and its default chosen
    getCountries().then(show).catch(() => { /* the field shows its own retry */ });
  }
  // the newsletter checkbox and Save below the boxes
  const promotion = fieldElement(form, 'isReceivePromotion');
  const submit = form.querySelector('.form-submit');
  form.append(...[promotion, submit].filter(Boolean));

  block.replaceChildren(message, form);

  const load = () => {
    // the site's full-page loader until the profile is in (the text for screen readers)
    showLoader();
    message.replaceChildren(translate('profileLoading'));
    message.hidden = false;
    form.setAttribute('aria-busy', 'true');
    fetch(apiUrl('getProfile'), { headers: authHeaders() })
      .then((res) => {
        // the token refused (invalid or expired): log out and go home (the loader stays meanwhile)
        if (res.status === 401) {
          logout();
          return null;
        }
        return res.json().then((data) => {
          if (!res.ok || !data || Number(data.serviceResponseCode) >= 400) throw new Error('profile');
          return data;
        });
      })
      .then((profile) => {
        if (!profile) return;
        fill(form, profile, details);
        message.hidden = true;
        form.removeAttribute('aria-busy');
        // once the countries are in too (fill chooses them first), loaded or not
        getCountries().catch(() => {}).then(hideLoader);
      })
      .catch(() => {
        hideLoader();
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'profile-retry';
        retry.textContent = translate('formRetry');
        retry.addEventListener('click', load);
        message.replaceChildren(`${translate('profileLoadError')} `, retry);
        form.removeAttribute('aria-busy');
      });
  };
  load();
}
