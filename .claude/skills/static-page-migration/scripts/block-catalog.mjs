#!/usr/bin/env node
// Step 1: the existing block library, as the only vocabulary a migration may use. Read only.
// For every block in blocks/:
//  - purpose: the README's first paragraph (blocks without a README are marked: read the code);
//  - options: from the README (option tables, "Option: x" headings, "Name (a, b)" examples in table
//    cells or `code`), the code (block.classList.contains), the CSS (.name.option chains) and the
//    block library in Document Authoring (/docs/library/blocks.json and each block's library page);
//    flags: documented but not in code/CSS, in code/CSS but not documented;
//  - rows: the row labels the code compares against (candidates: read the code to confirm);
//  - import: whether tools/importer/parsers/<name>.js exists (else the import builds the block's
//    table itself, or a parser is written: import tooling, never block code);
//  - kind: "static" (renders what's authored), "dynamic" (fetches an API, a sheet or an index: it
//    reproduces a live section only when live's section is the same data), "site" (header,
//    footer, fragment: site-wide, not page content).
// Usage: node block-catalog.mjs [--block <name>] [--no-library]
// Writes migration-work/static-migration/block-catalog.json; prints one line per block.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DA_SOURCE, WORK, blockNames, blockTitle, ensureDir, opts, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const only = o.get('block');
const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');
const norm = (x) => x.trim().toLowerCase().replace(/[`*]/g, '').replace(/\s+/g, '-');
const SITE_BLOCKS = new Set(['header', 'footer', 'fragment']);

// the block library: its sheet (block name → library page), read once
const library = { entries: [], error: null };
if (!o.has('no-library')) {
  try {
    const res = await fetch(`${DA_SOURCE}/docs/library/blocks.json`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`blocks.json ${res.status}`);
    const sheet = await res.json();
    library.entries = (sheet.data?.data || sheet.data || []).map((r) => ({
      name: String(r.name || ''),
      path: String(r.path || '').replace(/^https:\/\/content\.da\.live\/[^/]+\/[^/]+/, ''),
    }));
  } catch (e) { library.error = e.message; }
}
const libraryPages = new Map();
async function libraryCombos(block) {
  const entries = library.entries.filter((e) => {
    const slugName = e.path.split('/').pop();
    return slugName === block || slugName.startsWith(`${block}-`);
  });
  const combos = [];
  /* eslint-disable no-await-in-loop */
  for (const e of entries) {
    if (!libraryPages.has(e.path)) {
      const res = await fetch(`${DA_SOURCE}${e.path}.html`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
      libraryPages.set(e.path, res?.ok ? await res.text() : '');
    }
    const html = libraryPages.get(e.path);
    [...html.matchAll(/<div class="([a-z0-9][a-z0-9 -]*)">/g)].forEach((m) => {
      const [name, ...options] = m[1].trim().split(/\s+/);
      if (name === block) combos.push({ page: e.path, options });
    });
  }
  /* eslint-enable no-await-in-loop */
  return { entries: entries.map((e) => e.name), combos };
}

const catalog = [];
/* eslint-disable no-await-in-loop */
for (const block of blockNames().filter((b) => !only || b === only)) {
  const readme = read(`blocks/${block}/README.md`);
  const js = read(`blocks/${block}/${block}.js`);
  const css = read(`blocks/${block}/${block}.css`);
  const title = blockTitle(block);
  const options = new Map();
  const add = (name, source, note) => {
    const key = norm(name);
    if (!key || key === block || key === 'block' || /^\(?none\)?$/.test(key)) return;
    const v = options.get(key) || { name: key, sources: new Set(), notes: [] };
    v.sources.add(source);
    if (note && v.notes.length < 2) v.notes.push(squash(note, 120));
    options.set(key, v);
  };
  // README
  const titleRe = new RegExp(`(?:^|[\`|])\\s*${title.replace(/ /g, '\\s+')}\\s*\\(([^)]+)\\)`, 'gm');
  [...readme.matchAll(titleRe)].forEach((m) => m[1].split(',').forEach((x) => add(x, 'README', m[0])));
  [...readme.matchAll(/^#{2,4}\s*Option(?::\s*`?([\w-]+)`?|\s+`([\w-]+)`)/gim)].forEach((m) => add(m[1] || m[2], 'README', m[0]));
  let inTable = false;
  readme.split('\n').forEach((line) => {
    if (/^\|.*\boption\b.*\|/i.test(line)) { inTable = true; return; }
    if (!line.startsWith('|')) { inTable = false; return; }
    if (inTable && !/^\|\s*-/.test(line)) {
      [...(line.split('|')[1] || '').matchAll(/`([\w-]+)`/g)].forEach((m) => add(m[1], 'README', line.split('|')[2]));
    }
  });
  // code and CSS
  const states = new Set([...js.matchAll(/classList\.(?:add|toggle)\(\s*['"`]([\w-]+)['"`]/g)].map((m) => m[1]));
  [...js.matchAll(/\bblock\.classList\.contains\(\s*['"`]([\w-]+)['"`]\s*\)/g)].forEach((m) => { if (!states.has(m[1])) add(m[1], 'code'); });
  [...css.matchAll(new RegExp(`\\.${block}((?:\\.[\\w-]+)+)`, 'g'))].forEach((m) => m[1].split('.').filter(Boolean).forEach((c) => {
    if (!states.has(c) && !/^(is|has)-/.test(c) && c !== 'block') add(c, 'CSS');
  }));
  // library
  const lib = library.error ? { entries: [], combos: [] } : await libraryCombos(block);
  lib.combos.forEach((c) => c.options.forEach((x) => add(x, 'library')));
  // row labels the code compares (candidates)
  const rows = [...new Set([...js.matchAll(/(?:===|==|case)\s*['"`]([a-z][a-z0-9 -]{1,30})['"`]/g)].map((m) => m[1])
    .filter((x) => !/^(click|keydown|change|input|submit|load|true|false|none|button|a|img|div|p|span|li|ul|picture|source|mouse|touch|pen|string|number|object|function|undefined|enter|escape|tab|arrowleft|arrowright|arrowup|arrowdown|home|end|open|closed|hidden|visible|block|inline|flex|grid)$/i.test(x)))].slice(0, 25);
  // kind
  let kind = 'static';
  const data = [...new Set([...js.matchAll(/apiUrl\(\s*['"`]([\w-]+)['"`]/g)].map((m) => m[1]))];
  if (SITE_BLOCKS.has(block)) kind = 'site';
  else if (data.length || /\bfetch(Json|Rows|Pass|Offers|Properties)?\s*\(|\.json['"`]|readOffers|fetchPass/.test(js)) kind = 'dynamic';
  const list = [...options.values()].map((v) => {
    const sources = [...v.sources];
    const flags = [];
    const defined = sources.includes('code') || sources.includes('CSS');
    if (sources.includes('README') && !defined) flags.push('documented, no code/CSS');
    if (defined && !sources.includes('README')) flags.push('not documented');
    return {
      name: v.name, sources, flags, notes: v.notes,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  catalog.push({
    block,
    title,
    kind,
    data: data.length ? data : undefined,
    purpose: readme ? squash(readme.replace(/^#.*\n/, '').split(/\n\s*\n/).find((p) => p.trim() && !p.startsWith('|') && !p.startsWith('#')), 400) : '(no README: read the code)',
    readme: !!readme,
    parser: existsSync(join('tools/importer/parsers', `${block}.js`)),
    options: list,
    library: lib,
    rows,
  });
}
/* eslint-enable no-await-in-loop */

ensureDir(WORK);
const out = join(WORK, only ? `block-catalog-${only}.json` : 'block-catalog.json');
writeFileSync(out, JSON.stringify({ captured: new Date().toISOString(), libraryError: library.error, blocks: catalog }, null, 2));
console.log(`${catalog.length} block(s) → ${out}${library.error ? ` (block library not read: ${library.error})` : ''}`);
catalog.forEach((b) => {
  const flagged = b.options.filter((x) => x.flags.length).map((x) => `${x.name} (${x.flags.join(', ')})`);
  console.log(`  ${b.block.padEnd(28)} ${b.kind.padEnd(8)} ${b.parser ? 'parser ' : '       '}${b.readme ? '' : 'NO README '}options: ${b.options.map((x) => x.name).join(', ') || '–'}${flagged.length ? `  ⚠ ${flagged.join('; ')}` : ''}`);
});
