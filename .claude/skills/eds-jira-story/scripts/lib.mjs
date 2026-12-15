// Shared helpers for the eds-jira-story skill: the site's hosts, page addresses, where a run's
// files go, Playwright, and live pages through the excat live-fetch.js (Bright Data fallback).
// Node 18+ (global fetch). No dependencies besides Playwright.
import { execFileSync } from 'node:child_process';
import {
  existsSync, mkdirSync, readdirSync, writeFileSync,
} from 'node:fs';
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
 * @returns {object|null} live-fetch's result ({ httpStatus, finalUrl, … }), or null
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
      if (/"status":"(direct|bright-data|ok)"/.test(last) && existsSync(out)) {
        // { status, url, finalUrl, httpStatus, … }: where the live page really answered
        try { return JSON.parse(last); } catch { return { status: 'ok', url }; }
      }
    } catch { /* again */ }
  }
  return null;
}

export const squash = (text, max = 300) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- Document Authoring (read only) and block parsing, for block mode ----------

export const DA_LIST = `https://admin.da.live/list/${ORG}/${SITE}`;
export const DA_SOURCE = `https://admin.da.live/source/${ORG}/${SITE}`;
// not pages using a block: drafts, the block library and docs, tools, media, sheets' data folder
export const SKIP_FOLDERS = /^\/(drafts|docs|tools|media-da|data|\.[^/]*)(\/|$)|\/drafts(\/|$)|\/\.[^/]*(\/|$)/;
// copies, backups and test folders or pages (e.g. /en-uk/find-copy, /en-uk/find-backup, /en-uk/testing2):
// left out unless asked (--include-copies), and always counted in the report
export const COPY_PATHS = /(^|\/)[^/]*-(copy|backup|bak|old)(\d*)(\/|$)|(^|\/)(test|tests|testing)\d*([-_][^/]*)?(\/|$)|(^|\/)copy-of-/i;

/**
 * Every page (.html) in Document Authoring under `root`, skipping SKIP_FOLDERS; follows the
 * continuation token; `concurrency` folders at a time.
 * @returns {Promise<{pages: {path: string, lastModified: number}[], errors: string[]}>} paths
 *   without .html, e.g. /en-uk/index
 */
export async function daPages(root = '', { concurrency = 8, skip = SKIP_FOLDERS } = {}) {
  const pages = [];
  const queue = [root];
  const errors = [];
  const listFolder = async (folder) => {
    let token = null;
    do {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(`${DA_LIST}${folder}`, { headers: token ? { 'da-continuation-token': token } : {}, signal: AbortSignal.timeout(60000) });
      if (!res.ok) {
        errors.push(`${res.status} ${folder}${res.headers.get('x-excat-auth') ? ` (${res.headers.get('x-excat-auth')})` : ''}`);
        return;
      }
      token = res.headers.get('da-continuation-token');
      // eslint-disable-next-line no-await-in-loop
      const items = await res.json();
      items.forEach((it) => {
        const rel = it.path.replace(`/${ORG}/${SITE}`, '');
        if (!it.ext) { if (!skip.test(`${rel}/`)) queue.push(rel); } else if (it.ext === 'html' && !skip.test(rel)) {
          pages.push({ path: rel.replace(/\.html$/, ''), lastModified: it.lastModified });
        }
      });
    } while (token);
  };
  while (queue.length) {
    const batch = queue.splice(0, concurrency);
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(batch.map(listFolder));
  }
  if (errors.length && !pages.length) throw new Error(`Document Authoring list refused: ${errors.slice(0, 3).join('; ')}`);
  return { pages: pages.sort((a, b) => a.path.localeCompare(b.path)), errors };
}

/** A page's Document Authoring source (HTML), cached in `cacheDir` by lastModified. */
export async function daSource(path, lastModified, cacheDir) {
  const { existsSync: has, readFileSync: read, writeFileSync: write } = await import('node:fs');
  const file = cacheDir && join(cacheDir, `${path.replace(/^\//, '').replace(/[^a-z0-9._-]+/gi, '_')}.${lastModified || 0}.html`);
  if (file && has(file)) return read(file, 'utf8');
  const res = await fetch(`${DA_SOURCE}${path}.html`, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) return null;
  const html = await res.text();
  if (file) write(file, html);
  return html;
}

/** The direct child <div>s of an HTML fragment (balanced), as { open, inner } */
export function childDivs(html) {
  const out = [];
  const re = /<div\b[^>]*>|<\/div>/gi;
  let depth = 0;
  let start = -1;
  let open = '';
  let m = re.exec(html);
  while (m) {
    if (m[0][1] !== '/') {
      if (depth === 0) { start = m.index + m[0].length; [open] = m; }
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0 && start >= 0) { out.push({ open, inner: html.slice(start, m.index) }); start = -1; }
    }
    m = re.exec(html);
  }
  return out;
}

const linksOf = (h) => [...h.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({
  href: m[1].replace(/&amp;/g, '&'),
  text: m[2].replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60),
}));
const textOf = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/**
 * Every instance of a block in a page's HTML (DA source or .plain.html): its options and rows,
 * with a row "shape" for comparing how authors use it. Nested blocks (e.g. a Buttons table inside
 * a cell) are found too, and named in the shape.
 * @param {string} html
 * @param {string} block the block's name as a class, e.g. "columns", "carousel-cards"
 * @returns {{options: string[], section: number, rows: object[], shape: string}[]}
 */
export function blockInstances(html, block) {
  const main = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? html;
  const found = [];
  const visit = (fragment, section) => {
    childDivs(fragment).forEach(({ open, inner }) => {
      const cls = (open.match(/class="([^"]*)"/)?.[1] || '').trim().split(/\s+/).filter(Boolean);
      if (cls[0] === block) {
        const rows = childDivs(inner).map((r) => childDivs(r.inner).map((c) => ({
          text: textOf(c.inner).slice(0, 80),
          image: /<img\b|<picture\b/i.test(c.inner),
          link: /<a\b/i.test(c.inner),
          heading: /<h[1-6]\b/i.test(c.inner),
          nested: [...c.inner.matchAll(/<div class="([a-z0-9-]+)[^"]*"/g)].map((x) => x[1]).filter((x) => x !== block)[0]
            || (/<table\b/i.test(c.inner) ? textOf(c.inner).split(' ')[0].toLowerCase() : undefined),
        })));
        const kind = (cells) => {
          const first = cells[0] || {};
          if (cells.some((c) => c.nested)) return `[${cells.find((c) => c.nested).nested}]`;
          // a short text label in the first cell and something after it: a key row
          if (cells.length === 2 && first.text && !first.image && !first.heading && first.text.length <= 24 && !/[.!?]$/.test(first.text)) return `key:${first.text.toLowerCase().replace(/\s+/g, '-')}`;
          return cells.map((c) => [c.image && 'img', c.heading && 'h', c.link && 'a', !c.image && !c.heading && !c.link && c.text && 't'].filter(Boolean).join('+') || '-').join('|');
        };
        const kinds = rows.map(kind);
        // the shape: the distinct kinds of rows, in first-seen order (how many repeat doesn't matter)
        const shape = [...new Set(kinds)].join(' / ') || '(empty: no rows)';
        found.push({
          options: cls.slice(1), section, rows: rows.length, kinds, shape, links: linksOf(inner),
        });
      }
      // nested blocks in cells
      if (cls[0] !== block && /<div\b/i.test(inner)) visit(inner, section);
    });
  };
  childDivs(main).forEach((sec, i) => visit(sec.inner, i));
  // a block written as a nested table inside another block's cell (e.g. a Buttons table in a
  // Lounge List row): its first cell is the block name, with options in brackets
  const title = blockTitle(block).toLowerCase();
  childDivs(main).forEach((sec, i) => {
    [...sec.inner.matchAll(/<table\b[\s\S]*?<\/table>/gi)].forEach((t) => {
      const first = textOf(t[0].match(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/i)?.[1] || '');
      const m = first.match(/^(.+?)\s*(?:\((.*)\))?$/);
      if (!m || m[1].toLowerCase() !== title) return;
      const rows = [...t[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].slice(1).map((r) => [...r[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
        .map((c) => (/<a\b/i.test(c[1]) ? 'a' : (textOf(c[1]) ? 't' : '-'))).join('|'));
      found.push({
        options: (m[2] || '').split(',').map((x) => x.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean),
        section: i,
        rows: rows.length,
        kinds: rows,
        shape: `nested table: ${[...new Set(rows)].join(' / ')}`,
        nested: true,
        links: linksOf(t[0]),
      });
    });
  });
  return found;
}

/** The block's display name in the library sheet style: "carousel-cards" → "Carousel Cards" */
export const blockTitle = (name) => name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/**
 * Where a block's finished story is kept between sessions, so a second request for the same block
 * updates it (the temporary run folders don't survive a restart): `.eds-jira-story/stories/` in
 * the repository. A dot-folder is never served, and it ignores itself in git (its own .gitignore),
 * so stories are never committed.
 */
export function storyFile(block) {
  const base = join(process.cwd(), '.eds-jira-story');
  const folder = join(base, 'stories');
  mkdirSync(folder, { recursive: true });
  const ignore = join(base, '.gitignore');
  if (!existsSync(ignore)) writeFileSync(ignore, '# local JIRA story drafts (eds-jira-story skill): never committed\n*\n');
  return join(folder, `${block}.md`);
}
