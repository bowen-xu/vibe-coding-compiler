---
kind: module
id: markdown-slide-deck/parser
target: src/parser/
---

## Responsibility
Parses `---`-delimited Markdown text into structured slide objects (title, subtitle, bullet items, and paragraphs).
- Non-Goal: Must not emit raw HTML strings or CSS styles.

## Data
- `export` `Slide`: `{ title: string; subtitle?: string; bullets: string[]; paragraphs: string[] }`.

## Grounding
- Algorithms:
  - `export` [parse-slides](./parse-slides.gnd.md): Splits raw Markdown into an ordered array of `Slide` objects.
