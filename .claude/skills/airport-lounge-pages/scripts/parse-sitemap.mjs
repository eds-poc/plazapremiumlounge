#!/usr/bin/env node
// The live sitemap → the worklist of airports and their lounge pages (one language).
// Usage: node parse-sitemap.mjs <sitemap.xml> [--lang en-uk] [--out worklist.json]
// Under /{lang}/find/: depth 3 = city, 4 = airport or station, 5 = lounge (after /find/). Each EDS
// path is the live path in the same /find/ folder, lower case, each segment a valid slug.
import { readFileSync, writeFileSync } from 'node:fs';
import { edsPath, slug } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const file = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
if (!file) {
  console.error('Usage: node parse-sitemap.mjs <sitemap.xml> [--lang en-uk] [--out worklist.json]');
  process.exit(1);
}
const lang = opt('lang', 'en-uk');
// the pages go in /{lang}/find/, as live (the user's decision)
const folder = 'find';
const out = opt('out', 'worklist.json');

const locs = [...readFileSync(file, 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)]
  .map((m) => new URL(m[1].replace(/&amp;/g, '&')))
  .map((u) => decodeURIComponent(u.pathname).replace(/\/+$/, ''));
const prefix = `/${lang}/find/`;
const find = [...new Set(locs.filter((p) => p.toLowerCase().startsWith(prefix)))];
const depth = (p) => p.split('/').filter(Boolean).length - 2;
const byLower = (list) => new Map(list.map((p) => [p.toLowerCase(), p]));
const cities = byLower(find.filter((p) => depth(p) === 3));
const airports = byLower(find.filter((p) => depth(p) === 4));
const lounges = find.filter((p) => depth(p) === 5);

const issues = [];
const groups = new Map();
[...airports.values()].forEach((live) => {
  const city = live.slice(0, live.lastIndexOf('/'));
  groups.set(live.toLowerCase(), {
    key: slug(live.split('/').pop()),
    live,
    eds: edsPath(live, folder),
    cityLive: cities.get(city.toLowerCase()) || city,
    cityEds: edsPath(city, folder),
    cityInSitemap: cities.has(city.toLowerCase()),
    station: /railway|rail-|station/i.test(live),
    lounges: [],
  });
});
lounges.forEach((live) => {
  const parent = live.slice(0, live.lastIndexOf('/')).toLowerCase();
  const raw = live.split('/').pop();
  const fixed = slug(raw);
  const lounge = {
    live, slug: fixed, eds: `${edsPath(live.slice(0, live.lastIndexOf('/')), folder)}/${fixed}`, liveSlugValid: raw === fixed, pass: /lounge-pass$/i.test(raw),
  };
  if (!groups.has(parent)) {
    issues.push({ type: 'lounge without an airport page in the sitemap', live });
    groups.set(parent, {
      key: slug(parent.split('/').pop()), live: parent, eds: edsPath(parent, folder), cityLive: parent.slice(0, parent.lastIndexOf('/')), cityEds: edsPath(parent.slice(0, parent.lastIndexOf('/')), folder), cityInSitemap: false, station: false, lounges: [], orphan: true,
    });
  }
  groups.get(parent).lounges.push(lounge);
});
// two pages that become one EDS path
const seen = new Map();
[...groups.values()].flatMap((g) => [g.eds, ...g.lounges.map((l) => l.eds)]).forEach((p) => {
  seen.set(p, (seen.get(p) || 0) + 1);
});
[...seen].filter(([, n]) => n > 1).forEach(([p]) => issues.push({ type: 'two live pages give the same EDS path', eds: p }));
find.filter((p) => depth(p) < 3 || depth(p) > 5).forEach((p) => issues.push({ type: 'outside the city/airport/lounge depths', live: p }));

const list = [...groups.values()].sort((a, b) => a.eds.localeCompare(b.eds));
const worklist = {
  source: file, lang, folder, made: new Date().toISOString(), counts: { cities: cities.size, airports: airports.size, lounges: lounges.length }, issues, airports: list,
};
writeFileSync(out, `${JSON.stringify(worklist, null, 1)}\n`);
console.log(`${lang}: ${cities.size} cities, ${airports.size} airports/stations, ${lounges.length} lounge pages → ${out}`);
console.log(`issues: ${issues.length}${issues.length ? ` (e.g. ${issues.slice(0, 3).map((i) => i.type).join('; ')})` : ''}`);
