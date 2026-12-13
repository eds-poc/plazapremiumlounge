#!/usr/bin/env node
// A resolved plan → the pages in the workspace (content/…plain.html) and the lounge index rows
// (content/lounge-index.json). Nothing is uploaded.
//  - the city page, only when it doesn't exist yet (local or Document Authoring): a Property List
//    with the plan's `city-code`, + the live city page's Title and Description;
//  - the airport page: a Property List with `city-code` and `iata-code`, + the live airport
//    page's Title and Description;
//  - each matched lounge page: the language's lounge template block (/{lang}/find/lounge, its
//    rows as authored there) + the live page's Title and Description.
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

const { lang } = plan;
// the Property List reads only its codes: the city's (from the city page, or --city-code), and on
// an airport page the airport's
if (!plan.city.code) throw new Error('No city code in the plan: run resolve.mjs with --city-code.');
const propertyList = (...rows) => `<div class="property-list">${rows.join('')}</div>`;
const cityRow = row('city-code', esc(plan.city.code));
const loungeTemplate = block(await source(`/${lang}/find/lounge`), 'property-detail');
if (!loungeTemplate) throw new Error(`No Property Detail on /${lang}/find/lounge: the language's lounge template page is needed.`);

// the city page: its Property List and the live city page's head (kept when it's there already)
await write(plan.city.eds, `<div>${propertyList(cityRow)}${metadata({ Title: plan.city.title, Description: plan.city.description })}</div>`);
// the airport page
await write(plan.airport.eds, `<div>${propertyList(cityRow, row('iata-code', esc(plan.airport.iata)))}${metadata({ Title: plan.airport.title, Description: plan.airport.description })}</div>`);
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
ok.forEach((l) => {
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
