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
- `flattenTaxonomyTags` in `taxonomy.js` keeps each row's extra columns (`extra`).

## Registration

In the DA site config (**CONFIG > library**), the Tags row points at this copy:

| title | path | icon | experience |
| ----- | ---- | ---- | ---------- |
| Tags | `https://main--plazapremiumlounge--eds-poc.aem.live/plugins/tags/tags.html` | `https://main--plazapremiumlounge--eds-poc.aem.live/plugins/tags/classification.svg` | dialog |

## Updating from Adobe

Copy the new upstream `tags.js`, `tags.css`, `tags.html` and `taxonomy.js`, then
re-apply the changes above (search for "Project change").
