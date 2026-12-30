---
kind: algorithm
id: game-of-life/visual/render-ascii
module: game-of-life/visual
target: src/visual/render-ascii.ts
limits:
  maxLines: 50
---

## Signature
- Input: `grid: Grid`, `generation: number`
- Output: `string`
- Effects: None (pure function).

## Steps
1. Count total live cells in `grid`.
2. Format header `Gen <generation> (live: <count>)` plus top/bottom box borders.
3. Render each row using `██` for live cells and `··` for dead cells.
4. Return the multi-line string.

## TestSuites

### Suite: `ascii` -> `tests/render-ascii.test.ts`
- `[TC-ASC-01]` Renders framed Unicode grid: 2x2 grid with 2 live cells renders header `(live: 2)` and exact `██` / `··` cells.
