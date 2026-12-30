---
kind: algorithm
id: game-of-life/engine/step-grid
module: game-of-life/engine
target: src/engine/step-grid
limits:
  maxLines: 60
---

## Signature
- Input: `grid: Grid`
- Output: `Grid`
- Effects: None (pure function).

## Steps
1. For every cell `(r, c)` in `grid`:
   - Call internal algorithm [count-neighbors](./@count-neighbors.gnd.md) to get `n`.
   - If cell is live -> next cell is live iff `n = 2` or `n = 3`.
   - Else (cell is dead) -> next cell is live iff `n = 3`.
2. Return the new `Grid` without mutating the input `grid`.

## TestSuites

### Suite: `patterns` -> `tests/step-grid.patterns.test.ts`
- `[TC-STP-01]` Blinker oscillator: Vertical 3-cell bar flips to horizontal after 1 step and back after 2 steps without mutating input.
- `[TC-STP-02]` Still-life block: 2x2 live block remains identical after stepping.

### Suite: `glider` -> `tests/step-grid.glider.test.ts`
- `[TC-STP-03]` Glider translation: Standard glider shifts by `(+1, +1)` after 4 generations.
