# Edit Booking: authoring guide

A member's booking to change (the live site's Edit Your Booking page,
`/en-uk/edit-booking?bookingid=…`): the booking steps band, the title, the intro, the lounge, the
date, the start time and the service, the booking's additional services, and the Booking Summary
card, which follows the choices. Authors write the texts; the booking comes from the
**GetOrderDetail** API for the address's `bookingid`, with the member's login token (as View
Booking).

The page needs a login: add a row `/**/edit-booking` with `members-only` true to the metadata
sheet. A guest then goes to the home page with the page in `?redirectUrl=`, logs in there and
comes back to the booking. An expired login, or GetOrderDetail refusing the token (401), logs out
and goes home. A missing booking shows the `notFound` text; any other failure shows the `error`
text with Try again. The site's loader shows until the booking is in.

## What the visitor can change

- **Date**: from today at the lounge (its time zone from the booking); the day shows as the source
  writes it (`01-Dec-2026`). The calendar is Book Your Visit's (`scripts/date-picker.js`, the
  source's): on desktop it pops up under the date ("Date" and close, the month between previous
  and next, the days before the lounge's today faded, the chosen one maroon); on phones the row's
  Edit opens it in a popup, always open under the date, with Confirm.
- **Time**: the half hours 0000 to 2330; on the lounge's today, the times before now plus the
  lounge's lead time (`propertyLeadTime`, 1 hour by default) can't be picked. A day change that
  leaves the time in the past moves it to the first bookable one.
- **Service**: the lounge's products for the chosen day and time (**GetServices**, as Property
  Detail: the booked service's products), refreshed when the day or time changes. They're sorted
  by length of stay (`durationInMinutes`, shortest first; a product before its bundle of the same
  length), those without one last in the API's order. At the booked
  time the booked product is always on the list; a product no longer offered moves the choice to
  the first one. If GetServices fails, the list keeps the booked service.
- **Guests**: shown, locked (as the source).
- **Additional services**: the booked add-ons (Edit) and the ones on sale for the chosen day, time
  and service (Add), from the **add-ons API** (below, the same as Book Your Visit's), refreshed
  when the day, the time or the service changes (an older answer that comes after a newer request
  is ignored).
  - **Each row**: the add-on's name; once chosen (booked or added), what's chosen
    ("2x XO Sauce", per person "Adult(s):1x Shower - 30 Mins" and "Child(ren):1x …") on the
    staging site's light sand row; **Edit** once booked or chosen, else **Add**. The summary
    lists the chosen add-ons under **Additional Services:** ("Adult(s): 1x Shower - 30 Mins").
  - **Add or Edit opens a popup** as the staging site's: the name over the description, the
    image and unit, the quantity, then the **service total** ("MYR 321.45", 2 decimals) beside
    **Edit** (booked or chosen) or **Add**. − and + hide at their limits.
  - **Per unit**: **Quantity**, from what's booked (it can't go lower; "Minimum quantity is N")
    up to the stock (`availableInventory`; "Maximum available quantity is N" when + reaches it).
    A new add-on opens at 1.
  - **Per person**: **Adults** and **Children**, from what's booked up to the booking's adults
    (at most 9) and children (at most 2 an adult, and 9), with **All Guests** (ticking chooses
    every guest). A new add-on opens at 1 adult.
  - An add-on sold out (or not available) that isn't booked isn't listed; a booked one keeps its
    row. An add-on no longer on sale after a change leaves the list (unless booked). If the API
    fails, the section shows the booked add-ons only (none: no section). If it answers none on
    sale for a booking with add-ons, the **addonsUnavailable** note shows (the source's message).
  - The popup's own words (Adults, Children, the limits' messages, Additional Services) come
    from the site's translations, not the table.

Once something changed, **Submit & Review Changes** shows: a popup lists each change (before →
after) under the confirmation text, then Cancel and **Confirm**, as the staging site's.

- **Confirm** sends the change (**submitbookingchanges**, below) once: a second press while it's on
  its way does nothing; the button is off and the site's loader shows meanwhile.
- **Accepted**: the popup closes, and the summary card becomes the confirmed booking's, as the
  staging site's, which swaps in the summary its answer gives (checked against the page saved
  after a Confirm, `offline-pages/edit-booking`, at 1440 and 375):
  - the lounge's name over its location, and the rows (Date, Time, Guests, Services, Additional
    Services) as the answer gives them, so the card shows what the booking system confirmed, not
    only what was chosen. A row the answer doesn't have keeps the choice's value;
  - the change's price lines, in the answer's own words and amounts: the Service Total, any line
    under it in its box (a discount, e.g. "10% Discount [PPL Pass]: - MYR 70.71", its amount
    maroon), then Subtotal, Modification Fee, Paid (maroon) and Amount Payable;
  - its **Check Out** button, with the card's 20px under it. Submit & Review hides, and the
    answer's message is said to screen readers.
  - **Check Out stays inactive** (it shows, but nothing is sent and the page stays). Its API, the
    staging site's `editbookingcheckout`, isn't known on this site's booking API yet. It holds the
    confirmed change (the request as sent and accepted) for that API, not the booking as it was.
    The optional **checkoutPending** text shows under it and describes it.
  - An accepted answer without a summary to read still confirms the change: the rows keep the
    choices (what was sent), with no price lines, and Check Out shows (the site's "Check Out").
- **A change after that** (a day, time, Service or add-on): the confirmed summary goes. The rows
  follow the choices again, the lounge's name goes, the price lines and Check Out go, and Submit &
  Review shows again (confirm again). The staging site leaves the old price lines up until the
  next Confirm; here they go, so the card never shows prices for a change that isn't confirmed.
  Choosing the same value again keeps it confirmed. Only the visitor's own choices count (the
  day, time, Service and each add-on's amount). An answer that arrives after Confirm doesn't undo
  it, e.g. the add-ons read again for a new time or Service with another price plan: those came
  late after a Service change and used to take the price lines away.
- **Refused** (the answer's `success` false): the popup closes and its message shows in red over
  Submit & Review (the page scrolls to it), the choices kept. Its `error` text shows when it has no
  `message` (e.g. "OneTECO returned an invalid fetch_order_summary response"). No answer, or an
  HTTP error without either: the **saveError** text (else the site's "Something went wrong.
  Please try again."). A refused
  login (401, 403) logs out and goes home.

Below 992px the choices show as rows (label, value, Edit), each Edit opening a popup with its field
and Confirm; the summary card follows the page. At every width the lounge is an accordion, as
the source: its name and address (the arrow on the right) fold its details away.

## Table: 2 columns (Key | Text)

| Edit Booking | |
| --- | --- |
| steps | - Lounges<br>- **Book**<br>- Details<br>- Confirm & Pay |
| phoneStep | Booking |
| heading | Edit Your Booking |
| back | [My Booking](/en-uk/membership/my-booking) |
| intro | Bookings cancellation / amendments only could be made up to 6 hours before … |
| date | Date |
| time | Time |
| hours | hrs |
| adults | Adult(s) |
| children | Child(ren) |
| childrenNote | Complimentary for under 2 years old |
| service | Service Details |
| lengthOfStay | Length of Stay |
| edit | Edit |
| additionalService | Additional Service |
| add | Add |
| addonsUnavailable | Unfortunately, we are unable to process your modification request. Please contact [customer service](/en-uk/contact-us) for more details and proceed with the modification. |
| update | Update |
| quantity | Quantity |
| allGuests | All Guests |
| serviceTotal | Service total: |
| submit | Submit & Review Changes |
| summary | Booking Summary |
| summaryDate | Date: |
| summaryTime | Time: |
| summaryGuests | Guests: |
| summaryServices | Services: |
| confirmTitle | Confirmation |
| confirmText | Are you sure? Do you want to update the booking? |
| cancel | Cancel |
| confirm | Confirm |
| saveError | We couldn’t update your booking. Please try again. |
| checkoutPending | Checking out online is coming soon. |
| loading | Loading your booking… |
| notFound | We couldn’t find this booking. |
| error | We couldn’t load your booking. |

- **steps**: a list; the current step in bold. From 768px the band shows the names with arrows;
  below it the numbers up to the current step and the current step's **phoneStep** name (else its
  own name).
- **back**: the arrow before the heading links to this page; the link text is what screen readers
  announce.
- **lengthOfStay**: the title of the phone's service popup (optional; else **service**).
- **addonsUnavailable**: shown as authored (links kept), only when no add-ons are on sale for a
  booking that has some.
- **saveError** (optional): when Confirm fails without the API's own message.
  **checkoutPending** (optional): a note under Check Out (and its description for screen readers)
  while it has no action. The `pending` row of earlier pages isn't used any more.
- **loading**, **notFound**, **error**: the messages (loading for screen readers, while the site's
  loader shows; error with Try again, when the booking can't be loaded). The
  block has no texts of its own: each language's page writes them, and a row left out shows no
  text.

## APIs

- **GetOrderDetail** (`ppg-app/GetOrderDetail`, POST `{ orderId }`, login token): the booking, as
  View Booking and Cancel Booking. It's looked up for the logged-in member (the earlier `app_demo`
  one looked it up by the token's first name, so it also gave other members' bookings, which the
  booking change then refused). A booking that isn't the member's (the booking system's BKNG001,
  "record not found") shows the **notFound** text.
- **submitbookingchanges** (`ppg-app/submitbookingchanges`, POST JSON, the login token as
  `Authorization: Bearer`): the change, as the staging site sends it:

  ```json
  { "OrderId": "HKBC-10167-65WSZC", "StartDate": "24-Dec-2026", "StartTime": "1900",
    "JourneyDetails": null, "CurrentLoungePropertyCode": "PRPRTY935", "IataCode": "SIN",
    "CurrentLoungeDate": "24-Dec-2026", "CurrentLoungeTime": "1900",
    "CurrentLoungeAdultCount": 4, "CurrentLoungeChildCount": 0,
    "ServiceType": "LOUNGE", "ServiceCode": "SRVC1619", "ProductCode": "PRD3302",
    "ProductCodeCatalogueCode": "", "PromoCode": "",
    "AdditionalServices": [{ "BasedOn": "Per Person", "ServiceType": "Per Person",
      "ServiceCode": "SRVC1619",
      "ProductCodeCatalogueCode": "PRD3619-Add-On-PRPRTY935-LOUNGE-LCTN636-RTPLN2891",
      "Quantity": 0, "GuestsCount": { "Adult": "2", "Child": "0" } }] }
  ```

  - The day in English (`24-Dec-2026`) whatever the page's language; `StartDate`/`StartTime`
    and `CurrentLoungeDate`/`CurrentLoungeTime` are both the chosen day and time; the guests are
    the booking's; `ProductCode` the chosen Service's product; the lounge, service and its type
    the booked item's.
  - **`IataCode`**: the booked item's `iataCode`; a booking without one (GetOrderDetail doesn't
    always give it) gets its lounge's, from the lounge's detail (**GetPropertyDetail**, GET
    `?propertyCode=&currencyCode=&languageCode=`, its `propertyDetail.iataCode`), asked once when
    the page loads; Confirm waits for it. The add-ons and GetServices requests use it too once
    it's in.
  - **AdditionalServices**: each add-on with something chosen (booked or added; one taken back to
    0 is left out): its `basedOn`, `serviceType`, `serviceCode` and price plan (`catalogueCode`)
    from the add-ons API (a booked one not offered: its order item's); per unit `Quantity` and
    `GuestsCount` null; per person `Quantity` 0 and the adults and children as text.
  - **The answer, as this site's booking API gives it** (checked on the branch page, 2026-12-16):
    the change's amounts as data, no `html`:

    ```json
    { "success": true, "currency": "MYR", "orderId": "HKBC-…", "cartId": "CRT_…",
      "products": [{ "productCode": "PRD3302", "productName": "Lounge Use - 2 Hours",
        "itemTotalPrice": 771.05, "itemPriceDetails": { "discounts": [],
          "productTotalPrice": { "totalBasePrice": 771.05, "totalPrice": 771.05 } } }, …],
      "newTotal": 1734.86, "totalPrice": 1734.86, "modificationFee": 117.75,
      "totalModificationCharge": 117.75, "amountAlreadyPaid": 1413.59, "amountPayable": 439.02 }
    ```

    The summary's price lines come from it, in the staging site's order and words (the site's
    translations; Modification Fee, Paid and Amount Payable are new keys, their non-English texts
    to be checked):
    - **Service Total:** the changed service's base price (its `products` entry by the change's
      `ProductCode`, else the first: `productTotalPrice.totalBasePrice`, else `itemTotalPrice`);
    - under it, the service's discounts (`itemPriceDetails.discounts`: `name`, `value`, as the
      cart reads them), "- " before them;
    - **Subtotal** (`newTotal`, else `totalPrice`), **Modification Fee** (`modificationFee`, else
      `totalModificationCharge`), **Paid** (`amountAlreadyPaid`, "- " before it, maroon), and
      **Amount Payable** (`amountPayable`), each when the answer has it;
    - amounts as the source writes them ("MYR 1,734.86").

    The answer has no rows, so they stay what was sent (the choices). The lounge is named as the
    staging site's summary names it: the booking's lounge without its place ("Plaza Premium
    Lounge").
  - **The staging site's answer** (`{ "success": true, "message": "…", "html": "…" }`) is read too,
    when an answer has `html`. The `html` is the source's Booking Summary for the change. It's read
    with a parser that runs and loads nothing, and only its texts are taken; none of its markup,
    script or token reaches the page:
    - the lounge's name (`.summary-header h5`) and location (`.summary-loc`);
    - each `.summary-attribute` row: its label (`span`) and values (`b`, a time without its "hrs"
      tag). They're matched to the card's rows by label, else by place when all five are there;
    - `.summary-total`, the other lines in its `.summaryTotal-wrapper` (a discount:
      `.summary-exclusive-discount`), and each `.summary-subprice`, all by their label (`span`)
      and `.summary-subtotal-amt`;
    - the `.reserve-now-btn` label.

    `{ "success": false, "message": "…" }` is a refusal.
- **GetServices** (`ppg-app/GetServices`, POST, `{ startDateTime: "2026-12-01 17:00:00",
  propertyCode, iataCode, locationCode, currencyCode }`): the lounge's services; the one with
  the booking's `serviceCode` (else the LOUNGE one) gives the products
  (`availableProducts[].productCode`, `displayName`).
  - **The lounge**: its airport (`iataCode`) when the booking gives it, and its location
    (`locationCode`, else the one its catalogue code names, `…-LCTN636-…`). The API needs either:
    without both it refuses ("Either LocationCode or IATACode is mandatory", DCPE094).
  - **The currency**: the booking's prices' (else its payment's, else the order's
    `currencyCode`); without one it refuses (DCPE003).
  - **A refusal comes as a 200** with an `errorCode` (or a 400 `{ error }`, e.g. a start in the
    past, DCPE090): the list keeps the booked service, and the console says why.
- **The add-ons API** (`ppg-app/add-ons-list`, POST, no login; `scripts/add-ons.js`
  `fetchAddOns`, shared with Book Your Visit, see `blocks/add-ons/README.md`). The request, from
  the booking and the choices:

  | Field | From |
  | --- | --- |
  | `productCode` | the chosen service (its product); the booked one to start with |
  | `locationCode` | the booked item's `locationCode`, else the one its `catalogueCode` names (`…-LCTN517-…`); the API also answers without it |
  | `propertyCode`, `serviceCode`, `iataCode` | the booked item's |
  | `currencyCode` | the booking's currency |
  | `startDateTime` | the chosen day and time, `"2026-12-17 14:00:00"` |
  | `guests` | the booking's `{ adult, child }` |

  Each add-on as the block shows it (`readAddOn`): its name, description (shown as safe HTML:
  paragraphs, lists, bold, italic and web links only), image, unit label (`quantityLabel`) and
  currency; per unit, its price for one (the booked lounge's price plan when it has one in stock,
  else the first in stock, as Book Your Visit); per person, one adult's and one child's price (the
  plan's adult and child rates are for all the request's adults and children, so they're split by
  their number; a group with no guests is 0); its stock (`availableInventory`) and the product's
  limit (`masNoOfProductsAllowed`); sold out when `availability` is false or no plan has stock.
  An empty `addons` means none on sale. The price plan's rule and the per-person split wait for
  the booking team's confirmation (the same in both blocks).
