# Conway's Game of Life

A **Conway's Game of Life simulator** (TypeScript, zero external dependencies) with both framed Unicode terminal snapshots and a playable interactive HTML5 canvas ([out/life.html](out/life.html)).

## Live Output Preview

![Conway's Game of Life Playable Canvas](out/preview.png)

## Architecture at a Glance

- `gnd/arch.gnd.md` (`language: typescript`) — Enforces `[INV-LIFE-01]` (immutable grid stepping) and `[INV-LIFE-02]` (toroidal edge wrapping).
- `gnd/engine` — Exposes `export` `step-grid` and encapsulates `internal` `count-neighbors` (nested call inside the module boundary).
- `gnd/visual` (`depends: engine`) — Formats Unicode frames (`render-ascii`) and builds the standalone interactive browser player (`render-life-html`).

## Run the App

```bash
node examples/game-of-life/demo.ts
```

This prints Glider evolution frames directly in the terminal and writes a playable 20×20 interactive canvas to [out/life.html](out/life.html) (click any cell to toggle, Play/Pause, Step, Clear, or Reset Glider).

## Running Output

```text
Gen 0 (live: 5)
┌────────────────┐
│················│
│····██··········│
│······██········│
│··██████········│
│················│
│················│
│················│
│················│
└────────────────┘

Gen 2 (live: 5)
┌────────────────┐
│················│
│················│
│······██········│
│··██··██········│
│····████········│
│················│
│················│
│················│
└────────────────┘

Gen 4 (live: 5)
┌────────────────┐
│················│
│················│
│······██········│
│········██······│
│····██████······│
│················│
│················│
│················│
└────────────────┘

Interactive playable canvas saved -> examples/game-of-life/out/life.html
```

## Run Tests

```bash
node --test examples/game-of-life/tests/*.test.ts
```
