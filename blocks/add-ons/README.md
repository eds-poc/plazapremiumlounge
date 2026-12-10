# Add-ons: authoring guide

The source's Book Your Visit "Additional Services" and "Upgrade Your Lounge Experience": what can
be added to the cart's lounge visit (for example Dubai's Caviar Packages, Hong Kong's Sakura Shrimp
Spice), and what it can become (for example Plaza Premium First, a longer stay). Put it after the
Book Your Visit block, in the same section; that block places it under its form. The add-ons and
upgrades come from the booking system's add-ons API; authors write only the texts.

## Texts (Key | Text rows)

| Key | en-uk |
| --- | --- |
| title | Additional Services |
| add | Add |
| remove | Remove |
| quantity | Quantity |
| total | Service total |
| failed | Unable to add service. Please try again. |
| upgradetitle | Upgrade Your Lounge Experience |
| upgradeintro | Get a relaxing ambiance, personalised service, exquisite dining at Plaza Premium First |
| upgrade | Upgrade |
| learnmore | Learn more |
| soldout | Sold Out |
| unavailable | Not available at this time |
| error | We couldn’t load the additional services. |
| nowsoldout | Sorry, this service has just sold out. |
| onlyleft | Only {n} left for this time. |
| pricechanged | The price has changed. Please check it and add again. |
| upgradeconfirmtitle | Smart choice! |
| upgradeconfirm | You have chosen to upgrade to {name}. |
| upgradeproceed | Please confirm to proceed. |
| upgradefailed | An error occurred. Please try again. |

A missing row shows the English text above; `upgrade`, `learnmore`, `soldout`, `unavailable`, `error`, `nowsoldout`, `onlyleft` and `pricechanged` show the site's own
translation instead (the source's: 升级 / 升級 / アップグレード / Upgrade; 了解更多 / 詳しくはこちら / Saiba mais). The
title shows in capitals. In `upgradeconfirm`, `{name}` is the lounge and the product in bold
("Plaza Premium First - Lounge Use - 3 Hours"); the text around it carries its own punctuation
(e.g. "您已选择升级至{name}。", "{name}へのアップグレードを選択しました。").

## What visitors see

- **Each add-on:** its name and **Add**.
  - **Add opens its pop-up:** its description and image, the quantity (from 1 to its maximum: the
    product's, or what's in stock when that's less), the service total, and **Add**, which puts it
    in the cart (the site's loader meanwhile; a failure shows the `failed` text).
  - **Add checks the stock again first** (the add-ons service asked fresh, as it may have changed
    since the list showed):
    - **sold out meanwhile:** "Sorry, this service has just sold out." in the pop-up, nothing
      added, Add off; the row shows Sold Out once the pop-up closes;
    - **fewer left than chosen:** the quantity comes down to them, "Only {n} left for this time.";
      Add again adds them;
    - **another price:** the new total shows, "The price has changed. Please check it and add
      again."; Add again adds at it (the same price under another price plan: that one, without a
      word);
    - **the check failing:** the add-on goes in as chosen (the cart decides).
    - Texts: the site's translations (`addOnsNowSoldOut`, `addOnsOnlyLeft`, `addOnsPriceChanged`),
      or the `nowsoldout`, `onlyleft` (with `{n}`) and `pricechanged` rows.
  - **In the cart:** its row shows "2x {name}" and **Remove**. Remove asks "Would you like to remove
    this order from the shopping cart?" (Cancel / Yes), as the source's. To change the quantity,
    remove it and add it again (as the source's).
  - **In the cart, then another date or time:** an added add-on is recognised by its product (its
    price plan can be another lounge's at the new time), so it stays "2x …" with Remove, and Remove
    takes out the cart's own one. One the service doesn't offer at the new time keeps its row, with
    "Not available at this time" (`addOnsUnavailable`, or the `unavailable` row) and Remove; Book
    Your Visit's Check Out then stops and names it until it's removed (or the time changed back).
  - **Sold out** (not available, or none in stock for the visit's date and time): its row stays,
    with a greyed **Sold Out** in place of Add (PPL2 staging's sold-out button: filled, black at
    30%, white), which can't be pressed (no pop-up). One already in the cart keeps its Remove.
    The text is the site's translation (`addOnsSoldOut`: Sold Out, 已售罄, 売り切れ, Esgotado), or
    the `soldout` row.
- **Each upgrade** ("Upgrade Your Lounge Experience", with its line): a card, as PPL2 staging's
  Plaza Premium First cards. The upgrade's own photo; the lounge's name and location, with the
  price for the visit's guests ("HKD 1110.00", as staging's: no thousands separator); the product
  ("LOUNGE USE - 5 HOURS"); a dashed line, then the lounge's features (the first five, then "+N
  more" with the others); **Learn more**, underlined (the lounge's description, 10px); **Upgrade**.
  Each card is as tall as its content.
  - **Upgrade** asks "Smart choice!" (Cancel / Confirm). Confirm saves the visit as the upgrade (its
    date and time as chosen on the page, the guests kept; the original lounge's add-ons taken out
    of the cart, as they're that lounge's), then Book Your
    Visit loads again with the upgraded visit, as PPL2 staging's (it doesn't go to the checkout).
    A failure shows the `upgradefailed` text (or Book Your Visit's).
  - **Phones:** the cards stacked, on a warm grey panel of their own, 16px under the add-ons' one.
    **From 576px:** three side by side, 14px apart. **From 768px:** no panel.
  - **The confirmation** (as staging's): 500px from 576px, the text left, Cancel (outlined) and
    Confirm (filled) side by side, stacked on phones.
- **Both follow the visit's date and time** chosen on the page: each change asks the service again
  (a time chosen before isn't asked again on the same page). Meanwhile the ones shown wait: faded,
  their buttons off.
- **Phones:** a warm grey panel the screen's width, filled Add pills. **Tablets (768px):** no panel,
  outlined Add pills. **From 992px:** the title over a black line and a line under the list,
  outlined Add pills (180px from 1200px), an added add-on's row tinted.
- **While the add-ons are first asked for** (3–5 seconds): "Additional Services" with two
  shimmering placeholder rows (the site's skeleton), and "Loading…" for screen readers. Asked again
  for another date or time, the ones shown wait (faded, their buttons off).
- **The service failing** (down, or no answer in 20 seconds; a passing error is asked once more
  first): under the title, "We couldn’t load the additional services." (the `error` row, or the
  site's translation `addOnsError`) and **Try again** (the site's secondary button), which asks
  again. No upgrades meanwhile; the rest of the page works.
- **Nothing to offer, the service refusing the request** (e.g. a start already past: Try again
  couldn't help), **or no lounge in the cart:** the block takes no space. Add-ons without upgrades,
  or upgrades without add-ons: only that part shows.
- **The block library** (`/docs/library/blocks/add-ons`): the add-ons and upgrades of Book Your
  Visit's sample visit (a Hong Kong lounge, tomorrow), from the add-ons API; Add and Confirm close
  their pop-ups, nothing is saved, and an author's own cart isn't shown or changed.

## Data (`scripts/add-ons.js`)

- **The API:** `POST https://1074235-ppginternal-stage.adobeioruntime.net/api/v1/web/ppg-app/add-ons-list`
  (`apiUrl('addOnsList')`, JSON, no key; it answers in 3–5 seconds).
- **The request** (from the cart's lounge line):

  | Field | Example | From |
  | --- | --- | --- |
  | `productCode` | PRD3341 | the lounge line's product |
  | `locationCode` | LCTN517 | the lounge line's location |
  | `propertyCode` | PRPRTY816 | the lounge line's property |
  | `currencyCode` | HKD | the cart's currency |
  | `serviceCode` | SRVC1619 | the lounge line's service |
  | `iataCode` | HKG | the lounge line's airport |
  | `startDateTime` | 2026-12-10 14:00:00 | the visit's start as chosen on the page |
  | `guests` | `{ "adult": 1, "child": 0 }` | the lounge line's guests |

  Without `guests`, the service prices the upgrades at 0 (they're then not shown).
- **The answer:** `{ addons: [...], upsell: [...], addOnsCount, upsellCount, entity: "addOns" }`.
  - **An add-on** (`addons[]`) has its prices, one per lounge (the catalogue code names it:
    `PRD3876-Add-On-PRPRTY813-…`). **The price shown** is the booked lounge's when it has one in
    stock, else the first in stock, as the source's page (`pickPrice`); its `totalPrice` (after the
    rate plan's discounts). **The maximum:** `masNoOfProductsAllowed`, or the price's
    `availableInventory` when that's less. **Shown:** `productDisplayName`,
    `shortProductDescription`, the first image, in `serviceSequence` order. **Sold out:**
    `availability` false, or no price in stock (`isInventoryAvailable` false or no
    `availableInventory` left): shown with **Sold Out** (see below). **Not shown:** an add-on
    without any price, per-person add-ons (Book Your Visit doesn't offer them yet; Edit Booking
    does).
  - **Also read for each add-on** (`readAddOn`, used by Edit Booking): `stock` (the chosen
    price's `availableInventory`), `limit` (`masNoOfProductsAllowed`), and, per person, one
    adult's and one child's price (`adultPrice`, `childPrice`). A per-person price's `baseRate`
    `adult` and `child` rates are for all the request's adults and children (stage, 2026-12-09: 2
    adults + 1 child → adult 500 = 2 × 250, child 250), so they're split by the request's
    `guests`, rounded to the cent; a group with no guests is 0 (the service rates it 0 then).
    This is the booking system's own rule (its add-on page code); the booking team is still to
    confirm the edge cases.
  - **An upgrade** (`upsell[]`, `productType` Regular: a longer stay or another lounge) can have
    several price plans, listed in no fixed order. **The plan shown and put in the cart** is the
    lowest `totalPrice` in stock (`pickUpgradePrice`). This is a stand-in until the booking team
    confirms its own rule. Its `totalPrice` is for the request's guests, and the cart charges the
    same. `basePriceWithDiscount` (less the upsell's `addOnDiscounts`) isn't shown: the cart
    doesn't apply that discount. **The photo** is the upgrade's own (`images[]`, as staging's card),
    else its lounge's. **The lounge** is the property its catalogue code names, in
    `locations[].properties[]` (`propertyDisplayName`, `shortLocation`, `featureList`, the first
    image by `sequence`, `description`).
  - **Errors:** a refusal of the request (a 200 `{ errorCode, message }`, e.g. DCPE002; or a 400
    `{ error: { code: "UPSTREAM_REQUEST_REJECTED", details: { downstreamCode } } }`, e.g. DCPE090
    for a start already past) isn't asked again. Any other failure (e.g. a passing 400 `{ code,
    error }`, a 500, no answer in 20 seconds) is asked once more. A failure shows nothing.
  - **Kept** for the page, by request (another time and back isn't asked again); not stored.
- **The cart:** an add-on is a line of the booking system's cart (`productType` Add-On), sent with its
  lounge (`setAddon` in `scripts/cart.js`: the lounge's start, the quantity). An upgrade replaces
  the lounge line's catalogue code (`upgradeLounge`: one PUT, the guests kept, the original
  lounge's add-ons taken out: the cart holds only the upgraded lounge).
