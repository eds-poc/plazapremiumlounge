/**
 * Project addition to the Tags plugin (copied from adobe-rnd/aem-apps):
 * a tag row in taxonomy.json can carry an optional `Value` column. When it is
 * filled, the plugin inserts that value instead of the tag's taxonomy path,
 * e.g. `china-regions` instead of `china-regions:china-regions`.
 */

const VALUE_COLUMN = 'value';

/**
 * The text the plugin inserts for a tag: its `Value` cell if set, else its path.
 * The column name is matched case-insensitively.
 * @param {{ path: string, extra?: Object|null }} tag A flattened taxonomy tag
 * @returns {string}
 */
export function getTagValue(tag) {
  const entry = Object.entries(tag?.extra || {})
    .find(([key]) => key.trim().toLowerCase() === VALUE_COLUMN);
  const value = typeof entry?.[1] === 'string' ? entry[1].trim() : '';
  return value || tag.path;
}

/**
 * Indexes of the tags named in a document selection. The selection is split
 * on commas (and on markup, since the new editor returns the selection as
 * HTML) and each piece must equal a tag's value or path exactly, so a short
 * value such as `china-regions` is not matched inside longer paths like
 * `china-regions:hong-kong`.
 * @param {string} text Selected text or HTML from the document
 * @param {{ index: number, path: string, extra?: Object|null }[]} tags
 * @returns {number[]}
 */
export function matchSelectedTags(text, tags) {
  const pieces = new Set((text || '')
    .replace(/<[^>]*>/g, ',')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/[\u00A0\u200B\uFEFF]/g, ' ')
    .split(/[,\n]/)
    .map((piece) => piece.trim())
    .filter(Boolean));
  return tags
    .filter((tag) => pieces.has(getTagValue(tag)) || pieces.has(tag.path))
    .map((tag) => tag.index);
}
