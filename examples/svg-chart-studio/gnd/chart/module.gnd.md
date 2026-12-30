---
kind: module
id: svg-chart-studio/chart
target: src/chart/
language: python
---

## Responsibility
Computes series statistics (mean, peak) and renders a publication-grade dark-slate vector SVG bar + trend line chart using Python standard library only.
- Non-Goal: Must not require matplotlib, Pillow, or external fonts.

## Data
- `export` `ChartPoint`: `dict` with keys `label` (str) and `value` (float).

## Grounding
- Algorithms:
  - `export` [render-svg-chart](./render-svg-chart.gnd.md): Renders a styled 760x380 SVG chart with bars, trend polyline, mean dashed line, and summary badges.
