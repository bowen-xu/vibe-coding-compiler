import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSlides } from '../src/parser/parse-slides.ts';

test('[TC-SLD-01] Multi-slide parsing', () => {
  const md = `# Hello VCC\n## Subtitle\n- Point A\n- Point B\nIntro line\n---\n# Second\nBody text`;
  const slides = parseSlides(md);
  assert.equal(slides.length, 2);
  assert.deepStrictEqual(slides[0], {
    title: 'Hello VCC',
    subtitle: 'Subtitle',
    bullets: ['Point A', 'Point B'],
    paragraphs: ['Intro line'],
  });
  assert.equal(slides[1]?.title, 'Second');
  assert.deepStrictEqual(slides[1]?.paragraphs, ['Body text']);
});

test('[TC-SLD-02] Fallback title and blank slides', () => {
  const slides = parseSlides('---\n\n- Just a bullet\n---\n   \n');
  assert.equal(slides.length, 1);
  assert.equal(slides[0]?.title, 'Untitled Slide');
  assert.deepStrictEqual(slides[0]?.bullets, ['Just a bullet']);
});
