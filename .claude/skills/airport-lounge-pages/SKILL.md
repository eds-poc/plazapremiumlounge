---
name: airport-lounge-pages
description: Create EDS airport listing pages and individual lounge detail pages for plazapremiumlounge.com from the live sitemap, under the /find/ folder, following the Buenos Aires and Bermuda pages (/en-uk/find/americas/argentina/buenos-aires/ministro-pistarini-international-airport and its lounge). Reads the sitemap, finds each airport's city code, airport code and each lounge page's property code (asking when unsure), builds the pages from the existing blocks (Property List with iata-code, Property Detail), adds the lounges to the /lounge-index sheet, checks them in the local preview, and uploads to Document Authoring only on explicit request. Use for "create airport pages", "create lounge pages for <airport>", "generate the pages for London / Singapore / all airports", "add <airport> to find".
---

# Airport listing and lounge detail pages

One airport at a time (or a list, one after the other): its **airport listing page**, one **lounge
page** per live lounge page, and their rows in the **lounge index** sheet, all under
**`/{lang}/find/`** (the user's decision, 2026-12-12). Follow the Buenos Aires and Bermuda pages.

**Reference pages** (Document Authoring + preview, 2026-12-12):
- City: `/en-uk/find/americas/argentina/buenos-aires`, `/en-uk/find/americas/bermuda/hamilton-bda`
- Airport: `/en-uk/find/americas/argentina/buenos-aires/ministro-pistarini-international-airport`
- Lounges: `…/ministro-pistarini-international-airport/star-alliance-lounge-buenos-aires`,
  `…/hamilton-bda/l-f-wade-international-airport-bda/primeclass-lou-int-dep` (and one more)
- Sheet: `/lounge-index` (https://da.live/sheet#/eds-poc/plazapremiumlounge/lounge-index)

## Rules (agreed with the user; don't change them without asking)

**Blocks and code**
- **No new blocks, options or code.** Each page's block comes from its **library template**
  (the user's rule, 2026-12-13), its rows as authored there, only the codes filled in:
  - city page: the Property List of `/docs/library/templates/lounge-list-city` (`city-code`;
    its `iata-code` row stays empty);
  - airport page: the Property List of `/docs/library/templates/lounge-list-airport`
    (`city-code` + `iata-code`);
  - lounge page: the Property Detail of `/docs/library/templates/lounge-detail`, as it is (an empty
    block: the block has no settings).
  The templates' own metadata isn't copied. To change what the pages carry, change the
  template. Code changes are a separate task.
- **No other rows** in Property List: every card has the site's View button, linking to
  the lounge's page from the lounge index (else the template `/{lang}/find/lounge`). The code adds
  `?propertycode=…&currency=…&adult=…&children=…&date=…&time=…`; the lounge page reads its lounge
  from `propertycode` in the address (and, opened without one, from the index).

**Pages and addresses**
- **Addresses:** the live path, **lower case**, each segment a valid slug (underscores and other
  characters → hyphens, accents removed), in the **`find`** folder, as live. Lounge page names
  are the live slugs (lower-cased), never invented. Live:
  `/en-uk/find/Americas/Bermuda/Hamilton-BDA/L-F-Wade-International-Airport-BDA/Primeclass_Lou_Int_Dep`
  → `/en-uk/find/americas/bermuda/hamilton-bda/l-f-wade-international-airport-bda/primeclass-lou-int-dep`.
- **No pass pages, ever** (`…/plaza-premium-lounge-pass`: the user's choice, confirmed twice).
  The pass card on a listing links to the lounge template page (`/{lang}/find/lounge`), which
  shows the passes.
- **Which lounges get a page:** by default the live lounge pages of the sitemap. **When the user
  asks for every lounge on a listing page** (as for Hong Kong: "all lounges coming in the Hong
  Kong page"), add:
  - `--live <path>`: live lounge pages the sitemap doesn't list yet. Look at the live airport
    page's View links: live adds pages, e.g. `advance-booking-departures-near-gate-one`;
  - `--include-unlisted`: a page for each stage lounge with no live page at all. Its page name is
    the lounge's name, then the location words the name doesn't have
    (`plaza-premium-lounge-arrivals-terminal-2`); its Title is "Name (Location)", and its
    Description the same (as live's `plaza-premium-first-near-gate-35-departures`).
  - A station's lounges (e.g. West Kowloon, `iata-code HKKW`) go under the station's own
    listing page: resolve the station like an airport.
- **Metadata: Title and Description only, no Robots row on any page** (the user's choice,
  2026-12-12):
  - **Title format: `<name> | Plaza Premium Lounge`** (the user's choice, 2026-12-13), as live's:
    the name is the first part of the live `<title>` (some have more parts, e.g. "Plaza Premium
    Lounge (Non-US) | Edmonton International Airport (YEG) | | Plaza Premium Lounge" →
    "Plaza Premium Lounge (Non-US) | Plaza Premium Lounge"). Matching uses the name only.
  - **Airport page:** that Title and the live airport page's Description.
  - **Lounge page:** that Title and the live page's Description.
  - **City page:** an existing `/find/` city page (in the workspace or Document Authoring) is
    kept as it is. A missing one is built from the city template with the plan's city code +
    the live city page's Title and Description (Buenos Aires and Hamilton were on the preview
    only).
- **Never overwrite** a page or a sheet row that's already there (in the workspace or Document
  Authoring); list it instead.

**The lounge index sheet** (`/lounge-index`, one for the site)
- Two columns, one row a lounge: `propertycode` and `pagename` (the page's path **without the
  language folder**: `/find/americas/…/star-alliance-lounge-buenos-aires`; each language adds its own
  folder). No other columns. (The column was called `url` before: the scripts and the site still
  read a sheet with `url`, and write `pagename`.)

**Codes**
- **Ask first where the property codes come from** (the user's rule, 2026-12-12): before
  resolving, ask with AskUserQuestion, once a batch, unless the user already said:
  - **Stage property service (`--codes stage`, recommended while the site calls the stage
    services):** the code of the stage lounge whose name matches the live page's title; only an
    unambiguous match counts. The listing cards then link to the pages, and each page shows its
    lounge.
  - **The live URLs given (`--codes live`):** the live lounge page's own code (its hidden
    `loungeId`, e.g. PRPRTY1133), which must agree with the live airport page's View link for
    that page. Say plainly what that does today: **the site's services are stage, and a live code
    is another lounge there** (live PRPRTY1127, the Star Alliance Lounge Buenos Aires, is a
    Shanghai Pudong lounge in the services), so the lounge pages show the wrong lounge and the
    cards link to the template page, until the site uses the production services.
  - Live and stage codes of one lounge differ (Gate 1: live PRPRTY758, stage PRPRTY816). The
    lounge index holds one environment's codes: don't mix them in one sheet without asking (it
    holds stage codes as of 2026-12-12).
  - `--include-unlisted` (pages for stage lounges with no live page) needs `--codes stage`.
- **Ask, don't guess.** Every doubt `resolve.mjs` lists under QUESTIONS goes to the user (with
  AskUserQuestion: the candidates as options). Re-run with the answers (`--code slug=PRPRTY…`,
  `--iata`, `--city-code`). Also ask when: an airport has no city page, a lounge's airport page
  is missing from the sitemap, a page is outside the city/airport/lounge depths, or the user's
  request needs another language or folder.

**Document Authoring, preview, live**
- **Workspace first.** Build into `content/`, check with `verify.mjs`, report. Upload to
  Document Authoring and preview **only when the user's own message explicitly asks** (e.g.
  "Upload the London pages and the lounge index to DA and preview them"). **Never publish.**
- The pages need the Property List / Property Detail code of PR #177 and #178 (iata-code, the
  lounge index, the query parameters). Say so when that code isn't on `main` yet: until then,
  `main`'s preview shows no View buttons on these listing pages.

## Folder

- **Every page goes into `/{lang}/find/`**, the live folder (the scripts have no other folder).
- **The lounge template** is the existing `/{lang}/find/lounge` (the code's fallback page).
- **The scope** (which airports and languages, in what batches) is the user's: ask before a bulk
  run.

## Steps

Scripts are in `.claude/skills/airport-lounge-pages/scripts/` (Node 18+; run from the repo root).
Work files go to `.work/airport-pages/` (not served, not committed).

1. **Worklist from the sitemap** (once; the user supplies `sitemap.xml`, or fetch the live one
   with `live-fetch.js`, Bright Data):
   ```
   node .claude/skills/airport-lounge-pages/scripts/parse-sitemap.mjs .work/airport-pages/sitemap.xml --lang en-uk --out .work/airport-pages/worklist.json
   ```
   It lists every airport (`key` = its slug, e.g. `london-heathrow-airport`) with its city, its
   EDS paths and its lounges (pass pages marked). Report the `issues` it prints.
2. **Resolve one airport:**
   ```
   node .claude/skills/airport-lounge-pages/scripts/resolve.mjs --worklist .work/airport-pages/worklist.json --airport london-heathrow-airport --codes stage
   ```
   - **`--codes stage|live` is required** (the user's answer to "where do the property codes
     come from?", see Codes). Without it the script stops with that question.
   - **The city code:** from the existing city page (`/{lang}/find/…/<city>` on the preview); the
     airport page uses the **same code as its city page** (the user's rule, 2026-12-13), also
     when the service doesn't know it (Rio's page has BRGIG, the service BRRIO): don't change it
     and don't ask, but report it (that listing shows no cards). An answer (`--city-code`) goes
     into every Property List built.
   - **No city page anywhere:** the service's own city code for the airport, from its regional
     listing (`getFilteredProperties`, cached in the work folder as `service-listing.json`). With
     none there either, ask; the user may choose `--city-code none` (an empty city-code: the
     listing shows "No lounges found"), as for 16 US airports with only Vino Volo lounges.
   - **The airport code:** it must agree across the live page's cards, `getGeoLocation`
     (`nameEn` = the slug), the code at the end of the slug, and the city lounges' `locationName`.
   - **Each lounge:** its live page fetched (one at a time; kept in the work folder, so a re-run
     doesn't fetch again). With `--codes stage`, its title matched with the airport's stage
     lounges: the city's, else (a city code the service doesn't know) the service listing's for
     the airport. Words, with gate and terminal numbers that must agree, and opposite words
     that must not disagree (domestic/international, arrivals/departures, landside/airside,
     US/non-US: Toronto's "Domestic Departures, Terminal 1" isn't PRPRTY846 "International
     Departures, Terminal 1"). With `--codes live`, the
     page's `loungeId`, checked against the live airport page's View link (a disagreement is a
     question).
   - **A lounge the service doesn't have** (Vino Volo, ALLWAYS Meet & Greet, …) is a question.
     The user may choose to build its page anyway: `--code <slug>=none` (no code, no lounge
     index row; the page shows "This lounge isn't available").
   - It writes `.work/airport-pages/<key>/plan.json` (two airports with one key, e.g. Noi Bai
     under five city pages: `<city>--<key>`) and prints the matches and QUESTIONS. A
     live page that couldn't be fetched is a question: run it again (the cache keeps the others),
     then ask.
   - (`--codes stage`) It also lists the stage lounges that have no live page: their cards link to the template.
     Report them, or (when the user wants every lounge) run again with `--include-unlisted`
     (and `--live …`, see Rules).
3. **Answer the questions** with the user, then run `resolve.mjs` again with the answers until it
   prints "no questions".
4. **Build into the workspace:**
   ```
   node .claude/skills/airport-lounge-pages/scripts/build-pages.mjs --plan .work/airport-pages/london-heathrow-airport/plan.json
   ```
   It writes the city page (only if missing), the airport page and the lounge pages from the
   library templates, with the live Titles and Descriptions
   (`content/<path>.plain.html`) and adds the rows to `content/lounge-index.json`. It refuses a
   plan with open questions, keeps every page that's already there, and stops on a sheet
   conflict (a code or `pagename` already in the sheet with another pair): ask the user. (`--out <dir>`
   builds into a scratch folder instead, for a dry run.)
5. **Check in the local preview** (the aem up server on :3000):
   ```
   PLAYWRIGHT=<path to playwright/index.mjs> node .claude/skills/airport-lounge-pages/scripts/verify.mjs --plan .work/airport-pages/london-heathrow-airport/plan.json
   ```
   - With live codes (`"codes": "live"` in the plan) it skips the card ↔ page checks (the cards
     carry the services' codes) and notes which lounge each page shows: report that to the user.
   - It serves the workspace pages and sheet at their real addresses and checks that the airport
     page's cards link to their lounge pages, and that each lounge page finds its lounge and
     keeps its title.
   - The stage property service sometimes takes 12–60 s: the script presses the listing's Try
     again; run it again if a listing still fails.
6. **Report** to the user:
   - the pages built (paths), and the lounge ↔ code table (with how each was matched);
   - the skipped pages (pass, already there);
   - the stage lounges without a page;
   - what's still needed: the code PRs merged, and the upload on their request.
7. **Only on the user's explicit request:** upload and preview. First see what it would do
   (`--dry-run` reads Document Authoring and writes nothing), then run it:
   ```
   node .claude/skills/airport-lounge-pages/scripts/da-upload.mjs --plan .work/airport-pages/london-heathrow-airport/plan.json --dry-run
   node .claude/skills/airport-lounge-pages/scripts/da-upload.mjs --plan .work/airport-pages/london-heathrow-airport/plan.json --preview
   ```
   - New pages are uploaded; pages already in Document Authoring and the same are left; a
     different one is **not** uploaded (someone may have edited it): show the user, and only
     with their agreement run again with `--replace <path>`.
   - The sheet is uploaded only if no row in Document Authoring would be lost; a row the user
     agreed to take out (e.g. a page removed) is passed with `--remove-row <propertycode>`.
   - It reads each page back. Never publish.

## Several airports

- One at a time: steps 2–5 for each. The live site allows one Bright Data run at a time, about
  30–60 s a page.
- **Order:** the user's; otherwise by city, with the airports of one city together (e.g. London:
  `london-heathrow-airport`, `london-gatwick-airport`, `london-stansted-international-airport-stn`).
- Stop after each batch the user agreed to, and report.

## Known data facts (from the 2026-12-11 sitemap)

- **The sitemap:** 5,223 URLs, `<loc>` only.
  - en-uk `/find/` has 244 cities, 282 airports and stations (7 railway stations) and 550 lounge
    pages.
  - Almost every live path has capitals.
  - Lounge slugs are hand-written: 221 already lower-case-with-hyphens, 177 hyphens with
    capitals, 143 run-together (`ConcordiaLoungeDomDep`), 9 with underscores
    (`Primeclass_Lou_Int_Dep`). Lower-casing keeps them unique; underscores become hyphens.
- **Airport slugs:** only about half equal `slug(nameEn)` (others add the code, `-bda`, or use
  another name: `gru-airport`, `dfw-international-airport`). So the airport code comes from the
  evidence above, never from the slug alone.
- **`getGeoLocation` has wrong names:** BMV/VII, BUS/TBS and CHC/ZQN share names; AKL is called
  "Christchurch International Airport". Rely on agreeing evidence.
- **Sitemap issues:**
  - lounges without an airport page in the sitemap: the Narita lounges;
  - a page at depth 2: `India-Middle-East-south-africa/Nepal`;
  - cities with no EDS city page: Honolulu, Chitose, Patna, Kathmandu.

  Ask about each.
- **Other languages' live paths:** these often differ (brackets, commas: `…/Ankara-(ESB)/…`).
  The agreed rule is the en-uk slugs in every folder. Building other languages isn't covered by
  these scripts yet: ask first.

## Worked examples

See `references/worked-examples.md`: Hong Kong (built and uploaded; the scripts reproduce it
exactly) and London Heathrow (dry run).
