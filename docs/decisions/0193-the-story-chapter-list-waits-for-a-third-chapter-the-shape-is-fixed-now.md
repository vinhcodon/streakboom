# ADR-0193: The story's chapter list waits for a third chapter; its shape is fixed now

- **Status:** accepted on 2026-12-06; built on 2026-12-07 with the third chapter in all three languages, and published after Vinh looked at the built pages and ordered it.
- **Date:** 2026-12-06
- **Decided by:** Vinh (author), by multiple choice in the website session's chat, option "C: wait for three chapters", after he asked whether a chapter list in the empty right-hand side of the article would please readers. The options were weighed by the website session (C6) and Art & UX (C5), who both chose C.

## Context
On a wide screen the story article (`.story`) is one narrow column and the right side is empty. The story has two chapters, in English, Vietnamese and Japanese. Each chapter already ends with a link to the other (`story-next`), and the main menu has a Story item.

## Decision
1. **No chapter list is built while the story has two chapters.** The end-of-chapter link and the Story menu item cover it.
2. **When a third chapter exists in a language, the list is built, in the shape below.** It is a new website task then, with its own review by Art & UX at 375, 768 and 1280 px, light and dark; Vinh looks at the built column before it is published (AGENTS rule 8).
3. **The shape:**
   - one component with one source list (the chapters in order, each with its title in the page language); it shows only the chapters that exist in the current language, never a link to a missing page and never a "coming soon" item (that would be a promise);
   - wide screens (a width in `em`, so browser zoom collapses it): a sticky column on the right, top aligned with the article heading, small type, the current chapter marked by `aria-current="page"` and by a mark that is not colour alone;
   - narrow screens: the same list in a native `<details>` labelled "Chapters" above the article, closed by default; no script;
   - a `<nav>` with a translated `aria-label`, an ordered list inside, no hidden text, visible focus, link targets at least 24 px high (44 px on mobile), and no animated collapse;
   - the end-of-chapter `story-next` link stays.
4. The Japanese, Vietnamese and English lists are built from the same source, so a chapter added in one language appears only where its page exists.

## Alternatives considered
- **A, build it now with two items:** works, but a list of two links looks thin on a wide screen and duplicates the end-of-chapter link.
- **B, a list only at the top and bottom of the article:** no side column, but nothing uses the empty space and it adds clutter to a short article.
- **D, one "Story" index page:** one more page to keep in three languages for a story of two chapters.

## Consequences
- Nothing changes on the site now. The right side stays empty until the third chapter.
- Not verified: how the column looks and reads at the real widths, with a screen reader and at 200% zoom; that waits for the build.
