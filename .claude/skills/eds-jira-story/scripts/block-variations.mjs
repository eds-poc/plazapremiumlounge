#!/usr/bin/env node
// Block mode, step 1: every variation (option) of one block, and where each is defined. Read only.
// Sources:
//  - README (blocks/<name>/README.md): option tables, "Option: x" headings, and "Name (a, b)" examples;
//  - code (blocks/<name>/<name>.js): the options it checks (classList.contains); classes the code
//    adds itself (is-slider…) are states, not options;
//  - CSS (blocks/<name>/<name>.css): `.name.option` selectors;
//  - the block library in Document Authoring (/docs/library/blocks.json and the block's library
//    pages): the option combinations shown there (read only; library pages are never "pages
//    using the block");
//  - styles/styles.css: site-wide classes that work on any block (e.g. space-bottom-50): "global".
// With the page list from find-block-pages (pages.json in the block folder), it also counts how many
// pages use each option and flags options in use that the block doesn't define.
// Usage: node block-variations.mjs --block <name> [--out <dir>]
// Writes <dir>/variations.json; prints the variations with their sources and flags.
import {
  existsSync, readFileSync, readdirSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  DA_SOURCE, blockInstances, blockTitle, opts, runDir, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const block = (o.get('block') || '').trim().toLowerCase().replace(/\s+/g, '-');
if (!block) { console.error('Usage: --block <name>'); process.exit(1); }
const dir = runDir(`/block-${block}`, o.get('out'));
const root = process.cwd();
const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : '');
const readme = read(`blocks/${block}/README.md`);
const js = read(`blocks/${block}/${block}.js`);
const css = read(`blocks/${block}/${block}.css`);
const styles = read('styles/styles.css');
if (!js && !css) { console.error(`No block "${block}" in blocks/ (run from the repository root).`); process.exit(1); }

const norm = (x) => x.trim().toLowerCase().replace(/\s+/g, '-');
const options = new Map();
const add = (name, source, note) => {
  const key = norm(name);
  if (!key || key === block || key === 'block' || /^(none|\(none\)|\*\(none\)\*)$/.test(key)) return;
  const v = options.get(key) || { name: key, sources: new Set(), notes: [] };
  v.sources.add(source);
  if (note && v.notes.length < 3) v.notes.push(squash(note, 140));
  options.set(key, v);
};

// README: option tables (header has "Option"), "Option: x" headings, "Title (a, b)" examples
const title = blockTitle(block);
// (as authored: in a table cell or `code`, with the block's own capitalised name, not prose)
const titleRe = new RegExp(`(?:^|[\`|])\\s*${title.replace(/ /g, '\\s+')}\\s*\\(([^)]+)\\)`, 'gm');
[...readme.matchAll(titleRe)].forEach((m) => m[1].split(',').forEach((x) => add(x.replace(/[`*]/g, ''), 'README', m[0])));
[...readme.matchAll(/^#{2,4}\s*Option(?::\s*`?([\w-]+)`?|\s+`([\w-]+)`)/gim)].map((m) => [m[0], m[1] || m[2]]).forEach((m) => add(m[1], 'README', m[0]));
let inOptionTable = false;
readme.split('\n').forEach((line) => {
  if (/^\|.*\boption\b.*\|/i.test(line)) { inOptionTable = true; return; }
  if (!line.startsWith('|')) { inOptionTable = false; return; }
  if (inOptionTable && !/^\|\s*-/.test(line)) {
    const first = line.split('|')[1] || '';
    [...first.matchAll(/`([\w-]+)`/g)].forEach((m) => add(m[1], 'README', line.split('|')[2]));
  }
});

// code: options it checks; states it adds
const states = new Set([...js.matchAll(/classList\.(?:add|toggle)\(\s*['"`]([\w-]+)['"`]/g)].map((m) => m[1]));
// (on the block element only: other elements' classes aren't options)
[...js.matchAll(/\bblock\.classList\.contains\(\s*['"`]([\w-]+)['"`]\s*\)/g)].forEach((m) => { if (!states.has(m[1])) add(m[1], 'code'); });
// CSS: .block.option
[...css.matchAll(new RegExp(`\\.${block}((?:\\.[\\w-]+)+)`, 'g'))].forEach((m) => {
  m[1].split('.').filter(Boolean).forEach((c) => {
    if (!states.has(c) && !/^(is|has)-/.test(c) && c !== 'block') add(c, 'CSS');
  });
});

// other blocks that use this block's options (e.g. the Footer reads Columns (footer-brands)):
// their README, code or CSS naming `<option>` next to this block
const elsewhere = {};
readdirSync(join(root, 'blocks')).filter((b) => b !== block).forEach((b) => {
  ['README.md', `${b}.js`, `${b}.css`].forEach((f) => {
    const text = read(`blocks/${b}/${f}`);
    if (!text) return;
    [...text.matchAll(new RegExp(`\\.${block}\\.([\\w-]+)|${title.replace(/ /g, '\\s+')}\\s*\\(([^)]+)\\)`, 'g'))].forEach((m) => {
      (m[1] ? [m[1]] : m[2].split(',')).map(norm).forEach((x) => { (elsewhere[x] ||= new Set()).add(`blocks/${b}/${f}`); });
    });
  });
});

// site-wide classes any block can take (top-level single-class rules in styles.css)
const globals = new Set([...styles.matchAll(/^\.([a-z][\w-]*)\s*\{/gm)].map((m) => m[1]));

// the block library (Document Authoring)
const library = { entries: [], combos: [], error: null };
try {
  const res = await fetch(`${DA_SOURCE}/docs/library/blocks.json`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`blocks.json ${res.status}${res.headers.get('x-excat-auth') ? ` (${res.headers.get('x-excat-auth')})` : ''}`);
  const sheet = await res.json();
  const rows = sheet.data?.data || sheet.data || [];
  library.entries = rows.filter((r) => {
    const slug = String(r.path || '').split('/').pop();
    return slug === block || slug.startsWith(`${block}-`) || norm(String(r.name || '').replace(/\(.*\)/, '')) === block;
  }).map((r) => ({ name: r.name, path: String(r.path).replace(/^https:\/\/content\.da\.live\/[^/]+\/[^/]+/, '') }));
  /* eslint-disable no-await-in-loop */
  for (const e of library.entries) {
    const page = await fetch(`${DA_SOURCE}${e.path}.html`, { signal: AbortSignal.timeout(30000) });
    if (page.ok) {
      const found = blockInstances(await page.text(), block);
      e.instances = found.length;
      found.forEach((f) => {
        library.combos.push({ page: e.path, options: f.options, shape: f.shape });
        f.options.forEach((x) => add(x, 'library', `${e.name}: ${title}${f.options.length ? ` (${f.options.join(', ')})` : ''}`));
      });
    } else e.instances = `HTTP ${page.status}`;
  }
  /* eslint-enable no-await-in-loop */
} catch (e) { library.error = e.message; }

// in use on pages (from find-block-pages)
const pagesFile = join(dir, 'pages.json');
const pages = existsSync(pagesFile) ? JSON.parse(readFileSync(pagesFile, 'utf8')) : null;
const usage = {};
(pages?.pages || []).forEach((p) => p.instances.forEach((i) => i.options.forEach((x) => {
  usage[x] = usage[x] || new Set();
  usage[x].add(p.path);
})));
Object.keys(usage).forEach((x) => { if (!options.has(x)) add(x, globals.has(x) ? 'global' : 'used-only'); });

const list = [...options.values()].map((v) => {
  const sources = [...v.sources];
  const flags = [];
  const defined = sources.some((s) => ['code', 'CSS', 'global'].includes(s));
  if (sources.includes('README') && !defined) flags.push('documented, but no code or CSS uses it');
  if (defined && !sources.includes('README') && !sources.includes('global')) flags.push('in code/CSS, not documented');
  if (elsewhere[v.name]) sources.push(`other block: ${[...elsewhere[v.name]].join(', ')}`);
  if (sources.includes('used-only') && !elsewhere[v.name]) flags.push('used on pages, but the block does not support it');
  if (sources.includes('used-only') && elsewhere[v.name]) flags.push('not in this block: read by another block (check it there)');
  if (globals.has(v.name) && !sources.includes('global')) sources.push('global');
  return {
    name: v.name, sources, flags, notes: v.notes, pages: usage[v.name] ? usage[v.name].size : (pages ? 0 : undefined),
  };
}).sort((a, b) => (b.pages || 0) - (a.pages || 0) || a.name.localeCompare(b.name));

const result = {
  block, title, captured: new Date().toISOString(), options: list, library, pagesRead: !!pages,
};
writeFileSync(join(dir, 'variations.json'), JSON.stringify(result, null, 2));

console.log(`${title}: ${list.length} options → ${join(dir, 'variations.json')}`);
list.forEach((v) => console.log(`  ${v.name.padEnd(26)} ${v.sources.join(', ').padEnd(30)} ${v.pages !== undefined ? `${v.pages} page(s)` : ''}${v.flags.length ? `  ⚠ ${v.flags.join('; ')}` : ''}`));
console.log(`  library: ${library.error ? `not read (${library.error})` : `${library.entries.length} entr${library.entries.length === 1 ? 'y' : 'ies'}, ${library.combos.length} example(s): ${[...new Set(library.combos.map((c) => c.options.join(', ') || '(no options)'))].join(' | ')}`}`);
if (!pages) console.log('  (run find-block-pages first to count the pages using each option)');
