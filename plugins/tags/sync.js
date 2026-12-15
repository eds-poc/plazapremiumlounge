/**
 * "Sync tags" app (project addition): rebuilds taxonomy.json from the pages
 * in a folder (default /en-uk/finds) and saves it, optionally publishing it.
 * Runs as a DA app: /app/{org}/{site}/plugins/tags/sync
 * Query params: `root` (folder to read), `taxonomy` (sheet location, as in
 * the Tags plugin), `org`/`site` (default: the DA context).
 */
// eslint-disable-next-line import/no-unresolved
import DA_SDK from 'https://da.live/nx/utils/sdk.js';
// eslint-disable-next-line import/no-unresolved
import 'https://da.live/nx2/public/sl/components.js';
import {
  DA_ORIGIN, resolveTaxonomyLocation, fetchTaxonomySheet, INVALID_TAXONOMY_LOCATION,
} from './taxonomy.js';
import { planSync, pagesNeedingTitles } from './sync-core.js';

const AEM_ADMIN = 'https://admin.hlx.page';
const DEFAULT_ROOT = '/en-uk/finds';
const CONCURRENCY = 4;

const params = new URLSearchParams(window.location.search);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'className') node.className = value;
    else node.setAttribute(key, value);
  });
  children.flat().forEach((child) => {
    if (child !== null && child !== undefined) node.append(child);
  });
  return node;
}

/** Every page (no extension) under `root`, following DA list pagination. */
async function listPages(daFetch, org, repo, root) {
  const prefix = `/${org}/${repo}`;
  const pages = [];
  const folders = [root.replace(/\/+$/, '')];
  while (folders.length) {
    const folder = folders.shift();
    let token;
    do {
      const headers = token ? { 'da-continuation-token': token } : {};
      // eslint-disable-next-line no-await-in-loop
      const resp = await daFetch(`${DA_ORIGIN}/list${prefix}${folder}`, { headers });
      if (!resp.ok) throw new Error(`Could not list ${folder} (${resp.status})`);
      token = resp.headers.get('da-continuation-token');
      // eslint-disable-next-line no-await-in-loop
      const items = await resp.json();
      (Array.isArray(items) ? items : []).forEach((item) => {
        const path = item.path.startsWith(prefix) ? item.path.slice(prefix.length) : item.path;
        if (!item.ext) folders.push(path);
        else if (item.ext === 'html') pages.push(path.replace(/\.html$/, ''));
      });
    } while (token);
  }
  return pages.sort();
}

/** The page's Metadata block Title, or '' if it has none. */
function titleFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const rows = doc.querySelectorAll('.metadata > div');
  const row = [...rows].find((r) => r.children[0]?.textContent.trim().toLowerCase() === 'title');
  return row?.children[1]?.textContent.trim() || '';
}

async function fetchTitles(daFetch, org, repo, pages, onProgress) {
  const titles = {};
  const queue = [...pages];
  let done = 0;
  const worker = async () => {
    while (queue.length) {
      const page = queue.shift();
      try {
        // eslint-disable-next-line no-await-in-loop
        const resp = await daFetch(`${DA_ORIGIN}/source/${org}/${repo}${page}.html`);
        // eslint-disable-next-line no-await-in-loop
        if (resp.ok) titles[page] = titleFromHtml(await resp.text());
      } catch { /* the tag falls back to a name made from the folder */ }
      done += 1;
      onProgress(done, pages.length);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return titles;
}

async function saveSheet(daFetch, sourceUrl, sheet) {
  const body = new FormData();
  body.append('data', new Blob([JSON.stringify(sheet)], { type: 'application/json' }));
  const resp = await daFetch(sourceUrl, { method: 'PUT', body, redirect: 'error' });
  if (!resp.ok) throw new Error(`Saving the tag list failed (${resp.status})`);
}

async function publishStep(daFetch, step, { org, repo, path }) {
  const resp = await daFetch(`${AEM_ADMIN}/${step}/${org}/${repo}/main${path}`, { method: 'POST' });
  if (!resp.ok) {
    const action = step === 'live' ? 'publishing' : 'previewing';
    throw new Error(`The tag list was saved, but ${action} it failed (${resp.status})`);
  }
}

async function publishSheet(daFetch, taxonomy) {
  await publishStep(daFetch, 'preview', taxonomy);
  await publishStep(daFetch, 'live', taxonomy);
}

function list(title, items, render) {
  if (!items.length) return null;
  return el(
    'section',
    { className: 'sync-group' },
    el('h3', {}, `${title} (${items.length})`),
    el('ul', {}, items.map((item) => el('li', {}, render(item)))),
  );
}

function renderPlan(container, plan, pageCount) {
  container.replaceChildren();
  container.append(el('p', { className: 'sync-summary' }, plan.changed
    ? `Checked ${pageCount} pages. Review the changes below, then save.`
    : `Checked ${pageCount} pages. The tag list is already up to date.`));
  const groups = [
    list('New tags', plan.added, (a) => [el('code', {}, a.path), ` ${a.description}`]),
    list('Updated descriptions', plan.updated, (u) => [el('code', {}, u.path), ` ${u.before} → ${u.after}`]),
    list('Tags with no matching page (kept, not removed)', plan.missing, (m) => [el('code', {}, m.path), ` ${m.description || ''}`]),
  ].filter(Boolean);
  container.append(...groups);
}

async function init() {
  const app = el('div', { className: 'sync-app' });
  document.body.append(app);
  const status = el('p', { className: 'sync-status', role: 'status' });
  const show = (text, kind = '') => { status.textContent = text; status.className = `sync-status ${kind}`; };

  let context;
  let daFetch;
  try {
    const sdk = await DA_SDK;
    context = sdk.context || {};
    daFetch = sdk.actions.daFetch;
  } catch {
    app.append(el('p', { className: 'sync-status error' }, 'Open this app from Document Authoring.'));
    return;
  }

  const org = params.get('org') || context.org;
  const repo = params.get('site') || context.repo;
  const root = params.get('root') || DEFAULT_ROOT;
  const taxonomy = resolveTaxonomyLocation(org, repo, params.get('taxonomy'));
  if (!org || !repo || !taxonomy) {
    app.append(el('p', { className: 'sync-status error' }, taxonomy ? 'No site selected.' : INVALID_TAXONOMY_LOCATION));
    return;
  }

  const updateBox = el('input', { type: 'checkbox', id: 'update-descriptions' });
  const publishBox = el('input', { type: 'checkbox', id: 'publish' });
  publishBox.checked = true;
  const checkBtn = el('sl-button', {}, 'Check for changes');
  const saveBtn = el('sl-button', { className: 'primary outline' }, 'Save changes');
  saveBtn.disabled = true;
  const results = el('div', { className: 'sync-results' });

  app.append(
    el('h2', {}, 'Sync tags'),
    el(
      'p',
      { className: 'sync-intro' },
      'Adds a tag to the tag list for every page in ',
      el('code', {}, root),
      ', named after its folder (e.g. ',
      el('code', {}, 'china-regions:hong-kong/hong-kong'),
      '), using the page title as its description. Existing tags are never removed or renamed.',
    ),
    el('p', { className: 'sync-target' }, 'Tag list: ', el('code', {}, `/${taxonomy.org}/${taxonomy.repo}${taxonomy.path}`)),
    el(
      'div',
      { className: 'sync-options' },
      el('label', { for: 'update-descriptions' }, updateBox, ' Also update existing descriptions from page titles'),
      el('label', { for: 'publish' }, publishBox, ' Publish the tag list after saving'),
    ),
    el('div', { className: 'sync-actions' }, checkBtn, saveBtn),
    status,
    results,
  );

  let plan = null;
  let baseRows = null;

  const check = async () => {
    plan = null;
    saveBtn.disabled = true;
    checkBtn.disabled = true;
    results.replaceChildren();
    try {
      show('Reading the tag list…');
      const { ok, status: code, sheet } = await fetchTaxonomySheet(daFetch, taxonomy.sourceUrl);
      if (!ok && code !== 404) throw new Error(`Could not read the tag list (${code || 'network error'})`);
      baseRows = sheet?.data || [];
      show(`Listing pages in ${root}…`);
      const pages = await listPages(daFetch, org, repo, root);
      const options = { updateDescriptions: updateBox.checked };
      const need = pagesNeedingTitles(baseRows, pages, root, options);
      const titles = await fetchTitles(daFetch, org, repo, need, (done, total) => show(`Reading page titles… ${done}/${total}`));
      plan = planSync(baseRows, pages, root, titles, options);
      renderPlan(results, plan, pages.length);
      saveBtn.disabled = !plan.changed;
      saveBtn.className = plan.changed ? '' : 'primary outline';
      show('');
    } catch (error) {
      show(error.message || String(error), 'error');
    } finally {
      checkBtn.disabled = false;
    }
  };

  const save = async () => {
    if (!plan?.changed) return;
    saveBtn.disabled = true;
    checkBtn.disabled = true;
    try {
      show('Checking nobody else changed the tag list…');
      const latest = await fetchTaxonomySheet(daFetch, taxonomy.sourceUrl);
      if (JSON.stringify(latest.sheet?.data || []) !== JSON.stringify(baseRows)) {
        throw new Error('The tag list changed since you checked. Click "Check for changes" again.');
      }
      show('Saving the tag list…');
      await saveSheet(daFetch, taxonomy.sourceUrl, plan.sheet);
      if (publishBox.checked) {
        show('Publishing the tag list…');
        await publishSheet(daFetch, taxonomy);
      }
      show(publishBox.checked ? 'Saved and published.' : 'Saved. The published tag list is unchanged until you publish it.', 'success');
      plan = null;
    } catch (error) {
      show(error.message || String(error), 'error');
    } finally {
      checkBtn.disabled = false;
    }
  };

  checkBtn.addEventListener('click', check);
  saveBtn.addEventListener('click', save);
  updateBox.addEventListener('change', () => { if (plan || results.childElementCount) check(); });
}

init();
