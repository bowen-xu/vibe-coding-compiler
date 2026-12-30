import assert from 'node:assert/strict';
import test from 'node:test';
import { stepGrid } from '../src/engine/step-grid.ts';
import type { Grid } from '../src/engine/count-neighbors.ts';

test('[TC-STP-03] Glider translation', () => {
  const empty = (): Grid => Array.from({ length: 7 }, () => Array<boolean>(7).fill(false));
  const seed = empty();
  seed[1]![2] = true;
  seed[2]![3] = true;
  seed[3]![1] = true;
  seed[3]![2] = true;
  seed[3]![3] = true;

  let cur = seed;
  for (let i = 0; i < 4; i += 1) cur = stepGrid(cur);

  const expected = empty();
  expected[2]![3] = true;
  expected[3]![4] = true;
  expected[4]![2] = true;
  expected[4]![3] = true;
  expected[4]![4] = true;
  assert.deepStrictEqual(cur, expected);
});
