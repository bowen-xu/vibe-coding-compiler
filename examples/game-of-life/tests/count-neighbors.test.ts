import assert from 'node:assert/strict';
import test from 'node:test';
import { countNeighbors } from '../src/engine/count-neighbors.ts';
import type { Grid } from '../src/engine/count-neighbors.ts';

test('[TC-NBR-01] Interior cell count', () => {
  const grid: Grid = [
    [true, false, true],
    [false, false, false],
    [false, true, false],
  ];
  assert.equal(countNeighbors(grid, 1, 1), 3);
});

test('[TC-NBR-02] Toroidal edge wrap', () => {
  const grid: Grid = [
    [false, false, true],
    [false, false, false],
    [true, false, true],
  ];
  assert.equal(countNeighbors(grid, 0, 0), 3);
});
