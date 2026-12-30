---
kind: module
id: markdown-slide-deck
target: src/
language: typescript
---

## Responsibility
Turns a lightweight Markdown document separated by `---` into a standalone, keyboard-navigable HTML slide deck (`out/deck.html`), demonstrating strict 3-module DAG dependencies (`parser` + `theme` -> `renderer`).
- Non-Goal: Must not depend on external bundler libraries, network fonts, or third-party CDNs.

## Invariants
- [INV-SLIDE-01] All user-provided Markdown text must be HTML-escaped before insertion into HTML output to prevent XSS.
- [INV-SLIDE-02] Generated HTML decks must be 100% self-contained single files working offline.

## Grounding
- Submodules:
  - [parser](./parser/module.gnd.md): Splits Markdown source into typed slide models.
  - [theme](./theme/module.gnd.md): Provides curated self-contained CSS palettes (`midnight` and `paper`).
  - [renderer](./renderer/module.gnd.md): Composes parsed slides and theme CSS into an interactive HTML presentation.
