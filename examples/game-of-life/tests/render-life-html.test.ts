import assert from 'node:assert/strict';
import test from 'node:test';
import { renderLifeHtml } from '../src/visual/render-life-html.ts';

test('[TC-HTM-01] Generates playable HTML canvas', () => {
  const html = renderLifeHtml([[true, false], [false, true]], 'Life Demo');
  assert.ok(html.includes('<canvas'));
  assert.ok(html.includes('Play'));
  assert.ok(html.includes('[[true,false],[false,true]]'));
});
