# Worked example (block mode): an excerpt for two Columns variations

The excerpt shows the format of a block story: two variations of Columns, shortened. A real Columns
story has every variation found (10 in use on 14 Dec 2026) and every page (17).
- Facts for V1 come from the homepage comparison of 14 Dec 2026.
- V2's live details are marked ‹…›: they come from the about-us live capture, which this excerpt
  doesn't include.

What the scripts gave:
- **block-variations:** 13 options. `media-image` and `slider` are in the README, code, CSS and
  library. `footer-brands` is used on 5 pages but is read by the Footer block, not by Columns.
- **find-block-pages:** 17 pages. `media-image, slider` is on the 6 homepages (/, /en-uk/, /ja-jp/,
  /pt-br/, /zh-cn/, /zh-hk/); `media-image` alone is on /en-uk/about-us. 1,198 pages in copy,
  backup and test folders were left out.
- **pick-pages:** V1 → /en-uk/ (representative); V2 → /en-uk/about-us. Both live pages "likely".
- **link-check --block:** `#` links in V1 on /, /en-uk/ and /zh-cn/.

---

## Columns block: image cards and side-by-side layouts (excerpt: 2 of 10 variations)

### Description

**What it is for:** shows content side by side. With `media-image`, it's a set of evenly sized
image cards, e.g. partner or brand logos.

**Variations**
| # | Variation (as authored) | What it does | Pages | Live reference |
|---|---|---|---|---|
| V1 | Columns (media-image, slider) | Logo cards in a centred grid; a looping, swipeable row with dots on mobile | 6 | Homepage "Our Brands" |
| V2 | Columns (media-image) | Image cards in a centred grid at every width (no slider) | 1 | About us ‹section› |

**Live behaviour, per variation**
- **V1:**
  - **desktop (≥ 768px):** white logo cards with rounded corners, 3 per row, the last row
    centred, in a column narrower than the page, on a grey band;
  - **mobile (< 768px):** a looping row of cards, the next one partly visible at the right
    edge, dots below with the current one highlighted, no arrows;
  - **hover:** a card grows slightly;
  - **analytics:** `data-adobe-track="<brand name>"` on each logo.
- **V2:** ‹layout per width from the about-us capture›; no slider at any width.

**Works with:** a heading in plain text above the block, with Section Metadata
`title-position` = center (it also names the V1 slider), and `background` = grey.

**Status**
| Variation | Already works on EDS | Needs authoring | Needs development |
|---|---|---|---|
| V1 | grid, card look, hover, mobile slider, loop, dots, tooltips | brand links are `#` on /, /en-uk/ and /zh-cn/; the heading is a Title block (slider announced "Images") | click tracking (Gap 1) |
| V2 | ‹…› | ‹…› | ‹…› |

**Pages using the block (excerpt)**
| Page | Variation(s) | Live counterpart | Checked | Issues |
|---|---|---|---|---|
| /en-uk/ | V1 | www.plazapremiumlounge.com/en-uk | compared with live | 4 `#` links |
| /zh-cn/ | V1 | www.plazapremiumlounge.com/zh-cn | authoring and links | 4 `#` links |
| /ja-jp/ | V1 | www.plazapremiumlounge.com/ja-jp | authoring and links | – |
| /en-uk/about-us | V2 (and 1 other) | www.plazapremiumlounge.com/en-uk/about-us | compared with live | ‹…› |

*Compared on 14 Dec 2026: 17 EDS pages (main preview), 7 live pages, at 375, 768, 1024 and 1440px.*

### Authoring Requirements

**The block (all media-image variations):** one cell per image; rows and empty cells don't matter.

| Field | Where | Type | Mandatory | Expected value | Notes |
|---|---|---|---|---|---|
| Image | one cell each, in display order | Image + alt text | Yes | the live images | Alt = the name, e.g. the brand |
| Link | on the image | Link (URL) | No | the live destination | Other websites open in a new tab |

**Per variation**
- **V1, `Columns (media-image, slider)`:** add `slider`. Put a Heading 2 in plain text above the
  block, and Section Metadata `title-position` = center, `background` = grey.
- **V2, `Columns (media-image)`:** ‹the heading and section metadata as on the about-us page›.

### Acceptance Criteria

- **AC-B-01 (≥ 768px)** The image cards sit in a centred grid, 3 per row, with a short last row centred.
- **AC-B-02 (all widths)** Each image is shown whole (not cropped or stretched), centred in its card.
- **AC-B-03 (negative, authoring)** Given an empty cell, no empty card is shown.
- **AC-V1-01 (< 768px)** The cards show as one looping row with one dot per card; the current card's dot is highlighted.
- **AC-V1-02 (< 768px)** Swiping left from the last card brings the first card next.
- **AC-V1-03 (screen reader, < 768px)** The row is announced as a carousel named after the section heading ("Our Brands").
- **AC-V2-01 (< 768px)** The cards stay a grid that wraps; no dots show and nothing slides.
- **AC-P-01** On each page in the pages table, the block shows with no console errors.
- **AC-P-02** No Columns instance on any page links to `#` or into /drafts/.

### Major Gaps and Required Fixes

#### Gap 1: logo click tracking (V1; 6 pages)
- **Gap:** live's analytics attribute on each logo is missing on EDS.
- **Current EDS behaviour:** no `data-adobe-*` attributes on the logo links.
- **Expected (live) behaviour:** `data-adobe-track="<brand name>"` on each logo link.
- **Why authoring can't fix it:** Columns has no analytics field, and authors can't add attributes
  to links.
- **Required change:** the logo links carry the brand name as their tracking value.
