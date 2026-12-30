---
kind: algorithm
id: svg-chart-studio/chart/render-svg-chart
module: svg-chart-studio/chart
target: src/chart/render-svg-chart
limits:
  maxLines: 120
---

## Signature
- Input: `title: String`, `points: List<ChartPoint>`
- Output: `String` (valid XML SVG document)
- Effects: None (pure function).

## Steps
1. Filter `points` to entries with non-empty `label` and finite numeric `value` without mutating input; if empty, return a clean empty-state `<svg>` card.
2. Compute `meanValue`, `maxValue`, and `peakLabel`; XML-escape `title` and every point label.
3. Map each point onto a `760x380` viewport with rounded vertical bars, a connecting trend `<polyline>`, circular data markers, value labels, a dashed horizontal mean reference line, and header KPI summary text.
4. Return the complete standalone `<svg xmlns="http://www.w3.org/2000/svg" ...>...</svg>` document.

## TestSuites

### Suite: `svg-chart` -> `tests/test_render_svg_chart.py`
- `[TC-SVG-01]` Renders bars, trend line, and mean badge: Valid 4-point series produces valid `<svg>` with `<rect>`, `<polyline>`, escaped title, and zero `NaN` tokens.
- `[TC-SVG-02]` Handles empty or non-finite input: Empty or `NaN`-only series returns an empty-state `<svg>` safely without mutating input.
