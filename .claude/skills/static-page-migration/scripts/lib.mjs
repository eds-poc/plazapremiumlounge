// Shared helpers for the static-page-migration skill: the site's hosts and languages, the EDS path
// rules, Document Authoring (read only), the live snapshots, and Playwright.
// Node 18+ (global fetch). Run the scripts from the repository root.
import {
  existsSync, mkdirSync, readFileSync, readdirSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const ORG = 'eds-poc';
export const SITE = 'plazapremiumlounge';
export const LIVE = 'https://www.plazapremiumlounge.com';
export const PREVIEW = `https://main--${SITE}--${ORG}.aem.page`;
export const LOCAL = process.env.LOCAL_PREVIEW || 'http://localhost:3000';
export const DA_LIST = `https://admin.da.live/list/${ORG}/${SITE}`;
export const DA_SOURCE = `https://admin.da.live/source/${ORG}/${SITE}`;
// the site's language folders (live and EDS use the same prefixes)
export const LANGS = ['en-uk', 'zh-cn', 'zh-hk', 'ja-jp', 'pt-br'];
// what each folder's pages declare as <html lang> on live (compared case-insensitively, by prefix)
export const HTML_LANG = {
  'en-uk': ['en'], 'zh-cn': ['zh-cn', 'zh-hans', 'zh'], 'zh-hk': ['zh-hk', 'zh-hant', 'zh'], 'ja-jp': ['ja'], 'pt-br': ['pt'],
};
export const WORK = 'migration-work/static-migration';
// where the import reads its snapshots (run-bulk-import.js --html-dir), and the server HTML kept
// by prepare-snapshots.mjs (html-embed skill)
export const SNAPSHOTS = 'migration-work/source-snapshots';
export const SERVER_HTML = 'migration-work/html-embed/source';
// (SPM_SHEET: another file, for tests only)
export const SHEET = process.env.SPM_SHEET || 'content/page-url-mapping.json';
export const SHEET_DA = '/page-url-mapping';
export const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
// third-party tags: blocked in the browser checks so they don't skew errors or layout
export const THIRD = /googletagmanager|google-analytics|adobedtm|netcore|facebook\.net|stackadapt|yimg|hansel|consentag\.eu|ctnsnet|bing\.com|denomatic|affilired|lkh\.plaza|cookielaw|onetrust|hcaptcha|zdassets|doubleclick|hotjar|clarity\.ms/;

export const opts = (argv) => {
  const get = (name, fallback) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
  };
  const all = (name) => argv.flatMap((a, i) => (a === `--${name}` && argv[i + 1] ? [argv[i + 1]] : []));
  return { get, all, has: (name) => argv.includes(`--${name}`) };
};

export const squash = (text, max = 300) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The URLs of a run: --url (repeatable) and/or --urls <file> (one per line, # comments). */
export function readUrls(o) {
  const list = [...o.all('url')];
  const file = o.get('urls');
  if (file) list.push(...readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')));
  return [...new Set(list.map((u) => new URL(u, LIVE).href))];
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * A slug segment as EDS serves it: accents removed, lower case, `&` → and, apostrophes dropped,
 * anything not a-z or 0-9 → a hyphen, hyphens collapsed and trimmed.
 */
export function slug(text) {
  return String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** A page's language folder from its path, or '' (outside the language folders). */
export const langOf = (path) => (path.match(/^\/([a-z]{2}-[a-z]{2})(\/|$)/i)?.[1] || '').toLowerCase();

/** The key run-bulk-import.js looks a snapshot up by (<host>/<path>, as bd-scrape's bdSnapshotKey). */
export async function snapshotKey(url) {
  const root = process.env.EXCAT_MARKETPLACE_ROOT || join(homedir(), '.excat-marketplaces', 'excat-marketplace');
  try {
    const { bdSnapshotKey } = await import(join(root, 'excat/skills/excat-scrape-webpage/scripts/bd-scrape.js'));
    return bdSnapshotKey(url);
  } catch {
    const u = new URL(url);
    return `${u.hostname}${u.pathname.replace(/\/$/, '') || '/index'}`;
  }
}

/** The page's server HTML (prepare-snapshots.mjs keeps it), else its import snapshot, else null. */
export async function readSnapshot(url) {
  const key = await snapshotKey(url);
  for (const dir of [SERVER_HTML, SNAPSHOTS]) {
    const file = join(dir, `${key}.html`);
    if (existsSync(file)) return { file, html: readFileSync(file, 'utf8') };
  }
  return null;
}

/**
 * Every page (.html) in Document Authoring, read only, following the continuation token.
 * @returns {Promise<Set<string>>} paths without .html (e.g. /en-uk/about-us, /en-uk/index)
 */
export async function daPagePaths({ concurrency = 8 } = {}) {
  const pages = new Set();
  const queue = [''];
  const errors = [];
  const list = async (folder) => {
    let token = null;
    do {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(`${DA_LIST}${folder}`, { headers: token ? { 'da-continuation-token': token } : {}, signal: AbortSignal.timeout(60000) });
      if (!res.ok) { errors.push(`${res.status} ${folder}${res.headers.get('x-excat-auth') ? ` (${res.headers.get('x-excat-auth')})` : ''}`); return; }
      token = res.headers.get('da-continuation-token');
      // eslint-disable-next-line no-await-in-loop
      (await res.json()).forEach((it) => {
        const rel = it.path.replace(`/${ORG}/${SITE}`, '');
        if (!it.ext) queue.push(rel);
        else if (it.ext === 'html') pages.add(rel.replace(/\.html$/, ''));
      });
    } while (token);
  };
  while (queue.length) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(queue.splice(0, concurrency).map(list));
  }
  if (errors.length && !pages.size) throw new Error(`Document Authoring list refused: ${errors.slice(0, 3).join('; ')}`);
  return { pages, errors };
}

/** A Document Authoring file (read only), or null. */
export async function daGet(path) {
  const res = await fetch(`${DA_SOURCE}${path}`, { signal: AbortSignal.timeout(60000) });
  return res.ok ? res.text() : null;
}

const walk = (dir, test, depth = 0) => {
  if (depth > 7 || !existsSync(dir)) return '';
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return ''; }
  const file = entries.find((e) => e.isFile() && test(join(dir, e.name)));
  if (file) return join(dir, file.name);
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
  for (const c of [process.env.PLAYWRIGHT, 'playwright'].filter(Boolean)) {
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

/** The block directories (blocks/<name>) of the repository. */
export const blockNames = () => readdirSync('blocks', { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join('blocks', d.name, `${d.name}.js`)))
  .map((d) => d.name).sort();

/** "carousel-cards" → "Carousel Cards" (the block's name as authors write it). */
export const blockTitle = (name) => name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

// ---------- the EDS path of a live URL (url-map.mjs and verify-pages.mjs) ----------

/** A live URL's EDS path, and why each part changed. */
export function edsPathOf(url) {
  const u = new URL(url, LIVE);
  const changes = [];
  if (u.search) changes.push(`query "${u.search}" dropped (EDS pages have none)`);
  if (u.hash) changes.push(`fragment "${u.hash}" dropped`);
  let raw = u.pathname;
  try { raw = decodeURIComponent(raw); } catch { /* keep it */ }
  const trailing = raw.endsWith('/');
  const parts = raw.split('/').filter(Boolean);
  const out = parts.map((part, i) => {
    let p = part;
    const why = [];
    if (i === parts.length - 1 && /\.(html?|aspx)$/i.test(p)) { p = p.replace(/\.(html?|aspx)$/i, ''); why.push('extension dropped'); }
    if (i === 0 && LANGS.includes(p.toLowerCase())) {
      if (p !== p.toLowerCase()) why.push('upper case → lower case');
      return { from: part, to: p.toLowerCase(), why };
    }
    const s = slug(p);
    if (s !== p) {
      if (/[A-Z]/.test(p)) why.push('upper case → lower case');
      if (/_/.test(p)) why.push('"_" → "-"');
      if (/\s/.test(p)) why.push('spaces → "-"');
      if (/[̀-ͯ]/.test(p.normalize('NFD')) || /[^\x00-\x7f]/.test(p)) why.push('accents / non-ASCII letters');
      if (/[^A-Za-z0-9_\s\-À-ɏ]/.test(p.replace(/\.(html?|aspx)$/i, ''))) why.push('characters EDS paths can\'t hold → "-"');
      if (!s) why.push('NOTHING LEFT after normalising: ask the user for a name');
    }
    return { from: part, to: s || p, why };
  });
  out.filter((x) => x.why.length).forEach((x) => changes.push(`"${x.from}" → "${x.to}": ${x.why.join(', ')}`));
  let path = `/${out.map((x) => x.to).join('/')}`;
  if (out.at(-1)?.to === 'index') { path = path.replace(/\/index$/, '/'); changes.push('"/index" → the folder\'s index page'); }
  if (trailing && path !== '/') path = `${path}/`;
  // a language home is its folder: /en-uk → /en-uk/
  if (/^\/[a-z]{2}-[a-z]{2}$/.test(path)) path = `${path}/`;
  const file = path.endsWith('/') ? `${path}index` : path;
  return { path, source: file, changes };
}

// ---------- authored blocks of a page (.plain.html) ----------

/** The direct child <div>s of an HTML fragment (balanced), as { open, inner }. */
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

/** "Columns (media-image, slider)" or "columns media-image slider" → "columns media-image slider". */
export const blockClass = (name) => {
  const m = String(name).trim().match(/^([^(]+?)\s*(?:\((.*)\))?$/);
  const base = m[1].trim().toLowerCase().replace(/\s+/g, '-');
  const options = (m[2] || '').split(',').map((x) => x.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean);
  return [base, ...options].join(' ');
};

/** Per section of a .plain.html, its blocks as authored (class strings), without Section Metadata and Metadata. */
export function authoredBlocks(html) {
  return childDivs(html).map((sec) => childDivs(sec.inner)
    .map((d) => (d.open.match(/class="([^"]*)"/)?.[1] || '').trim())
    .filter((c) => c && !/^(section-metadata|metadata)\b/.test(c)));
}
