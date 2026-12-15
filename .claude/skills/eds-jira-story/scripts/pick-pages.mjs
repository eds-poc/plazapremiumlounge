#!/usr/bin/env node
// Block mode, step 3: which pages to compare with live (the user's choice: one representative page
// per variation, plus outliers). Reads pages.json from find-block-pages.
//  - Variation = an option combination in use.
//  - Representative: a real page (not a fragment, unless the variation is only in fragments),
//    en-uk first, published on EDS, with the variation's most common structure.
//  - Outliers: one page for each other structure in the variation (rows with a different number
//    of cells, other key rows, other nested blocks). Pages that differ only in content (a link or
//    image missing in a cell) aren't outliers: their rows are checked from the source, not on live.
//  - The live counterpart: the same path in lower case (a language home without its trailing
//    slash). Its certainty: "likely" (fetch and compare), "verify" (fetch, then check where live
//    answered: mixed-case /find/ paths, other languages, fragments, the root page) or "ask" (no
//    known live counterpart, e.g. EDS-only folders): ask the user for the live URL first.
// Usage: node pick-pages.mjs --block <name> [--out <dir>]
// Writes <dir>/picks.json; prints the picks with their live URL and certainty.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LIVE, blockTitle, opts, runDir,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const block = (o.get('block') || '').trim().toLowerCase().replace(/\s+/g, '-');
if (!block) { console.error('Usage: --block <name>'); process.exit(1); }
const dir = runDir(`/block-${block}`, o.get('out'));
const data = JSON.parse(readFileSync(join(dir, 'pages.json'), 'utf8'));

// folders that exist on EDS only (no live page): ask for the live URL
const EDS_ONLY = /^\/[a-z]{2}-[a-z]{2}\/(finds)(\/|$)/;

// the structure of an instance: cells per row, key rows and nested blocks, not the content
const structure = (i) => [...new Set(i.kinds.map((k) => {
  if (k.startsWith('key:') || k.startsWith('[')) return k;
  return `${k.split('|').length} cells`;
}))].join(' / ') || '(empty: no rows)';

const live = (p) => {
  const path = p.path.toLowerCase().replace(/^\/([a-z]{2}-[a-z]{2})\/$/, '/$1');
  let certainty = 'likely';
  const why = [];
  if (p.kind === 'fragment') {
    certainty = 'verify';
    why.push(`a fragment: compare the live ${/footer/.test(p.path) ? 'footer' : (/nav/.test(p.path) ? 'header' : 'section')} on the ${p.lang === 'root' ? 'en-uk' : p.lang} homepage`);
  }
  if (p.path === '/') { certainty = 'verify'; why.push('the root page: live / redirects'); }
  if (/\/find\//.test(p.path)) { certainty = 'verify'; why.push('live /find/ paths are mixed case'); }
  if (p.lang !== 'en-uk' && p.lang !== 'root') { certainty = 'verify'; why.push('live may answer with the en-uk page when a language page is missing'); }
  if (EDS_ONLY.test(p.path)) { certainty = 'ask'; why.push('an EDS-only folder: no known live page'); }
  if (p.live && p.live !== 200) why.push(`not published on EDS (aem.live ${p.live})`);
  let url = `${LIVE}${path === '/' ? '/' : path}`;
  if (p.kind === 'fragment') url = `${LIVE}/${p.lang === 'root' ? 'en-uk' : p.lang}`;
  return { url, certainty, why };
};

const score = (p) => (p.kind === 'page' ? 0 : 10) + (p.lang === 'en-uk' ? 0 : 3) + (p.live === 200 ? 0 : 2)
  + (EDS_ONLY.test(p.path) ? 5 : 0);
const picks = [];
data.variations.forEach((v) => {
  const inst = data.pages.flatMap((p) => p.instances
    .filter((i) => (i.options.join(', ') || '(no options)') === v.key)
    .map((i) => ({ page: p, inst: i, structure: structure(i) })));
  const counts = {};
  inst.forEach((x) => { counts[x.structure] = (counts[x.structure] || 0) + 1; });
  const order = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([s]) => s);
  order.forEach((s, n) => {
    const best = inst.filter((x) => x.structure === s).sort((a, b) => score(a.page) - score(b.page))[0];
    picks.push({
      variation: v.key,
      role: n === 0 ? 'representative' : 'outlier',
      structure: s,
      pagesWithIt: counts[s],
      page: best.page.path,
      kind: best.page.kind,
      lang: best.page.lang,
      section: best.inst.section,
      live: live(best.page),
    });
  });
});
// one live capture can serve several picks on the same page
const livePages = [...new Set(picks.map((p) => p.live.url))];
writeFileSync(join(dir, 'picks.json'), JSON.stringify({ block, picks, livePages }, null, 2));

console.log(`${blockTitle(block)}: ${picks.length} pick(s) on ${new Set(picks.map((p) => p.page)).size} page(s), ${livePages.length} live page(s) to capture → ${join(dir, 'picks.json')}`);
picks.forEach((p) => {
  const flag = { likely: '', verify: ' ⚠ VERIFY', ask: ' ⛔ ASK FOR THE LIVE URL' }[p.live.certainty];
  console.log(`  ${p.variation} [${p.role}: ${p.structure}, ${p.pagesWithIt} instance(s)]\n      EDS ${p.page} (section ${p.section})\n      live ${p.live.url}${flag}${p.live.why.length ? ` — ${p.live.why.join('; ')}` : ''}`);
});
