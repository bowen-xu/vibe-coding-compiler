import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDeckHtml } from './src/renderer/build-deck-html.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });

const sampleDeck = `# Grounded Vibe Coding
## Keeping Architecture Crystal Clear at Every Scale
Built from structured .gnd.md specifications and compiled into clean TypeScript.
- Zero external dependencies or CDNs
- Press ArrowLeft / ArrowRight or Space to navigate
---
# Why Modular Architecture Matters
## Three Acyclic Modules in This Deck
- parser: Splits Markdown into typed slides
- theme: Supplies midnight & paper CSS tokens
- renderer: Escapes content and builds the interactive HTML file
---
# Verified End-to-End
## 1:1 Test Accountability
- Every algorithm maps to real tests with [TC-xxx] IDs
- XSS injection is blocked by inherited root invariant [INV-SLIDE-01]`;

const { html, slideCount } = buildDeckHtml(sampleDeck, 'midnight');
const outFile = join(outDir, 'deck.html');
writeFileSync(outFile, html, 'utf8');
console.log(`Generated ${slideCount}-slide interactive deck -> ${outFile} (${html.length} bytes)`);
