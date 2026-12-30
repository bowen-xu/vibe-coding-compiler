---
kind: module
id: svg-chart-studio
target: src/
language: typescript
---

## Responsibility
Polyglot data-to-SVG chart generator: TypeScript parses and cleans CSV metrics, while Python (`language: python` override) computes summary statistics and renders a crisp, embeddable vector SVG chart (`out/chart.svg`).
- Non-Goal: Must not depend on third-party plotting libraries or external headless browsers.

## Invariants
- [INV-CHART-01] Input arrays and raw CSV strings must never be mutated in place.
- [INV-CHART-02] Non-finite or malformed data points must be filtered safely so generated SVG coordinates never contain `NaN` or `Infinity`.

## Grounding
- Submodules:
  - [ingest](./ingest/module.gnd.md): TypeScript CSV parser (inherits `typescript` from `arch.gnd.md`).
  - [chart](./chart/module.gnd.md): Python SVG chart renderer (overrides `language: python`).
