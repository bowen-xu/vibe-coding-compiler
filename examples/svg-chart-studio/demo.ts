import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSeries } from './src/ingest/parse-series.ts';

const here = dirname(fileURLToPath(import.meta.url));
const chartDir = join(here, 'src', 'chart');
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });

const rawCsv = `sprint,velocity_pts
S1,24
S2,31
S3,invalid
S4,38
S5,45
S6,42
S7,58
S8,64`;

const points = parseSeries(rawCsv);

const pyScript = [
  'import json, sys',
  `sys.path.insert(0, ${JSON.stringify(chartDir)})`,
  'from render_svg_chart import render_svg_chart',
  'payload = json.loads(sys.stdin.read())',
  'print(render_svg_chart(payload["title"], payload["points"]))',
].join('\n');

const svg = execFileSync('python3', ['-c', pyScript], {
  input: JSON.stringify({ title: 'Team Sprint Velocity (TS Ingest -> Python SVG)', points }),
  encoding: 'utf8',
});

const outFile = join(outDir, 'chart.svg');
writeFileSync(outFile, svg, 'utf8');
console.log(`Parsed ${points.length} valid points in TypeScript -> rendered SVG via Python -> ${outFile} (${svg.length} bytes)`);
