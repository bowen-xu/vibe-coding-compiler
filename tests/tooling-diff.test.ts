import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runCli } from '../src/cli.ts';
import {
  compileWorkspace,
  diffGraphs,
  findSymbolReferences,
  formatGndContent,
  formatWorkspaceSpecs,
  renameWorkspaceNode,
} from '../src/core/index.ts';

function createTempProject(): string {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-tooling-'));
  mkdirSync(join(dir, 'gnd', 'contracts'), { recursive: true });
  mkdirSync(join(dir, 'gnd', 'core'), { recursive: true });

  writeFileSync(
    join(dir, 'gnd', 'arch.gnd'),
    `---
kind: module
id: zener
target: src/
language: typescript
---

## Responsibility
Root architecture.

## Invariants
- [INV-ROOT-01] Dependencies remain acyclic.

## Grounding
- Submodules:
  - [contracts](./contracts/module.gnd): Protocol layer.
  - [core](./core/module.gnd): Core execution layer.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'contracts', 'module.gnd'),
    `---
kind: module
id: zener/contracts
target: src/contracts/
---

## Responsibility
Zero-dependency shared contracts.

## Grounding
- DataStructures:
  - \`export\` [TaskInput](./#task-input.gnd): Input parameters for a scheduled task.
- Algorithms:
  - \`export\` [validate](./@validate.gnd): Validates task input.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'contracts', '#task-input.gnd'),
    `---
kind: data-structure
id: zener/contracts/task-input
module: zener/contracts
target: src/contracts/task-input
---

## Description
Input parameters submitted to schedule an agent task.

## Fields
- \`maxSteps\` (\`Int\`): Maximum loop steps allowed.
- \`prompt\` (\`String\`): Initial user instruction.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'contracts', '@validate.gnd'),
    `---
kind: algorithm
id: zener/contracts/validate
module: zener/contracts
target: src/contracts/validate
---

## Description
Test algorithm.

## Signature
- Input: \`input: TaskInput\`
- Output: \`Bool\`

## Examples
- Input: sample
- Output: result

## Steps
1. Verify input fields and return true.

## TestSuites

### Suite: \`basic\` -> \`tests/validate\`
- \`[TC-V1]\` Validates input: valid input -> true.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'core', 'module.gnd'),
    `---
kind: module
id: zener/core
target: src/core/
depends:
  - zener/contracts
---

## Responsibility
Core scheduler loop.

## Grounding
- Algorithms:
  - \`export\` [run](./@run.gnd): Runs one task.
`,
  );

  writeFileSync(
    join(dir, 'gnd', 'core', '@run.gnd'),
    `---
kind: algorithm
id: zener/core/run
module: zener/core
target: src/core/run
---

## Description
Test algorithm.

## Signature
- Input: \`input: TaskInput\`
- Output: \`Void\`

## Examples
- Input: sample
- Output: result

## Steps
1. Call [validate](../contracts/@validate.gnd).

## TestSuites

### Suite: \`basic\` -> \`tests/run\`
- \`[TC-R1]\` Runs task: valid input -> completes.
`,
  );

  return dir;
}

test('vcc refs finds definitions and references for modules, data-structures, algorithms, and invariants', () => {
  const dir = createTempProject();
  try {
    const compiled = compileWorkspace(dir);
    assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics, null, 2));

    const typeRefs = findSymbolReferences(compiled.graph, 'TaskInput');
    assert.equal(typeRefs.definitions.length, 1);
    assert.equal(typeRefs.definitions[0]?.kind, 'data-structure');
    assert.ok(typeRefs.references.some((r) => r.kind === 'TYPE_REF' && r.fromId === 'zener/core/run'));

    const algRefs = findSymbolReferences(compiled.graph, 'zener/contracts/validate');
    assert.equal(algRefs.definitions.length, 1);
    assert.ok(algRefs.references.some((r) => r.kind === 'CALLS' && r.fromId === 'zener/core/run'));

    const invRefs = findSymbolReferences(compiled.graph, 'INV-ROOT-01');
    assert.equal(invRefs.definitions.length, 1);
    assert.ok(invRefs.references.some((r) => r.kind === 'INHERITS' && r.fromId === 'zener/core/run'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vcc rename atomically renames data-structures, algorithms, and modules, updating files, IDs, depends, and links', () => {
  const dir = createTempProject();
  try {
    // 1. Dry-run algorithm rename leaves disk untouched
    const dryAlg = renameWorkspaceNode(dir, 'zener/contracts/validate', 'zener/contracts/check-input', {
      dryRun: true,
    });
    assert.equal(dryAlg.ok, true);
    assert.equal(existsSync(join(dir, 'gnd', 'contracts', '@validate.gnd')), true);
    assert.equal(existsSync(join(dir, 'gnd', 'contracts', '@check-input.gnd')), false);

    // 2. Real data-structure rename updates #filename, owning module.gnd link, AND named type refs in ## Signature (0 warnings!)
    const realDs = renameWorkspaceNode(dir, 'zener/contracts/task-input', 'zener/contracts/job-input');
    assert.equal(realDs.ok, true, JSON.stringify(realDs.diagnostics, null, 2));
    assert.equal(realDs.diagnostics.length, 0, JSON.stringify(realDs.diagnostics, null, 2));
    assert.equal(existsSync(join(dir, 'gnd', 'contracts', '#job-input.gnd')), true);
    assert.ok(readFileSync(join(dir, 'gnd', 'contracts', 'module.gnd'), 'utf8').includes('./#job-input.gnd'));
    assert.ok(readFileSync(join(dir, 'gnd', 'core', '@run.gnd'), 'utf8').includes('JobInput'));

    // 3. Real algorithm rename updates filename, owning module.gnd, and caller @run.gnd
    const realAlg = renameWorkspaceNode(dir, 'zener/contracts/validate', 'zener/contracts/check-input');
    assert.equal(realAlg.ok, true, JSON.stringify(realAlg.diagnostics, null, 2));
    assert.equal(existsSync(join(dir, 'gnd', 'contracts', '@check-input.gnd')), true);
    assert.ok(readFileSync(join(dir, 'gnd', 'core', '@run.gnd'), 'utf8').includes('../contracts/@check-input.gnd'));

    // 4. Module rename cascades directory move, descendant IDs, depends, and links
    const realMod = renameWorkspaceNode(dir, 'zener/contracts', 'zener/protocols');
    assert.equal(realMod.ok, true, JSON.stringify(realMod.diagnostics, null, 2));
    assert.equal(existsSync(join(dir, 'gnd', 'protocols', 'module.gnd')), true);
    assert.equal(existsSync(join(dir, 'gnd', 'protocols', '#job-input.gnd')), true);
    assert.equal(existsSync(join(dir, 'gnd', 'protocols', '@check-input.gnd')), true);
    assert.ok(readFileSync(join(dir, 'gnd', 'core', 'module.gnd'), 'utf8').includes('zener/protocols'));
    assert.ok(readFileSync(join(dir, 'gnd', 'core', '@run.gnd'), 'utf8').includes('../protocols/@check-input.gnd'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vcc diff detects renames, breaking signature changes, and dropped invariants against baseline JSON', async () => {
  const dir = createTempProject();
  try {
    const baseCompiled = compileWorkspace(dir);
    assert.equal(baseCompiled.ok, true);
    const baseJsonPath = join(dir, 'base-graph.json');
    writeFileSync(baseJsonPath, JSON.stringify(baseCompiled.graph, null, 2));

    // Mutate: drop INV-ROOT-01, remove a field on exported TaskInput, and change exported signature of zener/core/run
    writeFileSync(
      join(dir, 'gnd', 'arch.gnd'),
      readFileSync(join(dir, 'gnd', 'arch.gnd'), 'utf8').replace(
        '- [INV-ROOT-01] Dependencies remain acyclic.\n',
        '',
      ),
    );
    writeFileSync(
      join(dir, 'gnd', 'contracts', '#task-input.gnd'),
      readFileSync(join(dir, 'gnd', 'contracts', '#task-input.gnd'), 'utf8').replace(
        '- `prompt` (`String`): Initial user instruction.\n',
        '',
      ),
    );
    writeFileSync(
      join(dir, 'gnd', 'core', '@run.gnd'),
      readFileSync(join(dir, 'gnd', 'core', '@run.gnd'), 'utf8').replace(
        '- Output: `Void`',
        '- Output: `Bool`',
      ),
    );

    const currCompiled = compileWorkspace(dir);
    const report = diffGraphs(baseCompiled.graph, currCompiled.graph, 'base.json');
    assert.equal(report.hasChanges, true);
    assert.equal(report.hasBreakingChanges, true);
    assert.equal(report.invariants.removed.length, 1);
    assert.equal(report.invariants.removed[0]?.id, 'INV-ROOT-01');
    assert.equal(report.dataStructures.modified.length, 1);
    assert.equal(report.dataStructures.modified[0]?.breaking, true);
    assert.deepStrictEqual(report.dataStructures.modified[0]?.fieldsRemoved, ['prompt']);
    assert.equal(report.algorithms.modified.length, 1);
    assert.equal(report.algorithms.modified[0]?.breaking, true);

    // Also test CLI diff --base <json> --root <dir>
    const logs: string[] = [];
    const origLog = console.log;
    console.log = (...args: unknown[]) => logs.push(args.join(' '));
    try {
      const code = await runCli(['diff', '--root', dir, '--base', baseJsonPath, '--json']);
      assert.equal(code, 0);
      const parsed = JSON.parse(logs.join('\n')) as { hasBreakingChanges: boolean };
      assert.equal(parsed.hasBreakingChanges, true);
    } finally {
      console.log = origLog;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vcc diff compares live workspace directly against a Git ref (--base HEAD)', async () => {
  const dir = createTempProject();
  try {
    execFileSync('git', ['-C', dir, 'init', '-b', 'main'], { stdio: 'ignore' });
    execFileSync('git', ['-C', dir, 'config', 'user.email', 'test@example.com'], { stdio: 'ignore' });
    execFileSync('git', ['-C', dir, 'config', 'user.name', 'Test'], { stdio: 'ignore' });
    execFileSync('git', ['-C', dir, 'add', '-A'], { stdio: 'ignore' });
    execFileSync('git', ['-C', dir, 'commit', '-m', 'init'], { stdio: 'ignore' });

    // Rename module in working tree after initial commit
    const ren = renameWorkspaceNode(dir, 'zener/contracts', 'zener/protocols');
    assert.equal(ren.ok, true);

    const logs: string[] = [];
    const origLog = console.log;
    console.log = (...args: unknown[]) => logs.push(args.join(' '));
    try {
      const code = await runCli(['diff', '--root', dir, '--base', 'HEAD', '--json']);
      assert.equal(code, 0);
      const parsed = JSON.parse(logs.join('\n')) as {
        baseLabel: string;
        hasChanges: boolean;
        modules: { renamed: Array<{ fromId: string; toId: string }> };
      };
      assert.equal(parsed.baseLabel, 'git:HEAD');
      assert.equal(parsed.hasChanges, true);
      assert.equal(parsed.modules.renamed.length, 1);
      assert.equal(parsed.modules.renamed[0]?.fromId, 'zener/contracts');
      assert.equal(parsed.modules.renamed[0]?.toId, 'zener/protocols');
    } finally {
      console.log = origLog;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('vcc fmt canonically orders frontmatter keys, sorts depends, normalizes spacing, and is idempotent', () => {
  const messy = `---
depends:
  - app/z
  - app/a
target: src/core/
id: app/core
kind: module
---
## Responsibility   
Core logic.   



## Grounding
- Algorithms:
  - \`export\` [run](./@run.gnd): Run.
`;

  const formatted = formatGndContent(messy);
  assert.equal(formatGndContent(formatted), formatted);
  assert.ok(formatted.startsWith('---\nkind: module\nid: app/core\ntarget: src/core/\ndepends:\n  - app/a\n  - app/z\n---\n\n## Responsibility\n'));

  const dir = createTempProject();
  try {
    writeFileSync(join(dir, 'gnd', 'core', 'module.gnd'), messy);
    const checkBefore = formatWorkspaceSpecs(dir, { checkOnly: true });
    assert.equal(checkBefore.ok, false);
    assert.deepStrictEqual(checkBefore.changedFiles, ['gnd/core/module.gnd']);

    const applied = formatWorkspaceSpecs(dir);
    assert.equal(applied.ok, true);
    const checkAfter = formatWorkspaceSpecs(dir, { checkOnly: true });
    assert.equal(checkAfter.ok, true);
    assert.equal(checkAfter.changedFiles.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI supports uniform --root across commands and emits reversed-argument hint on slice', async () => {
  const dir = createTempProject();
  try {
    const out: string[] = [];
    const errs: string[] = [];
    const origLog = console.log;
    const origErr = console.error;
    console.log = (...args: unknown[]) => out.push(args.join(' '));
    console.error = (...args: unknown[]) => errs.push(args.join(' '));
    try {
      // Uniform --root flag works on slice regardless of positional order
      const okCode = await runCli(['slice', '--root', dir, 'zener/core/run']);
      assert.equal(okCode, 0);
      assert.ok(out.join('\n').includes('"id": "zener/core/run"'));

      // Reversed positional args (<dir> <id>) prints helpful hint
      const errCode = await runCli(['slice', dir, 'zener/core/run']);
      assert.equal(errCode, 1);
      const errText = errs.join('\n');
      assert.ok(errText.includes('is a directory'), errText);
      assert.ok(errText.includes('--root'), errText);
    } finally {
      console.log = origLog;
      console.error = origErr;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
