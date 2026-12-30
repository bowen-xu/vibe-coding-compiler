---
kind: module
id: game-of-life/visual
target: src/visual/
depends:
  - game-of-life/engine
---

## Responsibility
Formats `Grid` snapshots for crisp Unicode terminal display and generates a standalone interactive HTML player (`out/life.html`).
- Non-Goal: Must not duplicate Conway neighbor-counting rules in TypeScript renderers.

## Grounding
- Algorithms:
  - `export` [render-ascii](./@render-ascii.gnd.md): Renders a grid to framed Unicode blocks (`██` / `··`) for terminal inspection.
  - `export` [render-life-html](./@render-life-html.gnd.md): Generates a self-contained playable HTML canvas seeded with an initial grid.
