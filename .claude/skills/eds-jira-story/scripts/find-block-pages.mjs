#!/usr/bin/env node
// Block mode, step 2: every EDS page that uses one block, from Document Authoring. Read only.
// Lists every page (all language folders, fragments such as nav, footer and modals included),
// leaves out /drafts/, /docs/ (the block library), /tools/, media, dot-folders and, unless
// --include-copies, copy/backup/test folders and pages (counted in the report). Reads each page's
// source (cached by last-modified in $TMPDIR/eds-jira-story/da-cache) and records every instance
// of the block: its options, its section, its rows and their shape (how it's authored). For the
// pages found, checks whether each is previewed (aem.page) and published (aem.live).
// Usage: node find-block-pages.mjs --block <name> [--include-copies] [--no-status] [--out <dir>]
// Writes <dir>/pages.json; prints the pages per variation.
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  COPY_PATHS, ORG, SITE, UA, blockInstances, blockTitle, daPages, daSource, edsHost, opts, runDir,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const block = (o.get('block') || '').trim().toLowerCase().replace(/\s+/g, '-');
if (!block) { console.error('Usage: --block <name>'); process.exit(1); }
const dir = runDir(`/block-${block}`, o.get('out'));
const cache = join(tmpdir(), 'eds-jira-story', 'da-cache');
mkdirSync(cache, { recursive: true });
const includeCopies = o.has('include-copies');
const title = blockTitle(block).toLowerCase();

const started = Date.now();
const { pages: all, errors } = await daPages('');
const copies = all.filter((p) => COPY_PATHS.test(p.path));
const scan = includeCopies ? all : all.filter((p) => !COPY_PATHS.test(p.path));

// read the sources, 8 at a time; a quick text test first, then the parser
const found = [];
let failed = 0;
for (let i = 0; i < scan.length; i += 8) {
  // eslint-disable-next-line no-await-in-loop
  await Promise.all(scan.slice(i, i + 8).map(async (p) => {
    const html = await daSource(p.path, p.lastModified, cache).catch(() => null);
    if (html == null) { failed += 1; return; }
    const lower = html.toLowerCase();
    if (!lower.includes(`class="${block}`) && !lower.includes(`>${title}`)) return;
    const instances = blockInstances(html, block);
    if (instances.length) found.push({ ...p, instances });
  }));
}

const lang = (path) => path.match(/^\/([a-z]{2}-[a-z]{2})(\/|$)/)?.[1] || 'root';
const kind = (path) => {
  if (/\/(nav|footer)$/.test(path) || /^\/fragments\//.test(path) || /\/modals\//.test(path) || /\/fragments\//.test(path)) return 'fragment';
  return 'page';
};
const webPath = (path) => path.replace(/\/index$/, '/') || '/';

// previewed / published
async function status(host, path) {
  try {
    const res = await fetch(`${host}${webPath(path)}`, { method: 'HEAD', redirect: 'manual', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
    return res.status;
  } catch { return 0; }
}
if (!o.has('no-status')) {
  const preview = edsHost('main');
  const live = preview.replace('.aem.page', '.aem.live');
  for (let i = 0; i < found.length; i += 8) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(found.slice(i, i + 8).map(async (p) => {
      [p.preview, p.live] = await Promise.all([status(preview, p.path), status(live, p.path)]);
    }));
  }
}

const pages = found.map((p) => ({
  path: webPath(p.path),
  source: p.path,
  lang: lang(p.path),
  kind: kind(p.path),
  lastModified: p.lastModified,
  preview: p.preview,
  live: p.live,
  instances: p.instances,
})).sort((a, b) => a.path.localeCompare(b.path));

// variations: the option combinations in use
const combos = {};
pages.forEach((p) => p.instances.forEach((i) => {
  const key = i.options.length ? i.options.join(', ') : '(no options)';
  const c = combos[key] || { options: i.options, pages: new Set(), instances: 0, shapes: {} };
  c.pages.add(p.path);
  c.instances += 1;
  c.shapes[i.shape] = (c.shapes[i.shape] || 0) + 1;
  combos[key] = c;
}));
const variations = Object.entries(combos).map(([key, c]) => ({
  key, options: c.options, pages: [...c.pages], instances: c.instances, shapes: c.shapes,
})).sort((a, b) => b.pages.length - a.pages.length);

const copyFolders = [...new Set(copies.map((p) => p.path.match(/^(.*?(?:-copy|-backup|-bak|-old|\/test\w*|\/copy-of-[^/]*)\d*)(\/|$)/i)?.[1] || p.path))];
const result = {
  block,
  org: ORG,
  site: SITE,
  captured: new Date().toISOString(),
  scanned: scan.length,
  listedInDA: all.length,
  leftOut: {
    rule: 'drafts, docs (block library), tools, media, data, dot-folders',
    copies: includeCopies ? 0 : copies.length,
    copyFolders: includeCopies ? [] : copyFolders.slice(0, 40),
  },
  unreadable: failed,
  listErrors: errors.slice(0, 10),
  pages,
  variations,
};
writeFileSync(join(dir, 'pages.json'), JSON.stringify(result, null, 2));

const secs = Math.round((Date.now() - started) / 1000);
console.log(`${blockTitle(block)}: ${pages.length} page(s), ${pages.reduce((n, p) => n + p.instances.length, 0)} instance(s) in ${scan.length} pages scanned (${secs}s) → ${join(dir, 'pages.json')}`);
if (!includeCopies && copies.length) console.log(`  left out: ${copies.length} pages in copy/backup/test folders (${copyFolders.slice(0, 6).join(', ')}${copyFolders.length > 6 ? ', …' : ''}); --include-copies to scan them`);
if (failed) console.log(`  ${failed} page(s) couldn't be read`);
if (errors.length) console.log(`  ${errors.length} folder(s) couldn't be listed: ${errors.slice(0, 3).join('; ')}`);
variations.forEach((v) => {
  console.log(`  ${v.key}: ${v.pages.length} page(s), ${v.instances} instance(s); shapes: ${Object.entries(v.shapes).map(([s, n]) => `${n}× ${s}`).join(' | ')}`);
  v.pages.slice(0, 8).forEach((path) => {
    const p = pages.find((x) => x.path === path);
    console.log(`      ${path}${p.kind === 'fragment' ? ' (fragment)' : ''}${p.preview !== undefined ? `  preview ${p.preview}, live ${p.live}` : ''}`);
  });
  if (v.pages.length > 8) console.log(`      … and ${v.pages.length - 8} more`);
});
