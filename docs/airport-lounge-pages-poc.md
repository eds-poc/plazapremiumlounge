# POC: city, airport and lounge pages like the live site

Status as of 2026-12-11. The proof of concept was done on Hong Kong, under the folder `finds`.

## 1. The problem

1. **Listing URLs didn't match live.** Live has a page for each city's lounges and a page for each
   airport's lounges. EDS had city pages only.
   - Live: `/en-uk/find/china-regions/Hong-Kong/Hong-Kong` and
     `/en-uk/find/china-regions/Hong-Kong/Hong-Kong/Hong-Kong-International-Airport`.
2. **One lounge page for every lounge.** Live has its own URL for each lounge, e.g.
   `…/Hong-Kong-International-Airport/departures-near-gate-one`. EDS showed every lounge on one
   template page, `/en-uk/find/lounge?propertycode=…`.
3. **No repeatable way to create the pages** for the other cities, airports and lounges. There are
   about 244 cities, 282 airports and stations, and 550 lounge pages on live (en-uk).

## 2. The solution

### 2.1 Addresses
- **The pattern:** the live path, in **lower case**, under the same hierarchy:
  `/{lang}/find/<region>/<country>/<city>/<airport>/<lounge>`.
- **For the POC,** the folder is **`finds`** (the user's choice, so the existing `/find/` pages stay
  untouched).
- **Example:**

  | Live | EDS (POC) |
  | --- | --- |
  | `/en-uk/find/china-regions/Hong-Kong/Hong-Kong/Hong-Kong-International-Airport/departures-near-gate-one` | `/en-uk/finds/china-regions/hong-kong/hong-kong/hong-kong-international-airport/departures-near-gate-one` |

- **Lounge page names are live's own slugs,** lower-cased. Underscores and other characters
  become hyphens, and accents are removed. EDS can't serve capitals or brackets.
- **Live's query parameters are kept and read:** `?propertycode=…&currency=…&adult=…&children=…&date=…&time=…`.

### 2.2 Blocks (no new blocks)

| Page | Block | Authoring |
| --- | --- | --- |
| City listing | Property List | `city-code` (e.g. HKHKG), `signup-button` |
| Airport (or station) listing | Property List | `city-code` + **`iata-code`** (e.g. HKG; HKKW for the West Kowloon station) + `signup-button` |
| Lounge page | Property Detail | the language's lounge template rows (`signup-button`, `Note title`) + metadata Title and Description |

- **Airport listing:** only that airport's lounges, then the city's passes, as live's airport
  page. The Airport filter hides itself. The block asks the service for the whole city, because
  the service's answer for one airport leaves the passes out.
- **No `view-button` row any more:** every card has the site's **View** button (View, 查看, 表示,
  Ver).
- **Lounge page:**
  - It reads its lounge from `?propertycode=` in the address, as on live. Opened without it, it
    takes the code from the lounge index and writes it into the address.
  - `adult` and `children` fill the guest counters, held to the limits, and are written back as
    they change.
  - Its authored Title and Description are kept, and its canonical is the page itself without the
    query.
- **The template `/{lang}/find/lounge`** stays as the fallback, e.g. for the pass card and for
  lounges without a page.

### 2.3 The lounge index sheet
- **One sheet for the site:** `/lounge-index`. Edit it at
  https://da.live/sheet#/eds-poc/plazapremiumlounge/lounge-index; the site reads
  `/lounge-index.json`.
- **Columns:**
  - `propertycode`, e.g. PRPRTY816;
  - `pagename`: the lounge page's path **without the language folder**, e.g.
    `/finds/china-regions/hong-kong/hong-kong/hong-kong-international-airport/departures-near-gate-one`.
    Each language adds its own folder (`/en-uk/finds/…`, `/pt-br/finds/…`).
  - (The column was called `url` before; a sheet with `url` still works.)
- **How each card's View link is built:** the sheet's `pagename` for the lounge's code, plus the query
  above. A lounge not in the sheet links to the template.

### 2.4 Codes
- **Staging codes on the pages:** the pages and the sheet use the **stage services' property
  codes** (e.g. PRPRTY816 for Gate 1).
- **Live's codes differ** (PRPRTY758 for Gate 1). The stage services don't know live's codes.
- **Before production,** the sheet must hold the codes the production services use.

## 3. What was built

**Code**

| PR | State | What |
| --- | --- | --- |
| #177 | **merged** | Property List `iata-code` row (529e9a2); an iata-code page asks for the whole city and keeps the passes (0e58cb7) |
| #178 | **open** | Lounge pages, the lounge index, live's query parameters (756c742); no view-button row, one sheet (559ebb6); URLs without the language folder (d1343a0); the skill (80b3954, dfab956, 582071d) |

Files: `scripts/lounge-index.js` (new), `scripts/properties.js`, `scripts/property-card.js`,
`scripts/i18n.js`, `blocks/property-list/*`, `blocks/property-detail/*`. Tests:
`test/property-list/iata-code.test.mjs` (20 checks), `test/property-detail/lounge-pages.test.mjs`
(34 checks).

**Content.** Every page below is in Document Authoring, previewed and **published**. The 13-row
sheet is published too.

| Page | Code |
| --- | --- |
| `/en-uk/finds/china-regions/hong-kong/hong-kong` (city, a copy of the /find/ page, noindex) | city HKHKG |
| `…/hong-kong/hong-kong-international-airport` (airport, `iata-code HKG`, noindex as live) | HKG |
| `…/hong-kong-international-airport/departures-near-gate-one` | PRPRTY816 |
| `…/departures-near-gate-thirty-five` | PRPRTY813 |
| `…/departures-near-gate-sixty` | PRPRTY814 |
| `…/plaza-premium-first` | PRPRTY815 |
| `…/plaza-premium-first-near-gate-35-departures` | PRPRTY817 |
| `…/advance-booking-departures-near-gate-one` (live page not in the sitemap) | PRPRTY1330 |
| `…/plaza-premium-lounge-rhythms-landside-terminal-2` (live page not in the sitemap) | PRPRTY1400 |
| `…/plaza-premium-lounge-arrivals-terminal-2` (no live page: built from the service) | PRPRTY1318 |
| `…/plaza-premium-first-infinity-room-near-gate-1-east-hall` (no live page) | PRPRTY1415 |
| `…/plaza-premium-lounge-test-terminal-3`, `…/plaza-premium-lounge-terminal-1-test-hong-kong-airport`, `…/wheel-chair-hong-kong-london` (stage test entries) | PRPRTY1397, 1325, 1293 |
| `…/hong-kong/high-speed-rail-hong-kong-west-kowloon-station` (station, `iata-code HKKW`) | HKKW |
| `…/high-speed-rail-hong-kong-west-kowloon-station/plaza-premium-lounge-west-kowloon-station` | PRPRTY1340 |

- **No pass pages:** this is the user's choice. The pass card opens `/en-uk/find/lounge`.
- **Try it:** https://feature-lounge-pages--plazapremiumlounge--eds-poc.aem.live/en-uk/finds/china-regions/hong-kong/hong-kong
  shows all 14 cards. 13 open their own live page, and the pass opens the template.

## 4. Does it fix the problem?

| Problem | Result | Still to do |
| --- | --- | --- |
| Listing URLs like live (city + airport) | Yes: city and airport (and station) pages at live's paths (lower case) | Pages are in `finds` (swap to `find` planned); live's capital-letter URLs need redirects at go-live; the homepage widget's "View all properties in {airport}" still opens the city page |
| A page per lounge | Yes: each lounge has its own page; cards link to them from one sheet; live's query parameters are read | PR #178 to merge; production codes in the sheet |
| A skill for the other pages | Yes: `airport-lounge-pages` (rebuilt Hong Kong identically; London Heathrow dry run matched 5/5 lounges) | Other languages (live's paths differ); scope and batches to be decided |

## 5. The skill: `airport-lounge-pages`

`.claude/skills/airport-lounge-pages/`: `SKILL.md` (rules and steps), `references/worked-examples.md`
(Hong Kong, West Kowloon, London Heathrow), and `scripts/`:

| Step | Script | What it does |
| --- | --- | --- |
| 1 | `parse-sitemap.mjs` | Live sitemap → worklist: cities, airports, their lounge pages, EDS paths. Pass pages are marked |
| 2 | `resolve.mjs` | One airport → plan. City code from the existing `/find/` city page. Airport code only when the live page's cards, `getGeoLocation`, the slug and the city's lounges agree. Each lounge's stage code by matching its live title with the airport's stage lounges (gate and terminal numbers must agree). **Every doubt becomes a question; nothing is guessed.** Options: `--live <path>` (live pages the sitemap lacks), `--include-unlisted` (pages for stage lounges with no live page), and `--code`, `--iata`, `--city-code` (answers) |
| 3 | `build-pages.mjs` | The pages in the workspace from the language's own `/find/` city page and lounge template, plus the sheet rows. Never overwrites; stops on sheet conflicts. `--out` gives a dry run |
| 4 | `verify.mjs` | Local preview check: cards → their lounge pages, codes, titles |
| 5 | `da-upload.mjs` | Document Authoring upload + preview, **only on an explicit request**. `--dry-run` first; refuses pages someone changed and sheet rows that would be lost (`--remove-row` for agreed removals); never publishes |

**Rules it follows:**
- no new blocks or code;
- no pass pages;
- no Robots row on any page it builds (city, airport and lounge pages: Title and Description only;
  the Hong Kong pages built earlier in `finds` keep theirs);
- lounge index rows with only `propertycode` and `pagename`;
- the sitemap is the source, and live's own titles and descriptions are used.

## 6. Folder plan (decided 2026-12-11)

1. **Build every page in `finds`:** city copies, airport and lounge pages, and each language's
   lounge template copy (`/{lang}/finds/lounge`). The scope is still to be decided.
2. **Check** that every `/find/` page has its copy: `/en-uk/find` has 246 pages, and every
   language folder has its `find/lounge` template.
3. **The swap,** on request, step by step:
   1. unpublish and delete `/{lang}/find/`;
   2. move `/{lang}/finds/` → `/{lang}/find/`;
   3. change the sheet URLs `/finds/…` → `/find/…`;
   4. preview and publish everything again.

   City pages are off live between steps 1 and 4.
4. **After the swap,** run the skill with `--folder find`.

**Merge note:** once PR #178 is on `main`, the existing `/find/` city pages read the sheet too, so
their Hong Kong cards open the `finds` pages until the swap.

## 7. Known facts and risks

- **The sitemap** (2026-12-11): 5,223 URLs, `<loc>` only.
  - **Paths:** almost every live path has capitals.
  - **Airport slugs:** only about half equal `getGeoLocation`'s `nameEn`.
  - **Lounge slugs are hand-written:** e.g. `ConcordiaLoungeDomDep`, `Primeclass_Lou_Int_Dep`.
  - **Live has moved on** and adds pages the sitemap lacks, e.g. Hong Kong's Advance Booking and
    Rhythms Landside.
- **`getGeoLocation` has wrong names:** BMV/VII, BUS/TBS and CHC/ZQN share names, and AKL is called
  "Christchurch". The skill relies on agreeing evidence.
- **The stage property service** sometimes takes 12–60 s. The listing gives up after 8 s and shows
  "We couldn't load the lounges" with Try again.
- **Cities without a city page:** Honolulu, Chitose, Patna, Kathmandu. Narita's lounges have no
  airport page in the sitemap.
- **Other languages' live paths differ** (brackets, commas), so the skill asks first.
- **Browser cache:** browsers can keep the sheet for up to 2 hours (`max-age=7200`). After an
  update, check in a private window.

## 8. Prompts to use with the skill

Send these in the chat, one batch at a time. Replace the names in `<…>`. The skill asks when
something is unclear: answer its questions, then continue.

**A. Prepare an airport** (workspace only, nothing uploaded)
> Using the airport-lounge-pages skill, create the airport listing page and the lounge pages for
> **<London Heathrow Airport>** in the finds folder, from the sitemap. Workspace only: don't upload.

**A2. Prepare an airport with every lounge of its listing,** including stage lounges without a
live page and live pages newer than the sitemap
> Using the airport-lounge-pages skill, create pages in finds for **every lounge shown on the
> <London> city page**: the live lounge pages, live pages the sitemap doesn't list yet, and the stage
> lounges with no live page. No pass pages. Workspace only.

**B. A whole city** (all its airports and stations)
> Using the airport-lounge-pages skill, create the pages in finds for all airports of **<London>**
> (Heathrow, Gatwick, Stansted), one after the other. Workspace only. Report the questions together.

**C. A region or a batch**
> Using the airport-lounge-pages skill, prepare the next batch in finds: all airports in
> **<china-regions / mainland-china>** (or: the next 20 airports of the worklist). Workspace only.
> Stop after the batch and report the pages, the matches and the questions.

**D. Answer its questions** (example)
> For <international-departures-terminal-five> use <PRPRTY949>. Skip <…>. Then continue.

**E. Check**
> Check the <London Heathrow> pages in the preview with the skill's verify step.

**F. Upload and preview** (it needs this explicit wording)
> Upload the **<London Heathrow>** pages and the lounge index sheet to DA and preview them.

**G. Publish** (only after reviewing the preview)
> Publish the **<London Heathrow>** finds pages and the lounge index sheet to live.

**H. The copies the swap needs** (before the swap)
> Using the airport-lounge-pages skill, create in finds a copy of every page still only in find
> (all city pages and each language's lounge template). Workspace only, then report what's missing.

**I. The swap** (one step per message, after everything is in finds and reviewed)
1. > Unpublish and delete the en-uk find folder in DA. (Only after confirming every page has its finds copy.)
2. > Move the en-uk finds folder to find in DA.
3. > Change every lounge index URL from /finds/ to /find/, upload it to DA, preview and publish it.
4. > Preview and publish every page in the en-uk find folder.

**J. After the swap**
> Using the airport-lounge-pages skill with the find folder, create the pages for <airport>.
