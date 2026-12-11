/**
 * Project addition to the Tags plugin: helpers to show the flat tag list as a
 * collapsible tree. A tag's parent is the tag whose path is its own
 * `namespace:category` (e.g. `china-regions:hong-kong/hong-kong` is the parent
 * of `china-regions:hong-kong/hong-kong/hong-kong-international-airport`).
 * Tags directly under a namespace (no category) are roots.
 */

/**
 * Path of a tag's parent tag, or `null` for a tag directly under its namespace.
 * @param {{ namespace: string, category: string }} tag
 * @returns {string|null}
 */
export function parentPathOf(tag) {
  return tag.category ? `${tag.namespace}:${tag.category}` : null;
}

/**
 * Paths of every ancestor of a tag, nearest namespace first.
 * @param {{ namespace: string, category: string }} tag
 * @returns {string[]}
 */
export function ancestorPathsOf(tag) {
  if (!tag.category) return [];
  const segments = tag.category.split('/');
  return segments.map((_, i) => `${tag.namespace}:${segments.slice(0, i + 1).join('/')}`);
}

/**
 * Groups tags into a tree per namespace, keeping the sheet order.
 * A tag whose parent isn't in `tags` is treated as a root, so a filtered list
 * still renders every tag it contains.
 * @param {Object[]} tags Flattened tags, each with `namespace`, `category`, `path`
 * @returns {{ namespaces: Map<string, Object[]>, childrenOf: Map<string, Object[]> }}
 *   `namespaces` maps each namespace to its root tags; `childrenOf` maps a
 *   tag path to its child tags.
 */
export function buildTagTree(tags) {
  const paths = new Set(tags.map((tag) => tag.path));
  const namespaces = new Map();
  const childrenOf = new Map();
  tags.forEach((tag) => {
    if (!namespaces.has(tag.namespace)) namespaces.set(tag.namespace, []);
    const parent = parentPathOf(tag);
    if (parent && paths.has(parent)) {
      if (!childrenOf.has(parent)) childrenOf.set(parent, []);
      childrenOf.get(parent).push(tag);
    } else {
      namespaces.get(tag.namespace).push(tag);
    }
  });
  return { namespaces, childrenOf };
}

/**
 * Search results plus their ancestors, in the original order, so each match
 * is shown in its place in the tree.
 * @param {Object[]} matches Tags matching the search
 * @param {Object[]} allTags Every tag
 * @returns {Object[]}
 */
export function withAncestors(matches, allTags) {
  const keep = new Set();
  matches.forEach((tag) => {
    keep.add(tag.path);
    ancestorPathsOf(tag).forEach((path) => keep.add(path));
  });
  return allTags.filter((tag) => keep.has(tag.path));
}
