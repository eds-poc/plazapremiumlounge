// Shared helpers for the eds-jira-story skill: the site's hosts, page addresses, where a run's
// files go, Playwright, and live pages through the excat live-fetch.js (Bright Data fallback).
// Node 18+ (global fetch). No dependencies besides Playwright.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

export const ORG = 'eds-poc';
export const SITE = 'plazapremiumlounge';
export const LIVE = 'https://www.plazapremiumlounge.com';
export const edsHost = (branch = 'main') => `https://${branch.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}--${SITE}--${ORG}.aem.page`;
export const WIDTHS = [375, 768, 1024, 1440];
// a normal desktop Chrome: the image CDN refuses HeadlessChrome
export const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
// third-party tags: blocked so they don't skew errors, timing or layout
export const THIRD = /googletagmanager|google-analytics|adobedtm|assets\.adobedtm|netcore|facebook\.net|connect\.facebook|stackadapt|yimg|hansel|consentag\.eu|ctnsnet|bing\.com|denomatic|affilired|lkh\.plaza|cookielaw|onetrust|hcaptcha|zdassets|doubleclick|hotjar|clarity\.ms/;
// sections left out by default (the user's choice): site chrome and the homepage hero booking widget
export const DEFAULT_EXCLUDE = [
  { id: 'header', live: /(^|\s)(header|navbar|top-nav)/i, eds: /^header$/ },
  { id: 'footer', live: /(^|\s)footer/i, eds: /^footer$/ },
  { id: 'newsletter', live: /newsletter/i, eds: /^newsletter$/, heading: /subscribe to our newsletter/i },
  { id: 'hero booking widget', live: /home-landing-booking|booking-widget/i, eds: /^(hero|booking-widget)$/, needs: /booking/ },
];

/**
 * The EDS and live addresses of one page, from either. EDS paths are the live path in lower
 * case; a language home is `/en-uk/` on EDS and `/en-uk` on live.
 * @param {string} input An aem.page / aem.live / plazapremiumlounge.com URL or a path
 * @param {{ branch?: string, live?: string }} [opts] `live`: the live URL when it isn't the same
 *   path (mixed-case live paths)
 * @returns {{ path: string, eds: string, plain: string, live: string }}
 */
export function pageUrls(input, { branch = 'main', live } = {}) {
  const url = new URL(input, LIVE);
  let path = decodeURIComponent(url.pathname).replace(/\.html$/, '').replace(/\/index$/, '/');
  const isEds = /\.aem\.(page|live)$/.test(url.hostname);
  const host = isEds ? `${url.protocol}//${url.hostname}` : edsHost(branch);
  const edsPath = (isEds ? path : path.toLowerCase()).replace(/^\/([a-z]{2}-[a-z]{2})$/, '/$1/');
  path = edsPath;
  const plain = edsPath.endsWith('/') ? `${host}${edsPath}index.plain.html` : `${host}${edsPath}.plain.html`;
  const livePath = edsPath.replace(/\/$/, '') || '/';
  return {
    path, eds: `${host}${edsPath}`, plain, live: live || (isEds ? `${LIVE}${livePath}` : url.href.replace(/\/$/, '')),
  };
}

/** A page's own folder for a run's files (outside the repository: nothing to commit or serve). */
export function runDir(path, out) {
  const dir = out || join(tmpdir(), 'eds-jira-story', (path.replace(/^\/|\/$/g, '') || 'home').replace(/[^a-z0-9-]+/gi, '_'));
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const opts = (argv) => {
  const get = (name, fallback) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
  };
  return { get, has: (name) => argv.includes(`--${name}`) };
};

const walk = (dir, test, depth = 0) => {
  if (depth > 7 || !existsSync(dir)) return '';
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return ''; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isFile() && test(p)) return p;
  }
  for (const e of entries) {
    if (e.isDirectory() && !e.name.startsWith('.git')) {
      const found = walk(join(dir, e.name), test, depth + 1);
      if (found) return found;
    }
  }
  return '';
};

/** Playwright's chromium: $PLAYWRIGHT, the project's, or one in the npx cache / excat skills. */
export async function chromium() {
  const candidates = [process.env.PLAYWRIGHT, 'playwright'];
  for (const c of candidates.filter(Boolean)) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return (await import(c)).chromium;
    } catch { /* next */ }
  }
  const found = walk(join(homedir(), '.npm', '_npx'), (p) => p.endsWith('/node_modules/playwright/index.mjs'))
    || walk(join(homedir(), '.excat-marketplaces'), (p) => p.endsWith('/node_modules/playwright/index.mjs'));
  if (!found) throw new Error('Playwright not found: set PLAYWRIGHT to its index.mjs');
  return (await import(found)).chromium;
}

/** The excat live-fetch.js, or ''. */
export function liveFetchScript() {
  if (process.env.LIVE_FETCH && existsSync(process.env.LIVE_FETCH)) return process.env.LIVE_FETCH;
  return walk(join(homedir(), '.excat-marketplaces'), (p) => p.endsWith('/live-fetch.js') && p.includes('scrape'));
}

/**
 * One live page or file, saved to `out` (the live site is bot-protected: live-fetch.js falls back
 * to Bright Data; run one at a time). Tries twice.
 * @returns {boolean}
 */
export function fetchLive(url, out) {
  const script = liveFetchScript();
  if (!script) throw new Error('live-fetch.js not found: set LIVE_FETCH to its path');
  for (let i = 0; i < 2; i += 1) {
    try {
      const res = execFileSync('node', [script, url, '--out', out], {
        encoding: 'utf8', timeout: 240000, stdio: ['ignore', 'pipe', 'ignore'],
      });
      const last = res.trim().split('\n').pop();
      if (/"status":"(direct|bright-data|ok)"/.test(last) && existsSync(out)) return true;
    } catch { /* again */ }
  }
  return false;
}

export const squash = (text, max = 300) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);
