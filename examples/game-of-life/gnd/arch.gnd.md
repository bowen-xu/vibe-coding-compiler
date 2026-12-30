---
kind: module
id: game-of-life
target: src/
language: typescript
---

## Responsibility
Conway's Game of Life simulator with both ASCII/Unicode terminal animation frames and a standalone playable HTML canvas (`out/life.html`), demonstrating `export`/`internal` encapsulation, nested algorithms, and inherited immutability invariants.
- Non-Goal: Must not rely on external game engines or canvas libraries.

## Invariants
- [INV-LIFE-01] Grid evolution must be strictly pure and immutable; never mutate the caller's 2D grid array in place.
- [INV-LIFE-02] Grid coordinates wrap toroidally (`(x + width) % width`) so patterns like gliders travel seamlessly across edges.

## Grounding
- Submodules:
  - [engine](./engine/module.gnd.md): Core cellular automaton step logic with encapsulated neighbor counting.
  - [visual](./visual/module.gnd.md): Renders grids to Unicode terminal blocks and an interactive single-file HTML canvas.
