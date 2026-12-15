#!/usr/bin/env node
// Pairs the live sections with the EDS sections (a proposal, confirmed with the user before any
// story is written). One live section can map to several EDS sections or blocks (e.g. a Title
// block + a Tiles block in one EDS section, or two EDS sections). Matching: heading words, then
// text words; an unmatched EDS section between two matched ones takes the unmatched live
// section between their partners ("by position"). Marks the default exclusions (header, footer,
// newsletter, hero booking widget) and anything named with --exclude.
// Usage: node map-sections.mjs --url <page URL> [--out <dir>] [--exclude "<word>,<word>"] [--include-all]
//   [--block <name>]   (block mode: only the sections holding that block; no default exclusions)
// Reads <dir>/eds.json and <dir>/live.json; writes <dir>/map.json; prints the numbered list.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_EXCLUDE, opts, pageUrls, runDir, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const urls = pageUrls(o.get('url'));
const dir = runDir(urls.path, o.get('out'));
const eds = JSON.parse(readFileSync(join(dir, 'eds.json'), 'utf8'));
const live = JSON.parse(readFileSync(join(dir, 'live.json'), 'utf8'));
const extra = (o.get('exclude') || '').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
// --block <name>: only the sections holding that block (block mode); no default exclusions, since
// the user named the block (it may sit in a footer or a hero)
const onlyBlock = (o.get('block') || '').trim().toLowerCase().replace(/\s+/g, '-');
const includeAll = o.has('include-all') || !!onlyBlock;

const STOP = new Set('a an and the of to for in on at with your our you we is are be by from or more'.split(' '));
const words = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/<[^>]+>/g, ' ')
  .split(/[^a-z0-9]+/)
  .filter((w) => w.length > 1 && !STOP.has(w)));
const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  a.forEach((w) => { if (b.has(w)) n += 1; });
  return n / (a.size + b.size - n);
};

// EDS sections (authored), with the rendered heading as a fallback
const edsSections = (eds.authored || []).map((s) => {
  const headings = [...s.blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.headings)),
    ...s.defaultContent.filter((d) => /^h[1-6]$/.test(d.tag)).map((d) => d.text)].map((h) => h.replace(/^H\d: /, ''));
  const text = [...s.blocks.flatMap((b) => b.rows.flat().map((c) => c.text)), ...s.defaultContent.map((d) => d.text)].join(' ');
  const images = [...s.blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.images)), ...s.defaultContent.flatMap((d) => d.images)];
  return {
    id: `S${s.index}`,
    blocks: s.blocks.map((b) => `${b.name}${b.options.length ? ` (${b.options.join(', ')})` : ''}`),
    names: s.blocks.map((b) => b.name),
    options: s.blocks.flatMap((b) => b.options),
    metadata: { ...s.attrs, ...s.metadata },
    heading: headings[0] || '',
    headingWords: words(headings.join(' ')),
    textWords: words(text),
    summary: squash(headings[0] || text || (images.length ? `[image: ${images[0].alt}]` : ''), 80),
  };
});

// live sections, not hidden: the top-level ones, except that a wrapper holding 2 or more sections
// (e.g. an offer page's `section.offer`) is replaced by those (a wrapper holding one, e.g. a
// carousel's, stays one section)
const key = (s) => `${s.tag}.${(s.class || '').split(/\s+/)[0]}`;
const children = (p) => {
  const next = live.sections.find((x) => !x.inside && x.index > p.index)?.index ?? Infinity;
  return live.sections.filter((c) => c.inside === key(p) && !c.hidden && c.index > p.index && c.index < next);
};
const picked = live.sections.filter((s) => !s.hidden).flatMap((s) => {
  if (s.inside) return [];
  const kids = children(s);
  if (kids.length < 2) return [s];
  // the wrapper stays too when it has a heading of its own (e.g. the offer title above its sections)
  const own = s.headings[0] && !kids.some((k) => k.headings.includes(s.headings[0]));
  return own ? [{ ...s, headings: [s.headings[0]], text: s.headings[0] }, ...kids] : kids;
});
const liveSections = picked.map((s) => ({
  id: `L${s.index}`,
  tag: s.tag,
  class: s.class,
  heading: (s.headings[0] || '').replace(/^H\d: /, ''),
  headingWords: words(s.headings.slice(0, 3).join(' ')),
  textWords: words(s.text.slice(0, 600)),
  summary: squash(s.headings[0]?.replace(/^H\d: /, '') || s.text, 80),
  modal: /modal|popup|dialog|offcanvas/i.test(s.class),
}));

const excludedBy = (rule, item, side) => {
  if (side === 'live') {
    if (rule.live.test(`${item.tag} ${item.class}`)) return true;
    return rule.heading ? rule.heading.test(item.heading) : false;
  }
  if (!item.names.some((n) => rule.eds.test(n))) return false;
  return rule.needs ? rule.needs.test([...item.names, ...item.options].join(' ')) : true;
};
const exclusion = (item, side) => {
  if (includeAll) return '';
  if (side === 'live' && item.modal) return 'modal (not page content)';
  const rule = DEFAULT_EXCLUDE.find((r) => excludedBy(r, item, side));
  if (rule) return rule.id;
  const hay = `${item.heading} ${item.summary} ${(item.blocks || []).join(' ')} ${item.class || ''}`.toLowerCase();
  const word = extra.find((w) => hay.includes(w));
  return word ? `asked: "${word}"` : '';
};
edsSections.forEach((s) => { s.excluded = exclusion(s, 'eds'); });
liveSections.forEach((s) => { s.excluded = exclusion(s, 'live'); });

// each EDS section → its best live section (several EDS sections may share one)
const score = (e, l) => 0.7 * jaccard(e.headingWords, l.headingWords) + 0.3 * jaccard(e.textWords, l.textWords);
edsSections.forEach((e) => {
  let best = null;
  liveSections.forEach((l) => {
    const sc = score(e, l);
    if (sc >= 0.15 && (!best || sc > best.score)) best = { live: l.id, score: Number(sc.toFixed(2)), how: 'text' };
  });
  e.match = best;
});
// position fallback: an unmatched EDS section between two matched ones
const liveIndex = (id) => liveSections.findIndex((l) => l.id === id);
edsSections.forEach((e, i) => {
  if (e.match) return;
  const before = edsSections.slice(0, i).reverse().find((x) => x.match);
  const after = edsSections.slice(i + 1).find((x) => x.match);
  const from = before ? liveIndex(before.match.live) + 1 : 0;
  const to = after ? liveIndex(after.match.live) : liveSections.length;
  const free = liveSections.slice(from, to).filter((l) => !edsSections.some((x) => x.match?.live === l.id) && !l.excluded);
  if (free.length === 1) e.match = { live: free[0].id, score: 0, how: 'position' };
});

// the logical sections, in live order, then EDS-only ones
const groups = liveSections.map((l) => ({
  live: l,
  eds: edsSections.filter((e) => e.match?.live === l.id),
}));
edsSections.filter((e) => !e.match).forEach((e) => {
  const at = groups.findIndex((g) => g.eds.some((x) => Number(x.id.slice(1)) > Number(e.id.slice(1))));
  groups.splice(at < 0 ? groups.length : at, 0, { live: null, eds: [e] });
});
let n = 0;
const list = groups.map((g) => {
  const excluded = g.live?.excluded || g.eds.find((e) => e.excluded)?.excluded || '';
  let status = 'matched';
  if (!g.eds.length) status = 'MISSING ON EDS';
  else if (!g.live) status = 'EDS ONLY';
  else if (g.eds.some((e) => e.match.how === 'position')) status = 'matched by position (check)';
  return {
    number: excluded ? null : (n += 1),
    name: g.live?.heading || g.eds[0]?.heading || g.live?.summary || g.eds[0]?.summary || '(no heading)',
    status,
    excluded: excluded || undefined,
    live: g.live ? { id: g.live.id, class: g.live.class, heading: g.live.heading } : null,
    eds: g.eds.map((e) => ({
      id: e.id, blocks: e.blocks, metadata: e.metadata, heading: e.heading, match: e.match,
    })),
  };
});
const shown = onlyBlock ? list.filter((g) => g.eds.some((e) => e.blocks.some((b) => b.split(' ')[0] === onlyBlock))) : list;
if (onlyBlock && !shown.length) console.log(`(no EDS section of this page holds the ${onlyBlock} block)`);
writeFileSync(join(dir, 'map.json'), JSON.stringify({ urls, block: onlyBlock || undefined, sections: shown }, null, 2));

console.log(`Sections of ${urls.path} (live ↔ EDS) → ${join(dir, 'map.json')}`);
shown.forEach((s) => {
  const edsPart = s.eds.map((e) => `${e.id} ${e.blocks.join(' + ') || 'default content'}${Object.keys(e.metadata).length ? ` [${Object.entries(e.metadata).map(([k, v]) => `${k}=${v}`).join(', ')}]` : ''}`).join(' | ') || '—';
  const head = s.number ? `${String(s.number).padStart(2)}.` : ' –  ';
  console.log(`${head} ${squash(s.name, 60)} — ${s.status}${s.excluded ? ` — LEFT OUT (${s.excluded})` : ''}\n      live: ${s.live ? `${s.live.id} .${squash(s.live.class, 50)}` : '—'}\n      EDS:  ${edsPart}`);
});
