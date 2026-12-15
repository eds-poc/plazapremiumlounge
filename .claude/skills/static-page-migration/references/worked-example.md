# Worked example: About Us in two languages (dry run, 15 Dec 2026)

**Input:** `https://www.plazapremiumlounge.com/en-uk/about-us` and
`https://www.plazapremiumlounge.com/zh-hk/about-us`.

## 1. Snapshots and analysis

- **`/en-uk/about-us`:** en-uk, `<html lang="en">`. It has 5 sections: `section.about`,
  `.company`, `.our-partners`, `.core-value` and `.milestone`. The `.fr-view` in Core Values is
  **plain** (text only), and there are no flags.
- **`/zh-hk/about-us`:** **ASK.** Its canonical is `https://www.plazapremiumlounge.com/zh-hk`, and
  the sections are the zh-hk **homepage's** (explore, latest-offer, featured-offer…). So live has
  no zh-hk About Us page; it answers that URL with the homepage. This is **not migrated**: ask the
  user for the right URL, or whether the page exists in zh-hk at all. It must never be built from
  the en-uk content.

## 2. URLs

| Live | EDS | Result |
|---|---|---|
| /en-uk/about-us | /en-uk/about-us | unchanged. **CONFLICT:** already a page in Document Authoring and in the workspace → ask: keep, or replace |
| /zh-hk/about-us | /zh-hk/about-us | unchanged, no page yet. Blocked by the ASK above |

Both rows go in the mapping sheet as **Pending**. The zh-hk row's Remarks say "live answers
this URL with the zh-hk homepage".

## 3. Mapping proposal (en-uk; shown to the user, then wait)

| Live section | Blocks (as authored) | Section metadata | Status |
|---|---|---|---|
| S0 About Plaza Premium Group: H1 + intro | Title (center) | background = grey | Supported |
| S1 The Company: text beside two photos | Columns (text-image, vertical-center, stack-on-tablet, text-large) | – | Supported |
| S2 Our Services: 3 brand logos | heading (default content) + Columns (media-image) | background = grey, title-position = center | Supported |
| S3 Core Values + Our Founder | Title (compact, large-multiline-heading) + Featured Carousel (image-narrow, rounded, text-first, text-large), with a background row | – | Supported |
| S4 Awards and Milestones: a year per panel | Title + "Explore" (default content) + Accordion (columns-3) | – | Supported |

**Notes for the user:**
- Live's logo links are `#`, so no links are authored.
- Live's photo alt texts are file-like names (`AboutCompany01-cz33scnh`): a live bug. A
  description needs agreeing.
- Live's `<title>` is just "Plaza Premium Lounge", with no description: the page title needs
  agreeing.

**The page:** Supported. The existing EDS page uses exactly these blocks. The catalog and the
READMEs confirm each one.

## 4. Validation (of the existing EDS page against live)

`verify-pages.mjs` at 375, 768, 1024 and 1440px:
- the blocks per section match the mapping;
- every live section's text is on the page at 100%, including the closed accordion panels;
- the sheet row and the title are correct;
- one WARN: EDS's alt texts aren't live's (they're descriptions instead of file names: as agreed,
  not an error).

## 5. Report to the user

- **en-uk About Us:** Supported. It already exists on EDS: keep it, or re-import it?
- **zh-hk About Us:** not migrated. Live has no such page (it answers with the zh-hk homepage).
  The right URL is needed.
- **Unsupported Pages / Sections:** none.
- **Sheet:** 2 rows, Pending. Local only; nothing in DA, nothing previewed or published.
