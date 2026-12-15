/*
 * Copyright 2026 Adobe Systems Incorporated
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
// eslint-disable-next-line import/no-unresolved
import DA_SDK from 'https://da.live/nx/utils/sdk.js';
// eslint-disable-next-line import/no-unresolved
import 'https://da.live/nx2/public/sl/components.js';
// Project copy of adobe-rnd/aem-apps tools/plugins/tags, served from
// /plugins/tags/ (tools/ is in .hlxignore). taxonomy.js is copied from
// aem-apps tools/apps/tags/taxonomy.js. Project changes: an optional `Value`
// column in taxonomy.json sets the inserted text (values.js), and Read
// Selection matches whole tags instead of substrings.
import {
  resolveTaxonomyLocation, fetchTaxonomySheet, parseTaxonomyTree, flattenTaxonomyTags,
  INVALID_TAXONOMY_LOCATION,
} from './taxonomy.js';
import { getTagValue, matchSelectedTags } from './values.js';
import { buildTagTree, withAncestors, ancestorPathsOf } from './tree.js';

/**
 * A tag's description, in a click-to-toggle popover (Popover API + CSS anchor
 * positioning) rather than a hover-only `title`, which never shows on touch.
 * @param {Element} row Where the icon and popover go
 * @param {string} id A unique id for the popover
 * @param {string} label What the description is for (screen readers)
 * @param {string} description
 */
function appendDescription(row, id, label, description) {
  const descId = `tag-description-${id}`;
  const anchorName = `--tag-description-anchor-${id}`;

  const tagDescriptionIcon = document.createElement('button');
  tagDescriptionIcon.type = 'button';
  tagDescriptionIcon.className = 'tag-description-icon';
  tagDescriptionIcon.textContent = 'ⓘ';
  tagDescriptionIcon.setAttribute('popovertarget', descId);
  tagDescriptionIcon.setAttribute('aria-label', `Show description for ${label}`);
  tagDescriptionIcon.style.setProperty('anchor-name', anchorName);
  // The rest of the row toggles the checkbox on click — this button
  // should only open its popover.
  tagDescriptionIcon.addEventListener('click', (e) => e.stopPropagation());
  row.appendChild(tagDescriptionIcon);

  const tagDescriptionPopover = document.createElement('div');
  tagDescriptionPopover.id = descId;
  tagDescriptionPopover.className = 'tag-description-popover';
  tagDescriptionPopover.setAttribute('popover', 'auto');
  tagDescriptionPopover.textContent = description;
  tagDescriptionPopover.style.setProperty('position-anchor', anchorName);
  tagDescriptionPopover.addEventListener('click', (e) => e.stopPropagation());
  row.appendChild(tagDescriptionPopover);
}

/**
 * The region's own tag: the tag directly under a namespace that has the
 * namespace's name, e.g. `americas` in namespace `americas` (its `Value`
 * inserts the whole region). Shown as the region row's checkbox, not as a
 * child of the region.
 * @param {Object[]} tags
 * @param {string} namespace
 * @returns {Object|undefined}
 */
function regionTagOf(tags, namespace) {
  return tags.find((tag) => tag.namespace === namespace && !tag.category
    && tag.tag === namespace);
}

/**
 * Project change: renders the (already-filtered) tag list as a collapsible
 * tree, one level per row: Region (namespace) > Country > City > Airport >
 * Property, preserving sheet order. Every row with child tags gets a caret
 * that expands/collapses them; every row stays selectable. The region row's
 * checkbox is the region's own tag (see regionTagOf), so it isn't repeated
 * among the region's children. Regions and tags start collapsed unless
 * they're in `expandedNamespaces` / `expandedNodes`; while `isSearching`,
 * everything is expanded so matches show in place, and the author's own
 * expand/collapse state comes back once the search is cleared.
 * @param {Element} resultsContainer
 * @param {Object[]} tags Tags to render, each carrying its own `index`
 *   into the full tag list (used as the `selectedTags` key)
 * @param {Map<string, {description: string, tag: Object|undefined}>} regions
 *   Each namespace's description and own tag, from the full tag list
 * @param {Set<number>} selectedTags
 * @param {Set<string>} expandedNamespaces Namespaces the author expanded
 * @param {Set<string>} expandedNodes Paths of tags the author expanded
 * @param {boolean} isSearching
 * @param {Function} onToggleTag Called with a tag's `index` and the
 *   checkbox's new checked state when it's toggled
 * @param {Function} onToggleNamespace Called with a namespace name when
 *   its caret is clicked
 * @param {Function} onToggleNode Called with a tag's path when its caret
 *   is clicked
 */
function renderTagList(
  resultsContainer,
  tags,
  regions,
  selectedTags,
  expandedNamespaces,
  expandedNodes,
  isSearching,
  onToggleTag,
  onToggleNamespace,
  onToggleNode,
) {
  resultsContainer.innerHTML = '';

  if (tags.length === 0) {
    const noResultsDiv = document.createElement('div');
    noResultsDiv.className = 'no-results';
    noResultsDiv.textContent = 'No tags found matching your search';
    resultsContainer.appendChild(noResultsDiv);
    return;
  }

  const { namespaces, childrenOf } = buildTagTree(tags);

  const renderTag = (tag, depth) => {
    const children = childrenOf.get(tag.path) || [];
    const nodeExpanded = isSearching || expandedNodes.has(tag.path);

    const tagItem = document.createElement('div');
    tagItem.className = 'tag-item';
    tagItem.style.setProperty('--tag-depth', depth);

    if (children.length) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'tag-node-toggle';
      toggle.textContent = nodeExpanded ? '▾' : '▸';
      toggle.setAttribute('aria-expanded', String(nodeExpanded));
      toggle.setAttribute('aria-label', `${nodeExpanded ? 'Collapse' : 'Expand'} ${tag.tag}`);
      toggle.disabled = isSearching;
      toggle.addEventListener('click', () => onToggleNode(tag.path));
      tagItem.appendChild(toggle);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'tag-node-spacer';
      tagItem.appendChild(spacer);
    }

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'tag-checkbox';
    checkbox.checked = selectedTags.has(tag.index);
    checkbox.addEventListener('change', (e) => onToggleTag(tag.index, e.target.checked));

    const tagInfo = document.createElement('div');
    tagInfo.className = 'tag-info';

    const tagValueRow = document.createElement('div');
    tagValueRow.className = 'tag-value-row';
    tagInfo.appendChild(tagValueRow);

    const tagValue = document.createElement('span');
    tagValue.textContent = tag.tag;
    tagValue.className = 'tag-value';
    tagValueRow.appendChild(tagValue);

    if (children.length) {
      const count = document.createElement('span');
      count.className = 'tag-category-badge';
      count.textContent = String(children.length);
      count.title = `${children.length} tag${children.length === 1 ? '' : 's'} inside`;
      tagValueRow.appendChild(count);
    }

    if (tag.description) appendDescription(tagValueRow, tag.index, tag.tag, tag.description);

    tagInfo.addEventListener('click', () => {
      checkbox.checked = !checkbox.checked;
      checkbox.dispatchEvent(new Event('change'));
    });

    tagItem.appendChild(checkbox);
    tagItem.appendChild(tagInfo);
    resultsContainer.appendChild(tagItem);

    if (nodeExpanded) children.forEach((child) => renderTag(child, depth + 1));
  };

  /** The region (namespace) row: caret, the region tag's checkbox, name, count, description. */
  const renderRegion = (namespace, children) => {
    const expanded = isSearching || expandedNamespaces.has(namespace);
    const region = regions.get(namespace) || {};
    const own = region.tag;

    const regionItem = document.createElement('div');
    regionItem.className = 'tag-item tag-region';
    regionItem.style.setProperty('--tag-depth', 0);

    if (children.length) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'tag-node-toggle';
      toggle.textContent = expanded ? '▾' : '▸';
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} ${namespace}`);
      toggle.disabled = isSearching;
      toggle.addEventListener('click', () => onToggleNamespace(namespace));
      regionItem.appendChild(toggle);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'tag-node-spacer';
      regionItem.appendChild(spacer);
    }

    // a region without its own tag has nothing to insert: no checkbox
    let checkbox = null;
    if (own) {
      checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'tag-checkbox';
      checkbox.checked = selectedTags.has(own.index);
      checkbox.setAttribute('aria-label', `Select ${namespace}`);
      checkbox.addEventListener('change', (e) => onToggleTag(own.index, e.target.checked));
      regionItem.appendChild(checkbox);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'tag-node-spacer';
      regionItem.appendChild(spacer);
    }

    const info = document.createElement('div');
    info.className = 'tag-info';
    const row = document.createElement('div');
    row.className = 'tag-value-row';
    info.appendChild(row);

    const name = document.createElement('span');
    name.className = 'tag-value tag-region-name';
    name.textContent = namespace;
    row.appendChild(name);

    if (children.length) {
      const count = document.createElement('span');
      count.className = 'tag-category-badge';
      count.textContent = String(children.length);
      count.title = `${children.length} tag${children.length === 1 ? '' : 's'} inside`;
      row.appendChild(count);
    }

    const description = region.description || own?.description;
    if (description) appendDescription(row, `region-${namespace}`, namespace, description);

    // clicking the name ticks the region (as any row); without a checkbox it opens the region
    info.addEventListener('click', () => {
      if (!checkbox) {
        onToggleNamespace(namespace);
        return;
      }
      checkbox.checked = !checkbox.checked;
      checkbox.dispatchEvent(new Event('change'));
    });

    regionItem.appendChild(info);
    resultsContainer.appendChild(regionItem);
    return expanded;
  };

  namespaces.forEach((rootTags, namespace) => {
    // tags outside any namespace: top level, as before
    if (!namespace) {
      rootTags.forEach((tag) => renderTag(tag, 0));
      return;
    }
    const own = regions.get(namespace)?.tag;
    const children = rootTags.filter((tag) => tag.path !== own?.path);
    if (!renderRegion(namespace, children)) return;
    children.forEach((tag) => renderTag(tag, 1));
  });
}

function showError(message) {
  const errorDiv = document.createElement('div');
  errorDiv.className = 'error-message';
  errorDiv.textContent = message;
  document.body.appendChild(errorDiv);
}

/**
 * Builds the multi-select, searchable tag picker UI and wires it to
 * `actions.sendText`.
 * @param {Object} taxonomyData The raw `taxonomy.json` payload
 * @param {Object} actions DA actions object
 */
function displayTaxonomy(taxonomyData, actions) {
  if (!taxonomyData) {
    showError('❌ Failed to load taxonomy');
    return;
  }

  const container = document.createElement('div');
  container.className = 'tags-container';

  if (!Array.isArray(taxonomyData.data)) {
    const noDataDiv = document.createElement('div');
    noDataDiv.className = 'warning-message';
    noDataDiv.textContent = '�\u00A0️ No taxonomy data found';
    container.appendChild(noDataDiv);
    document.body.appendChild(container);
    return;
  }

  const tree = parseTaxonomyTree(taxonomyData.data);
  const flatTags = flattenTaxonomyTags(tree);
  const tags = flatTags.map((tag, index) => ({ ...tag, index }));
  // each region (namespace): its description and its own tag, for the region rows
  const regions = new Map(tree.namespaces.map((ns) => [
    ns.name, { description: ns.description, tag: regionTagOf(tags, ns.name) },
  ]));

  const searchContainer = document.createElement('div');
  searchContainer.className = 'search-container';

  const searchWrapper = document.createElement('div');
  searchWrapper.className = 'search-wrapper';

  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.placeholder = 'Search tags...';
  searchInput.className = 'search-input';

  const searchClearBtn = document.createElement('button');
  searchClearBtn.type = 'button';
  searchClearBtn.className = 'search-clear';
  searchClearBtn.setAttribute('aria-label', 'Clear search');
  searchClearBtn.textContent = '×';
  searchClearBtn.hidden = true;

  searchWrapper.appendChild(searchInput);
  searchWrapper.appendChild(searchClearBtn);
  searchContainer.appendChild(searchWrapper);

  container.appendChild(searchContainer);

  const resultsContainer = document.createElement('div');
  resultsContainer.className = 'results-container';
  container.appendChild(resultsContainer);

  const selectedTagsSummary = document.createElement('div');
  selectedTagsSummary.className = 'selected-tags-summary';
  container.appendChild(selectedTagsSummary);

  const selectedTags = new Set();
  // Project change: regions start collapsed, as every other level; names here are open.
  const expandedNamespaces = new Set();
  // Project change: tags with children start collapsed; paths here are open.
  const expandedNodes = new Set();
  let lastVisibleTags = tags;

  const readSelectionBtn = document.createElement('sl-button');
  readSelectionBtn.type = 'button';
  readSelectionBtn.textContent = 'Read Selection';
  readSelectionBtn.title = 'Load tags from the currently selected text in the document';
  readSelectionBtn.className = 'primary outline';

  const resetBtn = document.createElement('sl-button');
  resetBtn.type = 'button';
  resetBtn.textContent = 'Reset';
  resetBtn.title = 'Clear selected tags and search, and collapse every region';
  resetBtn.className = 'primary outline';

  const sendSelectedBtn = document.createElement('sl-button');
  sendSelectedBtn.textContent = 'Send Selected (0)';

  function updateSendButton() {
    const count = selectedTags.size;
    sendSelectedBtn.textContent = `Send Selected (${count})`;
    sendSelectedBtn.className = count > 0 ? '' : 'primary outline';
    sendSelectedBtn.disabled = count === 0;
  }

  function updateSelectedSummary() {
    selectedTagsSummary.innerHTML = '';

    if (selectedTags.size === 0) {
      const empty = document.createElement('div');
      empty.className = 'selected-tags-empty';
      empty.textContent = 'No tags selected';
      selectedTagsSummary.appendChild(empty);
      return;
    }

    [...selectedTags].forEach((index) => {
      const tag = tags[index];
      const chip = document.createElement('span');
      chip.className = 'selected-tag-chip';

      const chipLabel = document.createElement('span');
      chipLabel.textContent = getTagValue(tag);
      chip.appendChild(chipLabel);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'selected-tag-remove';
      removeBtn.setAttribute('aria-label', `Remove ${getTagValue(tag)}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        selectedTags.delete(index);
        updateSendButton();
        updateSelectedSummary();
        // eslint-disable-next-line no-use-before-define
        render(lastVisibleTags);
      });
      chip.appendChild(removeBtn);

      selectedTagsSummary.appendChild(chip);
    });
  }

  function render(visibleTags) {
    lastVisibleTags = visibleTags;
    const isSearching = searchInput.value.trim().length > 0;
    renderTagList(
      resultsContainer,
      visibleTags,
      regions,
      selectedTags,
      expandedNamespaces,
      expandedNodes,
      isSearching,
      (index, checked) => {
        if (checked) {
          selectedTags.add(index);
        } else {
          selectedTags.delete(index);
        }
        updateSendButton();
        updateSelectedSummary();
      },
      (namespace) => {
        if (expandedNamespaces.has(namespace)) {
          expandedNamespaces.delete(namespace);
        } else {
          expandedNamespaces.add(namespace);
        }
        render(lastVisibleTags);
      },
      (path) => {
        if (expandedNodes.has(path)) {
          expandedNodes.delete(path);
        } else {
          expandedNodes.add(path);
        }
        render(lastVisibleTags);
      },
    );
  }

  /**
   * Reads the document's current text selection (via `actions.getSelection`)
   * and loads whichever taxonomy paths it contains as the picker's
   * selection — replacing whatever was previously selected in the picker.
   * Run once on init to seed the picker from whatever's already selected,
   * and also wired to a button, since there's no push notification when
   * the author changes the document selection while the panel stays open
   * (the SDK only exposes a pull, request/response `getSelection`) — the
   * button lets the author re-sync the picker to a new selection later.
   *
   * Project change: matches whole comma-separated tags (value or path) via
   * `matchSelectedTags` instead of substrings, because a short `Value` such
   * as `china-regions` appears inside every other china-regions path.
   */
  async function loadTagsFromSelection() {
    if (typeof actions.getSelection !== 'function') return;

    try {
      const selection = await actions.getSelection();
      const text = (typeof selection === 'string' ? selection : (selection?.text || ''))
        .replace(/\u00A0/g, ' ');
      if (!text.trim()) return;

      const matchedIndexes = matchSelectedTags(text, tags);

      selectedTags.clear();
      matchedIndexes.forEach((index) => {
        selectedTags.add(index);
        // Open the tree down to each ticked tag so it's visible.
        expandedNamespaces.add(tags[index].namespace);
        ancestorPathsOf(tags[index]).forEach((path) => expandedNodes.add(path));
      });
      render(lastVisibleTags);
      updateSendButton();
      updateSelectedSummary();
    } catch (error) {
      console.error('Error loading tags from selection:', error);
    }
  }

  readSelectionBtn.addEventListener('click', loadTagsFromSelection);

  function applySearchFilter() {
    const term = searchInput.value.trim().toLowerCase();
    searchClearBtn.hidden = term.length === 0;
    const filtered = term.length === 0 ? tags : tags.filter((tag) => (
      tag.tag.toLowerCase().includes(term)
      || tag.namespace.toLowerCase().includes(term)
      || tag.category.toLowerCase().includes(term)
      || tag.description.toLowerCase().includes(term)
    ));
    // Project change: keep each match's parents so it shows in place in the tree.
    render(term.length === 0 ? filtered : withAncestors(filtered, tags));
  }

  searchInput.addEventListener('input', applySearchFilter);
  searchClearBtn.addEventListener('click', () => {
    searchInput.value = '';
    applySearchFilter();
    searchInput.focus();
  });

  const actionContainer = document.createElement('div');
  actionContainer.className = 'action-container';
  container.appendChild(actionContainer);

  resetBtn.addEventListener('click', () => {
    selectedTags.clear();
    expandedNamespaces.clear();
    expandedNodes.clear();
    searchInput.value = '';
    searchClearBtn.hidden = true;
    render(tags);
    updateSendButton();
    updateSelectedSummary();
  });

  sendSelectedBtn.addEventListener('click', async () => {
    if (selectedTags.size === 0) return;

    try {
      const selectedValues = [...new Set(
        [...selectedTags].map((index) => getTagValue(tags[index])),
      )];
      await actions.sendText(selectedValues.join(', '));
    } catch (error) {
      console.error('Error sending selected tags to document:', error);

      sendSelectedBtn.textContent = '✗ Error';
      sendSelectedBtn.className = 'negative';
      sendSelectedBtn.disabled = true;

      setTimeout(updateSendButton, 2000);
    }
  });

  actionContainer.appendChild(sendSelectedBtn);
  actionContainer.appendChild(readSelectionBtn);
  actionContainer.appendChild(resetBtn);

  render(tags);
  updateSendButton();
  updateSelectedSummary();
  loadTagsFromSelection();

  document.body.appendChild(container);
}

async function init() {
  try {
    const { context, actions } = await DA_SDK;
    const taxonomyParam = new URLSearchParams(window.location.search).get('taxonomy');
    const location = resolveTaxonomyLocation(context.org, context.repo, taxonomyParam);
    if (!location) {
      showError(INVALID_TAXONOMY_LOCATION);
      return;
    }
    // The plugin runs in a cross-origin editor iframe, so it must fetch via
    // the SDK's `actions.daFetch` (relays the auth token from the parent
    // frame) rather than a directly-imported `daFetch`.
    const { ok, status, sheet } = await fetchTaxonomySheet(actions.daFetch, location.sourceUrl);
    if (!ok) console.error(`Failed to fetch taxonomy: ${status || 'network error'}`);
    displayTaxonomy(ok ? sheet : null, actions);
  } catch (error) {
    console.error('Error initializing tags tool:', error);

    showError('❌ Error initializing tags tool');
  }
}

init();
