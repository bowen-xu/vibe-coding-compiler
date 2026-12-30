---
kind: module
id: markdown-slide-deck/renderer
target: src/renderer/
depends:
  - markdown-slide-deck/parser
  - markdown-slide-deck/theme
---

## Responsibility
Assembles parsed slides and theme CSS into an interactive single-file HTML presentation with keyboard navigation and a live progress bar.
- Non-Goal: Must not re-implement Markdown parsing or CSS theme palettes inline.

## Grounding
- Algorithms:
  - `export` [build-deck-html](./@build-deck-html.gnd.md): Builds the complete standalone HTML presentation document.
