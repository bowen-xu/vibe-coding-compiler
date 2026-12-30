---
kind: algorithm
id: markdown-slide-deck/theme/get-theme-css
module: markdown-slide-deck/theme
target: src/theme/get-theme-css.ts
limits:
  maxLines: 90
---

## Signature
- Input: `theme: ThemeName`
- Output: `string` (complete CSS stylesheet)
- Effects: None (pure function).

## Steps
1. Select color tokens for `midnight` (dark slate canvas, crisp white text, blue accent) or `paper` (warm light canvas, ink text, indigo accent).
2. Return a self-contained CSS string styling `.deck`, `.slide`, `.slide.active`, typography, bullet lists, progress bar, and footer controls.

## TestSuites

### Suite: `theme` -> `tests/get-theme-css.test.ts`
- `[TC-THM-01]` Midnight theme CSS: Returns dark background variables and `.slide.active` rules without external URLs.
- `[TC-THM-02]` Paper theme CSS: Returns distinct light palette variables for `paper`.
