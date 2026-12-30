import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  renameWorkspaceNode,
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

    // Seed a legacy monolithic .vcc/cache/snapshots.json to verify vcc lock automatically removes it
    mkdirSync(join(dir, '.vcc', 'cache'), { recursive: true });
    const legacyCachePath = join(dir, '.vcc', 'cache', 'snapshots.json');
    writeFileSync(legacyCachePath, '{"legacy":true}\n');

    // 2. Lock workspace -> slim .vcc/lock.json (no snapshots!) + per-file mirrored .vcc/cache/snapshots/
    const locked = lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics });
    assert.equal(locked.ok, true);
    assert.equal(locked.lockedNodeIds.length, 3);
    assert.equal(existsSync(legacyCachePath), false, 'legacy monolithic snapshots.json must be removed');
    assert.equal(existsSync(join(dir, '.vcc', 'cache', '.gitignore')), true);

    const rawLock = JSON.parse(readFileSync(join(dir, '.vcc', 'lock.json'), 'utf8')) as {
      nodes: Record<string, Record<string, unknown>>;
    };
    assert.equal(Object.keys(rawLock.nodes).length, 3);
    for (const entry of Object.values(rawLock.nodes)) {
      assert.equal('snapshot' in entry, false, 'lock.json must stay slim and exclude snapshots');
    }

    // Mirrored per-file snapshot paths + deduplicated _invariants.json
    assert.equal(
      existsSync(join(dir, '.vcc', 'cache', 'snapshots', '_invariants.json')),
      true,
    );
    assert.equal(
      existsSync(join(dir, '.vcc', 'cache', 'snapshots', 'gnd', 'core', '#item.gnd.json')),
      true,
    );
    assert.equal(
      existsSync(join(dir, '.vcc', 'cache', 'snapshots', 'gnd', 'core', '@normalize-id.gnd.json')),
      true,
    );
    assert.equal(
      existsSync(join(dir, '.vcc', 'cache', 'snapshots', 'gnd', 'core', '@format-item.gnd.json')),
      true,
    );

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

    // Verify incremental slice degrades gracefully when local .vcc/cache/snapshots.json is absent (e.g. fresh clone)
    rmSync(join(dir, '.vcc', 'cache'), { recursive: true, force: true });
    const noCacheSlice = sliceAlgorithmContext(compiled.graph, 'app/core/normalize-id', {
      incremental: true,
    });
    assert.ok(noCacheSlice?.incremental);
    assert.equal(noCacheSlice.incremental.specDelta.hasPreviousSnapshot, false);
    assert.equal(noCacheSlice.incremental.specDelta.contractChanged, false);
    assert.equal(noCacheSlice.incremental.testPolicy.testsReadOnly, true);
    assert.deepStrictEqual(noCacheSlice.writeFence, ['src/core/normalize-id.ts']);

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

test('incremental stepsDiff uses order-preserving LCS diff and detects swapped step order', () => {
  const dir = createSampleWorkspace();
  try {
    const normSpecPath = join(dir, 'gnd', 'core', '@normalize-id.gnd');
    const bulletStepsSpec = readFileSync(normSpecPath, 'utf8').replace(
      '1. Trim leading and trailing whitespace from `rawId`.\n2. Convert to lowercase and return.',
      '- Trim leading and trailing whitespace from `rawId`.\n- Convert to lowercase and return.',
    );
    writeFileSync(normSpecPath, bulletStepsSpec);

    let compiled = compileWorkspace(dir);
    assert.equal(lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics }).ok, true);

    // Swap the exact two identical lines without adding or deleting any unique text
    const swappedSpec = bulletStepsSpec.replace(
      '- Trim leading and trailing whitespace from `rawId`.\n- Convert to lowercase and return.',
      '- Convert to lowercase and return.\n- Trim leading and trailing whitespace from `rawId`.',
    );
    writeFileSync(normSpecPath, swappedSpec);

    compiled = compileWorkspace(dir);
    const slice = sliceAlgorithmContext(compiled.graph, 'app/core/normalize-id', {
      incremental: true,
    });
    assert.ok(slice?.incremental);
    assert.equal(slice.incremental.specDelta.stepsChanged, true);
    assert.ok(
      slice.incremental.specDelta.stepsDiff.length >= 2,
      `expected non-empty ordered diff for swapped lines, got: ${JSON.stringify(slice.incremental.specDelta.stepsDiff)}`,
    );
    assert.ok(slice.incremental.specDelta.stepsDiff.some((l) => l.startsWith('- ')));
    assert.ok(slice.incremental.specDelta.stepsDiff.some((l) => l.startsWith('+ ')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('manual delete+create to same target stays NEW (never guesses rename) while explicit vcc rename migrates lock and mirrored snapshot', () => {
  const dir = createSampleWorkspace();
  try {
    let compiled = compileWorkspace(dir);
    assert.equal(lockWorkspace(compiled.graph, { specDiagnostics: compiled.diagnostics }).ok, true);

    // 1. Explicit vcc rename on leaf caller (@format-item -> @render-item) migrates lock key and snapshot file cleanly
    const renameReport = renameWorkspaceNode(dir, 'app/core/format-item', 'app/core/render-item');
    assert.equal(renameReport.ok, true, JSON.stringify(renameReport.diagnostics));
    assert.equal(
      existsSync(join(dir, '.vcc', 'cache', 'snapshots', 'gnd', 'core', '@format-item.gnd.json')),
      false,
    );
    assert.equal(
      existsSync(join(dir, '.vcc', 'cache', 'snapshots', 'gnd', 'core', '@render-item.gnd.json')),
      true,
    );
    compiled = compileWorkspace(dir, { audit: true });
    assert.equal(compiled.status?.counts.CLEAN, 3);
    assert.equal(compiled.status?.removedLockedNodes.length, 0);

    // 2. Manual delete of @render-item.gnd + create brand-new @brand-new.gnd pointing to the SAME target src/core/format-item:
    //    MUST NOT guess rename! New node stays NEW (dirty, testsReadOnly: false) and removedLockedDetails surfaces old target + claimedByNodeId.
    rmSync(join(dir, 'gnd', 'core', '@render-item.gnd'));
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
  - \`export\` [brand-new](./@brand-new.gnd): Completely different algorithm reusing the same file path.
`,
    );
    writeFileSync(
      join(dir, 'gnd', 'core', '@brand-new.gnd'),
      `---
kind: algorithm
id: app/core/brand-new
module: app/core
target: src/core/format-item
---
## Description
Computes uppercase label length instead of formatting.
## Signature
- Input: \`item: Item\`
- Output: \`Int\`
- Effects: None.
## Examples
- Input: \`{ id: "X1", label: "Box" }\`
- Output: \`3\`
## Steps
1. Return length of \`item.label\`.
## TestSuites
### Suite: \`unit\` -> \`tests/format-item\`
- \`[TC-NEW-01]\` Returns length: { id: "X1", label: "Box" } -> 3
`,
    );

    compiled = compileWorkspace(dir, { audit: true });
    const status = compiled.status!;
    const newNode = status.nodes.find((n) => n.id === 'app/core/brand-new');
    assert.equal(newNode?.state, 'NEW');
    assert.equal(newNode?.dirty, true);
    assert.equal(status.removedLockedDetails.length, 1);
    assert.equal(status.removedLockedDetails[0]?.id, 'app/core/render-item');
    assert.equal(status.removedLockedDetails[0]?.targetFile, 'src/core/format-item.ts');
    assert.equal(status.removedLockedDetails[0]?.claimedByNodeId, 'app/core/brand-new');

    const newSlice = sliceAlgorithmContext(compiled.graph, 'app/core/brand-new', {
      incremental: true,
    });
    assert.ok(newSlice?.incremental);
    assert.equal(newSlice.incremental.testPolicy.testsReadOnly, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
