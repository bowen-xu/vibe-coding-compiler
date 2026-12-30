---
kind: algorithm
id: svg-chart-studio/ingest/parse-series
module: svg-chart-studio/ingest
target: src/ingest/parse-series.ts
limits:
  maxLines: 60
---

## Signature
- Input: `csv: string`
- Output: `DataPoint[]`
- Effects: None (pure function).

## Steps
1. Split `csv` into trimmed non-empty lines.
2. Skip a header row if the first line's second column is not a finite number (e.g. `month,requests`).
3. For each remaining line with `label,rawValue`, parse `Number(rawValue)`; keep only entries with non-empty `label` and `Number.isFinite(value)`.
4. Return the ordered `DataPoint[]`.

## TestSuites

### Suite: `ingest` -> `tests/parse-series.test.ts`
- `[TC-CSV-01]` Parses headered CSV: Skips header line and extracts finite `{ label, value }` points in order.
- `[TC-CSV-02]` Filters malformed rows: Drops blank lines, `NaN`, `Infinity`, and non-numeric values safely.
