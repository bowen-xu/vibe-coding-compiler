---
kind: algorithm
id: markdown-slide-deck/renderer/build-deck-html
module: markdown-slide-deck/renderer
target: src/renderer/build-deck-html
limits:
  maxLines: 110
---

## Signature
- Input: `markdown: String`, `theme: ThemeName`
- Output: `Record { html: String, slideCount: Int }`
- Effects: None (pure function).

## Steps
1. Call [parse-slides](../parser/@parse-slides.gnd.md) to extract `slides`.
2. Call [get-theme-css](../theme/@get-theme-css.gnd.md) to get `css`.
3. HTML-escape all titles, subtitles, bullets, and paragraphs (enforcing `[INV-SLIDE-01]`).
4. Embed slides, CSS, progress bar, Prev/Next buttons, and keyboard navigation (`ArrowRight`/`ArrowLeft`/`Space`) into a single HTML5 document.
5. Return `{ html, slideCount: slides.length }`.

## TestSuites

### Suite: `renderer` -> `tests/build-deck-html.test.ts`
- `[TC-RND-01]` Renders interactive deck: Produces standalone HTML with `slideCount = 2`, theme CSS, and keyboard navigation script.
- `[TC-RND-02]` Escapes HTML injection: Input containing `<script>alert(1)</script>` is escaped as `&lt;script&gt;` and never emitted raw.
