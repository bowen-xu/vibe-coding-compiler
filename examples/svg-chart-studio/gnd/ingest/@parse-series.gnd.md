---
kind: algorithm
id: svg-chart-studio/ingest/parse-series
module: svg-chart-studio/ingest
target: src/ingest/parse-series
limits:
  maxLines: 60
---

## Signature
- Input: `csv: String`
- Output: `List<DataPoint>`
- Effects: None (pure function).

## Steps
1. Split `csv` into trimmed non-empty lines.
2. Skip the first line if its second column does not parse as a finite number (header row such as `month,requests`).
3. For each remaining line with `label,rawValue`:
   - Parse `rawValue` as a number.
   - Keep the entry only if `label` is non-empty and the parsed `value` is finite.
4. Return the ordered `List<DataPoint>`.

## TestSuites

### Suite: `ingest` -> `tests/parse-series.test.ts`
- `[TC-CSV-01]` Parses headered CSV: Skips header line and extracts finite `{ label, value }` points in order.
- `[TC-CSV-02]` Filters malformed rows: Drops blank lines, `NaN`, `Infinity`, and non-numeric values safely.
