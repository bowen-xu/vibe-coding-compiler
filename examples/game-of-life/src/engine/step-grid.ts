import { countNeighbors } from './count-neighbors.ts';
import type { Grid } from './count-neighbors.ts';

export type { Grid };

export function stepGrid(grid: Grid): Grid {
  return grid.map((row, r) =>
    row.map((alive, c) => {
      const neighbors = countNeighbors(grid, r, c);
      if (alive) return neighbors === 2 || neighbors === 3;
      return neighbors === 3;
    }),
  );
}
