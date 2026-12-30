---
kind: module
id: markdown-slide-deck/theme
target: src/theme/
---

## Responsibility
Provides clean, high-contrast CSS themes for rendered HTML slide decks.
- Non-Goal: Must not parse Markdown or depend on slide content.

## Data
- `export` `ThemeName`: `Union("midnight" | "paper")`.

## Grounding
- Algorithms:
  - `export` [get-theme-css](./@get-theme-css.gnd.md): Returns complete self-contained CSS for the chosen theme.
