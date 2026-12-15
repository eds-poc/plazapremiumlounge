# Where authoring facts come from

Part C of a story tells an author exactly what to put in Document Authoring. **Every field, option,
row label and metadata key in it must come from one of these sources.** If none of them has it, it
doesn't exist: write it under **To confirm**, or, when the live section needs it, as a gap (E).

## In order

1. **The block's README, `blocks/<name>/README.md`** (the authoring guide).
   - It gives the table layout, the options and what each does, which rows are optional, and the
     examples.
   - Read the whole README, not only the part that seems to match: options are often documented
     further down (e.g. Columns: "Media-image variation", "Option: slider").
   - A few blocks have no README (hero, widget, branding-card, fragment). For those, read the code
     (2) and say in the story that the authoring comes from the code.
2. **The block's code, `blocks/<name>/<name>.js`**: what it actually reads.
   - Row labels it matches (e.g. `city-code`, `iata-code`, `Source`, `Link text`, `Buttons`).
   - Options it checks (`classList.contains('slider')`).
   - Defaults, and what happens when a row or cell is missing.
   - Where the code and the README disagree, the code's behaviour is what the tester will see.
     Describe that, and add "README out of date: …" under To confirm.
3. **Section metadata.**
   - The keys and styles are documented in `styles/styles.css`: the comments starting
     "section metadata" and "section style", e.g. `background` = grey / maroon,
     `title-position` = center, Style = inset, flush-top, wide, fixed-width, band, panel,
     medium-width.
   - Also check the block READMEs that ask for one (e.g. "use Section Metadata `background` =
     `grey`").
4. **Page metadata.**
   - The keys the code reads: search `getMetadata('` in `scripts/` and `blocks/` (e.g. `header`,
     `breadcrumb`, `hide-newsletter`, `cart-checkout-url`, `template`, `theme`).
   - Plus the standard Title, Description, Robots, Image.
5. **Shared data the blocks read:** sheets and indexes (e.g. `/en-uk-offers.json` with its
   `showOnHomepage` and `tag` columns, `/lounge-index.json`) and APIs. Name the sheet, the column,
   and the value that decides what shows.
6. **The block library in Document Authoring** (`/docs/library/blocks.json` and the block's library
   page): it shows which option combinations exist and how they're authored. That makes it a source
   of variations, not proof the authoring is right. If it disagrees with the README or the code, the
   code's behaviour wins; note the mismatch under To confirm.
7. **The page as authored today** (the `authored` part of `eds.json`). It is an example, not proof
   it is right. It is often where the gaps are: a Title block used where the README asks for a plain
   heading, a `#` link, a drafts link.

## Field types to use in C

| Type | Meaning for the author |
|---|---|
| Text | Plain text in a cell |
| Heading (H2/H3) | Text set as a heading of that level |
| Rich text | Paragraphs with **bold**, *italic*, lists, links |
| Image + alt text | An image in a cell; its alt text is required unless the README says decorative |
| Link | A URL on text, or on an image (select the image and add the link) |
| Button | A link styled by the Buttons table or block options, as the README says |
| Option | A word in brackets after the block name, e.g. `Columns (media-image, slider)` |
| Row key / value | A two-cell row: the key as the README names it, then the value |
| Section Metadata | A `Section Metadata` table at the end of the section: key, value |
| Page Metadata | The page's `Metadata` table (always last, inside the last section): key, value |
| Sheet row | A row in a shared sheet (name the sheet, the column, the value) |

For each field, say whether it is **mandatory** or **optional**, give the **expected value** from live
(text, URL, file), and what happens when it's **missing or wrong** (from the README or code).

## Never

- Invent a row label, an option or a metadata key, or "improve" one, e.g. `brand-link` when the
  README says to link the image.
- Copy the live site's HTML structure into authoring (Bootstrap columns, Owl carousel settings).
  Authors use blocks.
- Copy live bugs: file names as alt text, links missing a leading `/`, typos. Give the correct value
  and note the live bug under To confirm.
