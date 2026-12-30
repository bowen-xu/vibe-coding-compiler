import assert from 'node:assert/strict';
import test from 'node:test';
import { renderAscii } from '../src/visual/render-ascii.ts';

test('[TC-ASC-01] Renders framed Unicode grid', () => {
  const out = renderAscii(
    [
      [true, false],
      [false, true],
    ],
    3,
  );
  assert.ok(out.includes('Gen 3 (live: 2)'));
  assert.ok(out.includes('│██··│'));
  assert.ok(out.includes('│··██│'));
});
