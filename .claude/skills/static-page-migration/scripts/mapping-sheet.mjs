#!/usr/bin/env node
// Step 6: the ONE live-to-EDS URL mapping sheet for the whole site (every batch and language),
// kept in the workspace as content/page-url-mapping.json (Document Authoring: /page-url-mapping).
// Columns: Language | Live Page URL | EDS Page URL | Migration Status | Remarks
// Statuses: Pending, Completed, Partially Supported, Unsupported.
// One row per live URL, updated in place: a later batch never duplicates a row or makes a new sheet.
// Usage:
//   node mapping-sheet.mjs --from-urlmap [--status Pending]
//       add or update a row for each URL of url-map.json (its EDS path, language, and the URL
//       changes with their reasons in Remarks; an existing row keeps its status unless --status)
//   node mapping-sheet.mjs --set <live URL> --status <status> [--remarks "<text>"] [--eds <path>]
//       [--append]   (--append adds the remark to the row's remarks instead of replacing them)
//   node mapping-sheet.mjs --show
//   node mapping-sheet.mjs --upload [--dry-run]   ONLY when the user asks: uploads the sheet to
//       Document Authoring, only if every row DA already has is still in the workspace sheet (no
//       one else's rows lost). Never previews or publishes it (it would become a public JSON).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DA_SOURCE, SHEET, SHEET_DA, WORK, daGet, ensureDir, opts, squash,
} from './lib.mjs';

const COLUMNS = ['Language', 'Live Page URL', 'EDS Page URL', 'Migration Status', 'Remarks'];
const STATUSES = ['Pending', 'Completed', 'Partially Supported', 'Unsupported'];
const o = opts(process.argv.slice(2));

const load = () => (existsSync(SHEET) ? JSON.parse(readFileSync(SHEET, 'utf8')).data || [] : []);
const save = (data) => {
  ensureDir('content');
  const rows = data.map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r[c] ?? ''])))
    .sort((a, b) => a.Language.localeCompare(b.Language) || a['Live Page URL'].localeCompare(b['Live Page URL']));
  writeFileSync(SHEET, `${JSON.stringify({
    total: rows.length, offset: 0, limit: rows.length, data: rows,
  }, null, 2)}\n`);
  return rows;
};
const status = (s) => {
  const found = STATUSES.find((x) => x.toLowerCase() === String(s || '').toLowerCase());
  if (!found) { console.error(`Status must be one of: ${STATUSES.join(', ')}`); process.exit(1); }
  return found;
};

let data = load();
const upsert = (row) => {
  const i = data.findIndex((r) => r['Live Page URL'] === row['Live Page URL']);
  if (i >= 0) data[i] = { ...data[i], ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) };
  else data.push({ 'Migration Status': 'Pending', Remarks: '', ...row });
  return i >= 0 ? 'updated' : 'added';
};

if (o.has('from-urlmap')) {
  const map = JSON.parse(readFileSync(join(WORK, 'url-map.json'), 'utf8'));
  map.rows.forEach((r) => {
    const remarks = [r.changes.length ? `URL changed: ${r.changes.join('; ')}` : '', r.conflicts.length ? `Conflict: ${r.conflicts.join('; ')}` : ''].filter(Boolean).join(' | ');
    const exists = data.find((x) => x['Live Page URL'] === r.url);
    const what = upsert({
      Language: r.lang,
      'Live Page URL': r.url,
      'EDS Page URL': r.path,
      'Migration Status': o.get('status') ? status(o.get('status')) : (exists ? undefined : 'Pending'),
      Remarks: exists && exists.Remarks && !remarks ? undefined : remarks,
    });
    console.log(`  ${what}: ${r.url} → ${r.path}`);
  });
  data = save(data);
} else if (o.get('set')) {
  const url = o.get('set');
  const row = data.find((r) => r['Live Page URL'] === url);
  if (!row && !o.get('eds')) { console.error(`${url} isn't in the sheet: run --from-urlmap first, or give --eds <path>`); process.exit(1); }
  const remark = o.get('remarks');
  upsert({
    'Live Page URL': url,
    'EDS Page URL': o.get('eds') || undefined,
    'Migration Status': o.get('status') ? status(o.get('status')) : undefined,
    Remarks: remark === undefined ? undefined : (o.has('append') && row?.Remarks ? `${row.Remarks} | ${remark}` : remark),
  });
  data = save(data);
  console.log(`  set: ${url}`);
} else if (o.has('upload')) {
  const daText = await daGet(`${SHEET_DA}.json`);
  const daRows = daText ? (JSON.parse(daText).data || []) : [];
  const local = new Set(data.map((r) => r['Live Page URL']));
  const lost = daRows.filter((r) => !local.has(r['Live Page URL']));
  if (lost.length) {
    console.log(`NOT uploaded: Document Authoring has ${lost.length} row(s) the workspace sheet lacks (${lost.slice(0, 5).map((r) => r['Live Page URL']).join(', ')}…). Merge them first.`);
    process.exit(1);
  }
  if (o.has('dry-run')) {
    console.log(`DRY RUN: would upload ${data.length} row(s) to ${SHEET_DA} (DA has ${daRows.length}).`);
  } else {
    const form = new FormData();
    form.append('data', new Blob([readFileSync(SHEET, 'utf8')], { type: 'application/json' }), 'page-url-mapping.json');
    const res = await fetch(`${DA_SOURCE}${SHEET_DA}.json`, { method: 'POST', body: form });
    const back = JSON.parse(await daGet(`${SHEET_DA}.json`) || '{}').data || [];
    console.log(`uploaded ${res.status}; ${back.length} row(s) read back (not previewed, not published)`);
  }
}

if (o.has('show') || o.has('from-urlmap') || o.get('set')) {
  console.log(`${SHEET}: ${data.length} row(s)`);
  data.forEach((r) => console.log(`  [${r.Language || '?'}] ${r['Migration Status'].padEnd(19)} ${r['Live Page URL']} → ${r['EDS Page URL']}${r.Remarks ? `  — ${squash(r.Remarks, 140)}` : ''}`));
}
