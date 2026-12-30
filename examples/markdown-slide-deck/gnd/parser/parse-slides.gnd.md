---
kind: algorithm
id: markdown-slide-deck/parser/parse-slides
module: markdown-slide-deck/parser
target: src/parser/parse-slides.ts
limits:
  maxLines: 80
---

## Signature
- Input: `markdown: string`
- Output: `Slide[]`
- Effects: None (pure function).

## Steps
1. Normalize CRLF and split input on lines containing only `---` (ignoring empty trailing/leading chunks).
2. For each slide chunk, scan non-empty lines:
   - `# <text>` -> set `title` (if unset).
   - `## <text>` -> set `subtitle` (if unset).
   - `- <text>` -> append to `bullets`.
   - Other non-empty lines -> append to `paragraphs`.
3. Default `title` to `"Untitled Slide"` when a non-empty chunk has no `#` heading.
4. Return the ordered `Slide[]`.

## TestSuites

### Suite: `parser` -> `tests/parse-slides.test.ts`
- `[TC-SLD-01]` Multi-slide parsing: Splits 2 slides on `---` and extracts `#` title, `##` subtitle, `- ` bullets, and paragraphs.
- `[TC-SLD-02]` Fallback title and blank slides: Ignores empty chunks and assigns `"Untitled Slide"` when `#` heading is omitted.
