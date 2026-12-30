import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import peggy from 'peggy';

const ROOT = resolve(import.meta.dirname, '..');
const GRAMMAR_PATH = join(ROOT, 'grammar', 'gnd.peggy');
const OUTPUT_PATH = join(ROOT, 'src', 'core', 'generated', 'gnd-parser.mjs');

export function buildGrammar(): void {
  const grammarSource = readFileSync(GRAMMAR_PATH, 'utf8');
  const parserSource = peggy.generate(grammarSource, {
    output: 'source',
    format: 'es',
    grammarSource: 'grammar/gnd.peggy',
  });
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, parserSource, 'utf8');
}

const isDirect =
  process.argv[1] && process.argv[1].endsWith('build-grammar.ts');

if (isDirect) {
  buildGrammar();
  console.log('Generated src/core/generated/gnd-parser.mjs from grammar/gnd.peggy.');
}
