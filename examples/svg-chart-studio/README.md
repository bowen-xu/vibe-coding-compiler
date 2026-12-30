# SVG Chart Studio (TypeScript + Python)

A **polyglot CSV-to-SVG chart generator** (TypeScript + Python, zero external dependencies) authored in a single GND architecture tree and compiled with VCC.

TypeScript parses and cleans raw CSV metrics (dropping headers and malformed rows), then pipes the clean series to Python (configured via `language: python` override) to compute mean/peak statistics and render a crisp, embeddable dark-slate vector SVG chart.

## Live Generated Output

![Team Sprint Velocity Chart](out/chart.svg)

## Architecture at a Glance

- `gnd/arch.gnd.md` (`language: typescript`) — Sets workspace default language and enforces `[INV-CHART-01]` (immutability) and `[INV-CHART-02]` (no `NaN`/`Infinity` coordinates).
- `gnd/ingest` (inherits `typescript`) — Parses `label,value` CSV rows into finite `DataPoint[]`.
- `gnd/chart` (overrides `language: python`) — Computes summary KPIs and renders a 760×380 vector SVG combining rounded gradient bars, a trend polyline, and a dashed mean reference line.

## Run the App

```bash
node examples/svg-chart-studio/demo.ts
```

Console output:

```text
Parsed 7 valid points in TypeScript -> rendered SVG via Python -> examples/svg-chart-studio/out/chart.svg (4445 bytes)
```

The generated vector chart is written to [out/chart.svg](out/chart.svg) (displayed above).

## Run Tests

```bash
node --test examples/svg-chart-studio/tests/*.test.ts
python3 -m unittest discover -s examples/svg-chart-studio/tests -v
```
