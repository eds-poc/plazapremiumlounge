/*
 * The lounge index: which lounges have a page of their own, and where (e.g. PRPRTY816 → the page
 * /en-uk/finds/china-regions/hong-kong/hong-kong/hong-kong-international-airport/
 * departures-near-gate-one).
 * It's a sheet in each language folder, `/{site}/lounge-index` (read as `.json`), one row a page:
 * `path` (the page, from the site root) and `property-code` (the lounge it shows). Other columns
 * (e.g. `live-url`, `title`) are notes for authors and aren't read.
 *
 * Read once a page, on first use. A sheet that's missing or can't be read gives an empty index, so
 * every lounge then links to the lounge template page, as before.
 */
import { DEFAULT_SITE, getSiteFolder } from './i18n.js';
import { fetchJson } from './utility.js';

const TIMEOUT_MS = 8000;
let pending = null;

/**
 * The lounge index's address for the current site folder (e.g. /en-uk/lounge-index.json).
 * @returns {string}
 */
export function loungeIndexPath() {
  return `/${getSiteFolder() || DEFAULT_SITE}/lounge-index.json`;
}

/**
 * A page path as compared: lower case, without a trailing slash or `.html`.
 * @param {string} path
 * @returns {string}
 */
function toPath(path) {
  return String(path || '').trim().toLowerCase()
    .replace(/\.html$/, '')
    .replace(/\/+$/, '');
}

/**
 * The lounge index (see above): lounge pages by property code and property codes by page path.
 * Rows without a path from the root or a property code (letters and digits) are left out; a code
 * or a path listed twice keeps its first row.
 * @returns {Promise<{byCode: Map<string, string>, byPath: Map<string, string>}>}
 */
export function readLoungeIndex() {
  if (!pending) {
    pending = fetchJson(loungeIndexPath(), TIMEOUT_MS)
      .then((json) => {
        const byCode = new Map();
        const byPath = new Map();
        (Array.isArray(json?.data) ? json.data : []).forEach((row) => {
          const path = toPath(row.path);
          const code = String(row['property-code'] || row.propertycode || '').trim().toUpperCase();
          if (!path.startsWith('/') || !/^[A-Z0-9]+$/.test(code)) return;
          if (!byCode.has(code)) byCode.set(code, path);
          if (!byPath.has(path)) byPath.set(path, code);
        });
        return { byCode, byPath };
      })
      // (no index: every lounge links to the template page)
      .catch(() => ({ byCode: new Map(), byPath: new Map() }));
  }
  return pending;
}

/**
 * The property code the index gives a page path (the current page's by default), or ''.
 * @param {string} [path]
 * @returns {Promise<string>}
 */
export async function loungeCodeForPath(path = window.location.pathname) {
  const { byPath } = await readLoungeIndex();
  return byPath.get(toPath(path)) || '';
}
