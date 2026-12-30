---
kind: algorithm
id: game-of-life/engine/count-neighbors
module: game-of-life/engine
target: src/engine/count-neighbors.ts
limits:
  maxLines: 50
---

## Signature
- Input: `grid: Grid`, `row: number`, `col: number`
- Output: `number` (`0..8`)
- Effects: None (pure function).

## Steps
1. Determine `rows = grid.length` and `cols = grid[0]?.length ?? 0`; return `0` if empty.
2. Loop `dr` in `[-1, 0, 1]` and `dc` in `[-1, 0, 1]`, skipping `(0, 0)`.
3. Wrap coordinates toroidally: `nr = (row + dr + rows) % rows`, `nc = (col + dc + cols) % cols`.
4. Increment count whenever `grid[nr]?.[nc]` is `true` and return the total.

## TestSuites

### Suite: `neighbors` -> `tests/count-neighbors.test.ts`
- `[TC-NBR-01]` Interior cell count: Center cell surrounded by 3 live cells -> returns `3`.
- `[TC-NBR-02]` Toroidal edge wrap: Corner cell `(0, 0)` sees live cells on opposite edges `(rows-1, cols-1)` -> wraps accurately.
