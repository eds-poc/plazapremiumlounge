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
after) under the confirmation text. Its Confirm button stays disabled until the booking change
API is in (the `pending` text says so).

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
| pending | Saving changes online is coming soon. |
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
- **pending**, **loading**, **notFound**, **error**: the messages (pending under the changes to
  confirm; loading for screen readers, while the site's loader shows; error with Try again). The
  block has no texts of its own: each language's page writes them, and a row left out shows no
  text.

## APIs

- **GetOrderDetail** (POST, login token): the booking, as View Booking.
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
