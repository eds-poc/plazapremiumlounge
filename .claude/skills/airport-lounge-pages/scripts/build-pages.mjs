#!/usr/bin/env node
// A resolved plan → the pages in the workspace (content/…plain.html) and the lounge index rows
// (content/lounge-index.json). Nothing is uploaded.
// Each page's block comes from its library template (the user's rule), its rows as authored there,
// with the codes filled in; the metadata is the page's own:
//  - the city page, only when it doesn't exist yet (local or Document Authoring): the
//    Property List of /docs/library/templates/lounge-list-city, its `city-code` the plan's, + the
//    live city page's Title and Description;
//  - the airport page: the Property List of /docs/library/templates/lounge-list-airport, its
//    `city-code` and `iata-code` the plan's, + the live airport page's Title and Description;
//  - each matched lounge page: the Property Detail of /docs/library/templates/lounge-detail, as
//    it is, + the live page's Title and Description.
// No page gets a Robots row (the user's choice). The lounge index rows: `propertycode` and
// `pagename` only (a sheet from before with `url` is read too).
// Refuses a plan with questions (answer them, resolve again), and never overwrites a page (unless
// --overwrite, for pages this skill made). Usage:
//   node build-pages.mjs --plan <plan.json> [--content content] [--out <dir instead of content>] [--overwrite]
import {
  existsSync, mkdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { DA_SOURCE, PREVIEW, getText } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const plan = JSON.parse(readFileSync(opt('plan'), 'utf8'));
const content = opt('out') || opt('content', 'content');
const overwrite = args.includes('--overwrite');
if (plan.questions.length) {
  console.error(`The plan has ${plan.questions.length} open question(s): answer them and run resolve.mjs again.`);
  process.exit(1);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const row = (name, value) => `<div><div><p>${name}</p></div><div><p>${value}</p></div></div>`;
const metadata = (fields) => `<div class="metadata">${Object.entries(fields).filter(([, v]) => v).map(([k, v]) => row(k, esc(v))).join('')}</div>`;
/** The first `<div class="name">…</div>` (balanced) in some HTML, or ''. */
function block(html, name) {
  const start = html.search(new RegExp(`<div class="${name}[" ]`));
  if (start < 0) return '';
  let depth = 0;
  const tags = /<\/?div\b[^>]*>/g;
  tags.lastIndex = start;
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (!depth) return html.slice(start, m.index + m[0].length);
  }
  return '';
}
/** A page's main content from Document Authoring (its source), else the preview's .plain.html. */
async function source(path) {
  const da = await getText(`${DA_SOURCE}${path}.html`);
  const main = da.match(/<main>([\s\S]*)<\/main>/)?.[1];
  return main || getText(`${PREVIEW}${path}.plain.html`);
}
/** A settings row's value in a block's HTML set to `value` (the row must be there). */
function setRow(html, name, value) {
  const re = new RegExp(`(<div>\\s*<div>\\s*(?:<p>)?\\s*${name}\\s*(?:<\\/p>)?\\s*<\\/div>\\s*<div>)[\\s\\S]*?(<\\/div>\\s*<\\/div>)`, 'i');
  if (!re.test(html)) throw new Error(`The template has no "${name}" row.`);
  return html.replace(re, `$1${value ? `<p>${esc(value)}</p>` : ''}$2`);
}
// the library templates (the user's rule): one per page type
const TEMPLATES = {
  city: '/docs/library/templates/lounge-list-city',
  airport: '/docs/library/templates/lounge-list-airport',
  lounge: '/docs/library/templates/lounge-detail',
};
async function template(kind, name) {
  const html = block(await source(TEMPLATES[kind]), name);
  if (!html) throw new Error(`No ${name} block on ${TEMPLATES[kind]}: the library template is needed.`);
  return html;
}
const written = [];
const skipped = [];
async function write(path, html) {
  const file = join(content, `${path}.plain.html`);
  const existing = existsSync(file) || (!opt('out') && (await getText(`${DA_SOURCE}${path}.html`)).includes('<main>'));
  if (existing && !overwrite) {
    skipped.push(path);
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${html}\n`);
  written.push(path);
}

// the city code: the city page's (or --city-code); `--city-code none` (the user's choice): empty
if (!plan.city.code && !/^none/.test(plan.city.codeFrom || '')) throw new Error('No city code in the plan: run resolve.mjs with --city-code.');
const cityList = setRow(await template('city', 'property-list'), 'city-code', plan.city.code || '');
const airportList = setRow(setRow(await template('airport', 'property-list'), 'city-code', plan.city.code || ''), 'iata-code', plan.airport.iata);
const loungeTemplate = await template('lounge', 'property-detail');

// the city page: its Property List and the live city page's head (kept when it's there already)
await write(plan.city.eds, `<div>${cityList}${metadata({ Title: plan.city.title, Description: plan.city.description })}</div>`);
// the airport page
await write(plan.airport.eds, `<div>${airportList}${metadata({ Title: plan.airport.title, Description: plan.airport.description })}</div>`);
// the lounge pages
const ok = plan.lounges.filter((l) => l.status === 'ok');
for (const l of ok) {
  // eslint-disable-next-line no-await-in-loop
  await write(l.eds, `<div>${loungeTemplate}${metadata({ Title: l.title, Description: l.description })}</div>`);
}

// the lounge index: one row a lounge, its pagename (the page's path without the language folder)
const indexFile = join(content, 'lounge-index.json');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : {
  total: 0, offset: 0, limit: 0, data: [], ':type': 'sheet',
};
const noLang = (p) => p.replace(/^\/[a-z]{2}-[a-z]{2}(?=\/)/, '');
const pageOf = (r) => r.pagename || r.pageName || r.url || '';
const conflicts = [];
// (a lounge built without a code has no row)
ok.filter((l) => l.code).forEach((l) => {
  const pagename = noLang(l.eds);
  const byCode = index.data.find((r) => r.propertycode === l.code);
  const byPage = index.data.find((r) => pageOf(r) === pagename);
  if ((byCode && pageOf(byCode) !== pagename) || (byPage && byPage.propertycode !== l.code)) {
    const had = byCode || byPage;
    conflicts.push(`${l.code} ${pagename} (sheet has ${had.propertycode} ${pageOf(had)})`);
    return;
  }
  if (!byCode) index.data.push({ propertycode: l.code, pagename });
});
index.total = index.data.length;
index.limit = index.data.length;
mkdirSync(dirname(indexFile), { recursive: true });
writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);

console.log(`written (${written.length}): ${written.join(', ') || '-'}`);
if (skipped.length) console.log(`kept, already there (${skipped.length}): ${skipped.join(', ')}`);
console.log(`lounge index: ${index.data.length} rows → ${indexFile}`);
if (conflicts.length) {
  console.log(`CONFLICTS with the lounge index (not added; ask the user):\n  ${conflicts.join('\n  ')}`);
  process.exit(2);
}
