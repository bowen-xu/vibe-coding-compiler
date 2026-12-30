import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGndSpec } from '../src/core/parser.ts';

test('parses valid module spec cleanly', () => {
  const md = `---
kind: module
id: app/core
target: src/core/
depends:
  - app/shared
limits:
  maxAlgorithms: 5
---

## Responsibility
Core orchestration logic.
- Non-Goal: No UI logic.

## Data
- \`export\` \`State\`: Shared state object.
- \`internal\` \`Cache\`: Local cache.

## Invariants
- [INV-01] No cycles allowed.

## Grounding
- Submodules:
  - [sub](./sub/module.gnd.md): Child module.
- Algorithms:
  - \`export\` [run](./run.gnd.md): Main runner.
  - \`internal\` [helper](./helper.gnd.md): Helper fn.
`;

  const result = parseGndSpec(md, '/repo/core/module.gnd.md', 'core/module.gnd.md');
  assert.equal(result.diagnostics.length, 0);
  assert.ok(result.spec && result.spec.kind === 'module');
  assert.equal(result.spec.id, 'app/core');
  assert.deepStrictEqual(result.spec.depends, ['app/shared']);
  assert.equal(result.spec.limits.maxAlgorithms, 5);
  assert.deepStrictEqual(result.spec.nonGoals, ['No UI logic.']);
  assert.equal(result.spec.data.length, 2);
  assert.equal(result.spec.invariants[0]?.id, 'INV-01');
  assert.equal(result.spec.submodules.length, 1);
  assert.equal(result.spec.algorithms.length, 2);
  assert.equal(result.spec.algorithms[0]?.visibility, 'export');
  assert.equal(result.spec.algorithms[1]?.visibility, 'internal');
});

test('rejects algorithm missing visibility, TestSuites, and duplicate TC IDs', () => {
  const badMod = `---
kind: module
id: app/bad
target: src/bad/
---

## Responsibility
Bad module.

## Grounding
- Algorithms:
  - [no-vis](./a.gnd.md): Missing visibility marker.
`;
  const modRes = parseGndSpec(badMod, '/repo/bad/module.gnd.md', 'bad/module.gnd.md');
  assert.ok(modRes.diagnostics.some((d) => d.code === 'ERR_MISSING_VISIBILITY'));

  const badAlg = `---
kind: algorithm
id: app/bad/a
module: app/bad
target: src/bad/a.ts
---

## Signature
- Input: x
- Output: y

## Steps
1. Call [other](./other.gnd.md).

## TestSuites

### Suite: \`s1\` -> \`tests/a.test.ts\`
- \`[TC-01]\` First: a -> b
- \`[TC-01]\` Dup: c -> d
`;
  const algRes = parseGndSpec(badAlg, '/repo/bad/a.gnd.md', 'bad/a.gnd.md');
  assert.ok(algRes.diagnostics.some((d) => d.code === 'ERR_DUPLICATE_TESTCASE'));
  assert.ok(algRes.spec && algRes.spec.kind === 'algorithm');
  assert.equal(algRes.spec.callLinks.length, 1);
  assert.equal(algRes.spec.callLinks[0]?.link, './other.gnd.md');
});

test('PEG grammar handles hyphenated suite names, inline limits, and ignores links inside code fences', () => {
  const md = `---
kind: algorithm
id: app/core/run
module: app/core
target: src/core/run.ts
limits: { maxLines: 120 }
---

## Signature
- Input: req
- Output: res

## Steps
1. Invoke [helper](./helper.gnd.md).
\`\`\`markdown
## FakeSection
[not-a-call](./fake.gnd.md)
\`\`\`
2. Return output.

## TestSuites

### Suite: \`abort-and-error\` -> \`tests/run.abort.test.ts\`
- \`[TC-RUN-01]\` Handles abort: signal fires -> returns canceled.
`;
  const res = parseGndSpec(md, '/repo/core/run.gnd.md', 'core/run.gnd.md');
  assert.equal(res.diagnostics.length, 0, JSON.stringify(res.diagnostics));
  assert.ok(res.spec && res.spec.kind === 'algorithm');
  assert.equal(res.spec.limits.maxLines, 120);
  assert.deepStrictEqual(res.spec.callLinks.map((l) => l.link), ['./helper.gnd.md']);
  assert.equal(res.spec.testSuites[0]?.name, 'abort-and-error');
  assert.equal(res.spec.testSuites[0]?.target, 'tests/run.abort.test.ts');
  assert.equal(res.spec.testSuites[0]?.cases[0]?.id, 'TC-RUN-01');
});

test('PEG grammar reports missing or unclosed frontmatter', () => {
  const missing = parseGndSpec('## Responsibility\nNo frontmatter.\n', '/a.gnd.md', 'a.gnd.md');
  assert.ok(missing.diagnostics.some((d) => d.code === 'ERR_MISSING_FRONTMATTER'));

  const unclosed = parseGndSpec('---\nkind: module\nid: x\n', '/b.gnd.md', 'b.gnd.md');
  assert.ok(unclosed.diagnostics.some((d) => d.code === 'ERR_UNCLOSED_FRONTMATTER'));
});
