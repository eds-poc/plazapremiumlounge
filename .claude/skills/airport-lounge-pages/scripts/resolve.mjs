#!/usr/bin/env node
// One airport from the worklist → its plan: the city code, the airport code (IATA), each lounge
// page's property code, and the titles and descriptions from the live pages; every doubt is
// listed in `questions` (nothing is guessed).
// Usage: node resolve.mjs --worklist worklist.json --airport <key | EDS path> --codes stage|live
//   [--work .work/airport-pages]
//   --codes (required: ask the user which): where the property codes come from
//     stage: the stage property service (the services the site calls), matched by the live title;
//     live:  the live lounge page itself (its loungeId), checked against the live airport page's
//            View links. Live codes are other lounges' codes in the stage services.
//   [--city-code HKHKG] [--iata HKG] [--code <lounge-slug>=PRPRTY816 …]   (answers to its questions)
//   [--code <lounge-slug>=none]   (a lounge the service doesn't have: its page is built without a
//                                  code and without a lounge index row, the user's choice)
//   [--city-code none]   (no city code anywhere: the listing pages get an empty city-code)
//   [--live <live lounge page path or URL> …]   (live lounge pages the sitemap doesn't list yet)
//   [--include-unlisted]   (a page for every stage lounge of the airport with no live page: its
//                           name and location as the page name, title and description)
import {
  existsSync, mkdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  LIVE, PREVIEW, cityProperties, edsPath, fetchLive, geoLocations, getText, headOf, pageTitle,
  serviceListing, slug, words,
} from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const all = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const worklist = JSON.parse(readFileSync(opt('worklist', 'worklist.json'), 'utf8'));
const want = opt('airport');
const group = worklist.airports.find((g) => g.key === want || g.eds === want || g.live.toLowerCase() === String(want).toLowerCase());
if (!group) {
  console.error(`No airport "${want}" in the worklist (use its key, e.g. hong-kong-international-airport, or its EDS path).`);
  process.exit(1);
}
// live lounge pages the sitemap doesn't list yet (live has added pages since)
all('live').forEach((value) => {
  const live = decodeURIComponent(value.replace(/^https?:\/\/[^/]+/, '').split('?')[0]).replace(/\/+$/, '');
  const name = slug(live.split('/').pop());
  if (group.lounges.some((l) => l.slug === name)) return;
  group.lounges.push({
    live, slug: name, eds: `${group.eds}/${name}`, liveSlugValid: live.split('/').pop() === name, pass: /lounge-pass$/i.test(name), added: true,
  });
});
const includeUnlisted = args.includes('--include-unlisted');
const codesFrom = opt('codes', '');
if (!['stage', 'live'].includes(codesFrom)) {
  console.error('QUESTION — ask the user: take the property codes from the stage property service (--codes stage) or from the live pages given (--codes live)?');
  process.exit(3);
}
if (codesFrom === 'live' && includeUnlisted) {
  console.error('--include-unlisted builds pages for stage lounges without a live page: it needs --codes stage.');
  process.exit(1);
}
// the work folder: the airport's key, with its city's when two airports share a key (e.g. Noi Bai
// under five Vietnamese city pages)
const shared = worklist.airports.filter((g) => g.key === group.key).length > 1;
const workKey = shared ? `${group.cityEds.split('/').pop()}--${group.key}` : group.key;
const work = join(opt('work', '.work/airport-pages'), workKey);
mkdirSync(join(work, 'live'), { recursive: true });
const questions = [];
const ask = (q) => { questions.push(q); };

// 1. the city code: the existing city page's (the /find/ city page, authored from the live menu);
// the airport page uses the same (the user's rule). Without a city page: the service's own city
// code for the airport (step 3)
const findCity = edsPath(group.cityLive, 'find');
const noCity = opt('city-code', '').toLowerCase() === 'none';
let cityCode = noCity ? '' : opt('city-code', '');
let cityCodeFrom = (noCity && 'none (the user\'s choice)') || (cityCode ? 'given' : '');
if (!cityCode && !noCity) {
  const html = await getText(`${PREVIEW}${findCity}.plain.html`);
  cityCode = (html.match(/city-code\s*(?:<\/p>)?\s*<\/div>\s*<div>\s*(?:<p>)?\s*([A-Za-z0-9]+)/i)?.[1] || '').toUpperCase();
  if (cityCode) cityCodeFrom = 'the city page';
}
// the service's regional listing (cached in the work folder): each airport's lounges and its own
// city code
const listing = await serviceListing(join(opt('work', '.work/airport-pages'), 'service-listing.json'))
  .catch((e) => { ask({ type: 'service', text: e.message }); return []; });

// 2. the live pages, one at a time (the live site is bot-protected), kept in the work folder
const capture = (live, name) => {
  const file = join(work, 'live', `${name}.html`);
  if (!existsSync(file) && !fetchLive(`${LIVE}${live}`, file)) return null;
  return readFileSync(file, 'utf8');
};
const airportHtml = capture(group.live, '_airport');
// the live city page's head (for the city page, when it has to be built)
const cityHtml = capture(group.cityLive, '_city');
if (!cityHtml) ask({ type: 'live-city', text: `Couldn't fetch the live city page ${LIVE}${group.cityLive} (try again later).` });
if (!airportHtml) ask({ type: 'live-airport', text: `Couldn't fetch the live airport page ${LIVE}${group.live} (try again later).` });

// 3. the airport code, by evidence; they must agree
const evidence = [];
const items = cityCode ? await cityProperties(cityCode).catch((e) => { ask({ type: 'service', text: e.message }); return []; }) : [];
const cityIatas = [...new Set(items.map((i) => i.iataCode).filter(Boolean))];
const geo = await geoLocations().catch(() => []);
const geoCodes = new Set(geo.map((g) => g.iata));
if (airportHtml) {
  const counts = {};
  [...airportHtml.matchAll(/data-adobe-iata-code="([A-Z0-9]+)"/g)].forEach((m) => { counts[m[1]] = (counts[m[1]] || 0) + 1; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  if (top) evidence.push({ how: 'the live airport page\'s cards', iata: top[0] });
}
const nameHit = geo.filter((g) => slug(g.nameEn) === group.key);
if (nameHit.length === 1) evidence.push({ how: 'getGeoLocation nameEn = the slug', iata: nameHit[0].iata });
const tail = group.key.match(/-([a-z0-9]{3,4})$/)?.[1]?.toUpperCase();
if (tail && (geoCodes.has(tail) || cityIatas.includes(tail))) evidence.push({ how: 'the code at the end of the slug', iata: tail });
const located = items.filter((i) => i.iataCode && slug(i.locationName) === group.key);
if (located.length) evidence.push({ how: 'the city lounges\' locationName = the slug', iata: located[0].iataCode });
if (!evidence.length && cityIatas.filter((c) => c !== 'PASS').length === 1) evidence.push({ how: 'the only airport of the city\'s lounges', iata: cityIatas.find((c) => c !== 'PASS') });
let iata = opt('iata', '');
const found = [...new Set(evidence.map((e) => e.iata))];
if (!iata) {
  if (found.length === 1) [iata] = found;
  else ask({ type: 'iata', text: found.length ? `The evidence disagrees on the airport code: ${JSON.stringify(evidence)}. Pass --iata.` : `No airport code found for ${group.live}. Pass --iata.`, candidates: cityIatas });
}
// no city page: the service's city code for the airport (one, or it's a question)
const atAirport = listing.filter((i) => iata && i.iataCode === iata);
const serviceCity = [...new Set(atAirport.map((i) => i.cityCode).filter(Boolean))];
if (!cityCode && !noCity && iata) {
  if (serviceCity.length === 1) [cityCode] = serviceCity;
  if (cityCode) cityCodeFrom = 'the service (no city page)';
}
if (!cityCode && !noCity) ask({ type: 'city-code', text: `No city page with a city-code at ${findCity} (preview), and the service has ${serviceCity.length ? serviceCity.join(', ') : 'no city code'} for ${iata || 'the airport'}. Pass --city-code.` });

// 4. the lounges: each live lounge page's title against the airport's lounges in the service: the
// city's (by its city code), else the service listing's for the airport (a city page's code the
// service doesn't know: the page keeps it, the user's rule)
const active = (i) => i.iataCode === iata && i.propertyTypeCode === 'LOUNGE' && i.status === 'Active';
let apiLounges = items.filter(active);
const loungesFrom = apiLounges.length || !atAirport.some(active) ? 'the city' : `the service listing (${serviceCity.join(', ')}; the city page has ${cityCode})`;
if (!apiLounges.length) apiLounges = atAirport.filter(active);
const OPPOSITES = [['domestic', 'international'], ['arrivals', 'departures'], ['landside', 'airside']];
const nums = (list) => new Set(list.filter((w) => /^\d+$/.test(w)));
const score = (a, b) => {
  const A = new Set(a);
  const B = new Set(b);
  const both = [...A].filter((w) => B.has(w)).length;
  let s = both / new Set([...A, ...B]).size;
  // a different gate or terminal number is a different lounge
  const na = nums(a);
  const nb = nums(b);
  if (na.size && ![...na].every((n) => nb.has(n))) s -= 0.5;
  // opposite words are different lounges: domestic or international, arrivals or departures,
  // landside or airside, US or non-US
  const opposite = OPPOSITES.some(([x, y]) => (A.has(x) && !A.has(y) && B.has(y) && !B.has(x))
    || (A.has(y) && !A.has(x) && B.has(x) && !B.has(y)));
  if (opposite) s -= 0.5;
  if (A.has('non') !== B.has('non') && (A.has('us') || B.has('us'))) s -= 0.5;
  return s;
};
const answers = Object.fromEntries(all('code').map((pair) => pair.split('=')));
// (--codes live) each lounge page's code on the live airport page's View links, by page name
const cardCodes = {};
[...(airportHtml || '').matchAll(/href="([^"?]*)\?propertycode=(PRPRTY\d+)/gi)].forEach(([, href, code]) => {
  const name = slug(href.split('/').filter(Boolean).pop());
  (cardCodes[name] ||= new Set()).add(code.toUpperCase());
});
const lounges = [];
for (const l of group.lounges) {
  if (l.pass) {
    // (no pass pages: the user's choice; the pass card links to the lounge template page)
    lounges.push({ ...l, status: 'skipped', reason: 'a pass page (no pass pages: the user\'s choice)' });
    continue;
  }
  const html = capture(l.live, l.slug);
  const head = html ? headOf(html) : {
    name: '', title: '', description: '', robots: '',
  };
  const theirs = words(`${head.name} ${head.name ? '' : l.slug}`);
  const ranked = apiLounges.map((p) => ({
    code: p.propertyCode,
    name: `${(p.propertyDisplayName || '').trim()} (${(p.shortLocation || '').trim()})`,
    score: Math.round(score(theirs, words(`${p.propertyDisplayName} ${p.shortLocation}`)) * 100) / 100,
  })).sort((a, b) => b.score - a.score);
  const entry = {
    ...l, title: head.title, description: head.description, candidates: ranked.slice(0, 3),
  };
  const ownCode = (html?.match(/id="loungeId"\s+value="(PRPRTY\d+)"/i)?.[1] || '').toUpperCase();
  const onCards = [...(cardCodes[l.slug] || [])];
  if (answers[l.slug]?.toLowerCase() === 'none') {
    Object.assign(entry, {
      code: '', status: 'ok', uncoded: true, how: 'not in the stage service: built without a code (the user\'s choice)',
    });
  } else if (answers[l.slug]) {
    Object.assign(entry, { code: answers[l.slug], status: 'ok', how: 'given' });
  } else if (!html) {
    Object.assign(entry, { status: 'question' });
    ask({ type: 'live-lounge', text: `Couldn't fetch ${LIVE}${l.live}: which property code is "${l.slug}"? Pass --code ${l.slug}=PRPRTY…`, candidates: entry.candidates });
  } else if (codesFrom === 'live') {
    // the live page's own code; the airport page's View link must not say otherwise
    if (ownCode && (!onCards.length || (onCards.length === 1 && onCards[0] === ownCode))) {
      Object.assign(entry, { code: ownCode, status: 'ok', how: `live page's loungeId${onCards.length ? ' = the live airport page\'s View link' : ' (no View link on the live airport page)'}` });
    } else {
      Object.assign(entry, { status: 'question' });
      ask({ type: 'live-code', text: `"${l.slug}": the live page's code (${ownCode || 'none'}) and the live airport page's View link (${onCards.join(', ') || 'none'}) don't agree. Pass --code ${l.slug}=PRPRTY…`, candidates: [...new Set([ownCode, ...onCards].filter(Boolean))].map((code) => ({ code })) });
    }
  } else if (ranked[0] && ranked[0].score >= 0.5 && (!ranked[1] || ranked[0].score - ranked[1].score >= 0.15)) {
    Object.assign(entry, { code: ranked[0].code, status: 'ok', how: `title "${head.name}" ≈ ${ranked[0].name}` });
  } else {
    Object.assign(entry, { status: 'question' });
    ask({ type: 'lounge-code', text: `"${l.slug}" (live title "${head.name}") has no clear match in the service. Pass --code ${l.slug}=PRPRTY…`, candidates: entry.candidates });
  }
  if (!head.title && html) ask({ type: 'title', text: `The live page ${l.live} has no title.` });
  lounges.push(entry);
}
// one code for two pages
const byCode = {};
lounges.filter((l) => l.code).forEach((l) => { (byCode[l.code] ||= []).push(l.slug); });
Object.entries(byCode).filter(([, s]) => s.length > 1).forEach(([code, s]) => ask({ type: 'duplicate-code', text: `${code} matched ${s.join(' and ')}: which page is it? Pass --code for each.` }));
// stage lounges with no live page: with --include-unlisted, a page each, named after the lounge
// in the service (its name, then the location words its name doesn't already have)
const used = new Set(lounges.map((l) => l.slug));
const unlisted = apiLounges.filter((p) => !byCode[p.propertyCode]);
if (includeUnlisted) {
  unlisted.forEach((p) => {
    const name = (p.propertyDisplayName || '').trim();
    const place = (p.shortLocation || '').trim();
    const nameWords = new Set(slug(name).split('-'));
    const extra = slug(place).split('-').filter((w) => w && !nameWords.has(w)).join('-');
    let pageName = [slug(name), extra].filter(Boolean).join('-');
    if (!pageName || used.has(pageName)) pageName = [pageName, slug(p.propertyCode)].filter(Boolean).join('-');
    used.add(pageName);
    const full = place ? `${name} (${place})` : name;
    lounges.push({
      live: '', slug: pageName, eds: `${group.eds}/${pageName}`, code: p.propertyCode, title: pageTitle(full), description: full, status: 'ok', how: 'built from the service (no live page)', unlisted: true,
    });
    byCode[p.propertyCode] = [pageName];
  });
}
// (live codes aren't the service's: there's nothing to compare)
const unpaged = codesFrom === 'live' ? [] : apiLounges.filter((p) => !byCode[p.propertyCode]).map((p) => `${p.propertyCode} ${(p.propertyDisplayName || '').trim()} (${(p.shortLocation || '').trim()})`);

const airportHead = airportHtml ? headOf(airportHtml) : { title: '', description: '' };
const plan = {
  made: new Date().toISOString(),
  lang: worklist.lang,
  folder: worklist.folder,
  codes: codesFrom,
  city: {
    live: group.cityLive, eds: group.cityEds, find: findCity, code: cityCode, codeFrom: cityCodeFrom, ...(cityHtml ? { title: headOf(cityHtml).title, description: headOf(cityHtml).description } : {}),
  },
  airport: {
    key: group.key, live: group.live, eds: group.eds, iata, evidence, loungesFrom, title: airportHead.title, description: airportHead.description,
  },
  lounges,
  serviceLoungesWithoutPage: unpaged,
  questions,
};
const file = join(work, 'plan.json');
writeFileSync(file, `${JSON.stringify(plan, null, 1)}\n`);
console.log(`property codes from: ${codesFrom === 'live' ? 'the live pages (live codes)' : 'the stage property service'}`);
console.log(`${group.key}: city ${cityCode || '?'}, airport ${iata || '?'} (${evidence.map((e) => e.how).join('; ') || 'no evidence'})`);
lounges.forEach((l) => console.log(`  ${l.status.padEnd(8)} ${l.slug} → ${l.code || '-'} ${l.how || l.reason || ''}`));
if (unpaged.length) console.log(`  service lounges with no live page (cards link to the template): ${unpaged.join('; ')}`);
console.log(questions.length ? `QUESTIONS (${questions.length}) — ask the user, then run again with the answers:\n${questions.map((q) => `  - ${q.text}`).join('\n')}` : 'no questions');
console.log(`plan → ${file}`);
