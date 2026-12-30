import assert from 'node:assert/strict';
import test from 'node:test';
import { getThemeCss } from '../src/theme/get-theme-css.ts';

test('[TC-THM-01] Midnight theme CSS', () => {
  const css = getThemeCss('midnight');
  assert.ok(css.includes('--bg:#0f1117'));
  assert.ok(css.includes('.slide.active'));
  assert.equal(css.includes('http://'), false);
  assert.equal(css.includes('https://'), false);
});

test('[TC-THM-02] Paper theme CSS', () => {
  const css = getThemeCss('paper');
  assert.ok(css.includes('--bg:#f6f5f0'));
  assert.notEqual(css, getThemeCss('midnight'));
});
