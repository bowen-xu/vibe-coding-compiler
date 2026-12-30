---
kind: module
id: game-of-life/engine
target: src/engine/
limits:
  maxAlgorithms: 4
---

## Responsibility
Evolves a 2D boolean cellular grid one generation at a time under Conway's B3/S23 rules with toroidal wrapping.
- Non-Goal: Must not emit terminal strings, ANSI codes, or HTML markup.

## Data
- `export` `Grid`: `List<List<Bool>>` (rectangular `rows x cols` matrix where `true` denotes a live cell).

## Grounding
- Algorithms:
  - `export` [step-grid](./@step-grid.gnd.md): Computes the next generation grid immutably.
  - `internal` [count-neighbors](./@count-neighbors.gnd.md): Counts live Moore neighbors around `(row, col)` with toroidal wrap.
