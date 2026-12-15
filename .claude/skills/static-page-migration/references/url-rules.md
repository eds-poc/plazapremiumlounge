# URL rules and the mapping sheet

## The EDS path of a live URL

The EDS path is **the live path**: the same language folder (`/en-uk`, `/zh-cn`, `/zh-hk`,
`/ja-jp`, `/pt-br`), the same folders, the same page name. Only what EDS can't serve is changed,
one segment at a time (`url-map.mjs`, `edsPathOf` in `lib.mjs`):

| Live | EDS | Reason recorded |
|---|---|---|
| `/en-uk/News/Aerotel-…` | `/en-uk/news/aerotel-…` | upper case → lower case |
| `/en-uk/offers/beyond_the_event` | `/en-uk/offers/beyond-the-event` | `_` → `-` |
| `/pt-br/Página_Teste.html` | `/pt-br/pagina-teste` | extension dropped; accents / non-ASCII letters; `_` → `-` |
| `/en-uk/a page` or `/en-uk/a%20page` | `/en-uk/a-page` | spaces → `-` |
| `/en-uk/x?y=1#z` | `/en-uk/x` | query and fragment dropped (the sheet keeps the live URL as it is) |
| `/en-uk` or `/en-uk/` | `/en-uk/` (file `en-uk/index`) | a language home is its folder |
| `/en-uk/about-us` | `/en-uk/about-us` | unchanged |

- **Nothing else changes.** No shortening, no renaming of folders, no moving pages between
  folders.
- **Nothing left?** If a segment normalises to nothing (e.g. only non-Latin characters), ask the
  user for the page name. Never invent one.

## Conflicts: ask, never overwrite or rename silently

`url-map.mjs` flags a **CONFLICT** when:
- the path is **already a page in Document Authoring**: someone may have authored it, or it was
  migrated before;
- the path is **already in the workspace** (`content/<path>.plain.html`);
- the **sheet** already gives the path to another live URL;
- two URLs of the same run end on the same path, e.g. `/en-uk/Offers/x` and `/en-uk/offers/x`.

Ask the user, for each conflict:
- **keep** the existing page (the row is marked with a remark, nothing imported);
- **replace** it (re-import with `--force`; a page edited by hand only with the user's OK); or
- use **another path** (the user's name; the reason goes in Remarks).

The import writes pages at their source path. If the agreed EDS path differs, change the
import script's path rule and re-import. Never move or copy imported files.

## The mapping sheet

**One** sheet for the whole site, every language and every batch:
- workspace: `content/page-url-mapping.json`;
- Document Authoring: `/page-url-mapping`.

| Column | Value |
|---|---|
| Language | the language folder (`en-uk` …) |
| Live Page URL | the live URL as given (query kept) |
| EDS Page URL | the EDS path (`/en-uk/offers/beyond-the-event`) |
| Migration Status | `Pending` → `Completed`, `Partially Supported` or `Unsupported` |
| Remarks | URL changes with their reasons; conflicts and the user's decision; unsupported sections and why; visual differences |

- **One row per live URL**, updated in place (`mapping-sheet.mjs` keys rows by the live URL). A
  later batch adds its rows to the same sheet, and never makes a second sheet.
- **Unsupported pages get a row too**, with the reason.
- **Upload only when the user asks** (`--upload`, `--dry-run` first). It never drops rows that
  Document Authoring already has.
- **Never previewed or published:** that would make it a public JSON on the site.
