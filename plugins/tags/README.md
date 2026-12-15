# Tags plugin (project copy)

Copy of Adobe's Tags plugin from
[adobe-rnd/aem-apps `tools/plugins/tags`](https://github.com/adobe-rnd/aem-apps/tree/main/tools/plugins/tags),
with `taxonomy.js` copied from `tools/apps/tags/taxonomy.js` in the same repo.
It lives in `/plugins/tags/` because `tools/` is listed in `.hlxignore` and is not served.

## Project changes

- **`Value` column:** a row in `taxonomy.json` can have an optional `Value` cell.
  When it is filled, **Send Selected** inserts that value instead of the tag path,
  e.g. `china-regions` instead of `china-regions:china-regions`. Tags without a
  value still insert their path. See `values.js`.
- **Read Selection** matches whole comma-separated tags (value or path) instead of
  substrings, so a short value is not ticked because it appears inside a longer path.
  It also accepts the HTML selection the new editor returns.
- **Collapsible tree:** one level per row, Region > Country > City > Airport >
  Property (e.g. `americas` > `argentina` > `buenos-aires` >
  `ministro-pistarini-international-airport` > `star-alliance-lounge-buenos-aires`),
  each level with its own expand/collapse caret and a count of the tags inside. The
  list opens collapsed to the regions; searching shows the matches in place with their
  parents, Read Selection opens the tree down to each ticked tag, and Reset collapses
  it again. Every row stays selectable. See `tree.js`.
- **Region rows:** each namespace is the tree's top row, with a checkbox. The checkbox
  is the region's own tag (the tag under the namespace with the namespace's name, e.g.
  `americas` with Value `americas`), so ticking the region inserts its Value, and that
  tag isn't repeated among the region's children. A namespace without its own tag has
  no checkbox (clicking its name opens it).
- `flattenTaxonomyTags` in `taxonomy.js` keeps each row's extra columns (`extra`).

## Sync tags app

`sync.html` is a small DA app that rebuilds `taxonomy.json` from the pages in a folder
(registered with `/en-uk/find`). Each page's location becomes a tag, e.g.
`/en-uk/find/china-regions/hong-kong/hong-kong` → `china-regions:hong-kong/hong-kong`
(the first folder is the namespace), with the page's Metadata **Title** as its
description. An author clicks **Check for changes**, reviews the list, then **Save
changes** (optionally publishing the tag list).

- Only adds: existing tags, their order, descriptions and extra columns (e.g. `Value`)
  are kept. New tags are inserted alphabetically under their parent.
- Existing descriptions are only refreshed from page titles when **Also update existing
  descriptions from page titles** is ticked.
- Tags with no page at or below them are listed as "no matching page" and kept, since
  pages may already carry them. Tags with a `Value` are never listed.
- Before saving it re-reads the tag list and stops if someone else changed it.
- Uses the author's own Document Authoring sign-in; pages are never changed.

Query params: `root` (folder), `taxonomy` (sheet location, as for the plugin),
`org`/`site` (default: the DA context). Logic is in `sync-core.js`.

Registered in the DA site config (**CONFIG > apps**):

| title | description | image | path |
| ----- | ----------- | ----- | ---- |
| Sync tags | Add tags for new /find/ pages to the tag list | `https://main--plazapremiumlounge--eds-poc.aem.live/plugins/tags/classification.svg` | `/app/eds-poc/plazapremiumlounge/plugins/tags/sync?root=/en-uk/find` |

## Registration

In the DA site config (**CONFIG > library**), the Tags row points at this copy:

| title | path | icon | experience |
| ----- | ---- | ---- | ---------- |
| Tags | `https://main--plazapremiumlounge--eds-poc.aem.live/plugins/tags/tags.html` | `https://main--plazapremiumlounge--eds-poc.aem.live/plugins/tags/classification.svg` | dialog |

## Updating from Adobe

Copy the new upstream `tags.js`, `tags.css`, `tags.html` and `taxonomy.js`, then
re-apply the changes above (search for "Project change").
