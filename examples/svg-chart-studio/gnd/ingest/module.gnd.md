---
kind: module
id: svg-chart-studio/ingest
target: src/ingest/
---

## Responsibility
Parses two-column `label,value` CSV text into clean, finite numeric data points (inherits `typescript`).
- Non-Goal: Must not render SVG markup or compute chart coordinates.

## Data
- `export` `DataPoint`: `{ label: string; value: number }`.

## Grounding
- Algorithms:
  - `export` [parse-series](./parse-series.gnd.md): Parses CSV rows into validated `DataPoint[]`.
