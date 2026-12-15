/**
 * Project addition: rebuilds taxonomy.json from a folder of pages, for the
 * "Sync tags" app (sync.html). Each page's location under the root folder
 * becomes a tag, e.g. /en-uk/finds/china-regions/hong-kong/hong-kong becomes
 * `china-regions:hong-kong/hong-kong`. The first folder is the namespace.
 *
 * The merge only adds: existing tags, their order, descriptions and extra
 * columns (e.g. `Value`) are kept. Tags whose page is gone are reported, not
 * removed, because pages may already carry them.
 */
import { parseTaxonomyTree, serializeTaxonomyTree, buildTaxonomySheet } from './taxonomy.js';

/**
 * A page's tag location relative to the root folder, or `null` when the page
 * isn't inside a namespace folder (e.g. /en-uk/finds/china-regions itself).
 * @param {string} pagePath Page path without extension, e.g. /en-uk/finds/a/b
 * @param {string} root Root folder, e.g. /en-uk/finds
 * @returns {{ namespace: string, segments: string[] }|null}
 */
export function pageLocation(pagePath, root) {
  const base = `${root.replace(/\/+$/, '')}/`;
  if (!pagePath.startsWith(base)) return null;
  const [namespace, ...segments] = pagePath.slice(base.length).split('/').filter(Boolean);
  if (!namespace || !segments.length) return null;
  return { namespace, segments };
}

/** Tag path in the plugin's `namespace:category/tag` form. */
export function tagPath(namespace, segments) {
  return `${namespace}:${segments.join('/')}`;
}

/** `hong-kong-international-airport` -> `Hong Kong International Airport` */
export function humanize(segment) {
  return segment.split('-').filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function hasValue(node) {
  return Object.entries(node.extra || {})
    .some(([key, value]) => key.trim().toLowerCase() === 'value' && String(value).trim());
}

function findChild(parent, name) {
  return parent.children.find((child) => child.name === name);
}

/** Inserts a node among its siblings in alphabetical order. */
function insertSorted(parent, node) {
  const at = parent.children.findIndex((child) => child.name.localeCompare(node.name) > 0);
  if (at === -1) parent.children.push(node);
  else parent.children.splice(at, 0, node);
}

/**
 * Every tag (with its ancestors) the pages need, as `namespace:a/b` paths,
 * mapped to the page path that has that location (if any).
 * @returns {Map<string, { namespace: string, segments: string[], page: string|null }>}
 */
function neededTags(pages, root) {
  const needed = new Map();
  pages.forEach((page) => {
    const location = pageLocation(page, root);
    if (!location) return;
    const { namespace, segments } = location;
    segments.forEach((_, i) => {
      const own = segments.slice(0, i + 1);
      const key = tagPath(namespace, own);
      const isPage = i === segments.length - 1;
      const entry = needed.get(key) || { namespace, segments: own, page: null };
      if (isPage) entry.page = page;
      needed.set(key, entry);
    });
  });
  return needed;
}

function findNode(tree, namespace, segments) {
  const ns = tree.namespaces.find((n) => n.name === namespace);
  return segments.reduce((node, segment) => (node ? findChild(node, segment) : null), ns) || null;
}

/**
 * Pages whose title is needed: pages for tags that don't exist yet, or every
 * page when descriptions should be refreshed from titles.
 * @param {Object[]} rows Current taxonomy.json `data` rows
 * @param {string[]} pages Page paths under the root
 * @param {string} root
 * @param {{ updateDescriptions?: boolean }} [options]
 * @returns {string[]}
 */
export function pagesNeedingTitles(rows, pages, root, { updateDescriptions = false } = {}) {
  const tree = parseTaxonomyTree(rows);
  const out = [];
  neededTags(pages, root).forEach((entry) => {
    if (!entry.page) return;
    const exists = findNode(tree, entry.namespace, entry.segments);
    if (updateDescriptions || !exists) out.push(entry.page);
  });
  return out;
}

/**
 * Merges the pages into the taxonomy.
 * @param {Object[]} rows Current taxonomy.json `data` rows
 * @param {string[]} pages Page paths under the root (no extension)
 * @param {string} root Root folder
 * @param {Object<string, string>} titles Page path -> page title
 * @param {{ updateDescriptions?: boolean }} [options] Also refresh existing
 *   tags' descriptions from their page titles
 * @returns {{ sheet: Object, added: Object[], updated: Object[], missing: Object[],
 *   changed: boolean }}
 */
export function planSync(rows, pages, root, titles = {}, { updateDescriptions = false } = {}) {
  const tree = parseTaxonomyTree(rows);
  const needed = neededTags(pages, root);
  const added = [];
  const updated = [];

  // Parents before children, so each new tag's parent exists when it's added.
  [...needed.values()]
    .sort((a, b) => a.segments.length - b.segments.length)
    .forEach(({ namespace, segments, page }) => {
      const title = page ? (titles[page] || '').trim() : '';
      let ns = tree.namespaces.find((n) => n.name === namespace);
      if (!ns) {
        ns = { name: namespace, description: humanize(namespace), children: [] };
        tree.namespaces.push(ns);
        added.push({ path: namespace, description: ns.description, namespace: true });
      }
      const parent = segments.length === 1 ? ns : findNode(tree, namespace, segments.slice(0, -1));
      const name = segments[segments.length - 1];
      const existing = findChild(parent, name);
      const path = tagPath(namespace, segments);
      if (!existing) {
        const description = title || humanize(name);
        insertSorted(parent, { name, description, children: [] });
        added.push({ path, description, page });
      } else if (updateDescriptions && title && existing.description !== title) {
        updated.push({
          path, before: existing.description, after: title, page,
        });
        existing.description = title;
      }
    });

  // Tags under the synced namespaces with no page at or below them.
  const missing = [];
  const namespaces = new Set([...needed.values()].map((entry) => entry.namespace));
  tree.namespaces.filter((ns) => namespaces.has(ns.name)).forEach((ns) => {
    const walk = (node, ancestors) => {
      const segments = [...ancestors, node.name];
      const path = tagPath(ns.name, segments);
      if (!needed.has(path) && !hasValue(node)) {
        missing.push({ path, description: node.description });
      }
      node.children.forEach((child) => walk(child, segments));
    };
    ns.children.forEach((child) => walk(child, []));
  });

  const sheet = buildTaxonomySheet(serializeTaxonomyTree(tree));
  const changed = JSON.stringify(sheet.data) !== JSON.stringify(rows);
  return {
    sheet, added, updated, missing, changed,
  };
}
