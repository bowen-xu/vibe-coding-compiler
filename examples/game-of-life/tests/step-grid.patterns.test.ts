import assert from 'node:assert/strict';
import test from 'node:test';
import { stepGrid } from '../src/engine/step-grid.ts';
import type { Grid } from '../src/engine/count-neighbors.ts';

test('[TC-STP-01] Blinker oscillator', () => {
  const vertical: Grid = [
    [false, false, false, false, false],
    [false, false, true, false, false],
    [false, false, true, false, false],
    [false, false, true, false, false],
    [false, false, false, false, false],
  ];
  const snapshot = vertical.map((r) => [...r]);
  const gen1 = stepGrid(vertical);
  assert.deepStrictEqual(vertical, snapshot);
  assert.equal(gen1[2]?.[1], true);
  assert.equal(gen1[2]?.[2], true);
  assert.equal(gen1[2]?.[3], true);
  assert.equal(gen1[1]?.[2], false);

  const gen2 = stepGrid(gen1);
  assert.deepStrictEqual(gen2, vertical);
});

test('[TC-STP-02] Still-life block', () => {
  const block: Grid = [
    [false, false, false, false],
    [false, true, true, false],
    [false, true, true, false],
    [false, false, false, false],
  ];
  assert.deepStrictEqual(stepGrid(block), block);
});
