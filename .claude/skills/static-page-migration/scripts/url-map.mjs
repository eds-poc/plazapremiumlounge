#!/usr/bin/env node
// Step 4: each live URL's EDS page path. Read only.
// The EDS path is the live path, kept as it is wherever EDS allows: the language folder and the
// hierarchy stay. Only what EDS can't serve is changed, segment by segment, and every change is
// recorded with its reason:
//   upper case → lower case · "_", spaces, "%20" → "-" · accents → plain letters ·
//   other characters → "-" (repeats collapsed, trimmed) · ".html" / ".aspx" / ".htm" dropped ·
//   a trailing "/" or "/index" → the folder's index page (a language home is /xx-xx/) ·
//   a query string or #fragment → dropped (EDS pages have none; the live URL keeps it in the sheet)
// Conflicts (never overwritten or renamed silently; ask the user):
//   - the path is already a page in Document Authoring;
//   - the path already exists in the workspace (content/<path>.plain.html);
//   - the mapping sheet already gives the path to another live URL;
//   - two URLs of this run end on the same path.
// Usage: node url-map.mjs --urls <file> | --url <URL> … [--no-da]
// Writes migration-work/static-migration/url-map.json; prints each URL's path, changes and conflicts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  SHEET, WORK, daPagePaths, edsPathOf, ensureDir, langOf, opts, readUrls,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const urls = readUrls(o);
if (!urls.length) { console.error('Usage: --urls <file> | --url <URL>'); process.exit(1); }

const sheet = existsSync(SHEET) ? JSON.parse(readFileSync(SHEET, 'utf8')).data || [] : [];
let da = null;
let daError = '';
if (!o.has('no-da')) {
  try { da = (await daPagePaths()).pages; } catch (e) { daError = e.message; }
}

const rows = urls.map((url) => {
  const { path, source, changes } = edsPathOf(url);
  const conflicts = [];
  if (da?.has(source)) conflicts.push('already a page in Document Authoring');
  if (existsSync(join('content', `${source}.plain.html`))) conflicts.push('already in the workspace (content/)');
  const other = sheet.find((r) => r['EDS Page URL'] === path && r['Live Page URL'] !== url);
  if (other) conflicts.push(`the mapping sheet gives it to ${other['Live Page URL']}`);
  return {
    url, lang: langOf(path) || '', path, source, changed: changes.length > 0, changes, conflicts,
  };
});
rows.forEach((r) => {
  const same = rows.filter((x) => x !== r && x.path === r.path);
  if (same.length) r.conflicts.push(`this run's ${same.map((x) => x.url).join(', ')} ends on the same path`);
});

ensureDir(WORK);
writeFileSync(join(WORK, 'url-map.json'), JSON.stringify({
  captured: new Date().toISOString(), daChecked: !!da, daError: daError || undefined, rows,
}, null, 2));
console.log(`${rows.length} URL(s) → ${join(WORK, 'url-map.json')}${da ? '' : ` (Document Authoring NOT checked${daError ? `: ${daError}` : ''})`}`);
rows.forEach((r) => {
  console.log(`  ${r.url}\n    → ${r.path}${r.changed ? '' : '  (unchanged)'}${r.lang ? '' : '  ⚠ no language folder'}`);
  r.changes.forEach((c) => console.log(`      changed: ${c}`));
  r.conflicts.forEach((c) => console.log(`      ⛔ CONFLICT: ${c} (ask the user: keep, replace, or another path)`));
});
