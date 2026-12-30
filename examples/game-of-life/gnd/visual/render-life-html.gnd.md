---
kind: algorithm
id: game-of-life/visual/render-life-html
module: game-of-life/visual
target: src/visual/render-life-html.ts
limits:
  maxLines: 120
---

## Signature
- Input: `initialGrid: Grid`, `title: string`
- Output: `string` (standalone HTML document)
- Effects: None (pure function).

## Steps
1. Serialize `initialGrid` safely as JSON and HTML-escape `title`.
2. Embed a dark-mode interactive canvas with Play/Pause, Step, Clear, Glider preset, click-to-toggle cells, and live generation/population counters.
3. Return the complete offline-ready HTML5 string.

## TestSuites

### Suite: `html-player` -> `tests/render-life-html.test.ts`
- `[TC-HTM-01]` Generates playable HTML canvas: Output contains `<canvas>`, Play/Pause controls, and serialized initial grid JSON.
