import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runCli } from '../src/cli.ts';
import {
  compileWorkspace,
  computeCompilationPlan,
  computeWorkspaceStatus,
  getWriteFence,
  lockWorkspace,
  sliceAlgorithmContext,
} from '../src/core/index.ts';

function createSampleWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-inc-'));
  mkdirSync(join(dir, 'gnd', 'core'), { recursive: true });
  mkdirSync(join(dir, 'src', 'core'), { recursive: true });
  mkdirSync(join(dir, 'tests'), { recursive: true });

  writeFileSync(
    join(dir, 'gnd', 'arch.gnd'),
    `---
kind: module
id: app
target: src/
language: typescript
---
## Responsibility
Root application architecture.
## Grounding
- Submodules:
  - [core](./core/module.gnd): Core execution logic.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'core', 'module.gnd'),
    `---
kind: module
id: app/core
target: src/core/
---
## Responsibility
Core data structures and pure algorithms.
## Grounding
- DataStructures:
  - \`export\` [Item](./#item.gnd): Item record.
- Algorithms:
  - \`internal\` [normalize-id](./@normalize-id.gnd): Trims and lowercases an item ID.
  - \`export\` [format-item](./@format-item.gnd): Formats an Item label using normalized ID.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'core', '#item.gnd'),
    `---
kind: data-structure
id: app/core/item
module: app/core
target: src/core/item
---
## Description
Represents a named domain item.
## Fields
- \`id\` (\`String\`): Raw item identifier.
- \`label\` (\`String\`): Display label.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'core', '@normalize-id.gnd'),
    `---
kind: algorithm
id: app/core/normalize-id
module: app/core
target: src/core/normalize-id
---
## Description
Normalizes an item identifier by trimming and lowercasing.
## Signature
- Input: \`rawId: String\`
- Output: \`String\`
- Effects: None.
## Examples
- Input: \`"  AbC-1 "\`
- Output: \`"abc-1"\`
## Steps
1. Trim leading and trailing whitespace from \`rawId\`.
2. Convert to lowercase and return.
## TestSuites
### Suite: \`unit\` -> \`tests/normalize-id\`
- \`[TC-NORM-01]\` Trims and lowercases: "  AbC " -> "abc"
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'core', '@format-item.gnd'),
    `---
kind: algorithm
id: app/core/format-item
module: app/core
target: src/core/format-item
---
## Description
Formats an Item into "[id] label" using normalized ID.
## Signature
- Input: \`item: Item\`
- Output: \`String\`
- Effects: None.
## Examples
- Input: \`{ id: " X1 ", label: "Box" }\`
- Output: \`"[x1] Box"\`
## Steps
1. Call [normalize-id](./@normalize-id.gnd) on \`item.id\`.
2. Return \`"[" + normalized + "] " + item.label\`.
## TestSuites
### Suite: \`unit\` -> \`tests/format-item\`
- \`[TC-FMT-01]\` Formats item: { id: " X1 ", label: "Box" } -> "[x1] Box"
`,
  );

  writeFileSync(
    join(dir, 'src', 'core', 'item.ts'),
    `export interface Item {
  id: string;
  label: string;
}
`,
  );

  writeFileSync(
    join(dir, 'src', 'core', 'normalize-id.ts'),
    `export function normalizeId(rawId: string): string {
  return rawId.trim().toLowerCase();
}
`,
  );

  writeFileSync(
    join(dir, 'src', 'core', 'format-item.ts'),
    `import type { Item } from './item.ts';
import { normalizeId } from './normalize-id.ts';

export function formatItem(item: Item): string {
  return \`[\${normalizeId(item.id)}] \${item.label}\`;
}
`,
  );

  writeFileSync(
    join(dir, 'tests', 'normalize-id.test.ts'),
    `import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeId } from '../src/core/normalize-id.ts';

test('[TC-NORM-01] Trims and lowercases', () => {
  assert.equal(normalizeId('  AbC '), 'abc');
});
`,
  );

  writeFileSync(
    join(dir, 'tests', 'format-item.test.ts'),
    `import assert from 'node:assert/strict';
import test from 'node:test';
import { formatItem } from '../src/core/format-item.ts';

test('[TC-FMT-01] Formats item', () => {
  assert.equal(formatItem({ id: ' X1 ', label: 'Box' }), '[x1] Box');
});
`,
  );

  return dir;
}

test('incremental lifecycle: NEW -> lock -> CLEAN -> NOTES_ONLY -> Steps-only SPEC_CHANGED (testsReadOnly) -> contract cascade -> CODE_REFINED', async () => {
  const dir = createSampleWorkspace();
  try {
    // 1. Unlocked workspace starts as NEW with 3 dirty levels
    let compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
    assert.equal(compiled.status?.lockExists, false);
    assert.equal(compiled.status?.counts.NEW, 3);
    assert.equal(computeCompilationPlan(compiled.graph, { dirtyOnly: true }).levels.length, 2);

    // 2. Lock workspace -> all 3 nodes become CLEAN, dirty plan has 0 levels
    const locked = lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics });
    assert.equal(locked.ok, true);
    assert.equal(locked.lockedNodeIds.length, 3);

    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.diagnostics.length, 0);
    assert.equal(compiled.status?.lockExists, true);
    assert.equal(compiled.status?.clean, true);
    assert.equal(compiled.status?.counts.CLEAN, 3);
    assert.equal(computeCompilationPlan(compiled.graph, { dirtyOnly: true }).levels.length, 0);

    // 3. Adding ## Notes only -> NOTES_ONLY (0 dirty nodes, 0 audit warnings)
    const normSpecPath = join(dir, 'gnd', 'core', '@normalize-id.gnd');
    const origNormSpec = readFileSync(normSpecPath, 'utf8');
    writeFileSync(normSpecPath, `${origNormSpec}\n## Notes\nASCII fast-path could be added later.\n`);

    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.diagnostics.length, 0);
    assert.equal(compiled.status?.counts.NOTES_ONLY, 1);
    assert.equal(compiled.status?.counts.CLEAN, 2);
    assert.equal(computeCompilationPlan(compiled.graph, { dirtyOnly: true }).levels.length, 0);

    // 4. Internal ## Steps edit (no signature/test change):
    //    - ONLY normalize-id is dirty (downstream format-item stays CLEAN!)
    //    - Incremental slice provides stepsDiff, existingTarget, and locks tests read-only!
    const stepsEditedSpec = origNormSpec.replace(
      '2. Convert to lowercase and return.',
      '2. Collapse internal whitespace to "-" and convert to lowercase.',
    );
    writeFileSync(normSpecPath, stepsEditedSpec);

    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.ok, true);
    assert.ok(compiled.diagnostics.some((d) => d.code === 'WARN_STALE_TARGET'));
    assert.equal(compiled.status?.counts.SPEC_CHANGED, 1);
    assert.equal(compiled.status?.counts.CLEAN, 2);

    const dirtyPlanStepsOnly = computeCompilationPlan(compiled.graph, { dirtyOnly: true });
    assert.equal(dirtyPlanStepsOnly.levels.length, 1);
    assert.deepStrictEqual(
      dirtyPlanStepsOnly.levels[0]?.items.map((i) => i.id),
      ['app/core/normalize-id'],
    );

    const incSlice = sliceAlgorithmContext(compiled.graph, 'app/core/normalize-id', {
      incremental: true,
    });
    assert.ok(incSlice?.incremental);
    assert.equal(incSlice.incremental.mode, 'patch');
    assert.equal(incSlice.incremental.state, 'SPEC_CHANGED');
    assert.equal(incSlice.incremental.specDelta.stepsChanged, true);
    assert.equal(incSlice.incremental.specDelta.contractChanged, false);
    assert.equal(incSlice.incremental.specDelta.testsChanged, false);
    assert.ok(incSlice.incremental.specDelta.stepsDiff.some((l) => l.startsWith('+ ')));
    assert.equal(incSlice.incremental.existingTarget.exists, true);
    assert.equal(incSlice.incremental.testPolicy.testsReadOnly, true);
    // Test file is removed from writeFence when testsReadOnly is true!
    assert.deepStrictEqual(incSlice.writeFence, ['src/core/normalize-id.ts']);
    assert.deepStrictEqual(
      getWriteFence(compiled.graph, 'app/core/normalize-id', { incremental: true }),
      ['src/core/normalize-id.ts'],
    );

    // Restore & re-lock
    writeFileSync(normSpecPath, origNormSpec);
    compiled = compileWorkspace(dir);
    lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics });

    // 5. Upstream data-structure contract change (#item adds field "priority"):
    //    propagates UPSTREAM_CHANGED to downstream format-item with exact upstreamDeltas
    const itemSpecPath = join(dir, 'gnd', 'core', '#item.gnd');
    const origItemSpec = readFileSync(itemSpecPath, 'utf8');
    writeFileSync(
      itemSpecPath,
      `${origItemSpec}- \`priority\` (\`Int\`): Numeric sort priority.\n`,
    );

    compiled = compileWorkspace(dir, { audit: true });
    const statusAfterItem = computeWorkspaceStatus(compiled.graph, { audit: compiled.audit });
    const itemNodeStatus = statusAfterItem.nodes.find((n) => n.id === 'app/core/item');
    const fmtNodeStatus = statusAfterItem.nodes.find((n) => n.id === 'app/core/format-item');
    assert.equal(itemNodeStatus?.state, 'SPEC_CHANGED');
    assert.equal(fmtNodeStatus?.state, 'UPSTREAM_CHANGED');

    const fmtSlice = sliceAlgorithmContext(compiled.graph, 'app/core/format-item', {
      incremental: true,
    });
    assert.ok(fmtSlice?.incremental);
    assert.equal(fmtSlice.incremental.upstreamDeltas.length, 1);
    assert.equal(fmtSlice.incremental.upstreamDeltas[0]?.id, 'app/core/item');
    assert.ok(
      fmtSlice.incremental.upstreamDeltas[0]?.summary.some((s) =>
        s.includes('fields added: priority'),
      ),
    );

    // Restore #item and re-lock
    writeFileSync(itemSpecPath, origItemSpec);
    compiled = compileWorkspace(dir);
    lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics });

    // 6. Manual internal code refinement (passes audit -> CODE_REFINED + WARN_CODE_REFINED)
    const normCodePath = join(dir, 'src', 'core', 'normalize-id.ts');
    writeFileSync(
      normCodePath,
      `function trimAscii(input: string): string {
  return input.trim();
}

export function normalizeId(rawId: string): string {
  return trimAscii(rawId).toLowerCase();
}
`,
    );

    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.ok, true);
    assert.equal(compiled.status?.counts.CODE_REFINED, 1);
    assert.ok(compiled.diagnostics.some((d) => d.code === 'WARN_CODE_REFINED'));
    assert.equal(computeCompilationPlan(compiled.graph, { dirtyOnly: true }).levels.length, 0);

    // Accept refined code via CLI "vcc lock" -> returns to CLEAN with 0 warnings
    const origLog = console.log;
    console.log = () => {};
    try {
      assert.equal(await runCli(['lock', '--root', dir, '--json']), 0);
      assert.equal(await runCli(['status', '--root', dir, '--json']), 0);
      assert.equal(await runCli(['plan', '--root', dir, '--dirty', '--json']), 0);
      assert.equal(
        await runCli(['slice', 'app/core/format-item', '--root', dir, '--incremental']),
        0,
      );
      assert.equal(
        await runCli(['fence', 'app/core/format-item', '--root', dir, '--incremental', '--json']),
        0,
      );
    } finally {
      console.log = origLog;
    }

    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.diagnostics.length, 0);
    assert.equal(compiled.status?.counts.CLEAN, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('incremental status classifies broken test or bloat violations as DRIFTED and blocks vcc lock until fixed', () => {
  const dir = createSampleWorkspace();
  try {
    let compiled = compileWorkspace(dir);
    assert.equal(lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics }).ok, true);

    // Introduce a skipped test case -> node transitions to DRIFTED, dirty plan includes it, and vcc lock refuses to seal
    writeFileSync(
      join(dir, 'tests', 'normalize-id.test.ts'),
      `import assert from 'node:assert/strict';
import test from 'node:test';

test.skip('[TC-NORM-01] Trims and lowercases', () => {
  assert.equal(1, 1);
});
`,
    );

    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.ok, false);
    assert.equal(compiled.status?.counts.DRIFTED, 1);
    assert.equal(computeCompilationPlan(compiled.graph, { dirtyOnly: true }).levels.length, 1);

    const refusedLock = lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics });
    assert.equal(refusedLock.ok, false);
    assert.ok(refusedLock.diagnostics.some((d) => d.code === 'ERR_SKIPPED_TESTCASE'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
