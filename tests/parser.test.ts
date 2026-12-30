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

## Invariants
- [INV-01] No cycles allowed.

## Grounding
- Submodules:
  - [sub](./sub/module.gnd): Child module.
- DataStructures:
  - \`export\` [State](./#state.gnd): Shared state structure.
  - \`internal\` [Cache](./#cache.gnd): Local cache entry.
- Algorithms:
  - \`export\` [run](./@run.gnd): Main runner.
  - \`internal\` [helper](./@helper.gnd): Helper fn.
`;

  const result = parseGndSpec(md, '/repo/core/module.gnd', 'core/module.gnd');
  assert.equal(result.diagnostics.length, 0);
  assert.ok(result.spec && result.spec.kind === 'module');
  assert.equal(result.spec.id, 'app/core');
  assert.deepStrictEqual(result.spec.depends, ['app/shared']);
  assert.equal(result.spec.limits.maxAlgorithms, 5);
  assert.deepStrictEqual(result.spec.nonGoals, ['No UI logic.']);
  assert.equal(result.spec.invariants[0]?.id, 'INV-01');
  assert.equal(result.spec.submodules.length, 1);
  assert.equal(result.spec.dataStructures.length, 2);
  assert.equal(result.spec.dataStructures[0]?.visibility, 'export');
  assert.equal(result.spec.dataStructures[1]?.visibility, 'internal');
  assert.equal(result.spec.algorithms.length, 2);
  assert.equal(result.spec.algorithms[0]?.visibility, 'export');
  assert.equal(result.spec.algorithms[1]?.visibility, 'internal');
});

test('parses kind: data-structure cleanly and rejects deprecated ## Data in module.gnd', () => {
  const dsMd = `---
kind: data-structure
id: app/core/state
module: app/core
target: src/core/state
---

## Description
Shared runtime state.

## Fields
- \`step\` (\`Int\`): Current step index.
- \`cache\` ([Cache](./#cache.gnd)): Reference to nested cache structure.

## Invariants
- [INV-STATE-01] Step must be non-negative.
`;
  const dsRes = parseGndSpec(dsMd, '/repo/core/#state.gnd', 'core/#state.gnd');
  assert.equal(dsRes.diagnostics.length, 0, JSON.stringify(dsRes.diagnostics));
  assert.ok(dsRes.spec && dsRes.spec.kind === 'data-structure');
  assert.equal(dsRes.spec.fields.length, 2);
  assert.equal(dsRes.spec.fields[0]?.name, 'step');
  assert.equal(dsRes.spec.fields[0]?.typeExpr, 'Int');
  assert.equal(dsRes.spec.refLinks.length, 1);
  assert.equal(dsRes.spec.refLinks[0]?.link, './#cache.gnd');

  const legacyMod = `---
kind: module
id: app/legacy
target: src/legacy/
---

## Responsibility
Old module with inline Data section.

## Data
- \`export\` \`OldType\`: Legacy inline data.

## Grounding
- Algorithms:
  - \`export\` [run](./@run.gnd): Runner.
`;
  const legacyRes = parseGndSpec(legacyMod, '/repo/legacy/module.gnd', 'legacy/module.gnd');
  assert.ok(legacyRes.diagnostics.some((d) => d.code === 'ERR_DEPRECATED_DATA_SECTION'));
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
  - [no-vis](./@a.gnd): Missing visibility marker.
`;
  const modRes = parseGndSpec(badMod, '/repo/bad/module.gnd', 'bad/module.gnd');
  assert.ok(modRes.diagnostics.some((d) => d.code === 'ERR_MISSING_VISIBILITY'));

  const badAlg = `---
kind: algorithm
id: app/bad/a
module: app/bad
target: src/bad/a.ts
---

## Description
Bad algorithm with duplicate test case IDs.

## Signature
- Input: x
- Output: y

## Examples
- Input: \`x = 1\`
- Output: \`1\`

## Steps
1. Call [other](./@other.gnd).

## TestSuites

### Suite: \`s1\` -> \`tests/a\`
- \`[TC-01]\` First: a -> b
- \`[TC-01]\` Dup: c -> d
`;
  const algRes = parseGndSpec(badAlg, '/repo/bad/@a.gnd', 'bad/@a.gnd');
  assert.ok(algRes.diagnostics.some((d) => d.code === 'ERR_DUPLICATE_TESTCASE'));
  assert.ok(algRes.spec && algRes.spec.kind === 'algorithm');
  assert.equal(algRes.spec.callLinks.length, 1);
  assert.equal(algRes.spec.callLinks[0]?.link, './@other.gnd');
});

test('PEG grammar handles hyphenated suite names, inline limits, and ignores links inside code fences', () => {
  const md = `---
kind: algorithm
id: app/core/run
module: app/core
target: src/core/run.ts
limits: { maxLines: 120 }
---

## Description
Main runner algorithm.

## Signature
- Input: req
- Output: res

## Examples
- Input: \`req = "ping"\`
- Output: \`"pong"\`

## Steps
1. Invoke [helper](./@helper.gnd).
\`\`\`markdown
## FakeSection
[not-a-call](./@fake.gnd)
\`\`\`
2. Return output.

## TestSuites

### Suite: \`abort-and-error\` -> \`tests/run.abort\`
- \`[TC-RUN-01]\` Handles abort: signal fires -> returns canceled.
`;
  const res = parseGndSpec(md, '/repo/core/@run.gnd', 'core/@run.gnd');
  assert.equal(res.diagnostics.length, 0, JSON.stringify(res.diagnostics));
  assert.ok(res.spec && res.spec.kind === 'algorithm');
  assert.equal(res.spec.examples.length, 1);
  assert.equal(res.spec.examples[0]?.input, '`req = "ping"`');
  assert.equal(res.spec.examples[0]?.output, '`\"pong\"`');
  assert.equal(res.spec.limits.maxLines, 120);
  assert.deepStrictEqual(res.spec.callLinks.map((l) => l.link), ['./@helper.gnd']);
  assert.equal(res.spec.testSuites[0]?.name, 'abort-and-error');
  assert.equal(res.spec.testSuites[0]?.target, 'tests/run.abort');
  assert.equal(res.spec.testSuites[0]?.cases[0]?.id, 'TC-RUN-01');
});

test('PEG grammar reports missing or unclosed frontmatter', () => {
  const missing = parseGndSpec('## Responsibility\nNo frontmatter.\n', '/a.gnd', 'a.gnd');
  assert.ok(missing.diagnostics.some((d) => d.code === 'ERR_MISSING_FRONTMATTER'));

  const unclosed = parseGndSpec('---\nkind: module\nid: x\n', '/b.gnd', 'b.gnd');
  assert.ok(unclosed.diagnostics.some((d) => d.code === 'ERR_UNCLOSED_FRONTMATTER'));

  const missingDesc = parseGndSpec(
    `---
kind: algorithm
id: app/core/no-desc
module: app/core
target: src/core/no-desc
---
## Signature
- Input: x
- Output: y
## Steps
1. Return x.
## TestSuites
### Suite: \`s\` -> \`tests/no-desc\`
- \`[TC-1]\` Ok: x -> x
`,
    '/repo/core/@no-desc.gnd',
    'core/@no-desc.gnd',
  );
  assert.ok(missingDesc.diagnostics.some((d) => d.code === 'ERR_MISSING_SECTION' && d.message.includes('## Description')));
  assert.ok(missingDesc.diagnostics.some((d) => d.code === 'ERR_MISSING_SECTION' && d.message.includes('## Examples')));
});
