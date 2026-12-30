import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVccGraph,
  checkVccGraph,
  diffGraphs,
  parseGndSpec,
  searchGraph,
  sliceAlgorithmContext,
} from '../src/core/index.ts';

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

test('supports optional ## Notes across module, data-structure, and algorithm without false diagnostics', () => {
  const modRes = parseGndSpec(
    `---
kind: module
id: app
target: src/
language: typescript
---

## Responsibility
Root application module.

## Grounding
- DataStructures:
  - \`export\` [Item](./#item.gnd): Item record.
- Algorithms:
  - \`export\` [process](./@process.gnd): Processes an item.

## Notes
Architecture rationale: intentionally minimal; can later swap to async queues.
`,
    '/repo/arch.gnd',
    'arch.gnd',
  );
  const dsRes = parseGndSpec(
    `---
kind: data-structure
id: app/item
module: app
target: src/item
---

## Description
Represents a single item.

## Fields
- \`id\` (\`String\`): Unique identifier.

## Note
Keep serialized keys stable for backwards compatibility (e.g., JSON / Protobuf).
`,
    '/repo/#item.gnd',
    '#item.gnd',
  );
  const algRes = parseGndSpec(
    `---
kind: algorithm
id: app/process
module: app
target: src/process
---

## Description
Processes one Item and returns its normalized ID.

## Signature
- Input: \`item: Item\`
- Output: \`String\`
- Effects: None.

## Examples
- Input: \`{ id: "abc" }\`
- Output: \`"abc"\`

## Steps
1. Return \`item.id\`.

## TestSuites

### Suite: \`default\` -> \`tests/process\`
- \`[TC-PROC-01]\` Returns id: item -> item.id

## Notes
Freeform implementation remark: in TypeScript this may eventually integrate with \`Promise<T>\` or \`await\`, which should not trigger language-leakage warnings here.
`,
    '/repo/@process.gnd',
    '@process.gnd',
  );

  assert.equal(modRes.diagnostics.length, 0, JSON.stringify(modRes.diagnostics));
  assert.equal(dsRes.diagnostics.length, 0, JSON.stringify(dsRes.diagnostics));
  assert.equal(algRes.diagnostics.length, 0, JSON.stringify(algRes.diagnostics));
  assert.ok(modRes.spec && modRes.spec.kind === 'module');
  assert.ok(dsRes.spec && dsRes.spec.kind === 'data-structure');
  assert.ok(algRes.spec && algRes.spec.kind === 'algorithm');
  assert.match(modRes.spec.notes, /Architecture rationale/);
  assert.match(dsRes.spec.notes, /backwards compatibility/);
  assert.match(algRes.spec.notes, /Freeform implementation remark/);

  const graph = buildVccGraph('/repo', [modRes.spec, dsRes.spec, algRes.spec]);
  const diagnostics = checkVccGraph(graph);
  assert.equal(diagnostics.length, 0, JSON.stringify(diagnostics));

  const algSlice = sliceAlgorithmContext(graph, 'app/process');
  assert.ok(algSlice?.algorithm);
  assert.match(algSlice.algorithm.notes, /Freeform implementation remark/);
  assert.match(algSlice.owningModule?.notes ?? '', /Architecture rationale/);
  assert.match(algSlice.usedDataStructures[0]?.notes ?? '', /backwards compatibility/);

  const dsSlice = sliceAlgorithmContext(graph, 'app/item');
  assert.ok(dsSlice?.dataStructure);
  assert.match(dsSlice.dataStructure.notes, /backwards compatibility/);

  const hits = searchGraph(graph, { query: 'Protobuf' });
  assert.ok(hits.some((h) => h.kind === 'data-structure' && h.id === 'app/item'));

  // Editing notes should be detected as a non-breaking diff change
  const updatedAlgRes = parseGndSpec(
    algRes.spec.rawContent.replace('Freeform implementation remark', 'Updated remark'),
    '/repo/@process.gnd',
    '@process.gnd',
  );
  assert.ok(updatedAlgRes.spec);
  const graph2 = buildVccGraph('/repo', [modRes.spec, dsRes.spec, updatedAlgRes.spec]);
  const diff = diffGraphs(graph, graph2);
  assert.equal(diff.algorithms.modified.length, 1);
  assert.equal(diff.algorithms.modified[0]?.breaking, false);
  assert.ok(diff.algorithms.modified[0]?.changes.includes('notes'));
});

test('supports optional ## Reference Implementation with links and fenced language snippets without leakage warnings', () => {
  const modRes = parseGndSpec(
    `---
kind: module
id: app
target: src/
language: typescript
---

## Responsibility
Root application module.

## Grounding
- DataStructures:
  - \`export\` [Task](./#task.gnd): Task record.
- Algorithms:
  - \`export\` [run](./@run.gnd): Runs a task.

## Reference Implementation
- Prior art: [Tokio Runtime](https://tokio.rs)
- Docs: https://docs.rs/tokio/latest/tokio/
`,
    '/repo/arch.gnd',
    'arch.gnd',
  );
  const dsRes = parseGndSpec(
    `---
kind: data-structure
id: app/task
module: app
target: src/task
---

## Description
Represents a scheduled unit of work.

## Fields
- \`id\` (\`String\`): Unique task identifier.

## References
\`\`\`rust
pub struct Task {
    pub id: String,
}
\`\`\`
`,
    '/repo/#task.gnd',
    '#task.gnd',
  );
  const algRes = parseGndSpec(
    `---
kind: algorithm
id: app/run
module: app
target: src/run
---

## Description
Runs one task and returns its ID.

## Signature
- Input: \`task: Task\`
- Output: \`String\`
- Effects: None.

## Examples
- Input: \`{ id: "t-1" }\`
- Output: \`"t-1"\`

## Steps
1. Return \`task.id\`.

## TestSuites

### Suite: \`default\` -> \`tests/run\`
- \`[TC-RUN-01]\` Returns task id: task -> task.id

## Reference Implementation
- Inspiration: [MDN Promise](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise)
\`\`\`typescript
export async function run(task: Task): Promise<string> {
  if (!task.id) throw new Error('missing id');
  return await Promise.resolve(task.id);
}
\`\`\`
\`\`\`python
def run(task: dict[str, str]) -> str:
    return task["id"]
\`\`\`
`,
    '/repo/@run.gnd',
    '@run.gnd',
  );

  assert.equal(modRes.diagnostics.length, 0, JSON.stringify(modRes.diagnostics));
  assert.equal(dsRes.diagnostics.length, 0, JSON.stringify(dsRes.diagnostics));
  assert.equal(algRes.diagnostics.length, 0, JSON.stringify(algRes.diagnostics));
  assert.ok(modRes.spec && modRes.spec.kind === 'module');
  assert.ok(dsRes.spec && dsRes.spec.kind === 'data-structure');
  assert.ok(algRes.spec && algRes.spec.kind === 'algorithm');

  assert.equal(modRes.spec.referenceImplementation.links.length, 2);
  assert.equal(modRes.spec.referenceImplementation.links[0]?.label, 'Tokio Runtime');
  assert.equal(modRes.spec.referenceImplementation.links[0]?.url, 'https://tokio.rs');
  assert.equal(
    modRes.spec.referenceImplementation.links[1]?.url,
    'https://docs.rs/tokio/latest/tokio/',
  );

  assert.equal(dsRes.spec.referenceImplementation.snippets.length, 1);
  assert.equal(dsRes.spec.referenceImplementation.snippets[0]?.language, 'rust');
  assert.match(dsRes.spec.referenceImplementation.snippets[0]?.code ?? '', /pub struct Task/);

  assert.equal(algRes.spec.referenceImplementation.links.length, 1);
  assert.equal(algRes.spec.referenceImplementation.links[0]?.label, 'MDN Promise');
  assert.equal(algRes.spec.referenceImplementation.snippets.length, 2);
  assert.equal(algRes.spec.referenceImplementation.snippets[0]?.language, 'typescript');
  assert.equal(algRes.spec.referenceImplementation.snippets[1]?.language, 'python');
  assert.match(algRes.spec.referenceImplementation.snippets[0]?.code ?? '', /Promise<string>/);

  const graph = buildVccGraph('/repo', [modRes.spec, dsRes.spec, algRes.spec]);
  const diagnostics = checkVccGraph(graph);
  assert.equal(diagnostics.length, 0, JSON.stringify(diagnostics));

  const slice = sliceAlgorithmContext(graph, 'app/run');
  assert.ok(slice?.algorithm);
  assert.equal(slice.algorithm.referenceImplementation.snippets.length, 2);
  assert.equal(slice.owningModule?.referenceImplementation.links.length, 2);
  assert.equal(slice.usedDataStructures[0]?.referenceImplementation.snippets[0]?.language, 'rust');

  const hits = searchGraph(graph, { query: 'Tokio' });
  assert.ok(hits.some((h) => h.kind === 'module' && h.id === 'app'));

  const updatedAlgRes = parseGndSpec(
    algRes.spec.rawContent.replace('missing id', 'empty id'),
    '/repo/@run.gnd',
    '@run.gnd',
  );
  assert.ok(updatedAlgRes.spec);
  const graph2 = buildVccGraph('/repo', [modRes.spec, dsRes.spec, updatedAlgRes.spec]);
  const diff = diffGraphs(graph, graph2);
  assert.equal(diff.algorithms.modified.length, 1);
  assert.equal(diff.algorithms.modified[0]?.breaking, false);
  assert.ok(diff.algorithms.modified[0]?.changes.includes('reference-implementation'));
});

test('parses square-bracket generics with nested Markdown links cleanly', () => {
  const dsRes = parseGndSpec(
    `---
kind: data-structure
id: app/batch
module: app
target: src/batch
---

## Description
Batch of items.

## Fields
- \`items\` (\`List[[Item](./#item.gnd)]\`): Ordered list of items.
- \`matrix\` (\`List[List[Bool]]\`): Nested matrix.
`,
    '/repo/#batch.gnd',
    '#batch.gnd',
  );
  assert.equal(dsRes.diagnostics.length, 0, JSON.stringify(dsRes.diagnostics));
  assert.ok(dsRes.spec && dsRes.spec.kind === 'data-structure');
  assert.equal(dsRes.spec.fields[0]?.typeExpr, 'List[[Item](./#item.gnd)]');
  assert.equal(dsRes.spec.fields[0]?.links.length, 1);
  assert.equal(dsRes.spec.fields[0]?.links[0]?.label, 'Item');
  assert.equal(dsRes.spec.fields[0]?.links[0]?.link, './#item.gnd');
  assert.equal(dsRes.spec.fields[1]?.typeExpr, 'List[List[Bool]]');
});
