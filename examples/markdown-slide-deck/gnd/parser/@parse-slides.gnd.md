---
kind: algorithm
id: markdown-slide-deck/parser/parse-slides
module: markdown-slide-deck/parser
target: src/parser/parse-slides
limits:
  maxLines: 80
---

## Signature
- Input: `markdown: String`
- Output: `List<Slide>`
- Effects: None (pure function).

## Steps
1. Normalize line endings to LF and split `markdown` on lines containing only `---` (discarding empty chunks).
2. For each slide chunk, scan non-empty trimmed lines:
   - Starts with `# ` and `title` unset -> set `title` to remainder.
   - Starts with `## ` and `subtitle` unset -> set `subtitle` to remainder.
   - Starts with `- ` -> append remainder to `bullets`.
   - Else -> append line to `paragraphs`.
3. If `title` is empty, default `title` to `"Untitled Slide"`.
4. Return the ordered `List<Slide>`.

## TestSuites

### Suite: `parser` -> `tests/parse-slides.test.ts`
- `[TC-SLD-01]` Multi-slide parsing: Splits 2 slides on `---` and extracts `#` title, `##` subtitle, `- ` bullets, and paragraphs.
- `[TC-SLD-02]` Fallback title and blank slides: Ignores empty chunks and assigns `"Untitled Slide"` when `#` heading is omitted.
