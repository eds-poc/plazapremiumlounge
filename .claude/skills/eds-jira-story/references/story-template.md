# Story template

One story per logical section (a live section, built from one or more EDS blocks or sections).
Write it in Markdown, which the JIRA editor takes on paste. Keep the five parts in this order and
under these names. Leave out **E** when there's no gap; no other part is optional.

Give every story a source line at the end of B, saying what was compared and when (date, the EDS
host or branch, the live URL, the widths).

---

```markdown
## <Page>: <section name> (<what the user can do or see>)

### Description

**What it is for:** one or two sentences, in the user's terms (not the code's).

**Live behaviour (the source of truth)**
- **Desktop (≥ 768px):** layout (items per row, alignment, background), content.
- **Mobile (< 768px):** layout and what changes (stacking, slider, hidden parts).
- **Interactions:** hover, click, swipe, keyboard, modals, popovers, autoplay, loop.
- **Business rules and data:** where the items come from (authored / index / API), how many,
  in which order, what decides them. Only rules that were seen or are documented.
- **Analytics:** the live tracking attributes (e.g. `data-adobe-track="<brand>"`).

**EDS composition**
| # | Block (options) | Responsibility |
|---|---|---|
| 1 | Title (center) | The section heading, centred from 768px |
| 2 | Columns (media-image, slider) | The logo cards; a slider below 768px |
| – | Section Metadata: background = grey | The grey band |

**Status**
- **Already works on EDS:** … (measured)
- **Needs authoring only:** … (detail in C)
- **Needs development:** … (detail in E), or "none"

**To confirm:** each thing that couldn't be checked, or that the customer must decide (the live
site's own bugs, content choices). Never fill these in with a guess.

*Compared on <date>: EDS <host/branch> vs live <URL>, at 375, 768, 1024 and 1440px.*

### Authoring Requirements

**Where:** page `<path>` in Document Authoring, section <n> (between "<previous section>" and
"<next section>").

**Section:** Section Metadata table at the end of the section (only the keys it needs):
| Key | Value | Mandatory | Effect |
|---|---|---|---|
| background | grey | Yes | Grey band, as live |

**Block 1: <Block name> (<options>)**
- Table sketch (as authors see it):

  | Block name (options) |  |
  |---|---|
  | *cell* | *cell* |

- Fields:

  | Field | Where | Type | Mandatory | Expected value (live) | Notes |
  |---|---|---|---|---|---|
  | Logo | one cell per logo | Image with alt text | Yes | logo-ppl-dark.png, alt "Plaza Premium Lounge" | alt = brand name |
  | Link | on the image | Link (URL) | No | https://www.plazapremiumfirst.com/ | other sites open in a new tab |

**Block 2: …** (same layout)

**Putting them together:** the order of the blocks in the section, what goes above or between
them, and any page metadata the section needs (key, value, why).

### Acceptance Criteria

Numbered, one checkable outcome each. Name the width when it matters; give data (which item,
which text, which URL).

- **AC-01 (all widths)** The section shows the heading "Our Brands" on a grey band.
- **AC-02 (≥ 768px)** Given 5 logos, then the cards show 3 in the first row and 2 centred in the second, in a centred column narrower than the page.
- **AC-03 (≥ 768px)** When the pointer is over a logo card, then the card grows slightly, and shrinks back when it leaves.
- **AC-04 (< 768px)** When the user swipes left on the logos, then the next logo slides in and its dot becomes the highlighted one; after the last logo the first follows (loop).
- **AC-05 (negative)** Given a cell without an image, then no empty card is shown.
- **AC-06 (keyboard)** When a logo card has focus and Enter is pressed, then its brand site opens in a new tab, and the link is announced as "<brand> (opens in a new tab)".
- **AC-07 (analytics)** Each logo link carries `data-adobe-track="<brand name>"`.

### Major Gaps and Required Fixes

Only gaps that authoring or existing block options can't close (see gap-rules.md).

#### Gap 1: <short name>
- **Gap:** …
- **Current EDS behaviour:** … (measured or read)
- **Expected (live) behaviour:** …
- **Why authoring can't fix it:** which block or field would be needed and doesn't exist (README
  and code checked).
- **Required change:** what has to change (block feature, new option, data/API, analytics), in
  functional terms. No implementation detail.
```

---

## Writing rules

- **Plain, specific language.** Say what is seen and where: "3 per row", "the last 2 centred",
  "opens in a new tab", "the current dot is highlighted", "the image is above the text on mobile".
- **No design values.** Stories describe behaviour and layout, not the design system. Don't write:
  - colour codes or colour values (hex, rgb), e.g. `#f5f4f1`: say "grey band", "white card",
    "maroon button";
  - font sizes, font weights or font names, e.g. "32px", "weight 500": say "the heading is smaller
    on mobile" only when it matters;
  - sizes, widths, heights, gaps, spacing, padding, corner radii, shadows, e.g. "165px high",
    "15px apart": say "evenly sized cards", "rounded corners", "a small space between cards",
    "narrower than the page";
  - animation durations, scale factors or easing, e.g. "110% over 0.5s": say "grows slightly on
    hover", "slides to the next card".

  The captured values are for **your** comparison: they decide whether EDS looks like live. Write
  only the result, in words. Design detail is the design's job; testers compare against live at
  the same width.
- **Values that stay**, because they are test conditions or rules, not design:
  - the screen widths to test at, and where the layout changes (e.g. "≥ 768px", "< 768px");
  - counts and order (items per row, number of dots, which item is tall, first or last);
  - texts, labels, URLs, alt texts, metadata keys and values;
  - behaviour rules such as "changes slide every 5 seconds" or "loops after the last card";
  - analytics attribute names and values.
- **Banned without a measurable outcome:** "works as expected", "matches the design", "as per live",
  "properly", "correctly", "looks good", "responsive", "user-friendly", "etc.".
- **Each AC tests one thing.** Split "and" criteria that need two different checks. A tester (or a
  Playwright test) must be able to pass or fail it alone.
- **Cover, where they apply:**
  - rendering at the widths;
  - each option or variation in use;
  - interactions;
  - links (target, new tab);
  - empty or missing content (negative);
  - loading and error states for data;
  - keyboard and screen reader;
  - reduced motion for animation;
  - analytics;
  - authoring (an author can build it from C alone).
- **Facts come from the captures** (live CSS, EDS rendering). If live and EDS differ, the AC
  describes live's behaviour or layout in words, and B says what EDS does today.
- **Names as authors see them:** block names and options as in the block README
  ("Columns (media-image, slider)"), not CSS classes.
- **No implementation detail** in A to D (no file names, functions or selectors). E names what must
  change, not how.
