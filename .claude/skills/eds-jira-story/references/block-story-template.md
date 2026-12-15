# Block story template (block mode)

**One consolidated story per block**, covering every variation and every EDS page that uses the
block. Markdown, which the JIRA editor takes on paste. Keep the five parts in this order and under
these names. Leave out **E** when there's no gap; no other part is optional.

Everything in [story-template.md](story-template.md#writing-rules) applies:
- the writing rules;
- **no design values**: no colour codes, font sizes or weights, sizes, gaps, spacing, radii,
  shadows or timings; describe the look in words;
- the banned vague wording;
- one checkable outcome per acceptance criterion.

Terms:
- **Variation:** an option combination in use (e.g. `Columns (media-image, slider)`), or a
  documented option no page uses.
- **Authoring mode:** a different way of filling the same block (e.g. typed cards vs. cards from
  an index, with or without a Buttons row). Cover each mode in use like a variation.

---

```markdown
## <Block name> block: <what it does> (<n> variations)

### Description

**What it is for:** one or two sentences, in the user's terms.

**Variations**
| # | Variation (as authored) | What it does | Pages | Live reference |
|---|---|---|---|---|
| V1 | Columns (media-image, slider) | Logo cards; a looping slider on mobile | 6 | Homepage "Our Brands" |
| V2 | Columns (social, space-above) | … | 1 | Connected to Wi-Fi "…" |
| V3 | Columns (boxed) | … | 0: not used on any page | – (To confirm: in scope?) |

**Live behaviour (the source of truth), per variation**
- **V1:**
  - **desktop (≥ 768px):** …
  - **mobile (< 768px):** …
  - **interactions:** …
  - **data and rules:** …
  - **analytics:** …
- **V2:** …

**Works with:** the blocks and settings it's combined with, and each one's job. For example, a
Title or plain heading above it, or Section Metadata `background`. Context only: those blocks have
their own stories.

**Status**
| Variation | Already works on EDS | Needs authoring | Needs development |
|---|---|---|---|
| V1 | … | four `#` brand links (3 pages) | click tracking (Gap 1) |

**Pages using the block** (every page; drafts, the block library and copy/test folders left out)
| Page | Variation(s) | Live counterpart | Checked | Issues |
|---|---|---|---|---|
| /en-uk/ | V1 | www.plazapremiumlounge.com/en-uk | compared with live | 4 `#` links |
| /zh-cn/ | V1 | – | authoring and links | 4 `#` links |
| /en-uk/footer (fragment) | V4 | the footer on /en-uk | compared with live | – |

Say what was left out: "<n> pages in copy/backup/test folders were not scanned".

**To confirm:** each thing that couldn't be checked, or that the customer must decide: variations
no page uses, live bugs, content choices, uncertain live pages.

*Compared on <date>: <n> EDS pages (main preview), <n> live pages, at 375, 768, 1024 and 1440px.*

### Authoring Requirements

**The block (all variations)**
- Table sketch:

  | Block name |  |
  |---|---|
  | *cell* | *cell* |

- Fields (base):

  | Field | Where | Type | Mandatory | Expected value | Notes |
  |---|---|---|---|---|---|

**Per variation:** the option to add after the block name, and only what changes (extra or
different rows and cells, other expected values, the section metadata it needs):
- **V1, `Block (option-a, option-b)`:** …
- **V2:** …

**Putting it together:**
- what goes above, below or inside the block;
- section and page metadata, per variation;
- one example page per variation.

### Acceptance Criteria

Grouped and numbered. Each one names the width when it matters and gives data (which page, item,
text or URL):
- **Base (every variation):** AC-B-01, AC-B-02 …: what every instance does (rendering, links,
  empty or missing content, keyboard, screen reader).
- **Per variation:** AC-V1-01 … for what that variation adds or changes; AC-V2-01 …
- **Pages:** AC-P-01 …: page-level checks across the pages table. For example:
  - "Each page in the pages table shows the block with no console errors";
  - "No instance links to `#` or into /drafts/";
  - "Each language page shows its own language's texts".

### Major Gaps and Required Fixes

Only gaps that authoring or existing options can't close ([gap-rules.md](gap-rules.md)). Say which
variations and pages each gap affects.

#### Gap 1: <short name> (V1, V3; <n> pages)
- **Gap:** …
- **Current EDS behaviour:** …
- **Expected (live) behaviour:** …
- **Why authoring can't fix it:** …
- **Required change:** …
```

---

## Rules for block stories

- **Only the named block.** Blocks used with it appear in "Works with" and C as context. They never
  get ACs or gaps of their own, unless the named block depends on them (say so).
- **Every page** found is in the pages table, and **every variation** is in the variations table:
  - a variation in use, with its pages;
  - a documented option no page uses: "not used on any page";
  - an option in use that the block doesn't support: flagged, and listed under To confirm, or as a
    gap if it breaks something.
- **Live comparison** runs on the picked pages: one per variation and authoring mode, plus outliers.
  The other pages are checked from their authored rows and links, and the pages table says which
  was done. Never present an authoring-only check as a live comparison.
- **Uncertain live pages:** if a picked page has no certain live counterpart, ask the user for the
  URL before comparing, and never assume one. A page is uncertain when:
  - the picker says "ask";
  - the capture says "LIVE PAGE NOT CERTAIN";
  - the block's section can't be matched.
- **One story per block.** If a story for the block already exists, say so and offer to update it.
  Never write a second one.
