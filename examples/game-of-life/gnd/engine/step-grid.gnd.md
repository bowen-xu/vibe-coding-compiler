---
kind: algorithm
id: game-of-life/engine/step-grid
module: game-of-life/engine
target: src/engine/step-grid.ts
limits:
  maxLines: 60
---

## Signature
- Input: `grid: Grid`
- Output: `Grid`
- Effects: None (pure function).

## Steps
1. For every cell `(r, c)` in `grid`, call internal algorithm [count-neighbors](./count-neighbors.gnd.md) to get `n`.
2. Apply Conway's rules: live cell survives iff `n === 2 || n === 3`; dead cell becomes alive iff `n === 3`.
3. Return a brand-new `Grid` without mutating the input `grid`.

## TestSuites

### Suite: `patterns` -> `tests/step-grid.patterns.test.ts`
- `[TC-STP-01]` Blinker oscillator: Vertical 3-cell bar flips to horizontal after 1 step and back after 2 steps without mutating input.
- `[TC-STP-02]` Still-life block: 2x2 live block remains identical after stepping.

### Suite: `glider` -> `tests/step-grid.glider.test.ts`
- `[TC-STP-03]` Glider translation: Standard glider shifts by `(+1, +1)` after 4 generations.
