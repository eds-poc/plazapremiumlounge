---
name: eds-jira-story
description: Write tester-ready JIRA stories for an Edge Delivery Services page of plazapremiumlounge.com, one story per logical section, by comparing the EDS page (aem.page/aem.live) with the live production page (the source of truth). Captures both pages (EDS authored rows + rendering at 375/768/1024/1440, live sections + CSS + carousel settings + analytics through Bright Data), maps live sections to the EDS blocks that build them (several blocks can make one section), asks which sections to cover, reads each block's README and code for the authoring fields, sorts every difference into authoring vs. development, and writes Title, Description, Authoring Requirements, Acceptance Criteria and (only when needed) Major Gaps and Required Fixes. Read only, never changes code or content. Use for "JIRA story for <URL>", "write stories for this page", "analyse <section> and give the JIRA description", "tester-ready story", "block-wise stories for the homepage".
---

# JIRA stories for an EDS page

You get **one page URL**: the EDS page or the live page. You return **one JIRA story per logical
section** the user picks, ready to paste. A logical section is what the live page shows as one
section, whichever EDS blocks build it. Every story has:
- **A. Title**
- **B. Description**
- **C. Authoring Requirements**
- **D. Acceptance Criteria**
- **E. Major Gaps and Required Fixes** (only when there is one)

The format is in [references/story-template.md](references/story-template.md). A finished example
is in [references/worked-example-homepage.md](references/worked-example-homepage.md).

## Rules

- **The live site is the source of truth** for UI and behaviour. Compare what both pages *do*
  (rendering, links, CSS, scripts), not what blocks are called.
- **Read only.** Never change code or content, never write to Document Authoring, never preview or
  publish, and never use credentials pasted in chat. The stories go in the chat reply.
- **Facts only, from a source:**
  - the EDS capture, the live capture, the link check;
  - a block's README or code (see [authoring-sources.md](references/authoring-sources.md)).
- **Anything not checked is "To confirm"**, never guessed. Don't invent API behaviour, business
  rules, fields, options or metadata keys.
- **Reuse before new:**
  - Describe the existing blocks and options that build the section.
  - A missing capability is a gap on an existing block (a new option) unless no block fits.
  - The project prefers options to near-duplicate blocks.
- **Sort every difference once** ([gap-rules.md](references/gap-rules.md)):
  - content and configuration go in C and D;
  - only what authoring can't fix goes in E.
- **Live bugs are notes, not requirements:** relative links missing `/`, file names as alt text,
  typos.
- **The live site is bot-protected.**
  - Fetch it only through the scripts, which use Bright Data, and **one run at a time**.
  - Bright Data refuses aem.page and aem.live, so EDS pages load directly.
  - If live can't be fetched, say so and stop; don't write stories from EDS alone.
- **Left out by default** (the user's choice): the header, the footer, the newsletter, and the
  homepage hero with the booking widget. The user can include them, or leave out more.
- **Always ask which sections to cover** on each page (step 3). Never pick for the user.
- **No design values in the stories** (the user's choice): no colour codes, font sizes, font
  weights, sizes, gaps, spacing, corner radii, shadows or animation timings. Use the measured values
  only to decide whether EDS looks like live, and describe the result in words ("a grey band",
  "white cards with rounded corners", "grows slightly on hover"). Screen widths, counts, order,
  texts, URLs, behaviour rules (e.g. "every 5 seconds") and analytics values stay. See the
  [story template](references/story-template.md#writing-rules).

## Workflow

Scripts are in `.claude/skills/eds-jira-story/scripts/` (Node 18+, Playwright). Each run's files go
to a temporary folder outside the repository (`$TMPDIR/eds-jira-story/<page>/`), so nothing is
committed or served. Run them from the repository root.

1. **Capture the EDS page.**

   ```
   node .claude/skills/eds-jira-story/scripts/capture-eds.mjs --url <URL> [--branch <branch>]
   ```

   - It works out the EDS and live addresses from either URL. The EDS path is the live path in
     lower case; a language home is `/en-uk/` on EDS and `/en-uk` on live.
   - If the live address isn't the same path (mixed-case live paths), pass `--live <live URL>` to
     the next step.
   - It writes `eds.json`:
     - **authored**: per section, its metadata, default content, and each block's name, options
       and rows/cells;
     - **widths**: per width, the rendering (headings, links, buttons, images, slider state, the
       repeated items' count, per-row, size, background, radius, padding), page metadata, console
       errors and failed requests.

2. **Capture the live page**, alone (Bright Data):

   ```
   node .claude/skills/eds-jira-story/scripts/capture-live.mjs --url <URL> [--live <live URL>] [--html <saved page> --css <saved css>]
   ```

   - It writes `live.json`. Per live section:
     - classes, headings, text;
     - links, with target, title, the `data-adobe-*` analytics attributes, and whether each is
       desktop-only or mobile-only markup;
     - images and alt text;
     - form fields;
     - carousel settings (Owl, Slick, Swiper);
     - the section's own CSS rules by media query (the site's stylesheets and the page's own
       `<style>`), and the ones that hide markup (`hiddenByCss`).
   - The page is parsed, not run. Content added by scripts (API cards) shows as what the page
     ships, e.g. skeleton cards. Say so in the story, and check behaviour in a real browser only if
     it matters.
   - `--html`/`--css` reuse files saved earlier, so live isn't fetched twice.

3. **Map the sections and ask which to cover.**

   ```
   node .claude/skills/eds-jira-story/scripts/map-sections.mjs --url <URL> [--exclude "<word>,…"] [--include-all]
   ```

   - It prints a numbered list. Each entry has the live section, the EDS section(s) and blocks with
     their options and section metadata, and a status: matched / matched by position (check) /
     MISSING ON EDS / EDS ONLY. The default exclusions and live modals are marked "LEFT OUT".
   - Show the list to the user, then ask which to cover:
     - at most 4 options per question;
     - offer "All listed sections" first, then the sections, with "Other" for numbers;
     - with more than 3 sections, ask with "All listed", "Let me list the numbers" and the 2 most
       likely sections.
   - Check every "by position" pair yourself against the headings and content before using it.

4. **Check the links:**

   ```
   node .claude/skills/eds-jira-story/scripts/link-check.mjs --url <URL> [--sections S1,S4]
   ```

   It flags `#` placeholders, drafts links, `javascript:`, http links, links to the live site, 404s
   and redirects. A 403 from the live site means it refuses scripts, not that the page is broken.

5. **For each chosen section, analyse:**
   - **Read** each block's README in full and the code that reads its rows and options
     ([authoring-sources.md](references/authoring-sources.md)).
   - **Compare live and EDS at each width:**
     - layout: per row, sizes, alignment, background, spacing;
     - typography: size, weight, alignment of headings;
     - interactions: hover, slider, loop, dots, arrows, popovers, modals, keyboard;
     - data: authored, index or API; how many items, their order, empty and error states;
     - links and targets;
     - analytics attributes;
     - accessibility: names, labels, alt text.
   - **Use the live CSS** (`css` in `live.json`) and the carousel settings for how live looks and
     behaves, and `eds.json` for what EDS does. Compare the values, but put only the outcome in
     the story: "same as live", or what differs, in words (e.g. "the cards are further apart than
     on live", "the heading is bold on live but regular on EDS").
   - If something matters and the captures can't show it (e.g. a hover state, the result of an
     API call), measure it on the EDS page with Playwright. For live, open it once through Bright
     Data. Otherwise mark it To confirm.
   - **Check visibility before calling anything missing.** Live markup can be hidden by CSS: see
     `hiddenByCss` in `live.json`, Bootstrap `d-none`, and desktop-only or mobile-only copies
     (`only` on links and images). A hidden element is not a requirement. On the homepage, the
     offer cards' "Offer" tag and the award banner's heading are both hidden.
   - **Sort** each difference ([gap-rules.md](references/gap-rules.md)).

6. **Write one story per section** from [story-template.md](references/story-template.md):
   - **Title:** `<Page>: <section> (<what it does>)`.
   - **B:**
     - purpose;
     - live behaviour per width;
     - interactions, rules and data;
     - analytics;
     - the EDS composition table (blocks, options, section metadata, each one's job);
     - status: works / authoring / development;
     - To confirm;
     - the comparison line (date, hosts, widths).
   - **C:**
     - where on the page;
     - section metadata;
     - per block: a table sketch, then the fields (where, type, mandatory, expected live value,
       notes);
     - how the blocks go together.

     An author must be able to build the section from C alone.
   - **D:** numbered **AC-01…**, one checkable outcome each. Cover:
     - every width that differs;
     - each option in use;
     - interactions;
     - links and new tabs;
     - negative cases: missing image, empty cell, no data, error;
     - keyboard and screen reader;
     - reduced motion;
     - analytics;
     - authoring.
   - **E:** only for development gaps: Gap, Current EDS, Expected live, Why authoring can't fix
     it, Required change.

7. **Check every story before replying.**
   - [ ] Every count, text, URL and behaviour comes from a capture, a check, a README or code;
     the rest is To confirm.
   - [ ] No colour code, font size or weight, pixel size, gap, spacing, radius, shadow, scale or
     duration appears anywhere in A to E. Screen widths, counts, texts, URLs and behaviour
     rules are fine.
   - [ ] Every field, option and key in C exists in a README or the code.
   - [ ] Each AC can be passed or failed on its own. None of them uses the banned wording in the
     template.
   - [ ] E has no content or configuration items; each gap says why authoring can't fix it.
   - [ ] Blocks are named as authors see them ("Columns (media-image, slider)"), with no file names
     or selectors in A to D.
   - [ ] No live bug is written as a requirement.

8. **Reply.**
   - One short line on what was compared, then the stories, in page order, each ready to paste.
   - End with the open questions for the customer, if any.
   - Don't mention the scripts, folders or local hosts in the stories.

## Notes

- **Several EDS blocks, one live section:** describe them together in one story, e.g. Title +
  Tiles, Featured Carousel + Carousel Cards, or a section metadata background. Say in B and C
  which block does what.
- **A live section with no EDS match:**
  - It's a story too. B describes live in full. C says which existing blocks could build it, or
    that none can.
  - E is the gap, if no block fits. Its scope and data source usually go under To confirm.
- **An EDS-only section** (on EDS, not on live): one line under To confirm in the nearest story.
  Only write a story if the user asks.
- **Dynamic content:** live offers and featured slides change often. Date the comparison, and
  write the AC for the rule (e.g. "the offers with showOnHomepage = true, newest first"), not
  today's list. Add today's list as the expected test data.
- **Branch previews:** `--branch <name>` captures `<branch>--plazapremiumlounge--eds-poc.aem.page`.
