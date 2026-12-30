import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSeries } from '../src/ingest/parse-series.ts';

test('[TC-CSV-01] Parses headered CSV', () => {
  const csv = 'month,latency\nJan,120\nFeb,95.5\nMar,88\n';
  assert.deepStrictEqual(parseSeries(csv), [
    { label: 'Jan', value: 120 },
    { label: 'Feb', value: 95.5 },
    { label: 'Mar', value: 88 },
  ]);
});

test('[TC-CSV-02] Filters malformed rows', () => {
  const csv = 'label,val\nA,10\nB,NaN\nC,Infinity\n,20\nD,bad\nE,30\n';
  assert.deepStrictEqual(parseSeries(csv), [
    { label: 'A', value: 10 },
    { label: 'E', value: 30 },
  ]);
});
