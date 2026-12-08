# Contact Form: authoring guide

The contact us form (the live site's `/en-uk/contact-us`). Authors write the texts and the dropdown
lists; the block's code sets the field types, the keys sent, the rules, the two-column layout and
where the form is sent (the `contact` endpoint, `ppg-app/contact-us`; the body below).

## Table: 5 columns

| Contact Form |  |  |  |  |
| --- | --- | --- | --- | --- |
| *Field* | *Label* | *Placeholder* | *Required* | *Error* |

- **Field**: the field's name (below). **Label**: the visible label (checkbox labels keep links).
- **Placeholder**: the hint in an empty field. For the dropdowns (`location`, `typeOfEnquiry`,
  `title`): the empty choice on the first line (`Select`), then one option per line;
  `Hong Kong SAR = HongKongSAR` shows the first and sends the second.
- **Required**: `yes`, or empty; ✱ fields are always required.
- **Error**: line 1, the message when empty; line 2 (optional), the message when the format is wrong.
- **submit**, **success**, **error** rows: the button text, the message after sending, the message
  when sending fails. A one-cell row is a line of text.
- **captcha** row (optional): its Error cell is the message when the captcha box isn't ticked
  (empty or no row: "Please confirm that you’re not a robot." in the visitor's language).

## Fields

| Field | What it is |
| --- | --- |
| `location` ✱ | Which Plaza Premium Lounge: the countries of the countries service (GetCountries), sent as the country code (`HK`); the authored list's last line (`Others`) stays at the end, and the whole authored list stays if the countries can't be read |
| `typeOfEnquiry` ✱ | Type of enquiry: dropdown, authored list |
| `title` | Title dropdown |
| `firstName` ✱, `lastName` ✱ | Names, at most 200 |
| `contactNumber` ✱ | Numbers only (the number keypad on phones; anything else typed or pasted is left out), at most 12 |
| `countryOfResidence` ✱ | Country, from the countries service |
| `email` ✱ | Email address, at most 200; **starts the second column** |
| `bookingReference` | At most 200 |
| `message` | A 12-line text box |
| `subscribeNewsletter` | Newsletter checkbox |
| `consent` ✱ | Privacy checkbox |

## Look

Two columns from 768px, as the live site: the first seven fields on the left; Email Address,
Booking Reference, Message, the checkboxes and the button (in the right half) on the right. One
column on phones, the button full width.

## Captcha (hCaptcha)

As the live site, an hCaptcha checkbox before the button (the shared `scripts/captcha.js`, turned
on with `captcha: true` in the block's code): in the left half beside the button when the second
column has room for both (wide screens), else above the button. It loads only when the form comes
near the screen (once per page). A send waits for the tick; the token goes with the data as
`captchaToken`, and a refused send resets the captcha (a token works once, for 120 seconds).

**The site key** (public) comes from the site's `config` sheet in Document Authoring (served at
`/config.json`, next to `property-list-url`): a row with Key `hcaptcha-site-key` and the key as
its Value, previewed and published like the sheet's other rows (for now hCaptcha's test key,
`10000000-ffff-ffff-ffff-000000000001`: it always passes and shows a "for testing only" note). The
code has no key of its own: without the row the captcha can't load, the form says so and sends
nothing. The **secret** is never in the site: only in the Contact API's environment variables.

Before go-live:

1. **Key**: the live key (or a new one) in the config sheet's `hcaptcha-site-key` row, with our
   hostnames allowed in the hCaptcha dashboard (the `main--plazapremiumlounge--eds-poc.aem.page` /
   `.aem.live` sites, the branch previews being tested and the production domain).
2. **Contact API**: it checks `captchaToken` with hCaptcha (a token from the test key is refused,
   `CAPTCHA_VERIFICATION_FAILED`), and answers a refusal as `{ error: { code, message } }` (its
   message shown at the top of the form).
3. **Endpoint**: the production API domain in `scripts/endpoints.js`.

## The body sent

A `POST` to the `contact` endpoint (`payload()` in `contact-form.js`):

```json
{
  "formType": "CONTACT_US", "name": "John Doe", "fullName": "John Doe",
  "email": "john.doe@example.com", "phone": "1111111112",
  "inquiryCategory": "General Enquiry", "subject": "General Enquiry",
  "notes": "Lounge: Hong Kong SAR, China\nCountry of residence: India\nTitle: Mr\nBooking reference: AB123\n\nThe message",
  "message": "The message", "captchaToken": "…", "channel": "B2C"
}
```

- `name` and `fullName`: First Name and Last Name. `phone`: Contact Number.
- `inquiryCategory` and `subject`: the Type of Enquiry's value as authored (`General Enquiry =
  General Inquiry` in its row would send `General Inquiry`).
- `notes`: the lounge, the country of residence (their names), the title and the booking reference,
  each on its own line when filled, then the message. `message`: the message alone.
- The newsletter and privacy checkboxes are checked on the page, not sent.
