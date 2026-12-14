#!/usr/bin/env node
// The EDS page as authored and as rendered, for a JIRA story. Read only.
//  1. Authored: the page's .plain.html (what Document Authoring holds), per section: section
//     metadata, default content, and each block's name, options and rows/cells (text, links,
//     images, nested tables such as Buttons).
//  2. Rendered: the page at each width (375, 768, 1024, 1440 by default), one page at a time,
//     third-party tags blocked: per section and block, headings (size/weight/align), links (name,
//     href, target, rel), images (alt, loaded, natural and shown size), buttons and ARIA, slider
//     state, the repeated items (count, per row, size, background, radius, padding), page metadata,
//     console errors and failed requests.
// Usage: node capture-eds.mjs --url <EDS or live URL> [--branch main] [--out <dir>]
//   [--widths 375,768,1024,1440]
// Writes <dir>/eds.json and prints a section/block summary.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  THIRD, UA, WIDTHS, chromium, opts, pageUrls, runDir, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const urls = pageUrls(o.get('url'), { branch: o.get('branch', 'main') });
const dir = runDir(urls.path, o.get('out'));
const widths = o.get('widths') ? o.get('widths').split(',').map(Number) : WIDTHS;

/* global document, window, getComputedStyle, DOMParser */
// (runs in the page) the authored structure of a .plain.html
function authored(html) {
  const doc = new DOMParser().parseFromString(`<main>${html}</main>`, 'text/html');
  const sq = (t, n = 300) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const cell = (c) => ({
    text: sq(c.textContent, 400),
    html: c.innerHTML.length < 600 ? sq(c.innerHTML.replace(/<picture>[\s\S]*?<\/picture>/g, '[image]'), 600) : undefined,
    headings: [...c.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => `${h.tagName}: ${sq(h.textContent, 120)}`),
    links: [...c.querySelectorAll('a')].map((a) => ({ text: sq(a.textContent, 80) || a.title, href: a.getAttribute('href'), title: a.title || undefined })),
    images: [...c.querySelectorAll('img')].map((i) => ({ alt: i.alt, src: (i.getAttribute('src') || '').split('?')[0].split('/').pop() })),
    formatting: [...new Set([...c.querySelectorAll('strong,em,u,sub,sup,code,ul,ol')].map((n) => n.tagName.toLowerCase()))],
    tables: [...c.querySelectorAll('table')].map((t) => [...t.rows].map((r) => [...r.cells].map((x) => sq(x.textContent, 120)))),
  });
  const sections = [...doc.querySelector('main').children].map((sec, index) => {
    const attrs = Object.fromEntries([...sec.attributes].filter((a) => a.name.startsWith('data-')).map((a) => [a.name.slice(5), a.value]));
    const meta = {};
    const blocks = [];
    const defaults = [];
    [...sec.children].forEach((child) => {
      const names = (child.className || '').split(/\s+/).filter(Boolean);
      if (names[0] === 'section-metadata') {
        [...child.children].forEach((r) => { meta[sq(r.children[0]?.textContent).toLowerCase()] = sq(r.children[1]?.textContent); });
      } else if (names.length) {
        blocks.push({
          name: names[0],
          options: names.slice(1),
          rows: [...child.children].map((r) => [...r.children].map(cell)),
        });
      } else {
        defaults.push({
          tag: child.tagName.toLowerCase(),
          text: sq(child.textContent, 200),
          links: [...child.querySelectorAll('a')].map((a) => ({ text: sq(a.textContent, 80), href: a.getAttribute('href') })),
          images: [...child.querySelectorAll('img')].map((i) => ({ alt: i.alt })),
        });
      }
    });
    return {
      index, attrs, metadata: meta, defaultContent: defaults, blocks,
    };
  });
  return sections;
}

// (runs in the page) what each section and block renders
function rendered() {
  const cs = (n, p) => getComputedStyle(n, p);
  const sq = (t, n = 200) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const box = (n) => { const r = n.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top + window.scrollY), Math.round(r.width), Math.round(r.height)]; };
  const hidden = (n) => !!n.closest('[aria-hidden="true"], .is-clone, [inert]');
  // an approximate accessible name: aria-label, else the text with each image's alt text in place
  const name = (a) => {
    if (a.getAttribute('aria-label')) return sq(a.getAttribute('aria-label'), 80);
    const copy = a.cloneNode(true);
    copy.querySelectorAll('img').forEach((i) => i.replaceWith(` ${i.alt} `));
    return sq(copy.textContent, 80) || sq(a.title, 80);
  };
  // the repeated items of a block: the largest group of same-class siblings
  const items = (block) => {
    let best = null;
    block.querySelectorAll('*').forEach((n) => {
      // (childNodes: a form's `children` can be one of its fields, e.g. a guests input)
      const kids = [...n.childNodes].filter((k) => k.nodeType === 1).filter((k) => k.className && typeof k.className === 'string' && !k.classList.contains('is-clone'));
      const groups = {};
      kids.forEach((k) => { const key = `${k.tagName}.${k.classList[0]}`; (groups[key] ||= []).push(k); });
      Object.values(groups).forEach((g) => { if (g.length >= 2 && (!best || g.length > best.length)) best = g; });
    });
    if (!best) return null;
    const tops = [...new Set(best.filter((n) => n.offsetParent).map((n) => box(n)[1]))];
    const first = best[0];
    const card = first.firstElementChild && first.children.length === 1 ? first.firstElementChild : first;
    const s = cs(card);
    return {
      selector: `${first.tagName.toLowerCase()}.${first.classList[0]}`,
      count: best.length,
      rows: tops.length,
      perRow: best.filter((n) => box(n)[1] === tops[0]).length,
      size: box(card).slice(2),
      background: s.backgroundColor,
      radius: s.borderRadius,
      padding: s.padding,
      border: s.borderTopWidth !== '0px' ? `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}` : undefined,
      shadow: s.boxShadow !== 'none' ? s.boxShadow : undefined,
      transition: s.transitionDuration !== '0s' ? `${s.transitionProperty} ${s.transitionDuration}` : undefined,
    };
  };
  const meta = Object.fromEntries([...document.head.querySelectorAll('meta[name], meta[property]')]
    .map((m) => [m.getAttribute('name') || m.getAttribute('property'), sq(m.content, 200)]));
  meta.title = document.title;
  meta.canonical = document.querySelector('link[rel="canonical"]')?.href;
  const sections = [...document.querySelectorAll('main > .section')].map((sec, index) => {
    const s = cs(sec);
    return {
      index,
      classes: sec.className,
      data: { ...sec.dataset },
      background: s.backgroundColor,
      backgroundImage: s.backgroundImage !== 'none' ? 'yes' : undefined,
      padding: `${s.paddingTop} / ${s.paddingBottom}`,
      box: box(sec),
      defaultContent: [...sec.querySelectorAll(':scope > .default-content-wrapper > *')].map((n) => ({
        tag: n.tagName.toLowerCase(),
        text: sq(n.textContent, 120),
        size: cs(n).fontSize,
        images: [...n.querySelectorAll('img')].map((i) => ({ alt: i.alt, loaded: i.naturalWidth > 0, shown: box(i).slice(2) })),
      })),
      blocks: [...sec.querySelectorAll('.block')].filter((b) => b.closest('.section') === sec).map((b) => {
        const bs = cs(b);
        return {
          name: b.dataset.blockName,
          classes: b.className,
          status: b.dataset.blockStatus,
          box: box(b),
          maxWidth: bs.maxWidth !== 'none' ? bs.maxWidth : undefined,
          role: b.getAttribute('role') || undefined,
          label: b.getAttribute('aria-label') || undefined,
          slider: [...b.querySelectorAll('[class]')].some((n) => /(^|\s)is-slider/.test(n.className)) || b.classList.contains('is-slider'),
          clones: b.querySelectorAll('.is-clone').length,
          headings: [...b.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((h) => !hidden(h)).map((h) => {
            const hs = cs(h);
            return `${h.tagName}: ${sq(h.textContent, 80)} (${hs.fontSize}/${hs.fontWeight}/${hs.textAlign}/${hs.color})`;
          }).slice(0, 20),
          text: sq(b.innerText, 600),
          links: [...b.querySelectorAll('a')].filter((a) => !hidden(a)).map((a) => ({
            name: name(a), href: a.getAttribute('href'), target: a.target || undefined, rel: a.rel || undefined, title: a.title || undefined, visible: !!a.offsetParent,
          })).slice(0, 40),
          buttons: [...b.querySelectorAll('button')].filter((x) => !hidden(x)).map((x) => ({
            name: name(x), current: x.getAttribute('aria-current') || undefined, expanded: x.getAttribute('aria-expanded') || undefined, visible: !!x.offsetParent,
          })).slice(0, 30),
          images: [...b.querySelectorAll('img')].filter((i) => !hidden(i)).map((i) => ({
            alt: i.alt, loaded: i.naturalWidth > 0, natural: [i.naturalWidth, i.naturalHeight], shown: box(i).slice(2), fit: cs(i).objectFit,
          })).slice(0, 30),
          items: items(b),
          analytics: [...new Set([...b.querySelectorAll('*')].flatMap((n) => Object.keys(n.dataset).filter((k) => /adobe|track|analytics/i.test(k))))],
        };
      }),
    };
  });
  return { meta, sections };
}

const launch = await chromium();
const browser = await launch.launch({ args: ['--disable-dev-shm-usage'] });
const result = {
  urls, captured: new Date().toISOString(), authored: null, widths: {},
};
/* eslint-disable no-await-in-loop */
for (const width of widths) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, userAgent: UA });
  page.setDefaultTimeout(30000);
  const errors = [];
  const failed = [];
  page.on('pageerror', (e) => errors.push(squash(e.message, 200)));
  // (not the requests this script blocks: those log net::ERR_FAILED)
  page.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED/.test(m.text())) errors.push(squash(m.text(), 200)); });
  page.on('response', (r) => { if (r.status() >= 400 && !THIRD.test(r.url())) failed.push(`${r.status()} ${r.url().slice(0, 160)}`); });
  await page.route(THIRD, (r) => r.abort());
  const res = await page.goto(urls.eds, { waitUntil: 'load', timeout: 60000 });
  if (!result.authored) {
    const plain = await page.evaluate(async (u) => { const r = await fetch(u); return r.ok ? r.text() : null; }, urls.plain);
    result.authored = plain ? await page.evaluate(authored, plain) : null;
    result.status = res?.status();
  }
  // scroll through so lazy blocks and images load
  // (to the real bottom: the page grows as lazy sections load)
  for (let i = 0; i < 80; i += 1) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    const end = await page.evaluate(() => window.scrollY + window.innerHeight >= document.body.scrollHeight - 2);
    if (end) { await page.waitForTimeout(800); if (await page.evaluate(() => window.scrollY + window.innerHeight >= document.body.scrollHeight - 2)) break; }
  }
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  result.widths[width] = { ...(await page.evaluate(rendered)), errors, failed };
  await page.close();
}
/* eslint-enable no-await-in-loop */
await browser.close();
writeFileSync(join(dir, 'eds.json'), JSON.stringify(result, null, 2));

console.log(`EDS ${urls.eds} (HTTP ${result.status}) → ${join(dir, 'eds.json')}`);
if (!result.authored) console.log('  (no .plain.html: the authored rows could not be read)');
(result.authored || []).forEach((s) => {
  const head = s.blocks.flatMap((b) => b.rows.flat().flatMap((c) => c.headings))[0]
    || s.defaultContent.find((d) => /^h[1-6]$/.test(d.tag))?.text || s.defaultContent[0]?.text || '';
  const blocks = s.blocks.map((b) => `${b.name}${b.options.length ? ` (${b.options.join(', ')})` : ''}`).join(' + ') || 'default content';
  const meta = { ...s.attrs, ...s.metadata };
  console.log(`  S${s.index}: ${blocks}${Object.keys(meta).length ? ` [${Object.entries(meta).map(([k, v]) => `${k}=${v}`).join(', ')}]` : ''} — ${squash(head, 70)}`);
});
widths.forEach((w) => {
  const r = result.widths[w];
  if (r.errors.length || r.failed.length) console.log(`  ${w}px: ${r.errors.length} console errors, ${r.failed.length} failed requests`);
});
