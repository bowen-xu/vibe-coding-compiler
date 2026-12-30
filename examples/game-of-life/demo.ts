import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stepGrid } from './src/engine/step-grid.ts';
import type { Grid } from './src/engine/step-grid.ts';
import { renderAscii } from './src/visual/render-ascii.ts';
import { renderLifeHtml } from './src/visual/render-life-html.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });

// 8x8 toroidal grid seeded with a classic Glider
const grid: Grid = Array.from({ length: 8 }, () => Array<boolean>(8).fill(false));
grid[1]![2] = true;
grid[2]![3] = true;
grid[3]![1] = true;
grid[3]![2] = true;
grid[3]![3] = true;

let current = grid;
for (let gen = 0; gen <= 4; gen += 1) {
  if (gen === 0 || gen === 2 || gen === 4) {
    console.log(renderAscii(current, gen));
    console.log('');
  }
  current = stepGrid(current);
}

// Also export a 20x20 playable interactive HTML canvas
const largeGrid: Grid = Array.from({ length: 20 }, () => Array<boolean>(20).fill(false));
largeGrid[2]![3] = true;
largeGrid[3]![4] = true;
largeGrid[4]![2] = true;
largeGrid[4]![3] = true;
largeGrid[4]![4] = true;

const htmlFile = join(outDir, 'life.html');
writeFileSync(htmlFile, renderLifeHtml(largeGrid, "Conway's Game of Life — Glider"), 'utf8');
console.log(`Interactive playable canvas saved -> ${htmlFile}`);
