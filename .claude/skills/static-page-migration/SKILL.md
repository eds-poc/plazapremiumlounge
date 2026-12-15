---
name: static-page-migration
description: Migrate static content from live plazapremiumlounge.com pages (one URL or a list, any language folder) to EDS pages using ONLY the existing blocks and their options, never creating or changing a block, option, block CSS or block JS. Builds a catalog of the existing block library (README, code, CSS, DA library), analyses each live page (language, sections, content, metadata), proposes a section-to-block mapping and waits for approval, reports what can't be built (Unsupported / Partially Supported), keeps the live URL as the EDS path wherever EDS allows (changes recorded with reasons, conflicts asked), imports the approved pages locally through the project's import pipeline, keeps ONE consolidated live-to-EDS URL mapping sheet (/page-url-mapping), and validates each page against live. Use for "migrate these pages to EDS", "migrate <URL>", "bulk migrate this list", "migrate the zh-hk version of <page>", "static content migration".
---

# Static page migration (existing blocks only)

You get **one live URL or a list**, in any of the site's language folders (`/en-uk`, `/zh-cn`,
`/zh-hk`, `/ja-jp`, `/pt-br`). You migrate their static content into EDS pages built from the
**existing** blocks and options, keep **one** URL mapping sheet, and report everything that
can't be built.

## Rules (the user's; don't change them without asking)

- **Existing blocks and options only.**
  - Never create a block or an option, and never change a block's CSS or JS.
  - Local import scripts (`migration-work/static-migration/importers/`) are allowed: they build
    authored tables. They are working files, not block code, and they're never committed.
- **The block catalog is the only vocabulary.** What a block does comes from its README and its
  code, never from its name ([mapping-rules.md](references/mapping-rules.md)). A **dynamic**
  block (it fetches an API, a sheet or an index) reproduces a live section only if live's section
  is that same data. Check it; never assume.
- **The live site is the source of truth** for content and UI.
  - Content is migrated **exactly**: no translation, no rewriting, no invented text, no duplicated
    text. Desktop and mobile copies of the same content are taken once.
  - Live markup hidden by CSS isn't content.
- **Authored HTML:**
  - A `.fr-view` **with its own layout** (its own `<style>`, `<script>`, iframes, forms, layout
    `div`s, classes or inline styles) is **Unsupported**. It is reported, not migrated, and there
    is no Embed Code fallback (the user's choice). The html-embed skill can migrate it if the user
    asks.
  - A **plain** `.fr-view` (only paragraphs, headings, lists, links, images, tables) is ordinary
    default content, as on the news pages.
- **Unsupported is never silent.** Every page and section that can't be built is reported:
  page, section, reason, missing capability. Its status is **Unsupported** or
  **Partially Supported**.
  - Visual differences that only a block change could fix are reported, not fixed.
  - Don't propose a new block or option unless the user asks.
- **Approval first.** Show the mapping per page, or per template group of same-structure pages,
  and **wait for the user's OK** before importing anything.
- **Ask, never assume**, when:
  - the language is unclear (folder vs `<html lang>`);
  - a language version's live URL is unknown;
  - the live page can't be fetched;
  - a URL conflicts with an existing page;
  - nothing is left of a URL segment after normalising.
- **Languages:** each language version comes from **its own live URL**, never from another
  language's content. Pages stay in their language folder.
- **URLs:** the EDS path is the live path, changed only where EDS can't serve it
  ([url-rules.md](references/url-rules.md)). Each change goes in the sheet with its reason.
  Conflicts are never overwritten or renamed silently.
- **One mapping sheet** for the whole site: `content/page-url-mapping.json` (Document Authoring
  `/page-url-mapping`). Its columns are **Language | Live Page URL | EDS Page URL | Migration
  Status | Remarks**. It has one row per live URL, updated in place. Never make a second sheet.
- **DA conventions:**
  - Section Metadata goes at the end of its section.
  - The page **Metadata table is the last element of the last section**, never its own section.
  - Metadata uses live's values: Title without " | Plaza Premium Lounge", Description, Image,
    and for offer pages Published Date and Tag.
- **Pages only: no branch, commit or PR per migration** (the user's choice). A migration makes EDS
  pages and nothing else in git. The import scripts it needs are local working files in
  `migration-work/static-migration/importers/` (git-ignored, kept for re-imports and similar
  pages). Only a fix to this skill itself goes on the skill's branch.
- **Local only.** The import writes the workspace (`content/`). Upload to Document Authoring, or
  preview, or publish, only when the user asks for it in their current message. The mapping sheet
  is never previewed or published, because it would become a public JSON.
- **The live site is bot-protected:** snapshots come through Bright Data, one page at a time.

## Workflow

Run from the repository root. Set `S=.claude/skills/static-page-migration/scripts`,
`H=.claude/skills/html-embed-page-migration/scripts` and
`CI=/home/node/.excat-marketplaces/excat-marketplace/excat/skills/excat-content-import/scripts`.
Run files go in `migration-work/static-migration/`.

0. **No branch.** Stay on the current branch; a migration commits nothing. Put the URLs, one per
   line, in `migration-work/static-migration/urls/<batch>.txt` (`$U` below).

1. **Block catalog**, refreshed for every batch:
   ```
   node $S/block-catalog.mjs
   ```
   For every block it gives:
   - its purpose;
   - its options, and their sources (README, code, CSS, DA library), with mismatches flagged;
   - the row labels the code reads;
   - whether an import parser exists;
   - its kind: static, dynamic, or site (header, footer, fragment).

   Before mapping a section to a block, **read that block's README and code**.

2. **Snapshots and analysis** (Bright Data, one page at a time):
   ```
   node $H/prepare-snapshots.mjs --urls $U
   node $S/analyze-pages.mjs --urls $U
   ```
   Per page it gives:
   - the language check;
   - the metadata;
   - the sections in order, with their headings, text, images, links, lists, tables, forms and
     iframes, and the desktop-only and mobile-only copies;
   - the `.fr-view` kind: plain, or with its own layout;
   - flags;
   - a template group.

   Act on every **ASK** flag before going on.

3. **URLs:**
   ```
   node $S/url-map.mjs --urls $U
   node $S/mapping-sheet.mjs --from-urlmap
   ```
   - It gives each URL's EDS path, its changes with reasons, and its conflicts.
   - The rows go in the sheet as **Pending**.
   - For every **CONFLICT**, ask: keep the existing page, replace it, or use another path. When
     the existing page was authored by hand, say so.

4. **Mapping proposal** per template group, in `migration-work/static-migration/<template>/`:
   - `mapping.md` for the user;
   - `mapping.json` for the checks:
     ```
     { "template": "<id>", "pages": ["<URL>", …], "sections": [
       { "live": 0, "name": "…", "status": "Supported|Partially Supported|Unsupported",
         "blocks": ["Title (center)", "Columns (media-image, slider)"],
         "sectionMetadata": { "background": "grey" }, "defaultContent": "heading + paragraph",
         "edsSection": 1, "notes": "…", "missing": "only for Partially/Unsupported: what's missing" } ] }
     ```
   - For each live section: the blocks and options that reproduce it (catalog entries), the
     section metadata, the default content, and what's left out or differs.
   - **Content between the sections** (e.g. an offer page's general terms in a `.container-fluid`
     after `section.offer`) is listed as a section too. Map it like the others.
   - `edsSection`: when several live sections build one EDS section (e.g. the offer text and the
     general terms, together in one inset section), give them the same number. verify-pages checks
     the blocks per EDS section.
   - The page status follows its sections.

   Then **stop**. Show the mapping and the unsupported list, and wait for approval.

5. **Import** (approved groups only):
   - **Reuse or write** a local import script, `$I/import-<template>.js`
     (`I=migration-work/static-migration/importers`). Reuse one already there when the page has
     the same structure: `import-offer-text.js` (an offer page with a plain-text body),
     `import-subscribe-newsletter.js` (banner + text + newsletter form). Otherwise:
     - Base it on the house import scripts (`tools/importer/import-news.js`, `import-html-embed.js`).
     - Import the shared helpers from the repository:
       `from '../../../tools/importer/parsers/embed-code.js'`.
     - Use generic selectors, never checks for one page.
     - Only catalog blocks, with exactly the names and options approved, e.g.
       `WebImporter.Blocks.createBlock(document, { name: 'Columns (media-image, slider)', cells })`.
     - Same-site images move to the DAM (the `damPath` and `isLocal` helpers in
       `parsers/embed-code.js`).
     - The Metadata table is last in the last section.
   - **Bundle and import from the snapshots:**
     ```
     $CI/aem-import-bundle.sh --importjs $I/import-<template>.js
     node $CI/run-bulk-import.js --import-script $I/import-<template>.bundle.js \
       --urls $U --html-dir migration-work/source-snapshots
     ```
   - **Existing pages:** the import skips pages that already exist. Pass `--force` only for pages
     the user agreed to replace. A page edited by hand is kept unless the user agrees to lose the
     edits.
   - **Assets:** `node $H/download-assets.mjs --urls …` moves the DAM assets into
     `content/media-da/…`.
   - **The page path:** the import must write the page at the sheet's EDS path. If its path rule
     differs, fix the import script, then re-bundle and re-import. Never move or rename imported
     files.

6. **Validate:**
   ```
   node $S/verify-pages.mjs --urls $U
   ```
   It checks, at 375, 768, 1024 and 1440px:
   - blocks decorated, no page errors, no failed requests;
   - the authored blocks per section as the approved mapping;
   - each live section's text on the page, and no invented or duplicated text;
   - images and alt texts;
   - links answer, and links still to live pages that have an EDS page;
   - metadata and language;
   - the sheet row.

   Then compare desktop and mobile with live by eye, one page at a time through Bright Data, and
   describe the differences in words. A difference only a block change could fix makes the page
   **Partially Supported**, with the reason in Remarks.

7. **Update the sheet:**
   ```
   node $S/mapping-sheet.mjs --set <live URL> --status Completed|"Partially Supported"|Unsupported --remarks "…"
   ```
   Unsupported pages get their row too, with the reason. Upload with `--upload` (try
   `--dry-run` first) **only when the user asks**. It refuses to drop rows that Document
   Authoring already has.

8. **Report:**
   - per page: the EDS path, the status, the blocks used, the URL changes, and what was left out;
   - the **Unsupported Pages / Sections** list: page, section, reason, missing capability;
   - the sheet rows added or updated;
   - that everything is local only (not in DA, not previewed, not published).

   Then wait. Propose no new block or option unless asked.

## Notes

- **Snapshots:** `prepare-snapshots.mjs` keeps the server HTML in `migration-work/html-embed/source/`
  and the import snapshots in `migration-work/source-snapshots/`. Both skills share them;
  `--force` fetches again.
- **The local preview:** pages are at `http://localhost:3000/content/<path>`. It shows Section
  Metadata tables as blocks, which EDS doesn't; verify-pages ignores them.
- **A worked example:** [references/worked-example.md](references/worked-example.md).
