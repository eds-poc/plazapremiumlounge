# Edit Booking tests (dev only)

Browser checks for the Edit Booking block (`blocks/edit-booking`). Not served: `.hlxignore` lists
`test/*`. Same setup as `test/booking-widget` (its harness): the local preview, or `BW_HOST`;
`PLAYWRIGHT`; `AXE_CORE` (the path to `axe.min.js`) adds the axe check.

`node edit-booking.test.mjs [width]`: the additional services from the add-ons API (50 checks a
width, 52 with axe, at 1440 and 375), on `/en-uk/edit-booking?bookingid=HKBC-TEST1` with a login
token in storage. GetOrderDetail (a Hong Kong lounge visit for 2 adults and 1 child), GetServices (the
booked product and a 5-hour one) and `ppg-app/add-ons-list` are routed. The add-ons API answers
with the stage's real answers (`fixtures/`, 2026-12-10: PRPRTY813 Gate 35, per unit; PRPRTY814
Gate 60, per person), varied per request where a check needs it.

- The request: the booking's product, lounge, location (from its catalogue code), currency,
  service, airport, start and guests; no call to the old GetAddOns placeholder or sample file.
- The list: the booked XO Sauce (Edit) and Luggage Wrapping on sale (Add); the popup's unit,
  image and description from the API.
- The popup as the staging site's (its rules, 2026-12-15): Luggage Wrapping (not booked) opens at
  1 with Add; + stops at the stock (30, the product's own limit isn't used), hidden, "Maximum
  available quantity is 30", HKD 2422.50 (2 decimals, no grouping). The booked XO Sauce (1) opens
  at 1 with Edit, − hidden and doing nothing (not below what's booked), + up to its stock 15.
  Adding 2: the row says Edit, Submit & Review lists "0 → 2"; the rows show "1x …" and "2x …", the
  summary's Additional Services both.
- A time change and a Service change ask again (the new start, the new product). Sold out there
  and not booked: left out (with its quantity), the booked one kept, the summary updated; back to
  the booked product: on sale again.
- None on sale: the `addonsUnavailable` note, the booked add-on kept. A slow older answer after a
  newer request: ignored.
- The API failing: the booked add-on only.
- The Service list sorted by `durationInMinutes` (3 Hours, its 3-hour bundle, 5 Hours, then one
  without a duration). The date: Book Your Visit's calendar (desktop under the date, phones in the
  row's popup); a day chosen shows in the summary and asks for that day's add-ons.
- GetServices (ppg-app): the start, lounge, airport, location (from the catalogue code) and
  currency. A booking without its airport code: asked with the location only; a refusal (200
  DCPE094) keeps the booked service, logs a warning, no page error.
- Per person (Gate 60): Adults and Children, a new Shower opening at 1 adult (HKD 250.00, Add);
  All guests: Shower 2 × HKD 250 + 1 × HKD 250 = HKD 750.00 (the API's 500 for 2 adults, 250 for
  1 child, split), Sakura 2 × HKD 108 + the child free = HKD 216.00. No adults: no children (at
  most 2 an adult).
- Per person, booked (the Shower for 1 adult, its price group's count): the row "Adult(s):1x …"
  (Edit), the summary "Adult(s): 1x …"; the popup at 1 adult with − hidden; a child added and
  saved: both groups on the row and in the summary.
- axe on the add-ons section and an add-on's popup. Older findings outside them (2026-12-10): the
  booking steps band's colour contrast (1440) and the phone rows' `<dl>` holding Edit buttons (375).
- Confirm (`submitbookingchanges` routed; the success answer is `fixtures/submit-booking-changes-success.json`,
  the API's sample for the Singapore booking, its page token removed): on once something changed;
  pressed twice, one request, the loader and the button off meanwhile; the request (Bearer login,
  every field, the day in English, XO Sauce per unit at 2, Luggage Wrapping at 0 left out);
  accepted: the popup closed, the five price lines and Check Out from the answer, Submit & Review
  hidden, nothing of the answer's html on the page (no script run, no markup, no token), its
  message for screen readers; a change after it: Submit & Review again; refused (`success`
  false): its message, the choices kept; the API's own `error` text (a 502 with no `message`, as stage gave it); no answer: the error text; per person
  (the booked Shower plus a child): `GuestsCount` `{ "Adult": "1", "Child": "1" }`, `Quantity` 0;
  a 401: logged out and home; axe on the confirmation and the price lines.
- The confirmed booking's summary. The answer here is `fixtures/submit-booking-changes-confirmed.json`: staging's summary as saved after a successful Confirm (`offline-pages/edit-booking`, ade7477; Adult(s): 3x Shower, its own price lines), with its token, cart and booking ids removed. Its rows differ from the test booking's choices, which shows where the card's rows come from. The checks:
  - before Confirm and while it's on its way: no price lines, no Check Out, the choices' rows;
  - accepted: the rows, lounge name and location are the answer's; then its price lines, and Check Out inactive (`aria-disabled`, nothing sent on a click, the page stays) holding the request sent and accepted; nothing of the answer's html on the page;
  - the same time chosen again: still confirmed. A new time: the choices' rows again (the new time), the booking's location, no name, price lines or Check Out, Submit & Review back;
  - refused: no Check Out;
  - accepted with an empty `html`: the choices' rows, no price lines, Check Out ("Check Out"), a console warning;
  - axe on the confirmed summary.
- The booking API's own answer: `fixtures/submit-booking-changes-data.json`, as the user's branch page got it on 2026-12-16 (data, no html; cart and order ids replaced). The checks:
  - the price lines from its amounts: Service Total MYR 771.05, Subtotal MYR 1,734.86, Modification Fee MYR 117.75, Paid - MYR 1,413.59, Amount Payable MYR 439.02;
  - the lounge's name without its place, and the rows the choices';
  - Check Out, and no "no summary" warning;
  - the same with a discount on the service, its name and "- MYR 70.71" under the Service Total.
- An add-ons answer that comes after Confirm: the add-ons are read again for a new time, slower than the Confirm, with another price plan for the chosen add-on. The confirmed summary stays (price lines, Check Out); before the fix it went. The answer is `fixtures/submit-booking-changes-discount.json`, shaped like the user's 2026-12-16 answer for a Service change (Lounge Use - 3 Hours, "10% Discount [PPL Pass]: - MYR 70.71" under the Service Total, that answer's amounts; no token). It checks the discount line under the Service Total, its amount maroon, then the price lines.
- A booking without its airport code: Confirm sends the lounge's (`GetPropertyDetail` routed,
  asked once: PRPRTY813 → HKG); a booking with one asks no detail.
- GetOrderDetail on `ppg-app`; its BKNG001 (not this member's booking): the notFound text, no form.
