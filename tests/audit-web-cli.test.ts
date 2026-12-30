import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runCli } from '../src/cli.ts';
import { compileWorkspace } from '../src/core/index.ts';
import { createWebRouteResolver } from '../src/web/server.ts';

const EXAMPLES_ROOT = resolve(import.meta.dirname, '..', 'examples');
const SLIDE_EXAMPLE = join(EXAMPLES_ROOT, 'markdown-slide-deck');

test('all three bundled examples pass full code audit with zero errors and zero language-leakage warnings', () => {
  for (const name of ['markdown-slide-deck', 'svg-chart-studio', 'game-of-life']) {
    const res = compileWorkspace(join(EXAMPLES_ROOT, name), { audit: true });
    assert.equal(res.ok, true, `${name} failed: ${JSON.stringify(res.diagnostics, null, 2)}`);
    assert.equal(
      res.diagnostics.length,
      0,
      `${name} had unexpected diagnostics: ${JSON.stringify(res.diagnostics, null, 2)}`,
    );
    assert.ok(res.audit?.ok, `${name} audit not ok`);
  }
});

test('code audit catches maxLines bloat, illegal imports, skipped/missing/shallow tests', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-audit-'));
  try {
    mkdirSync(join(dir, 'gnd', 'a'), { recursive: true });
    mkdirSync(join(dir, 'gnd', 'b'), { recursive: true });
    mkdirSync(join(dir, 'src', 'a'), { recursive: true });
    mkdirSync(join(dir, 'src', 'b'), { recursive: true });
    mkdirSync(join(dir, 'tests'), { recursive: true });

    writeFileSync(
      join(dir, 'gnd', 'arch.gnd'),
      `---
kind: module
id: mod
target: src/
language: typescript
---
## Responsibility
Root.
## Grounding
- Submodules:
  - [a](./a/module.gnd): A.
  - [b](./b/module.gnd): B.
`,
    );
    writeFileSync(
      join(dir, 'gnd', 'a', 'module.gnd'),
      `---
kind: module
id: mod/a
target: src/a/
---
## Responsibility
A.
## Grounding
- Algorithms:
  - \`export\` [a1](./@a1.gnd): A1.
`,
    );
    writeFileSync(
      join(dir, 'gnd', 'a', '@a1.gnd'),
      `---
kind: algorithm
id: mod/a/a1
module: mod/a
target: src/a/a1.ts
limits:
  maxLines: 5
---
## Description
Test algorithm.
## Signature
- Input: x
- Output: y
## Examples
- Input: 1
- Output: 1
## Steps
1. Return x.
## TestSuites
### Suite: \`s\` -> \`tests/a1\`
- \`[TC-1]\` Skipped case: a -> b
- \`[TC-2]\` Shallow case: a -> b
- \`[TC-3]\` Missing case: a -> b
`,
    );
    writeFileSync(
      join(dir, 'gnd', 'b', 'module.gnd'),
      `---
kind: module
id: mod/b
target: src/b/
---
## Responsibility
B.
## Grounding
- Algorithms:
  - \`export\` [b1](./@b1.gnd): B1.
`,
    );
    writeFileSync(
      join(dir, 'gnd', 'b', '@b1.gnd'),
      `---
kind: algorithm
id: mod/b/b1
module: mod/b
target: src/b/b1.ts
---
## Description
Test algorithm.
## Signature
- Input: x
- Output: x
## Examples
- Input: 1
- Output: 1
## Steps
1. Return x.
## TestSuites
### Suite: \`s\` -> \`tests/b1\`
- \`[TC-B1]\` Ok: a -> a
`,
    );

    // Violates maxLines (>5) AND illegally imports mod/b without depends
    writeFileSync(
      join(dir, 'src', 'a', 'a1.ts'),
      `import { b1 } from '../b/b1.ts';
export function a1(x: number) {
  const y = b1(x);
  const z = y + 1;
  const w = z + 2;
  return w;
}
`,
    );
    writeFileSync(join(dir, 'src', 'b', 'b1.ts'), 'export const b1 = (x: number) => x;\n');

    // Anti-cheat traps: TC-1 skipped, TC-2 shallow (no assertion), TC-3 missing
    writeFileSync(
      join(dir, 'tests', 'a1.test.ts'),
      `import test from 'node:test';
import assert from 'node:assert/strict';

test.skip('[TC-1] Skipped case', () => {
  assert.equal(1, 1);
});

test('[TC-2] Shallow case', () => {
  const noop = 1 + 1;
  console.log(noop);
});
`,
    );
    writeFileSync(
      join(dir, 'tests', 'b1.test.ts'),
      `import test from 'node:test';
import assert from 'node:assert/strict';
test('[TC-B1] Ok', () => { assert.equal(1, 1); });
`,
    );

    const res = compileWorkspace(dir, { audit: true });
    assert.equal(res.ok, false);
    const codes = new Set(res.diagnostics.map((d) => d.code));
    assert.ok(codes.has('ERR_SPLIT_REQUIRED'));
    assert.ok(codes.has('ERR_ILLEGAL_CODE_IMPORT'));
    assert.ok(codes.has('ERR_SKIPPED_TESTCASE'));
    assert.ok(codes.has('ERR_SHALLOW_TESTCASE'));
    assert.ok(codes.has('ERR_MISSING_TESTCASE_IMPL'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('WebUI route resolver serves HTML and live graph/slice/impact APIs', () => {
  const resolveRoute = createWebRouteResolver({
    rootDir: SLIDE_EXAMPLE,
    audit: true,
  });

  const htmlRes = resolveRoute('/');
  assert.equal(htmlRes.statusCode, 200);
  assert.ok(htmlRes.body.includes('Architecture Graph'));

  const graphRes = resolveRoute('/api/graph');
  assert.equal(graphRes.statusCode, 200);
  const payload = JSON.parse(graphRes.body) as {
    ok: boolean;
    graph: { modules: Record<string, unknown> };
    plan: { levels: unknown[] };
  };
  assert.equal(payload.ok, true);
  assert.ok(payload.graph.modules['markdown-slide-deck/renderer']);
  assert.equal(payload.plan.levels.length, 3);

  const sliceRes = resolveRoute(
    `/api/slice?id=${encodeURIComponent('markdown-slide-deck/renderer/build-deck-html')}`,
  );
  assert.equal(sliceRes.statusCode, 200);
  const slice = JSON.parse(sliceRes.body) as { writeFence: string[] };
  assert.deepStrictEqual(slice.writeFence, [
    'src/renderer/build-deck-html.ts',
    'tests/build-deck-html.test.ts',
  ]);

  const impactRes = resolveRoute(
    `/api/impact?id=${encodeURIComponent('markdown-slide-deck/parser')}`,
  );
  assert.equal(impactRes.statusCode, 200);

  const notFoundRes = resolveRoute('/api/unknown');
  assert.equal(notFoundRes.statusCode, 404);
});

test('CLI check and audit return exit code 0 on all examples', async () => {
  const origLog = console.log;
  console.log = () => {};
  try {
    for (const name of ['markdown-slide-deck', 'svg-chart-studio', 'game-of-life']) {
      const dir = join(EXAMPLES_ROOT, name);
      assert.equal(await runCli(['check', dir, '--json']), 0);
      assert.equal(await runCli(['audit', dir, '--json']), 0);
      assert.equal(await runCli(['plan', dir, '--json']), 0);
    }
  } finally {
    console.log = origLog;
  }
});
