import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDeckHtml } from '../src/renderer/build-deck-html.ts';

test('[TC-RND-01] Renders interactive deck', () => {
  const res = buildDeckHtml('# Slide One\n- A\n---\n# Slide Two\nHello', 'midnight');
  assert.equal(res.slideCount, 2);
  assert.ok(res.html.includes('<!doctype html>'));
  assert.ok(res.html.includes('ArrowRight'));
  assert.ok(res.html.includes('Slide Two'));
});

test('[TC-RND-02] Escapes HTML injection', () => {
  const res = buildDeckHtml('# <script>alert(1)</script>\n- <b>safe</b>', 'paper');
  assert.equal(res.html.includes('<script>alert(1)</script>'), false);
  assert.ok(res.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(res.html.includes('&lt;b&gt;safe&lt;/b&gt;'));
});
