---
kind: algorithm
id: game-of-life/engine/count-neighbors
module: game-of-life/engine
target: src/engine/count-neighbors
limits:
  maxLines: 50
---

## Signature
- Input: `grid: Grid`, `row: Int`, `col: Int`
- Output: `Int` (`0..8`)
- Effects: None (pure function).

## Steps
1. Let `rows` = row count of `grid`, `cols` = column count of first row (or `0` if empty); if `rows = 0` or `cols = 0`, return `0`.
2. Initialize `count = 0`.
3. For each `dr` in `-1..1` and `dc` in `-1..1`:
   - Skip when `dr = 0` and `dc = 0`.
   - Wrap coordinates toroidally: `nr = (row + dr + rows) mod rows`, `nc = (col + dc + cols) mod cols`.
   - If `grid[nr][nc]` is `true`, increment `count`.
4. Return `count`.

## TestSuites

### Suite: `neighbors` -> `tests/count-neighbors.test.ts`
- `[TC-NBR-01]` Interior cell count: Center cell surrounded by 3 live cells -> returns `3`.
- `[TC-NBR-02]` Toroidal edge wrap: Corner cell `(0, 0)` sees live cells on opposite edges `(rows-1, cols-1)` -> wraps accurately.
