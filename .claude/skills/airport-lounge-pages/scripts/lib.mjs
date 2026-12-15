// Shared helpers for the airport-lounge-pages skill: slugs, the services, the site's hosts.
// Node 18+ (global fetch). No dependencies.
import { execFileSync } from 'node:child_process';
import {
  existsSync, readFileSync, readdirSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const ORG = 'eds-poc';
export const SITE = 'plazapremiumlounge';
export const PREVIEW = `https://main--${SITE}--${ORG}.aem.page`;
export const DA_SOURCE = `https://admin.da.live/source/${ORG}/${SITE}`;
export const DA_LIST = `https://admin.da.live/list/${ORG}/${SITE}`;
export const ADMIN_PREVIEW = `https://admin.hlx.page/preview/${ORG}/${SITE}/main`;
export const LIVE = 'https://www.plazapremiumlounge.com';
export const PPG = 'https://1074235-ppginternal-stage.adobeioruntime.net/api/v1/web/ppg-app';
export const LANGS = ['en-uk', 'zh-cn', 'zh-hk', 'ja-jp', 'pt-br'];

/**
 * A slug as EDS serves it: accents removed, lower case, `&` → and, apostrophes dropped, anything
 * else not a-z or 0-9 → a hyphen, hyphens collapsed and trimmed.
 * @param {string} text
 * @returns {string}
 */
export function slug(text) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const NUMBERS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};

/**
 * The words of a text for matching: its slug's parts, spelled numbers as digits ("thirty-five" →
 * 35, "sixty" → 60), common abbreviations expanded (t1 → terminal 1, dep → departures, …).
 * @param {string} text
 * @returns {string[]}
 */
export function words(text) {
  const parts = slug(text).split('-').filter(Boolean);
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    const w = parts[i];
    if (w in NUMBERS) {
      let n = NUMBERS[w];
      if (n >= 20 && NUMBERS[parts[i + 1]] < 10) { n += NUMBERS[parts[i + 1]]; i += 1; }
      out.push(String(n));
    } else if (/^t\d+$/.test(w)) {
      out.push('terminal', w.slice(1));
    } else {
      out.push({
        dep: 'departures', departure: 'departures', arr: 'arrivals', arrival: 'arrivals', intl: 'international', int: 'international', dom: 'domestic', lou: 'lounge',
      }[w] || w);
    }
  }
  return out;
}

/**
 * A live path as an EDS path: lower case, each segment a valid slug (underscores and other
 * characters → hyphens), the language folder kept, `find` replaced by the target folder.
 * @param {string} livePath e.g. /en-uk/find/china-regions/Hong-Kong/Hong-Kong
 * @param {string} folder e.g. find
 * @returns {string}
 */
export function edsPath(livePath, folder) {
  const [lang, , ...rest] = livePath.split('/').filter(Boolean);
  return `/${lang}/${folder}/${rest.map(slug).join('/')}`;
}

/** JSON from a URL (GET, or POST with `body`), with a time-out. */
export async function getJson(url, { body, timeout = 60000 } = {}) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text };
}

/** Text from a URL (GET), or '' on a failure. */
export async function getText(url, timeout = 60000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    return res.ok ? await res.text() : '';
  } catch {
    return '';
  }
}

/**
 * The stage property service's lounges of a city (optionally one airport), retried: it
 * sometimes takes 12–60 s for a request.
 */
export async function cityProperties(cityCode, iata = '') {
  const url = `${PPG}/GetAllProperties?cityCode=${encodeURIComponent(cityCode)}${iata ? `&iataCode=${encodeURIComponent(iata)}` : ''}&languageCode=en`;
  for (let i = 0; i < 3; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const { status, json } = await getJson(url, { timeout: 70000 });
      if (status === 200 && Array.isArray(json?.items)) return json.items;
    } catch { /* again */ }
  }
  throw new Error(`GetAllProperties ${cityCode}${iata ? `/${iata}` : ''} did not answer`);
}

/**
 * Every property of the stage service, from its regional listing (getFilteredProperties, one
 * request a region), kept in `cacheFile`: each with its propertyCode, iataCode, cityCode, name and
 * location. The listing knows each airport's own city code, also where a city page has another.
 */
export async function serviceListing(cacheFile) {
  if (cacheFile && existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  const all = [];
  for (const region of ['AS', 'AP', 'CH', 'EP', 'IM']) {
    // eslint-disable-next-line no-await-in-loop
    const { json } = await getJson(`${PPG}/getFilteredProperties?languageCode=en`, {
      body: {
        region: [region], country: [], iataCode: [], propertyCode: [],
      },
      timeout: 120000,
    });
    if (!Array.isArray(json)) throw new Error(`getFilteredProperties ${region} did not answer`);
    json.forEach((g) => (g.country || []).forEach((c) => (c.properties || []).forEach((p) => all.push(p))));
  }
  if (cacheFile) writeFileSync(cacheFile, JSON.stringify(all));
  return all;
}

/** getGeoLocation's locations (en): iata, nameEn, city/cityEn, country, region, … */
export async function geoLocations() {
  const { json } = await getJson(`${PPG}/getGeoLocation?languageCode=en`, { timeout: 70000 });
  return Array.isArray(json?.data) ? json.data : [];
}

/** The excat live-fetch.js (live pages through Bright Data when bot-protected), or ''. */
export function liveFetchScript() {
  if (process.env.LIVE_FETCH && existsSync(process.env.LIVE_FETCH)) return process.env.LIVE_FETCH;
  const root = join(homedir(), '.excat-marketplaces');
  const walk = (dir, depth) => {
    if (depth > 6 || !existsSync(dir)) return '';
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isFile() && e.name === 'live-fetch.js' && p.includes('scrape')) return p;
      if (e.isDirectory() && e.name !== 'node_modules') {
        const found = walk(p, depth + 1);
        if (found) return found;
      }
    }
    return '';
  };
  return walk(root, 0);
}

/**
 * A live page's HTML (one at a time: the live site is bot-protected; live-fetch.js falls back to
 * Bright Data), saved to `out`. Returns its head facts, or null when it couldn't be fetched.
 */
export function fetchLive(url, out) {
  const script = liveFetchScript();
  if (!script) throw new Error('live-fetch.js not found: set LIVE_FETCH to its path');
  for (let i = 0; i < 2; i += 1) {
    try {
      const res = execFileSync('node', [script, url, '--out', out], { encoding: 'utf8', timeout: 240000, stdio: ['ignore', 'pipe', 'ignore'] });
      const status = res.trim().split('\n').pop();
      if (/"status":"(ok|bright-data|direct)"/.test(status) && existsSync(out)) return true;
    } catch { /* again */ }
  }
  return false;
}

/** The site's page title format: "<name> | Plaza Premium Lounge" (the user's choice). */
export const pageTitle = (name) => (name ? `${name} | Plaza Premium Lounge` : '');

/**
 * A live page's head: `name`, the first part of its title (live's titles are "<name> | Plaza
 * Premium Lounge", some with more parts in between), `title` as the site writes it
 * ("<name> | Plaza Premium Lounge"), its description and robots.
 */
export function headOf(html) {
  const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const raw = decode(html.match(/<title>([^<]*)<\/title>/i)?.[1] || '').trim();
  const name = raw.split('|')[0].trim();
  const description = decode(html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || '').trim();
  const robots = (html.match(/<meta name="robots" content="([^"]*)"/i)?.[1] || '').trim();
  return {
    name, title: pageTitle(name), description, robots,
  };
}
