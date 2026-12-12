#!/usr/bin/env node
// ONLY when the user's own message explicitly asks to upload to Document Authoring (and, with
// --preview, to preview). Uploads a plan's pages from the workspace (content/…plain.html) and the
// workspace lounge index, reads each back, and previews them. Never publishes.
//  - a page new in Document Authoring: uploaded;
//  - a page already there and the same as the workspace: left as is;
//  - a page already there and different: NOT uploaded (someone may have edited it), unless it's
//    listed with --replace <path> after the user agreed;
//  - the lounge index: uploaded only if every row Document Authoring has is still in the workspace
//    sheet (no one else's rows lost).
// Usage: node da-upload.mjs --plan <plan.json> [--content content] [--preview] [--replace <path> …]
//   [--dry-run]   (reads Document Authoring and reports what it would do; writes nothing)
//   [--remove-row <propertycode> …]   (sheet rows the user agreed to take out, e.g. a page removed)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_PREVIEW, DA_SOURCE } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const replace = new Set(args.flatMap((a, i) => (a === '--replace' ? [args[i + 1]] : [])));
const removeRows = new Set(args.flatMap((a, i) => (a === '--remove-row' ? [String(args[i + 1]).toUpperCase()] : [])));
const plan = JSON.parse(readFileSync(opt('plan'), 'utf8'));
const content = opt('content', 'content');
const dry = args.includes('--dry-run');
const preview = args.includes('--preview') && !dry;
const norm = (h) => (h.match(/<main>([\s\S]*)<\/main>/)?.[1] ?? h).replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();

async function daGet(path) {
  const res = await fetch(`${DA_SOURCE}${path}`);
  return res.ok ? res.text() : null;
}
async function daPut(path, body, type) {
  const form = new FormData();
  form.append('data', new Blob([body], { type }), path.split('/').pop());
  const res = await fetch(`${DA_SOURCE}${path}`, { method: 'POST', body: form });
  return res.status;
}
async function previewOf(path) {
  const res = await fetch(`${ADMIN_PREVIEW}${path}`, { method: 'POST' });
  return res.status;
}

const pages = [plan.city.eds, plan.airport.eds, ...plan.lounges.filter((l) => l.status === 'ok').map((l) => l.eds)];
const report = [];
/* eslint-disable no-await-in-loop */
for (const path of pages) {
  const file = join(content, `${path}.plain.html`);
  if (!existsSync(file)) { report.push(`${path}: not in the workspace (not built), skipped`); continue; }
  const local = readFileSync(file, 'utf8');
  const da = await daGet(`${path}.html`);
  let action;
  if (da && norm(da) === norm(local)) action = 'same in DA';
  else if (da && !replace.has(path)) { report.push(`${path}: DIFFERENT in DA, not uploaded (check it; --replace ${path} once agreed)`); continue; } else if (dry) {
    action = da ? 'would replace (listed with --replace)' : 'would upload (new)';
  } else {
    const status = await daPut(`${path}.html`, `<body><header></header><main>${local}</main><footer></footer></body>`, 'text/html');
    const back = await daGet(`${path}.html`);
    action = `uploaded ${status}, read back ${back && norm(back) === norm(local) ? 'identical' : 'DIFFERENT'}`;
  }
  if (preview) action += `, preview ${await previewOf(path)}`;
  report.push(`${path}: ${action}`);
}
// the lounge index
const sheetFile = join(content, 'lounge-index.json');
const local = JSON.parse(readFileSync(sheetFile, 'utf8'));
const daSheet = await daGet('/lounge-index.json');
const daRows = daSheet ? (JSON.parse(daSheet).data || []) : [];
// (rows by propertycode and pagename; a sheet from before has the page in `url`)
const key = (r) => `${r.propertycode}|${r.pagename || r.pageName || r.url || ''}`;
const localKeys = new Set(local.data.map(key));
const lost = daRows.filter((r) => !localKeys.has(key(r)) && !removeRows.has(r.propertycode));
const removed = daRows.filter((r) => !localKeys.has(key(r)) && removeRows.has(r.propertycode));
if (lost.length) {
  report.push(`/lounge-index.json: NOT uploaded: DA has ${lost.length} row(s) the workspace sheet lacks (${lost.map(key).join(', ')}); merge them first`);
} else if (daRows.length === local.data.length && !removed.length) {
  report.push(`/lounge-index.json: same rows in DA${preview ? `, preview ${await previewOf('/lounge-index.json')}` : ''}`);
} else if (dry) {
  report.push(`/lounge-index.json: would upload (${local.data.length} rows; DA has ${daRows.length}${removed.length ? `; takes out ${removed.map(key).join(', ')}` : ''})`);
} else {
  const status = await daPut('/lounge-index.json', JSON.stringify(local), 'application/json');
  const back = JSON.parse(await daGet('/lounge-index.json') || '{}').data || [];
  report.push(`/lounge-index.json: uploaded ${status}, ${back.length} rows read back${removed.length ? ` (took out ${removed.map((r) => r.propertycode).join(', ')})` : ''}${preview ? `, preview ${await previewOf('/lounge-index.json')}` : ''}`);
}
/* eslint-enable no-await-in-loop */
console.log(`${dry ? 'DRY RUN (nothing written)\n' : ''}${report.join('\n')}`);
