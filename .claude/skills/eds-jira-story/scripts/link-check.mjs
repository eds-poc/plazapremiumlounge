#!/usr/bin/env node
// Every link of the EDS page's sections (authored, and what the blocks render, e.g. API or
// index-fed cards): where it goes and what answers. Flags `#` placeholders, javascript:, http:,
// links into /drafts/, links to the live site, and anything that doesn't answer 200.
// External sites are only read (GET), never sent anything else.
// Usage: node link-check.mjs --url <page URL> [--out <dir>] [--sections S1,S4]
//        node link-check.mjs --block <name> [--out <dir>]   (block mode: the block's links on every
//        page using it, from find-block-pages' pages.json)
// Reads <dir>/eds.json (or pages.json); writes <dir>/links.json; prints the flagged links.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LIVE, UA, edsHost, opts, pageUrls, runDir, squash,
} from './lib.mjs';

const o = opts(process.argv.slice(2));
const block = (o.get('block') || '').trim().toLowerCase().replace(/\s+/g, '-');
const urls = block ? { eds: `${edsHost('main')}/`, path: `/block-${block}` } : pageUrls(o.get('url'));
const dir = runDir(urls.path, o.get('out'));
const eds = block ? null : JSON.parse(readFileSync(join(dir, 'eds.json'), 'utf8'));
const only = o.get('sections') ? new Set(o.get('sections').split(',').map((s) => s.trim())) : null;

const found = new Map();
const add = (section, href, name, from, base) => {
  if (href == null) return;
  if (only && !only.has(section)) return;
  // (a block may resolve a relative link to this host: the same link)
  const origin = new URL(urls.eds).origin;
  const key = href.trim().startsWith(origin) ? href.trim().slice(origin.length) || '/' : href.trim();
  const entry = found.get(key) || {
    href: key, names: new Set(), sections: new Set(), from: new Set(), base: base || urls.eds,
  };
  if (name) entry.names.add(squash(name, 50));
  if (from === 'authored') entry.count = (entry.count || 0) + 1;
  entry.sections.add(section);
  entry.from.add(from);
  found.set(key, entry);
};
if (block) {
  // every page using the block: the links inside its instances (pages are named instead of sections)
  const pages = JSON.parse(readFileSync(join(dir, 'pages.json'), 'utf8')).pages;
  pages.forEach((p) => p.instances.forEach((i) => (i.links || [])
    .forEach((l) => add(p.path, l.href, l.text, 'authored', `${edsHost('main')}${p.path}`))));
}
(eds?.authored || []).forEach((s) => {
  s.blocks.forEach((b) => b.rows.flat().forEach((c) => c.links.forEach((l) => add(`S${s.index}`, l.href, l.text || l.title || c.images[0]?.alt, 'authored'))));
  s.defaultContent.forEach((d) => d.links.forEach((l) => add(`S${s.index}`, l.href, l.text, 'authored')));
});
if (eds) {
  const widest = Object.keys(eds.widths).map(Number).sort((a, b) => b - a)[0];
  eds.widths[widest].sections.forEach((s) => s.blocks.forEach((b) => b.links.forEach((l) => add(`S${s.index}`, l.href, l.name, 'rendered'))));
}

const flagsOf = (href, abs) => {
  const f = [];
  if (!href || href === '#') f.push('placeholder "#"');
  else if (href.startsWith('#')) f.push(`in-page/modal link ${href}`);
  if (/^javascript:/i.test(href)) f.push('javascript: link');
  if (/^http:\/\//i.test(href)) f.push('http (not https)');
  if (abs && /\/drafts\//.test(new URL(abs).pathname)) f.push('points into /drafts/');
  if (abs && new URL(abs).hostname === new URL(LIVE).hostname) f.push('points to the live site');
  if (abs && /\.aem\.(page|live)$/.test(new URL(abs).hostname) && /^https?:/i.test(href)) f.push('absolute EDS host in content');
  return f;
};

async function status(abs) {
  for (const method of ['HEAD', 'GET']) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(abs, {
        method, redirect: 'manual', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000),
      });
      if (method === 'HEAD' && (res.status === 405 || res.status === 403)) continue; // eslint-disable-line no-continue
      const loc = res.headers.get('location');
      return { code: res.status, location: loc ? new URL(loc, abs).href : undefined };
    } catch (e) {
      if (method === 'GET') return { code: 0, error: squash(e.cause?.code || e.message, 60) };
    }
  }
  return { code: 0 };
}

const entries = [...found.values()];
const out = [];
for (let i = 0; i < entries.length; i += 4) {
  // eslint-disable-next-line no-await-in-loop
  const batch = await Promise.all(entries.slice(i, i + 4).map(async (e) => {
    let abs = null;
    if (/^(mailto|tel):/i.test(e.href)) return { ...e, kind: 'mail/phone' };
    if (e.href && !e.href.startsWith('#') && !/^javascript:/i.test(e.href)) {
      try { abs = new URL(e.href, e.base).href; } catch { /* not a URL */ }
    }
    const res = abs ? await status(abs) : null;
    return {
      ...e, absolute: abs, ...(res || {}), flags: flagsOf(e.href, abs),
    };
  }));
  out.push(...batch);
}
const rows = out.map((e) => ({
  ...e, names: [...(e.names || [])], sections: [...e.sections], from: [...e.from],
}));
writeFileSync(join(dir, 'links.json'), JSON.stringify(rows, null, 2));

console.log(`${rows.length} links on ${urls.path} → ${join(dir, 'links.json')}`);
rows.forEach((r) => {
  const bad = r.code && r.code !== 200 && !(r.code >= 300 && r.code < 400 && r.location);
  const liveBlock = r.code === 403 && r.absolute && new URL(r.absolute).hostname === new URL(LIVE).hostname;
  const note = [...r.flags, r.code ? `${r.code}${r.location ? ` → ${r.location}` : ''}${liveBlock ? ' (the live site refuses scripts: check it in a browser)' : ''}` : (r.error ? `no answer (${r.error})` : '')].filter(Boolean);
  if (r.flags.length || bad || (r.code >= 300 && r.code < 400) || r.error) {
    const names = r.names.length > 1 ? `${r.names.slice(0, 5).join('", "')}${r.names.length > 5 ? '…' : ''}` : r.names[0] || '';
    console.log(`  ${r.sections.join(',')} "${names}"${r.count > 1 ? ` (×${r.count})` : ''} ${r.href} — ${note.join('; ')}`);
  }
});
console.log(`  (${rows.filter((r) => r.code === 200 && !r.flags.length).length} others answer 200)`);
