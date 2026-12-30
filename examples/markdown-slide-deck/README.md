# Markdown Slide Deck

A standalone **Markdown-to-HTML presentation generator** (TypeScript, zero external dependencies) authored in GND (`.gnd.md`) and compiled with VCC.

Give it a Markdown file separated by `---` and it outputs a single offline-ready HTML slide deck with keyboard navigation (`←` / `→` / `Space`), a top progress bar, clean `midnight` / `paper` themes, and built-in XSS escaping.

## Live Output Preview

![Markdown Slide Deck Preview](out/preview.png)

## Architecture at a Glance

- `gnd/arch.gnd.md` (`language: typescript`) — Enforces global invariants `[INV-SLIDE-01]` (HTML escaping) and `[INV-SLIDE-02]` (offline single-file output).
- `gnd/parser` — Splits Markdown into structured `Slide` objects.
- `gnd/theme` — Supplies `midnight` and `paper` CSS palettes.
- `gnd/renderer` (`depends: parser, theme`) — Escapes text and builds the interactive HTML presentation.

## Run the App

```bash
node examples/markdown-slide-deck/demo.ts
```

Then open [out/deck.html](out/deck.html) in any browser and press `←` / `→` or `Space` to step through the slides.

## Running Output

```text
Generated 3-slide interactive deck -> examples/markdown-slide-deck/out/deck.html (3452 bytes)
```

- **Input**: 3 Markdown slides separated by `---` (titles, subtitles, paragraphs, and bullet lists).
- **Output**: Self-contained [out/deck.html](out/deck.html) featuring:
  - Dark-slate `midnight` card canvas (`920px` centered viewport)
  - Live progress bar and `1 / 3` slide counter
  - Prev / Next buttons + `ArrowLeft` / `ArrowRight` / `Space` keyboard shortcuts
  - Zero external CDN requests

## Run Tests

```bash
node --test examples/markdown-slide-deck/tests/*.test.ts
```
