import type { Grid } from '../engine/step-grid.ts';

export function renderAscii(grid: Grid, generation: number): string {
  const cols = grid[0]?.length ?? 0;
  let live = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell) live += 1;
    }
  }
  const bar = '─'.repeat(cols * 2);
  const body = grid
    .map((row) => `│${row.map((cell) => (cell ? '██' : '··')).join('')}│`)
    .join('\n');
  return `Gen ${generation} (live: ${live})\n┌${bar}┐\n${body}\n└${bar}┘`;
}
