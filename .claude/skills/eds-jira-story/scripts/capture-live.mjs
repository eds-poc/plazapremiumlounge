#!/usr/bin/env node
// The live page, the source of truth for a JIRA story. Read only.
// Fetches the live page and its same-site stylesheets through live-fetch.js (Bright Data when
// bot-protected; ONE run at a time), then per live section (each <section>, plus header/footer;
// a page without sections falls back to the main content's children): classes, headings, text,
// links (href, target, title, data-adobe-*), images (alt, file), forms/fields, the carousel
// settings in the page's scripts (Owl, Slick, Swiper), and the CSS rules for the section's own
// classes grouped by media query. The page is parsed, not run: what scripts add later (API
// cards, carousels' clones) shows as the markup the page ships (e.g. skeletons).
// Usage: node capture-live.mjs --url <live or EDS URL> [--live <live URL>] [--out <dir>]
//   [--html <saved live page>] [--css <saved css>[,<saved css>…]]
// Writes <dir>/live.html, <dir>/live-*.css, <dir>/live.json and prints a section summary.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LIVE, chromium, fetchLive, opts, pageUrls, runDir, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const urls = pageUrls(o.get('url'), { live: o.get('live') });
const dir = runDir(urls.path, o.get('out'));

// 1. the page
let htmlFile = o.get('html');
let fetched = null;
if (!htmlFile) {
  htmlFile = join(dir, 'live.html');
  fetched = fetchLive(urls.live, htmlFile);
  if (!fetched) {
    console.error(`Could not fetch ${urls.live} (blocked or down). Try again later, or pass --html <saved page>.`);
    process.exit(1);
  }
}
// where live really answered: a redirect or another status means the live page isn't certain
const finalUrl = fetched?.finalUrl || urls.live;
const samePage = new URL(finalUrl).pathname.replace(/\/$/, '').toLowerCase() === new URL(urls.live).pathname.replace(/\/$/, '').toLowerCase();
const liveCertain = !fetched || ((fetched.httpStatus ?? 200) === 200 && samePage);
const html = readFileSync(htmlFile, 'utf8');

// 2. its stylesheets (same site only: Bootstrap/CDN libraries say nothing about the design), and
// the CSS inside the page (campaign pages bring their own)
const LIBRARY_CSS = /bootstrap|jquery|fancybox|all\.min|font-?awesome|owl\.carousel|owl\.theme|intl_tel|daterangepicker|webslidemenu|froala|slick|swiper|select2|animate/i;
let cssFiles = o.get('css') ? o.get('css').split(',') : [];
if (!cssFiles.length) {
  const hrefs = [...html.matchAll(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi)]
    .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1]).filter(Boolean)
    .map((h) => new URL(h.replace(/&amp;/g, '&'), urls.live).href)
    // the site's own stylesheets (www. or assets.), not the libraries it loads
    .filter((h) => new URL(h).hostname.endsWith(new URL(LIVE).hostname.replace(/^www\./, '')))
    .filter((h) => !LIBRARY_CSS.test(new URL(h).pathname));
  cssFiles = hrefs.map((href) => {
    const file = join(dir, `live-${new URL(href).pathname.split('/').pop().replace(/[^\w.-]+/g, '_')}`);
    return existsSync(file) || fetchLive(href, file) ? file : null;
  }).filter(Boolean);
}
const inlineCss = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
const css = [...cssFiles.map((f) => readFileSync(f, 'utf8')), inlineCss].join('\n');

// CSS rules as { media, selector, body }
function rules(text) {
  const out = [];
  const src = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const walk = (t, media) => {
    let i = 0;
    while (i < t.length) {
      const j = t.indexOf('{', i);
      if (j < 0) break;
      const sel = t.slice(i, j).trim();
      if (/^@(media|supports|layer|container)/.test(sel)) {
        let depth = 1;
        let k = j + 1;
        while (depth && k < t.length) {
          if (t[k] === '{') depth += 1;
          else if (t[k] === '}') depth -= 1;
          k += 1;
        }
        walk(t.slice(j + 1, k - 1), [media, sel].filter(Boolean).join(' and '));
        i = k;
      } else {
        const k = t.indexOf('}', j);
        if (!sel.startsWith('@')) out.push({ media: media || '', selector: sel, body: t.slice(j + 1, k).trim() });
        i = k + 1;
      }
    }
  };
  walk(src, '');
  return out;
}
const allRules = rules(css);

// carousel set-ups in the page's scripts: $('.x').owlCarousel({…}) / .slick({…}) / new Swiper('.x', {…})
function carousels(text) {
  const found = [];
  const re = /\$\(\s*(['"])([^'"]+)\1\s*\)\s*\.\s*(owlCarousel|slick)\s*\(|new\s+Swiper\s*\(\s*(['"])([^'"]+)\4\s*,/g;
  let m = re.exec(text);
  while (m) {
    const start = text.indexOf('{', m.index + m[0].length - 1);
    let depth = 0;
    let k = start;
    for (; k < text.length; k += 1) {
      if (text[k] === '{') depth += 1;
      else if (text[k] === '}') { depth -= 1; if (!depth) break; }
    }
    found.push({ library: m[3] || 'Swiper', selector: m[2] || m[5], settings: squash(text.slice(start, k + 1), 800) });
    m = re.exec(text);
  }
  return found;
}
const allCarousels = carousels(html);

/* global DOMParser */
// (runs in a blank page) the live sections
function sections(source) {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  doc.querySelectorAll('script, style, noscript, template').forEach((n) => n.remove());
  const sq = (t, n = 300) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
  // text with a space at each block boundary (a heading holding paragraphs keeps its words apart)
  doc.querySelectorAll('p, div, li, br, small, h1, h2, h3, h4, h5, h6, td, th').forEach((b) => b.after(' '));
  // live often ships a desktop and a mobile copy of a section's content (Bootstrap d-none d-md-block / d-md-none)
  const only = (n) => {
    const box = n.closest('[class*="d-none"], [class*="d-md-none"], [class*="d-lg-none"], [class*="d-sm-none"]');
    if (!box) return undefined;
    if (/\bd-(sm|md|lg|xl)-none\b/.test(box.className) && !/\bd-none\b/.test(box.className)) return 'mobile';
    const m = box.className.match(/\bd-none\b.*\bd-(sm|md|lg|xl)-(block|flex|inline-block|grid)\b/);
    return m ? `desktop (from ${m[1]})` : undefined;
  };
  const dataAttrs = (n, test) => Object.fromEntries([...n.attributes].filter((a) => test.test(a.name)).map((a) => [a.name, a.value]));
  // sections, and the header/footer that aren't part of one
  let nodes = [...doc.querySelectorAll('header, section, footer')].filter((n) => n.tagName === 'SECTION' || !n.parentElement?.closest('section'));
  if (nodes.filter((n) => n.tagName === 'SECTION').length < 2) {
    const main = doc.querySelector('main, #main, .main-content, [role="main"]') || doc.body;
    nodes = [...doc.querySelectorAll('header, footer'), ...[...main.children].filter((n) => sq(n.textContent).length > 20 || n.querySelector('img'))];
  }
  return nodes.map((n, index) => {
    const parent = n.parentElement?.closest('section, header, footer');
    const classes = [...new Set([n, ...n.querySelectorAll('[class]')].flatMap((x) => [...x.classList]))];
    return {
      index,
      tag: n.tagName.toLowerCase(),
      class: n.className || '',
      id: n.id || undefined,
      label: n.getAttribute('aria-label') || undefined,
      hidden: n.hasAttribute('hidden') || /d-none(?!\s*d-\w+-block)/.test(n.className) || undefined,
      inside: parent ? `${parent.tagName.toLowerCase()}.${(parent.className || '').split(/\s+/)[0]}` : undefined,
      data: dataAttrs(n, /^data-/),
      headings: [...n.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => `${h.tagName}: ${sq(h.textContent, 120)}`).slice(0, 30),
      text: sq(n.textContent, 1500),
      links: [...n.querySelectorAll('a')].map((a) => ({
        text: sq(a.textContent, 60) || sq(a.getAttribute('aria-label') || a.title || a.querySelector('img')?.alt || a.querySelector('i')?.className, 60),
        href: a.getAttribute('href'),
        target: a.getAttribute('target') || undefined,
        title: a.title || undefined,
        analytics: Object.keys(dataAttrs(a, /^data-adobe|^data-track|^data-ga|^data-gtm/)).length ? dataAttrs(a, /^data-adobe|^data-track|^data-ga|^data-gtm/) : undefined,
        only: only(a),
        dupe: !!a.closest('.cloned') || undefined,
      })).filter((l) => !l.dupe).map((l) => { const c = { ...l }; delete c.dupe; return c; }).slice(0, 60),
      buttons: [...n.querySelectorAll('button, [role="button"]')].map((b) => sq(b.textContent || b.getAttribute('aria-label'), 60)).filter(Boolean).slice(0, 30),
      images: [...n.querySelectorAll('img')].filter((i) => !i.closest('.cloned')).map((i) => ({
        alt: i.getAttribute('alt'), file: (i.getAttribute('src') || i.getAttribute('data-src') || '').split('?')[0].split('/').pop(), only: only(i),
      })).slice(0, 40),
      backgroundImages: [...n.querySelectorAll('[style*="background-image"]')].filter((x) => !x.closest('.cloned')).length || undefined,
      fields: [...n.querySelectorAll('input, select, textarea')].map((f) => ({
        type: f.type || f.tagName.toLowerCase(), name: f.name || f.id, required: f.required || undefined, placeholder: f.placeholder || undefined,
      })).slice(0, 30),
      analytics: [...new Set([...n.querySelectorAll('*')].flatMap((x) => [...x.attributes].filter((a) => /^data-adobe|^data-track|^data-gtm/.test(a.name)).map((a) => a.name)))],
      classes,
    };
  });
}

const launch = await chromium();
const browser = await launch.launch({ args: ['--disable-dev-shm-usage'] });
const page = await browser.newPage();
const found = await page.evaluate(sections, html);
await page.close();
await browser.close();

// generic layout/utility classes don't identify a section's design
const GENERIC = /^(container(-fluid)?|row|col(-\w+)*|d-[\w-]+|flex-\w+|justify-content-\w+|align-items-\w+|text-\w+|m[trblxy]?-\d|p[trblxy]?-\d|g[xy]?-\d|order(-\w+)*|w-\d+|h-\d+|btn(Lg)?|btn-\w+|fa-.*|fa|owl-.*|item|active|cloned|disabled|show|fade|collapse|position-\w+|list-inline(-item)?|img-fluid|title|subtitle|tag|badge|outline|white|fullWidth|spacer\d+|width\d+|mb-\d|mt-\d|my-\d|mx-\d|ms-\d|me-\d)$/;
const esc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
found.forEach((s) => {
  const own = s.classes.filter((c) => !GENERIC.test(c));
  const all = new Set(s.classes);
  // a rule belongs to the section when one of its selectors uses only the section's classes,
  // at least one of them its own (not a layout/utility class)
  const fits = (sel) => sel.split(',').some((part) => {
    const used = [...part.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    return used.length && used.every((c) => all.has(c)) && used.some((c) => !GENERIC.test(c));
  });
  s.css = allRules.filter((r) => fits(r.selector)).slice(0, 150)
    .map((r) => `${r.media ? `${r.media} | ` : ''}${r.selector} { ${squash(r.body, 300)} }`);
  // what the CSS hides: markup visitors never see (e.g. a tag or heading the page's own CSS hides)
  s.hiddenByCss = s.css.filter((r) => /display\s*:\s*none|visibility\s*:\s*hidden/.test(r.split('{').slice(1).join('{')));
  s.carousels = allCarousels.filter((c) => own.some((cl) => new RegExp(`\\.${esc(cl)}(?![\\w-])`).test(c.selector)));
  s.ownClasses = own.slice(0, 80);
  delete s.classes;
});

const result = {
  urls,
  fetch: fetched ? { httpStatus: fetched.httpStatus, finalUrl, via: fetched.status } : { from: htmlFile },
  liveCertain,
  captured: new Date().toISOString(),
  cssFiles, title: squash(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1], 200), sections: found,
};
writeFileSync(join(dir, 'live.json'), JSON.stringify(result, null, 2));
if (!liveCertain) console.log(`⚠ LIVE PAGE NOT CERTAIN: ${urls.live} answered ${fetched.httpStatus} at ${finalUrl}. Ask the user for the right live URL (then --live <URL>).`);
console.log(`Live ${urls.live} → ${join(dir, 'live.json')} (${cssFiles.length} stylesheet(s)${inlineCss ? ' + the page\'s own CSS' : ''}, ${allRules.length} rules)`);
found.forEach((s) => {
  console.log(`  L${s.index}: <${s.tag} class="${squash(s.class, 60)}">${s.hidden ? ' (hidden)' : ''}${s.inside ? ` in ${s.inside}` : ''} — ${squash(s.headings[0] || s.text, 70)}`);
  s.hiddenByCss.filter((r) => !/:hover|:focus|\.active|\.show|\.open/.test(r)).slice(0, 6).forEach((r) => console.log(`        hidden by CSS: ${squash(r, 140)}`));
});
