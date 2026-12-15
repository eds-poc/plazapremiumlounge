#!/usr/bin/env node
// Step 2: what each live page holds, from its snapshot (run the html-embed skill's
// prepare-snapshots.mjs first: it fetches the server HTML through Bright Data, one page at a
// time, and writes the snapshots the import reads). Read only.
// Per page:
//  - the language: the path's folder (/en-uk, /zh-cn, /zh-hk, /ja-jp, /pt-br) checked against
//    <html lang>; a mismatch or a page outside the folders is flagged ASK;
//  - the metadata: title (and without " | Plaza Premium Lounge"), description, share image,
//    canonical, robots, every other meta name/property;
//  - the content sections in order (the main content's <section>s; a wrapper holding 2+ sections
//    is replaced by them; site header, footer, newsletter, cookie and modal markup left out):
//    headings, text, images (alt, file), links (text, href, target), lists, tables, forms, iframes,
//    desktop-only / mobile-only copies (Bootstrap d-none … / d-md-none), hidden markup;
//  - flags: .fr-view authored HTML, "plain" (paragraphs, lists, headings, images, links, tables
//    only: default content) or "with its own layout" (its own <style>, <script>, inline layout or
//    classes: UNSUPPORTED, the user's choice), iframes, forms, scripts the section depends on;
//  - a structure signature; pages with the same one form a template group (approved and imported
//    together).
// Usage: node analyze-pages.mjs --urls <file> | --url <URL> [--url <URL> …]
// Writes migration-work/static-migration/pages/<key>.json and analysis.json (pages + groups).
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import {
  HTML_LANG, WORK, chromium, ensureDir, langOf, opts, readSnapshot, readUrls, snapshotKey, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const urls = readUrls(o);
if (!urls.length) { console.error('Usage: --urls <file> | --url <URL>'); process.exit(1); }
ensureDir(join(WORK, 'pages'));

/* global DOMParser */
// (runs in a blank page) the page's content, from its server HTML
function analyse(source) {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  const sq = (t, n = 300) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
  // placeholders prepare-snapshots.mjs puts in place of scripts
  const isScript = (n) => n.matches('script, template[data-inert-script]');
  doc.querySelectorAll('p, div, li, br, small, h1, h2, h3, h4, h5, h6, td, th').forEach((b) => b.after(' '));
  const meta = {};
  doc.querySelectorAll('meta[name], meta[property]').forEach((m) => { meta[m.getAttribute('name') || m.getAttribute('property')] = sq(m.getAttribute('content'), 400); });
  meta.title = sq(doc.title, 300);
  meta.canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || undefined;
  const only = (n) => {
    const box = n.closest('[class*="d-none"], [class*="d-md-none"], [class*="d-lg-none"], [class*="d-sm-none"]');
    if (!box) return undefined;
    if (/\bd-(sm|md|lg|xl)-none\b/.test(box.className) && !/\bd-none\b/.test(box.className)) return 'mobile';
    return /\bd-none\b.*\bd-(sm|md|lg|xl)-(block|flex|inline-block|grid)\b/.test(box.className) ? 'desktop' : 'hidden';
  };
  const SKIP = /(^|\s)(newsletter-wrapper|cookie|modal|offcanvas|bw-addon|booking-?widget|home-landing-booking)/i;
  const main = doc.querySelector('main, .contentWrapper, #main, [role="main"]') || doc.body;
  let sections = [...main.querySelectorAll('section')].filter((s) => !s.parentElement.closest('section') && !s.closest('header, footer') && !SKIP.test(s.className) && !s.hasAttribute('hidden'));
  sections = sections.flatMap((s) => {
    const kids = [...s.querySelectorAll('section')].filter((k) => k.parentElement.closest('section') === s && !k.hasAttribute('hidden'));
    return kids.length >= 2 ? kids : [s];
  });
  if (!sections.length) sections = [...main.children].filter((n) => sq(n.textContent).length > 20 || n.querySelector('img'));
  else {
    // content between the sections (e.g. an offer page's terms in a .container-fluid after
    // section.offer) is page content too: each such element with text or an image, in page order
    const between = [...main.querySelectorAll('div, article, aside')].filter((n) => !n.closest('section, header, footer, nav')
      && !SKIP.test(n.className) && !n.hasAttribute('hidden') && !/\bd-none\b/.test(n.className)
      && (n.matches('.fr-view') || (!n.parentElement.closest('div:not(.contentWrapper):not(main)') && sq(n.textContent).length > 20))
      && !n.parentElement.closest('.fr-view'));
    // forms outside the sections (e.g. a sign-up form in a .container-fluid) are content too
    const forms = [...main.querySelectorAll('form')].filter((f) => !f.closest('section, header, footer, nav, .modal, [hidden]')
      && !SKIP.test(f.className) && !SKIP.test(f.parentElement?.className || ''));
    const picked = [...between, ...forms.map((f) => (f.parentElement && !f.parentElement.matches('main, .contentWrapper, .container-fluid') ? f.parentElement : f))];
    sections = [...sections, ...picked.filter((n) => !picked.some((o) => o !== n && o.contains(n)))]
      .sort((x, y) => (x.compareDocumentPosition(y) & 4 ? -1 : 1));
  }
  const PLAIN_OK = /^(P|H[1-6]|UL|OL|LI|A|STRONG|B|EM|I|U|BR|IMG|TABLE|THEAD|TBODY|TR|TD|TH|SUP|SUB|HR|BLOCKQUOTE|SPAN)$/;
  return {
    lang: (doc.documentElement.getAttribute('lang') || '').toLowerCase(),
    meta,
    sections: sections.map((s, index) => {
      const frs = [...(s.matches('.fr-view') ? [s] : []), ...s.querySelectorAll('.fr-view')].map((fr) => {
        const tags = [...fr.querySelectorAll('*')].map((n) => n.tagName);
        const own = !!fr.querySelector('style, script, template[data-inert-script], link[rel="stylesheet"], iframe, form')
          || tags.some((t) => !PLAIN_OK.test(t) && t !== 'DIV')
          || [...fr.querySelectorAll('div[class], div[style], [style*="display"], [style*="grid"], [style*="flex"]')].length > 2;
        return { kind: own ? 'with its own layout' : 'plain', elements: tags.length, classes: [...new Set([...fr.querySelectorAll('[class]')].flatMap((n) => [...n.classList]))].slice(0, 12) };
      });
      const visible = (n) => !n.closest('[hidden], [aria-hidden="true"], .cloned');
      return {
        index,
        tag: s.tagName.toLowerCase(),
        class: s.className || '',
        id: s.id || undefined,
        headings: [...s.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible).map((h) => ({ level: h.tagName, text: sq(h.textContent, 160), only: only(h) })),
        text: sq(s.textContent, 2000),
        // each text element (headings, paragraphs, list items, cells), repeats kept, for the text check
        chunks: [...[...s.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,th,dt,dd,figcaption,blockquote,label')]
          .filter((n) => visible(n) && !n.querySelector('p,td,h1,h2,h3,h4,h5,h6'))
          // (a list item's own text, without its sub-list: each sub-item is its own chunk)
          .map((n) => { const c = n.cloneNode(true); c.querySelectorAll('ul, ol').forEach((l) => l.remove()); return sq(c.textContent, 400); })
          .filter((t) => t.length >= 2),
          // text written straight into a container with line breaks (e.g. a plain .fr-view):
          // each line between <br>s / block elements is a chunk too
          ...[s, ...s.querySelectorAll('div, section, article, td')].filter((el) => visible(el)
            && [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.replace(/\u00a0/g, ' ').trim()))
            .flatMap((el) => {
              const lines = [];
              let cur = '';
              [...el.childNodes].forEach((c) => {
                if (c.nodeType === 1 && (c.tagName === 'BR' || /^(P|DIV|UL|OL|LI|H[1-6]|TABLE|SECTION)$/.test(c.tagName))) { lines.push(cur); cur = ''; } else cur += c.textContent;
              });
              lines.push(cur);
              return lines.map((l) => sq(l, 400)).filter((l) => l.replace(/\u00a0/g, ' ').trim().length >= 2);
            })],
        paragraphs: [...s.querySelectorAll('p')].filter(visible).length,
        lists: [...s.querySelectorAll('ul, ol')].filter((l) => visible(l) && !l.closest('nav')).map((l) => l.children.length),
        tables: [...s.querySelectorAll('table')].map((t) => `${t.rows.length}×${t.rows[0]?.cells.length || 0}`),
        images: [...s.querySelectorAll('img')].filter(visible).map((i) => ({ alt: i.getAttribute('alt'), file: (i.getAttribute('src') || i.getAttribute('data-src') || '').split('?')[0], only: only(i) })),
        backgroundImages: [...s.querySelectorAll('[style*="background-image"]')].filter(visible).map((n) => (n.getAttribute('style').match(/url\(\s*['"]?([^'")]+)/) || [])[1]).filter(Boolean),
        links: [...s.querySelectorAll('a')].filter(visible).map((a) => ({
          text: sq(a.textContent, 80) || sq(a.getAttribute('aria-label') || a.title || a.querySelector('img')?.alt, 80), href: a.getAttribute('href'), target: a.getAttribute('target') || undefined, only: only(a),
        })),
        forms: [...s.querySelectorAll('form')].map((f) => ({ action: f.getAttribute('action'), fields: [...f.querySelectorAll('input, select, textarea')].map((x) => x.name || x.type).slice(0, 15) })),
        iframes: [...s.querySelectorAll('iframe')].map((f) => f.getAttribute('src')),
        scripts: [...s.querySelectorAll('script, template[data-inert-script]')].filter(isScript).length,
        frViews: frs,
        carousel: /owl-carousel|slick|swiper|carousel/i.test([...s.querySelectorAll('[class]')].map((n) => n.className).join(' ')),
        hidden: [...s.querySelectorAll('.d-none:not([class*="d-md-"]):not([class*="d-lg-"]):not([class*="d-sm-"])')].length || undefined,
      };
    }),
  };
}

const launch = await chromium();
const browser = await launch.launch({ args: ['--disable-dev-shm-usage'] });
const page = await browser.newPage();
const results = [];
/* eslint-disable no-await-in-loop */
for (const url of urls) {
  const path = new URL(url).pathname;
  const snap = await readSnapshot(url);
  const key = await snapshotKey(url);
  if (!snap) {
    results.push({
      url, path, key, error: 'no snapshot: run prepare-snapshots.mjs (html-embed skill) for this URL first',
    });
    continue;
  }
  const a = await page.evaluate(analyse, snap.html);
  const lang = langOf(path);
  const htmlLangs = HTML_LANG[lang] || [];
  const langOk = !!lang && (!a.lang || htmlLangs.some((l) => a.lang.startsWith(l)));
  const flags = [];
  // live answers some missing pages with another one (e.g. a missing language version with that
  // language's homepage): its canonical / og:url says which page it really is
  const said = a.meta.canonical || a.meta['og:url'];
  const samePage = (x, y) => {
    const clean = (v) => { try { return decodeURIComponent(new URL(v, url).pathname).replace(/\/+$/, '').toLowerCase(); } catch { return ''; } };
    return clean(x) === clean(y);
  };
  if (said && !samePage(said, url)) flags.push(`ASK: live answered another page (canonical ${said}): this page may not exist on live (e.g. not in this language). Ask for the right URL`);
  if (!lang) flags.push('ASK: the page is outside the language folders');
  else if (!langOk) flags.push(`ASK: folder ${lang} but <html lang="${a.lang}">`);
  a.sections.forEach((s) => {
    s.frViews.forEach((f) => { if (f.kind !== 'plain') flags.push(`S${s.index}: .fr-view with its own layout (UNSUPPORTED by rule)`); });
    if (s.iframes.length) flags.push(`S${s.index}: iframe ${s.iframes[0]}`);
    if (s.forms.length) flags.push(`S${s.index}: form (${s.forms.map((f) => f.fields.join('/')).join('; ')})`);
    if (s.scripts) flags.push(`S${s.index}: ${s.scripts} script(s) inside`);
  });
  // the structure: each section's class and its kinds of content, not the words
  const signature = a.sections.map((s) => [
    (s.class.split(/\s+/)[0] || s.tag),
    s.headings.length ? 'h' : '', s.images.length || s.backgroundImages.length ? 'img' : '', s.lists.length ? 'list' : '',
    s.tables.length ? 'table' : '', s.forms.length ? 'form' : '', s.carousel ? 'carousel' : '', s.frViews.map((f) => (f.kind === 'plain' ? 'fr' : 'frx')).join(''),
  ].filter(Boolean).join('+')).join(' > ');
  const result = {
    url,
    path,
    key,
    lang,
    htmlLang: a.lang,
    langOk,
    meta: a.meta,
    sections: a.sections,
    flags,
    signature,
    template: createHash('sha1').update(signature).digest('hex').slice(0, 8),
  };
  writeFileSync(join(WORK, 'pages', `${key.replace(/[^a-z0-9._-]+/gi, '_')}.json`), JSON.stringify(result, null, 2));
  results.push(result);
}
/* eslint-enable no-await-in-loop */
await browser.close();

const groups = {};
results.filter((r) => !r.error).forEach((r) => { (groups[r.template] ||= { signature: r.signature, pages: [] }).pages.push(r.url); });
writeFileSync(join(WORK, 'analysis.json'), JSON.stringify({ captured: new Date().toISOString(), pages: results.map((r) => ({ ...r, sections: undefined, meta: undefined })), groups }, null, 2));

console.log(`${results.length} page(s) → ${join(WORK, 'analysis.json')}`);
results.forEach((r) => {
  if (r.error) { console.log(`  ✗ ${r.url}: ${r.error}`); return; }
  console.log(`  ${r.path}  [${r.lang || '?'}${r.htmlLang ? `, html lang ${r.htmlLang}` : ''}] template ${r.template}, ${r.sections.length} section(s) — "${squash(r.meta.title, 70)}"`);
  r.sections.forEach((s) => console.log(`      S${s.index} <${s.tag} class="${squash(s.class, 50)}"> ${squash(s.headings[0]?.text || s.text, 60)}${s.frViews.length ? ` [.fr-view ${s.frViews.map((f) => f.kind).join(', ')}]` : ''}`));
  r.flags.forEach((f) => console.log(`      ⚠ ${f}`));
});
console.log(`  ${Object.keys(groups).length} template group(s): ${Object.entries(groups).map(([k, g]) => `${k} (${g.pages.length})`).join(', ')}`);
