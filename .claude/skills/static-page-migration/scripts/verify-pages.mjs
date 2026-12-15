#!/usr/bin/env node
// Step 7: each migrated page in the local preview (http://localhost:3000/content/<path>), against
// its live snapshot, the approved mapping and the URL row. Read only. One page open at a time.
// Per page, at 375, 768, 1024 and 1440px:
//  - every block decorates (loaded), no page errors, no failed requests (images, scripts);
//  - the blocks in each section, in order, as the approved mapping says
//    (migration-work/static-migration/<template>/mapping.json, when there is one);
//  - text: each live section's sentences found on the EDS page (nothing missing), and EDS
//    paragraphs not on live (nothing invented or duplicated);
//  - images load; alt texts as live's;
//  - links answer (same-site through the local preview, others with a GET); links still to the
//    live site whose page is in the mapping sheet (it should link to its EDS path);
//  - metadata (title, description, share image) as live's; the page's language as its folder;
//  - the URL: the page's path is the sheet row's EDS Page URL.
// Usage: node verify-pages.mjs --urls <file> | --url <URL> … [--widths 375,1440] [--host <local>]
// Writes migration-work/static-migration/verify.json; prints ok / FAIL / WARN lines.
import {
  existsSync, readFileSync, readdirSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  LIVE, LOCAL, SHEET, THIRD, UA, WORK, authoredBlocks, blockClass, childDivs, chromium, edsPathOf, ensureDir, opts,
  readUrls, snapshotKey, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const urls = readUrls(o);
const host = o.get('host', LOCAL);
const widths = (o.get('widths') || '375,768,1024,1440').split(',').map(Number);
const sheet = existsSync(SHEET) ? JSON.parse(readFileSync(SHEET, 'utf8')).data || [] : [];
const results = [];
let failed = 0;
const line = (level, text) => { if (level === 'FAIL') failed += 1; console.log(`  ${level.padEnd(4)} ${text}`); };

// sentences of a text, normalised (spaces, quotes, dashes), for "is it on the other page"
const norm = (t) => String(t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();
const sentences = (t) => norm(t).split(/(?<=[.!?。！？])\s+|\s{2,}|\n/).map((s) => s.trim()).filter((s) => s.length >= 12);

async function status(url) {
  try {
    const res = await fetch(url, {
      method: 'GET', redirect: 'manual', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000),
    });
    return res.status;
  } catch { return 0; }
}

const launch = await chromium();
const browser = await launch.launch({ args: ['--disable-dev-shm-usage'] });
/* eslint-disable no-await-in-loop */
for (const url of urls) {
  const { path } = edsPathOf(url);
  const key = await snapshotKey(url);
  const analysisFile = join(WORK, 'pages', `${key.replace(/[^a-z0-9._-]+/gi, '_')}.json`);
  const live = existsSync(analysisFile) ? JSON.parse(readFileSync(analysisFile, 'utf8')) : null;
  // the approved mapping that lists this page (template ids change as the analysis improves)
  const mapping = readdirSync(WORK, { withFileTypes: true }).filter((d) => d.isDirectory())
    .map((d) => join(WORK, d.name, 'mapping.json')).filter((f) => existsSync(f))
    .map((f) => JSON.parse(readFileSync(f, 'utf8')))
    .find((m) => (m.pages || []).includes(url)) || null;
  const row = sheet.find((r) => r['Live Page URL'] === url);
  const localUrl = `${host}/content${path.endsWith('/') ? `${path}index` : path}`;
  console.log(`\n${url}\n  → ${localUrl}`);
  const result = {
    url, path, local: localUrl, checks: [],
  };
  const check = (level, name, info) => { result.checks.push({ level, name, info }); line(level, `${name}${info ? ` — ${squash(info, 300)}` : ''}`); };
  if (!live) check('WARN', 'no live analysis (run analyze-pages.mjs): text, images and metadata not compared');
  if (!row) check('FAIL', 'not in the mapping sheet');
  else if (row['EDS Page URL'] !== path) check('FAIL', 'the sheet\'s EDS Page URL differs from the page path', `${row['EDS Page URL']} vs ${path}`);
  else check('ok', `the sheet row: ${row['Migration Status']}`);
  if (!existsSync(join('content', `${path.endsWith('/') ? `${path}index` : path}.plain.html`))) {
    check('FAIL', 'no page in the workspace (content/): not imported');
    results.push(result);
    continue;
  }

  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, userAgent: UA });
    page.setDefaultTimeout(30000);
    const errors = [];
    const bad = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // (the local preview treats Section Metadata tables as blocks, which EDS doesn't: not a failure)
    page.on('response', (r) => { if (r.status() >= 400 && !THIRD.test(r.url()) && !/\/blocks\/section-metadata\//.test(r.url())) bad.push(`${r.status()} ${r.url().slice(0, 140)}`); });
    await page.route(THIRD, (r) => r.abort());
    await page.goto(localUrl, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 60; i += 1) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(120);
      if (await page.evaluate(() => window.scrollY + window.innerHeight >= document.body.scrollHeight - 2)) break;
    }
    await page.waitForTimeout(1500);
    const eds = await page.evaluate(() => {
      const main = document.querySelector('main');
      return {
        lang: document.documentElement.lang,
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content || '',
        image: document.querySelector('meta[property="og:image"]')?.content || '',
        sections: [...main.querySelectorAll(':scope > .section')].map((s) => [...s.querySelectorAll('.block')]
          .filter((b) => b.closest('.section') === s && b.dataset.blockName !== 'section-metadata')
          .map((b) => ({ name: b.dataset.blockName, classes: b.className, status: b.dataset.blockStatus }))),
        // (textContent: closed accordion panels and hidden slides count; Section Metadata, which the
        // local preview shows as a block, doesn't)
        text: [...main.querySelectorAll(':scope > .section')].map((s) => {
          const copy = s.cloneNode(true);
          copy.querySelectorAll('.section-metadata, .metadata, .is-clone').forEach((n) => n.remove());
          copy.querySelectorAll('br').forEach((b) => b.replaceWith(' '));
          return copy.textContent;
        }).join(' '),
        // (each text element once: a list item holding a paragraph counts as that paragraph)
        paragraphs: [...main.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6')]
          .filter((p) => !p.closest('.section-metadata, .metadata, .is-clone') && !p.querySelector('p, h1, h2, h3, h4, h5, h6'))
          .map((p) => { const c = p.cloneNode(true); c.querySelectorAll('br').forEach((b) => b.replaceWith(' ')); c.querySelectorAll('ul, ol').forEach((l) => l.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); })
          .filter((t) => t.length >= 12),
        images: [...main.querySelectorAll('img')].map((i) => ({ alt: i.alt, loaded: i.complete && i.naturalWidth > 0, src: i.currentSrc })),
        links: [...main.querySelectorAll('a[href]')].map((a) => ({ href: a.href, raw: a.getAttribute('href'), text: a.innerText.trim().slice(0, 60) })),
        metadataShown: !!main.querySelector('.metadata'),
      };
    });
    const tag = `${width}px`;
    const notLoaded = eds.sections.flat().filter((b) => b.status !== 'loaded');
    if (notLoaded.length) check('FAIL', `${tag}: blocks not decorated`, notLoaded.map((b) => b.name).join(', '));
    if (errors.length) check('FAIL', `${tag}: page errors`, errors.join(' | '));
    if (bad.length) check('FAIL', `${tag}: failed requests`, bad.slice(0, 5).join(' | '));
    const missingImages = eds.images.filter((i) => !i.loaded);
    if (missingImages.length) check('FAIL', `${tag}: images not loaded`, missingImages.map((i) => i.src).slice(0, 4).join(', '));
    if (eds.metadataShown) check('FAIL', `${tag}: the metadata block shows on the page`);
    if (width === widths[widths.length - 1]) {
      // structure, as approved: the page's blocks as authored (its .plain.html), per section
      const plain = readFileSync(join('content', `${path.endsWith('/') ? `${path}index` : path}.plain.html`), 'utf8');
      const blocks = authoredBlocks(plain);
      if (mapping?.sections) {
        // (the mapping's sections in page order; unsupported ones aren't on the page)
        // (live sections that share an EDS section, `edsSection`, are one section on EDS)
        const groups = [];
        mapping.sections.filter((s) => s.status !== 'Unsupported').forEach((s, i) => {
          const at = s.edsSection ?? i;
          const g = groups.find((x) => x.at === at) || groups[groups.push({ at, blocks: [] }) - 1];
          g.blocks.push(...(s.blocks || []).map(blockClass));
        });
        const expected = groups.sort((a, b) => a.at - b.at).map((g) => g.blocks);
        const same = JSON.stringify(expected) === JSON.stringify(blocks);
        check(same ? 'ok' : 'FAIL', 'blocks per section as the approved mapping', same ? '' : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(blocks)}`);
      } else check('WARN', 'no approved mapping.json to compare the blocks with', JSON.stringify(blocks));
      const last = childDivs(plain).at(-1)?.inner || '';
      if (/class="metadata"/.test(plain) && !/class="metadata"[\s\S]*$/.test(last)) check('FAIL', 'the Metadata table isn\'t in the last section');
      else if (/class="metadata"/.test(plain) && childDivs(last).at(-1)?.open.includes('class="metadata"') === false) check('WARN', 'the Metadata table isn\'t the last element of the last section');
      // text
      if (live) {
        const onPage = norm(eds.text);
        live.sections.forEach((s) => {
          if (mapping?.sections?.find((m) => m.live === s.index)?.status === 'Unsupported') return;
          // the section's text elements (older analyses: its sentences)
          const want = s.chunks ? [...new Set(s.chunks.map(norm).filter((x) => x.length >= 4))] : sentences(s.text);
          const missing = want.filter((x) => !onPage.includes(x.slice(0, 60)));
          const share = want.length ? Math.round(100 * (1 - missing.length / want.length)) : 100;
          check(missing.length ? (share >= 90 ? 'WARN' : 'FAIL') : 'ok', `live S${s.index} text on the page: ${share}%`, missing.slice(0, 3).join(' / '));
        });
        const liveText = norm(live.sections.map((s) => (s.chunks ? s.chunks.join(' ') : s.text)).join(' '));
        const extra = eds.paragraphs.filter((p) => !liveText.includes(norm(p).slice(0, 50)));
        if (extra.length) check('WARN', 'text on EDS not found on live (invented, changed or from a block)', extra.slice(0, 4).join(' / '));
        const counts = {};
        eds.paragraphs.forEach((p) => { counts[norm(p)] = (counts[norm(p)] || 0) + 1; });
        // (more often than on live: live repeats some, e.g. the same award in several years)
        const liveCounts = {};
        live.sections.flatMap((s) => s.chunks || []).forEach((t) => { liveCounts[norm(t)] = (liveCounts[norm(t)] || 0) + 1; });
        const dupes = Object.entries(counts).filter(([t, n]) => n > 1 && n > (liveCounts[t] || 0)).map(([t, n]) => `${t} (${n}× vs ${liveCounts[t] || 0}× on live)`);
        if (dupes.length) check('WARN', 'paragraphs shown more often than on live', dupes.slice(0, 3).join(' / '));
        // images' alt texts
        const liveAlts = new Set(live.sections.flatMap((s) => s.images.map((i) => norm(i.alt))).filter(Boolean));
        const odd = eds.images.filter((i) => i.alt && liveAlts.size && !liveAlts.has(norm(i.alt)));
        if (odd.length) check('WARN', 'alt texts not on live', odd.map((i) => i.alt).slice(0, 4).join(' / '));
        // metadata
        const liveTitle = norm(live.meta.title).replace(/\s*\|\s*plaza premium lounge\s*$/, '');
        check(norm(eds.title).includes(liveTitle) ? 'ok' : 'FAIL', 'title as live', `${eds.title} vs ${live.meta.title}`);
        const liveDesc = norm(live.meta.description || live.meta['og:description']);
        if (liveDesc) check(norm(eds.description) === liveDesc ? 'ok' : 'WARN', 'description as live', `${eds.description} vs ${liveDesc}`);
        if (live.meta['og:image']) check(eds.image ? 'ok' : 'WARN', 'share image set', eds.image);
        const folder = path.split('/')[1];
        if (eds.lang && !eds.lang.toLowerCase().startsWith(folder.slice(0, 2))) check('WARN', `html lang "${eds.lang}" for the ${folder} folder`);
      }
      // links
      const seen = new Set();
      for (const l of eds.links) {
        if (seen.has(l.href) || /^(mailto|tel|javascript):/i.test(l.raw) || l.raw.startsWith('#')) continue;
        seen.add(l.href);
        const u = new URL(l.href);
        if (u.hostname === new URL(LIVE).hostname) {
          const mapped = sheet.find((r) => r['Live Page URL'].replace(/\/$/, '') === l.href.replace(/\/$/, ''));
          if (mapped) check('WARN', `link to live "${l.text}" has an EDS page`, `${l.href} → ${mapped['EDS Page URL']}`);
          continue;
        }
        const target = u.origin === new URL(host).origin ? l.href : l.href;
        const code = await status(target);
        if (code >= 400 || code === 0) check('FAIL', `link "${l.text}" answers ${code}`, l.href);
      }
    }
    await page.close();
  }
  results.push(result);
}
/* eslint-enable no-await-in-loop */
await browser.close();
ensureDir(WORK);
writeFileSync(join(WORK, 'verify.json'), JSON.stringify({ captured: new Date().toISOString(), results }, null, 2));
console.log(`\n${failed ? `${failed} FAIL(s)` : 'no FAILs'} → ${join(WORK, 'verify.json')}`);
process.exit(failed ? 1 : 0);
