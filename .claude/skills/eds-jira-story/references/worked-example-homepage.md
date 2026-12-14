# Worked example: en-uk homepage, "Our Brands"

Compared on 2026-12-14: EDS `main--plazapremiumlounge--eds-poc.aem.page/en-uk/` (section S4) with
live `www.plazapremiumlounge.com/en-uk` (`section.our-partners`), at 375, 480, 600, 767, 768, 1024
and 1440px.

**What the captures showed:**
- **map-sections:** "Our Brands" is matched to S4, Title (center) + Columns (media-image, slider)
  [background=grey].
- **live.json:**
  - the `.partners-card` rules (165px high, white, 15px radius, 50px 30px padding, hover
    scale 1.1 over .5s, image max 125 × 100);
  - the Owl settings `{ loop: true, autoWidth: true, margin: 15, nav: false, dots: true }`;
  - items 300px (≤ 767.98px) and 250px (≤ 519.98px);
  - five links, each with `data-adobe-track="<brand>"`.
- **eds.json:** the same measurements on EDS, and the slider label "Images".

These values are only for the comparison. The story says what they mean in words ("white cards
with rounded corners", "grows slightly on hover") and never repeats them.
- **link-check:** four `#` links on EDS.
- **The Columns README** says to put the heading in plain text above the block, with Section
  Metadata `title-position` = `center`. So the "Images" label is an authoring fix, not a gap.

The story as the skill writes it:

---

## Homepage: Our Brands (brand logos grid, and a logo slider on mobile)

### Description

**What it is for:** shows the group's five brands as logo cards, each linking to that brand's
website.

**Live behaviour (the source of truth)**
- **Desktop (≥ 768px):**
  - The heading "Our Brands" is centred above a centred grid, narrower than the page, with 3 logos
    per row. With 5 logos, the second row has 2, centred.
  - Each logo sits in its own white card with rounded corners. All cards are the same size, and
    each logo is shown whole, centred in its card.
  - The section is a grey band.
- **Mobile (< 768px):**
  - The heading is left-aligned, and smaller.
  - The logos are a looping, swipeable row of cards, with the next card partly visible at the
    right edge.
  - Dots sit below, one per logo, the current one highlighted. There are no arrows.
- **Interactions:** on hover, a card grows slightly. Swiping moves the row, and a dot goes to its
  logo.
- **Links (live):**

  | Logo | Link |
  |---|---|
  | Plaza Premium Lounge | `#` (no destination) |
  | Plaza Premium First | https://www.plazapremiumfirst.com/ |
  | Aerotel | https://www.myaerotel.com/en-uk |
  | ALLWAYS | https://www.allwaysvip.com/ |
  | Airport Dining | https://www.airport-dining.com/ |

  Each link has a tooltip with the brand name.
- **Analytics:** each logo link carries `data-adobe-track="<brand name>"`.

**EDS composition**
| # | Block (options) | Responsibility |
|---|---|---|
| 1 | Heading in plain text, with Section Metadata `title-position` = center | "Our Brands", centred from 768px, left on mobile |
| 2 | Columns (media-image, slider) | The logo cards: the grid from 768px, the looping slider with dots below |
| – | Section Metadata `background` = grey | The grey band |

**Status**
- **Already works on EDS** (measured at 7 widths):
  - the grid, the card look and the logo sizing;
  - the hover;
  - the mobile slider: card widths, spacing, loop and dots;
  - brand-name tooltips.
- **Needs authoring only:**
  - four brand links (`#` today);
  - the heading authored as plain text (it's a Title block today, so the slider is announced as
    "Images" instead of "Our Brands").
- **Needs development:** the analytics attributes (Gap 1).

**To confirm**
- **The Plaza Premium Lounge logo:** live has no destination (`#`); EDS links to
  plazapremiumlounge.com/en-uk in a new tab. Which one does the customer want?
- **Alternative for the label:** keep the Title block, and make Columns also read a Title block's
  heading (a code change).

*Compared on 2026-12-14: EDS main preview vs live www.plazapremiumlounge.com/en-uk, at 375, 768, 1024 and 1440px.*

### Authoring Requirements

**Where:** page `/en-uk/` (the homepage) in Document Authoring. It's the section after the featured
offers carousel and before "Let's connect!".

**Section:** a Section Metadata table at the end of the section:
| Key | Value | Mandatory | Effect |
|---|---|---|---|
| background | grey | Yes | The grey band |
| title-position | center | Yes | Centres the heading from 768px; it stays left-aligned on mobile, as live |

**Heading:** "Our Brands" as **Heading 2**, in plain text above the block (not a Title block). The
slider takes its screen-reader name from it.

**Block: Columns (media-image, slider)**

| Columns (media-image, slider) |  |  |
|---|---|---|
| *logo* | *logo* | *logo* |
| *logo* | *logo* |  |

| Field | Where | Type | Mandatory | Expected value (live) | Notes |
|---|---|---|---|---|---|
| Logo | one cell per logo, in display order | Image + alt text | Yes | the live logos of Plaza Premium Lounge, Plaza Premium First, Aerotel, ALLWAYS and Airport Dining | Alt text = the brand name ("Plaza Premium First"). It becomes the link's name and tooltip |
| Link | on the image (select the image, add the link) | Link (URL) | No | the brand URLs in B | Other websites open in a new tab; pages of this site open in the same tab. No link text is needed |
| Rows and empty cells | anywhere | – | – | – | They don't matter: the layout comes from the screen size, and empty cells are skipped |

**Putting them together:** heading, then the Columns block, then the Section Metadata, all in one
section.

### Acceptance Criteria

- **AC-01 (all widths)** The section is a grey band with the heading "Our Brands" (H2).
- **AC-02 (≥ 768px)** The heading is centred. **(< 768px)** It is left-aligned.
- **AC-03 (≥ 768px)** The five logos show as cards, 3 in the first row and 2 centred in the second, in a centred column narrower than the page.
- **AC-04 (≥ 768px)** All cards are white, the same size, with rounded corners; each logo is shown whole (not cropped or stretched), centred in its card.
- **AC-05 (≥ 768px)** When the pointer is over a card, the card grows slightly; when it leaves, it shrinks back.
- **AC-06 (< 768px)** The logos show as one row of cards, with the next card partly visible at the right edge.
- **AC-07 (< 768px)** Five dots show below the row; the dot of the first visible logo is highlighted and the others aren't.
- **AC-08 (< 768px)** When the user swipes left, the next logo moves into first place and its dot becomes the highlighted one.
- **AC-09 (< 768px)** When the user swipes left from the last logo, the first logo follows (loop).
- **AC-10 (< 768px)** When the user taps the 4th dot, ALLWAYS moves into first place.
- **AC-11 (< 768px, keyboard)** With a logo focused, the Right arrow key moves to the next logo.
- **AC-12 (< 768px, reduced motion)** With reduced motion on, the row jumps to the next logo without sliding.
- **AC-13** Plaza Premium First, Aerotel, ALLWAYS and Airport Dining each open the URL in the table in B, in a new tab.
- **AC-14** The Plaza Premium Lounge logo follows the customer's choice (To confirm).
- **AC-15 (screen reader)** Each logo link is announced by its brand name and "opens in a new tab".
- **AC-16 (screen reader, < 768px)** The slider is announced as a carousel named "Our Brands".
- **AC-17** Each logo shows its brand name as a tooltip on hover.
- **AC-18 (negative, authoring)** Given an empty cell or a cell without an image, no empty card or dot is shown.
- **AC-19 (negative, < 768px)** Given only logos that all fit on screen, no dots show and the row doesn't move.
- **AC-20 (analytics)** Each logo link carries `data-adobe-track` with the brand name, as live (after Gap 1).

### Major Gaps and Required Fixes

#### Gap 1: brand logo click tracking
- **Gap:** the live analytics attribute on each brand logo is missing on EDS.
- **Current EDS behaviour:** the logo links have no `data-adobe-track` (or any analytics)
  attribute.
- **Expected (live) behaviour:** each logo link has `data-adobe-track="<brand name>"`, which the
  site's analytics read for click tracking.
- **Why authoring can't fix it:** Columns (media-image) has no field or option for analytics
  attributes (README and code checked), and authors can't add attributes to links in Document
  Authoring.
- **Required change:** the logo links carry the brand name as their tracking value (from the alt
  text), as live does. Analytics to confirm that the attribute name and values are still the ones
  they use.
