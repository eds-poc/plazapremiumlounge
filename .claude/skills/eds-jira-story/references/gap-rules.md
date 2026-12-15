# Authoring difference or development gap?

Put every difference found in **exactly one** place:
- **C (authoring) and D (AC):** what an author can fix with existing blocks, options, metadata and
  sheets;
- **E (Major Gaps and Required Fixes):** what only a code, block, data or API change can fix.

## The test

Ask in order. The first "yes" decides.

1. **Is it content?** Text, typos, which items appear, their order, images, alt text, the links
   authors enter (including `#` placeholders and drafts links). → **Authoring.**
2. **Does a documented option, row, section metadata key or page metadata key produce the live
   behaviour?** Check the README and the code (authoring-sources.md). → **Authoring**: name the
   option or key in C.
3. **Is it decided by a sheet or index the blocks already read** (e.g. `showOnHomepage` in the
   offers index)? → **Authoring** (the sheet or page metadata).
4. **Does it need something no block, option or key provides?** A behaviour, a layout, a field, a
   data source, an analytics attribute or an accessibility fix. Check the README **and** the code
   before saying so. → **Development gap (E).**
5. **Can't tell?** → **To confirm** in B. Say what was checked, and don't classify it.

Ordinary content and configuration differences are **never** Major Gaps, however many there are.
A missing live section that no existing block can build **is** a Major Gap (say which blocks were
considered and why they don't fit).

## When there's a choice

If an authoring change fixes it, it's authoring, even when a code change could also fix it. Give
the authoring fix in C, and add the code alternative under To confirm. For example:
- The Our Brands slider's screen-reader label is "Images": the heading is in a Title block, and
  the Columns block reads the heading only from plain text above it.
- The Columns README says to author the heading as plain text with Section Metadata
  `title-position` = `center`. That gives the label "Our Brands". → **Authoring.**
- Under To confirm: "or make Columns also read a Title block's heading (code change)".

## Examples (en-uk homepage, 2026-12-14)

| Difference | Where | Why |
|---|---|---|
| Heading "…Lounges and Passess" vs live "…Lounges" | C/D | Content (typo) |
| Lounge cities differ (EDS Helsinki, Dallas Fort Worth… vs live Sydney, Dar Es Salaam…) | C/D | Content |
| Four Our Brands logos link to `#`; live links to the brand sites | C/D | Links authors enter |
| WeChat icon links into `/en-uk/drafts/` | C/D | Links authors enter (move the QR image out of drafts) |
| Award banner alt text is Japanese on the English page | C/D | Content |
| Offer cards show 3 offers; live 5 | C/D | `showOnHomepage` in each offer page's metadata (and pages not migrated yet) |
| "More info" goes to `/chef-series`, 404 on EDS | C/D + To confirm | Content: migrate the page or link to live; the customer decides |
| Our Brands slider label "Images" | C/D | Heading as plain text above the block (README), not a Title block |
| No `data-adobe-track` on any EDS block (live has them on the newest-lounge tiles and the brand logos) | **E** | No block or option adds analytics attributes |
| Live "Find the right pass for your journeys" (passes for the visitor's airport, Change airport) has no EDS section | **E** | No EDS section builds it. To confirm: whether an option on Quick Buy or Pass Finder could, the scope, and the data source |

## Not differences: hidden on live

The live markup has things visitors never see. Check `hiddenByCss` in `live.json` (and Bootstrap
`d-none`) before calling anything missing on EDS. On the homepage, two things are in the markup but
hidden by the page's own CSS, so they are **not** gaps:
- the "Offer" tag on the offer cards: `.offerCarousel-item .offerImg .tag { display: none !important }`;
- the award banner heading "World's Best Independent Airport Lounge for Nine Years in a Row":
  `section.award-badges h2.title { display: none !important }`.

An EDS page that leaves them out matches what visitors see. Mention the hidden markup under
To confirm only if the customer may want it shown.

## Don't classify

- **Differences you didn't see.** Only what the captures or a check show (rendering, link status,
  CSS rules, README, code).
- **Live bugs as requirements:** relative links missing `/`, file names as alt text. These are notes
  for the customer.
- **Third-party behaviour** (tag managers, chat widgets) unless the section depends on it.
