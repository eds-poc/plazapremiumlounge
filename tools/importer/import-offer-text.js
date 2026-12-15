/* eslint-disable */
/* global WebImporter */

/**
 * Import script for the "offer-text" template: an offer page whose body is PLAIN authored text
 * (a Kentico Froala .fr-view of text, line breaks, bold/italic/underline, sup/sub, links,
 * images; no CSS or scripts of its own), e.g. /en-uk/Offers/BDOTravelSale2025. Offer pages
 * whose .fr-view has its own CSS/JS are the html-embed template's, not this one.
 *
 * Each page, as the other offer pages:
 * - first section: the page banner (.pageBanner's background image) as the Image block
 *   (offer-banner, border-rounded), its alt the page title; the breadcrumb is not taken (the
 *   site adds one: Offers < page title);
 * - next section (Style inset, as the source's section.offer): the title (.title-wrapper) as the
 *   Title block (text-lg), then each non-empty .fr-view as default content: a paragraph where
 *   the source has a blank line (<br>&nbsp;<br>), its other line breaks kept, its inline
 *   formatting kept, its classes/styles/ids dropped; its own <p>/<ul>/<ol>/<h*> kept as they are;
 * - the Metadata table as the LAST element of that last section (not its own section): Title
 *   (without " | Plaza Premium Lounge"), Description, Keywords, Image (the banner, else the
 *   source's share image), and the Published Date and Tag the user decided (PAGE_SETTINGS).
 * Same-site images (www.plazapremiumlounge.com, /getContentAsset/...) move to the DAM:
 * /media-da/<page path>/<file name>; the report's `assets` lists the moves.
 */

import { damPath, isLocal } from './parsers/embed-code.js';

const PAGE_TEMPLATE = {
  name: 'offer-text',
  description: 'Offer page with a plain-text body: banner image, title, the offer text as default content (inset section)',
  urlPattern: '/en-uk/Offers/*',
};

const DAM_ROOT = '/media-da';
const TITLE_SUFFIX = /\s*\|\s*Plaza Premium Lounge\s*$/i;
// metadata the source doesn't have and the user decided, by the page's EDS path
const PAGE_SETTINGS = {
  '/en-uk/offers/bdotravelsale2025': { 'Published Date': '2026-12-15', Tag: 'Limited Offer' },
};
// inline formatting kept in the text; everything else keeps its content only
const INLINE = ['STRONG', 'B', 'EM', 'I', 'U', 'SUP', 'SUB', 'A', 'BR', 'IMG'];
const BLOCKS = ['P', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'BLOCKQUOTE'];

function meta(document, name) {
  const el = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
  return el ? (el.getAttribute('content') || '').trim() : '';
}

/** An image address as the page shows it: same-site ones moved to the DAM. */
function imageSrc(src, { originalURL, damFolder, assets }) {
  const absolute = new URL(src, originalURL).href;
  return isLocal(src, originalURL) ? damPath(absolute, damFolder, assets) : absolute;
}

/** The banner's image address (.pagebannerImg's background image, or an <img> in it), or ''. */
function bannerSrc(document) {
  const banner = document.querySelector('.contentWrapper .pageBanner .pagebannerImg, .pageBanner .pagebannerImg');
  if (!banner) return '';
  const img = banner.querySelector('img');
  if (img && (img.getAttribute('src') || img.getAttribute('data-src'))) return img.getAttribute('src') || img.getAttribute('data-src');
  const match = (banner.getAttribute('style') || '').match(/url\(\s*(?:(['"])(.*?)\1|([^'")\s]+))\s*\)/i);
  return match ? (match[2] || match[3]) : '';
}

/** The page title text (outside the authored text). */
function titleText(document) {
  const source = document.querySelector('.contentWrapper .title-wrapper .title, .contentWrapper .title-wrapper h1, .contentWrapper .title-wrapper h2, section.offer .title-wrapper h2');
  return source ? source.textContent.replace(/\s+/g, ' ').trim() : '';
}

/** A copy of a node keeping only the inline formatting (classes, styles, ids dropped). */
function cleanInline(document, node, options) {
  if (node.nodeType === 3) return document.createTextNode(node.textContent);
  if (node.nodeType !== 1) return null;
  if (node.tagName === 'IMG') {
    const src = node.getAttribute('src') || node.getAttribute('data-src');
    if (!src || /^(data|blob):/i.test(src)) return null;
    const img = document.createElement('img');
    img.src = imageSrc(src, options);
    img.alt = node.getAttribute('alt') || '';
    return img;
  }
  // (a link without an address is only its text, as the source shows it)
  const keep = INLINE.includes(node.tagName) && !(node.tagName === 'A' && !node.getAttribute('href'));
  const out = keep ? document.createElement(node.tagName.toLowerCase()) : document.createDocumentFragment();
  if (node.tagName === 'A' && node.getAttribute('href')) out.setAttribute('href', node.getAttribute('href'));
  [...node.childNodes].forEach((child) => {
    const copy = cleanInline(document, child, options);
    if (copy) out.append(copy);
  });
  return out;
}

/** True for a <br> or a blank text node (spaces, &nbsp;). */
const isBreakOrBlank = (n) => (n.nodeType === 1 && n.tagName === 'BR') || (n.nodeType === 3 && !n.textContent.replace(/\u00a0/g, ' ').trim());

/**
 * A plain .fr-view as default content. Its own block elements (p, lists, headings, tables) are
 * kept as they are (cleaned); runs of text and inline elements become paragraphs, split where
 * the source has a blank line (two line breaks with nothing but spaces between them).
 */
function textContent(document, frView, options) {
  const out = [];
  let run = [];
  const flush = () => {
    // trim line breaks and blanks at both ends of the run
    while (run.length && isBreakOrBlank(run[0])) run.shift();
    while (run.length && isBreakOrBlank(run[run.length - 1])) run.pop();
    if (run.length) {
      const p = document.createElement('p');
      run.forEach((n) => { const copy = cleanInline(document, n, options); if (copy) p.append(copy); });
      if (p.textContent.trim() || p.querySelector('img')) out.push(p);
    }
    run = [];
  };
  const nodes = [...frView.childNodes];
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (n.nodeType === 1 && BLOCKS.includes(n.tagName)) {
      flush();
      const copy = document.createElement(n.tagName.toLowerCase());
      if (['UL', 'OL', 'TABLE', 'BLOCKQUOTE'].includes(n.tagName)) copy.innerHTML = n.innerHTML;
      else [...n.childNodes].forEach((c) => { const x = cleanInline(document, c, options); if (x) copy.append(x); });
      copy.querySelectorAll('*').forEach((el) => [...el.attributes].forEach(({ name }) => { if (!['href', 'src', 'alt', 'colspan', 'rowspan'].includes(name)) el.removeAttribute(name); }));
      if (copy.textContent.trim()) out.push(copy);
    } else if (n.nodeType === 1 && n.tagName === 'BR') {
      // a blank line: this <br>, then only blanks, then another <br>
      let j = i + 1;
      while (j < nodes.length && nodes[j].nodeType === 3 && !nodes[j].textContent.replace(/\u00a0/g, ' ').trim()) j += 1;
      if (j < nodes.length && nodes[j].nodeType === 1 && nodes[j].tagName === 'BR') { flush(); i = j; } else run.push(n);
    } else if (n.nodeType === 1 && n.tagName === 'DIV') {
      flush();
      out.push(...textContent(document, n, options));
    } else run.push(n);
  }
  flush();
  return out;
}

export default {
  transform: (payload) => {
    const { document, url, params } = payload;
    const originalURL = params.originalURL || url;
    const path = WebImporter.FileUtils.sanitizePath(new URL(originalURL).pathname.replace(/\/$/, ''));
    const damFolder = `${DAM_ROOT}${path}`;
    const assets = {};
    const options = { originalURL, damFolder, assets };
    const main = document.createElement('main');
    const blocks = [];

    const text = titleText(document);
    // first section: the page banner
    const banner = bannerSrc(document);
    let bannerImg = null;
    if (banner) {
      bannerImg = document.createElement('img');
      bannerImg.src = imageSrc(banner, options);
      bannerImg.alt = text;
      main.append(WebImporter.Blocks.createBlock(document, { name: 'Image (offer-banner, border-rounded)', cells: [[bannerImg]] }), document.createElement('hr'));
      blocks.push('image');
    }

    // next section: the title and the offer text, in one inset section
    if (text) {
      const h2 = document.createElement('h2');
      h2.textContent = text;
      main.append(WebImporter.Blocks.createBlock(document, { name: 'Title (text-lg)', cells: [[h2]] }));
      blocks.push('title');
    }
    [...document.querySelectorAll('.fr-view')]
      .filter((fr) => !fr.parentElement.closest('.fr-view') && fr.textContent.replace(/\u00a0/g, ' ').trim())
      .forEach((fr) => main.append(...textContent(document, fr, options)));
    main.append(WebImporter.Blocks.createBlock(document, { name: 'Section Metadata', cells: { style: 'inset' } }));

    // page metadata, the last element of the last section
    const metadata = {};
    const pageTitle = (document.title || meta(document, 'og:title')).replace(TITLE_SUFFIX, '').trim();
    if (pageTitle) metadata.Title = pageTitle;
    const description = meta(document, 'description') || meta(document, 'og:description');
    if (description) metadata.Description = description;
    const keywords = meta(document, 'keywords');
    if (keywords) metadata.Keywords = keywords;
    // the share image: the banner (the user's choice), else the source's share image
    const shareSrc = banner || meta(document, 'og:image');
    if (shareSrc) {
      const img = document.createElement('img');
      img.src = imageSrc(shareSrc, options);
      img.alt = '';
      metadata.Image = img;
    }
    Object.assign(metadata, PAGE_SETTINGS[path.toLowerCase()] || {});
    main.append(WebImporter.Blocks.getMetadataBlock(document, metadata));

    return [{
      element: main,
      path,
      report: {
        title: metadata.Title || '',
        template: PAGE_TEMPLATE.name,
        blocks,
        assets: JSON.stringify(assets),
      },
    }];
  },
};
