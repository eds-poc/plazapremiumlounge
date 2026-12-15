# Mapping a live section to existing blocks

Every live section gets exactly one status. Decide it from the **block catalog** and the **README
and code** of each block you'd use, never from a block's name.

| Status | When | What happens |
|---|---|---|
| **Supported** | Existing blocks, options, section metadata and default content reproduce the section's content and behaviour | It is imported |
| **Partially Supported** | The section can be built, but something can't be reproduced without changing a block, e.g. a different look at one width, a missing small element, or an interaction the block doesn't have | It is imported. The difference goes in the mapping, the sheet's Remarks and the report |
| **Unsupported** | No existing block can hold the section's content or behaviour | It is left out, and reported with the reason and the missing capability |

The page's status follows its sections:
- every section Supported → **Supported** (the sheet says **Completed** once imported and verified);
- any section Partially Supported or Unsupported, but some content migrated → **Partially Supported**;
- nothing can be built → **Unsupported**.

## How to decide

1. **Find candidates in the catalog** by what the section *is*, using each block's purpose and
   options: a heading with an intro, a card grid, a carousel of cards, a two-column text and image,
   an accordion, a logo grid, a banner image.
2. **Read the README** of each candidate: its table, its rows, its options, and its "doesn't" notes.
   **Then read the code**: the rows it reads, what it does with empty cells, and its responsive
   behaviour.
3. **Check the live section against it:**
   - **Content:** can every piece (heading levels, paragraphs, lists, images, links, buttons) go in
     the block's cells as the README describes?
   - **Layout and behaviour:** per row, stacking on mobile, a slider, a popover, an accordion.
     Does an option give it?
   - **Data:** is it authored on live, or fed by an API? A **dynamic** block (catalog kind
     `dynamic`) fits only when live's section is the same data, e.g. Property List for a city's
     lounges. Static text written on live into a dynamic block's place is not a fit.
4. **Combine before giving up.** One live section is often several blocks, e.g. Title + Tiles, or
   Featured Carousel + Carousel Cards, with section metadata (`background` = grey,
   `title-position` = center, Style = inset). Look at existing pages that build similar sections:
   the blocks' READMEs name their source examples.
5. **Default content** (plain headings, paragraphs, lists, images, links in the section, outside a
   block) is right for plain text, and for a plain `.fr-view`.
6. **Can't decide?** Mark the section "To confirm" in the mapping and ask. Never guess.

## Always unsupported (report, don't build)

- A `.fr-view` **with its own layout**: its own `<style>`, `<script>`, iframes, forms, or layout
  `div`s with classes or inline styles. This is the user's choice: no Embed Code fallback.
- Forms, widgets and embeds that no block provides, e.g. a third-party iframe map, or a
  booking or search form that isn't the Booking Widget's or Book Now's.
- Behaviour no block has.

## Never

- Create, copy or change a block, an option, block CSS or block JS. Visual fidelity comes from
  choosing the right existing blocks, options and section metadata. What they can't do is
  reported.
- Put content in a block's cells that its README doesn't describe, e.g. extra paragraphs a block
  ignores. That content would be lost.
- Drop a section silently, or move content to another section to make it fit.
- Translate, shorten or reword content to fit a block.

## Examples (this site)

| Live section | Mapping | Status |
|---|---|---|
| Homepage "Our Brands" (logo grid; a slider on mobile) | heading (default content) + `Columns (media-image, slider)`, Section Metadata `background` = grey, `title-position` = center | Supported |
| Homepage "Latest Offers" (3 coloured tiles) | `Title (left, compact, large)` + `Tiles`, `background` = grey | Supported |
| An offer page whose body is a `.fr-view` with its own CSS and JS (e.g. Beyond The Event) | – | Unsupported (`.fr-view` with its own layout) |
| A news article body (`.fr-view` of paragraphs and images) | `Title (text-lg, lead)` + default content | Supported |
| A city's lounge listing (cards from the properties API) | `Property List` with its `city-code` row | Supported (dynamic: the same API data as live) |
| Live clicks tracked with `data-adobe-track` | – (no block adds analytics attributes) | Partially Supported: say so in Remarks |
