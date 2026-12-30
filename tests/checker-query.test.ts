import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  compileWorkspace,
  computeCompilationPlan,
  computeImpact,
  getOverview,
  getWriteFence,
  searchGraph,
  sliceAlgorithmContext,
} from '../src/core/index.ts';

const EXAMPLE_DIR = resolve(import.meta.dirname, '..', 'examples', 'markdown-slide-deck');

test('markdown-slide-deck example passes spec checks and supports all 6 graph queries', () => {
  const result = compileWorkspace(EXAMPLE_DIR);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics, null, 2));
  assert.equal(result.graph.archRootId, 'markdown-slide-deck');
  assert.equal(result.graph.defaultLanguage, 'typescript');
  assert.deepStrictEqual(result.graph.rootModuleIds, ['markdown-slide-deck']);

  // Inherited invariants and language propagate from arch.gnd.md -> renderer -> build-deck-html
  const buildDeck = result.graph.algorithms['markdown-slide-deck/renderer/build-deck-html'];
  assert.ok(buildDeck);
  assert.equal(buildDeck.language, 'typescript');
  assert.deepStrictEqual(buildDeck.inheritedInvariantIds, [
    'INV-SLIDE-01',
    'INV-SLIDE-02',
  ]);

  // 1. Overview
  const overview = getOverview(result.graph, 2);
  assert.equal(overview.length, 1);
  assert.equal(overview[0]?.id, 'markdown-slide-deck');
  assert.equal(overview[0]?.children.length, 3);

  // 2. Search (exported only)
  const exportedHits = searchGraph(result.graph, { kind: 'algorithm', exportedOnly: true });
  assert.deepStrictEqual(
    exportedHits.map((h) => h.id),
    [
      'markdown-slide-deck/parser/parse-slides',
      'markdown-slide-deck/renderer/build-deck-html',
      'markdown-slide-deck/theme/get-theme-css',
    ],
  );

    // 3. Slice + Write Fence
  const slice = sliceAlgorithmContext(result.graph, 'markdown-slide-deck/renderer/build-deck-html');
  assert.ok(slice && slice.algorithm);
  assert.equal(slice.algorithm.language, 'typescript');
  assert.equal(slice.callees.length, 2);
  assert.equal(slice.inheritedInvariants.length, 2);
  assert.deepStrictEqual(slice.writeFence, [
    'src/renderer/build-deck-html.ts',
    'tests/build-deck-html.test.ts',
  ]);
  assert.deepStrictEqual(
    getWriteFence(result.graph, 'markdown-slide-deck/renderer/build-deck-html'),
    ['src/renderer/build-deck-html.ts', 'tests/build-deck-html.test.ts'],
  );

  // Also slice a kind: data-structure node directly
  const dsSlice = sliceAlgorithmContext(result.graph, 'markdown-slide-deck/parser/slide');
  assert.ok(dsSlice && dsSlice.kind === 'data-structure' && dsSlice.dataStructure);
  assert.equal(dsSlice.dataStructure.fields.length, 4);
  assert.deepStrictEqual(dsSlice.writeFence, ['src/parser/slide.ts']);

  // 4. Blast Radius Impact
  const impact = computeImpact(result.graph, 'markdown-slide-deck/parser/parse-slides');
  assert.ok(impact);
  assert.deepStrictEqual(impact.affectedAlgorithms, [
    'markdown-slide-deck/parser/parse-slides',
    'markdown-slide-deck/renderer/build-deck-html',
  ]);
  assert.ok(impact.affectedTestCases.includes('TC-RND-01'));
  assert.ok(impact.affectedTestCases.includes('TC-SLD-01'));

  // 5. Topological Compilation Plan (data-structures compile before algorithms that use them!)
  const plan = computeCompilationPlan(result.graph);
  assert.equal(plan.hasCycle, false);
  assert.equal(plan.levels.length, 3);
  assert.deepStrictEqual(
    plan.levels[0]?.items.map((it) => it.id),
    ['markdown-slide-deck/parser/slide', 'markdown-slide-deck/theme/theme-name'],
  );
  assert.deepStrictEqual(
    plan.levels[1]?.algorithms.map((a) => a.id),
    ['markdown-slide-deck/parser/parse-slides', 'markdown-slide-deck/theme/get-theme-css'],
  );
  assert.deepStrictEqual(
    plan.levels[2]?.algorithms.map((a) => a.id),
    ['markdown-slide-deck/renderer/build-deck-html'],
  );

  // Slice for parse-slides includes parsed Examples and usedDataStructures (#slide)
  const parseSlice = sliceAlgorithmContext(result.graph, 'markdown-slide-deck/parser/parse-slides');
  assert.ok(parseSlice?.algorithm && parseSlice.algorithm.examples.length >= 1);
  assert.ok(parseSlice.usedDataStructures.some((d) => d.id === 'markdown-slide-deck/parser/slide'));
});

test('checker rejects cycles, orphan algorithms, dependency & visibility violations', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-check-'));
  try {
    mkdirSync(join(dir, 'a'), { recursive: true });
    mkdirSync(join(dir, 'b'), { recursive: true });

    // Module A depends on B; Module B depends on A (cycle)
    writeFileSync(
      join(dir, 'a', 'module.gnd'),
      `---
kind: module
id: mod/a
target: src/a/
depends:
  - mod/b
---
## Responsibility
Module A.
## Grounding
- Algorithms:
  - \`export\` [a1](./@a1.gnd): Calls private alg in B.
`,
    );

    writeFileSync(
      join(dir, 'a', '@a1.gnd'),
      `---
kind: algorithm
id: mod/a/a1
module: mod/a
target: src/a/a1.ts
---
## Description
Test algorithm.
## Signature
- Input: x
- Output: y
## Examples
- Input: sample
- Output: result
## Steps
1. Call [b-secret](../b/@secret.gnd).
## TestSuites
### Suite: \`s\` -> \`tests/a1.test.ts\`
- \`[TC-A1]\` Test: x -> y
`,
    );

    writeFileSync(
      join(dir, 'b', 'module.gnd'),
      `---
kind: module
id: mod/b
target: src/b/
depends:
  - mod/a
---
## Responsibility
Module B.
## Grounding
- Algorithms:
  - \`internal\` [secret](./@secret.gnd): Private helper.
`,
    );

    writeFileSync(
      join(dir, 'b', '@secret.gnd'),
      `---
kind: algorithm
id: mod/b/secret
module: mod/b
target: src/b/secret.ts
---
## Description
Test algorithm.
## Signature
- Input: x
- Output: y
## Examples
- Input: sample
- Output: result
## Steps
1. Return x.
## TestSuites
### Suite: \`s\` -> \`tests/secret.test.ts\`
- \`[TC-B1]\` Test: x -> x
`,
    );

    // Orphan algorithm not registered in mod/b
    writeFileSync(
      join(dir, 'b', '@orphan.gnd'),
      `---
kind: algorithm
id: mod/b/orphan
module: mod/b
target: src/b/orphan.ts
---
## Description
Test algorithm.
## Signature
- Input: x
- Output: y
## Examples
- Input: sample
- Output: result
## Steps
1. Return x.
## TestSuites
### Suite: \`s\` -> \`tests/orphan.test.ts\`
- \`[TC-ORPHAN]\` Test: x -> x
`,
    );

    const res = compileWorkspace(dir);
    assert.equal(res.ok, false);
    const codes = new Set(res.diagnostics.map((d) => d.code));
    assert.ok(codes.has('ERR_MODULE_CYCLE'), `expected ERR_MODULE_CYCLE in ${[...codes]}`);
    assert.ok(codes.has('ERR_VISIBILITY_VIOLATION'), `expected ERR_VISIBILITY_VIOLATION in ${[...codes]}`);
    assert.ok(codes.has('ERR_ORPHAN_ALGORITHM'), `expected ERR_ORPHAN_ALGORITHM in ${[...codes]}`);
    assert.ok(res.graph.edges.some((e) => e.type === 'VIOLATION'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('enforces arch.gnd root, required default language, and supports language inheritance + overrides', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-arch-lang-'));
  try {
    mkdirSync(join(dir, 'py-sub'), { recursive: true });
    mkdirSync(join(dir, 'ts-sub'), { recursive: true });

    // 1. Without arch.gnd.md -> ERR_MISSING_ARCH_ROOT
    writeFileSync(
      join(dir, 'ts-sub', 'module.gnd'),
      `---
kind: module
id: proj/ts-sub
target: src/ts/
---
## Responsibility
TS module.
## Grounding
- Algorithms:
  - \`export\` [a](./@a.gnd): Default inherited language.
`,
    );
    writeFileSync(
      join(dir, 'ts-sub', '@a.gnd'),
      `---
kind: algorithm
id: proj/ts-sub/a
module: proj/ts-sub
target: src/ts/a.ts
---
## Description
Test algorithm.
## Signature
- Input: x
- Output: y
## Examples
- Input: sample
- Output: result
## Steps
1. Return x.
## TestSuites
### Suite: \`basic\`
- \`[TC-A1]\` Ok: x -> x
`,
    );

    const noArchRes = compileWorkspace(dir);
    assert.equal(noArchRes.ok, false);
    assert.ok(noArchRes.diagnostics.some((d) => d.code === 'ERR_MISSING_ARCH_ROOT'));

    // 2. arch.gnd.md missing language -> ERR_MISSING_ARCH_LANGUAGE
    writeFileSync(
      join(dir, 'arch.gnd'),
      `---
kind: module
id: proj
target: src/
---
## Responsibility
Root.
## Grounding
- Submodules:
  - [ts-sub](./ts-sub/module.gnd): TS.
`,
    );
    const noLangRes = compileWorkspace(dir);
    assert.equal(noLangRes.ok, false);
    assert.ok(noLangRes.diagnostics.some((d) => d.code === 'ERR_MISSING_ARCH_LANGUAGE'));

    // 3. Valid arch.gnd.md with language: typescript + submodule override python + algorithm override rust
    writeFileSync(
      join(dir, 'arch.gnd'),
      `---
kind: module
id: proj
target: src/
language: typescript
---
## Responsibility
Root.
## Grounding
- Submodules:
  - [ts-sub](./ts-sub/module.gnd): TS.
  - [py-sub](./py-sub/module.gnd): Python override.
`,
    );
    writeFileSync(
      join(dir, 'py-sub', 'module.gnd'),
      `---
kind: module
id: proj/py-sub
target: src/py/
language: python
---
## Responsibility
Python ML submodule.
## Grounding
- Algorithms:
  - \`export\` [infer](./@infer.gnd): Inherits python.
  - \`export\` [fast-kernel](./@fast-kernel.gnd): Overrides to rust.
`,
    );
    writeFileSync(
      join(dir, 'py-sub', '@infer.gnd'),
      `---
kind: algorithm
id: proj/py-sub/infer
module: proj/py-sub
target: src/py/infer.py
---
## Description
Test algorithm.
## Signature
- Input: tensor
- Output: logits
## Examples
- Input: sample
- Output: result
## Steps
1. Run inference.
## TestSuites
### Suite: \`infer\`
- \`[TC-PY-1]\` Runs: input -> logits
`,
    );
    writeFileSync(
      join(dir, 'py-sub', '@fast-kernel.gnd'),
      `---
kind: algorithm
id: proj/py-sub/fast-kernel
module: proj/py-sub
target: src/py/fast_kernel.rs
language: rust
---
## Description
Test algorithm.
## Signature
- Input: buf
- Output: out
## Examples
- Input: sample
- Output: result
## Steps
1. Compute kernel.
## TestSuites
### Suite: \`kernel\`
- \`[TC-RS-1]\` Computes: buf -> out
`,
    );

    const validRes = compileWorkspace(dir);
    assert.equal(validRes.ok, true, JSON.stringify(validRes.diagnostics, null, 2));
    assert.equal(validRes.graph.defaultLanguage, 'typescript');
    assert.equal(validRes.graph.modules['proj/ts-sub']?.language, 'typescript');
    assert.equal(validRes.graph.algorithms['proj/ts-sub/a']?.language, 'typescript');
    assert.equal(validRes.graph.modules['proj/py-sub']?.language, 'python');
    assert.equal(validRes.graph.algorithms['proj/py-sub/infer']?.language, 'python');
    assert.equal(validRes.graph.algorithms['proj/py-sub/fast-kernel']?.language, 'rust');

    // Implicit TestSuite target paths respect effective language
    assert.equal(
      validRes.graph.testSuites['proj/py-sub/infer::suite:infer']?.target,
      'tests/proj/py_sub/infer_infer_test.py',
    );
    assert.equal(
      validRes.graph.testSuites['proj/py-sub/fast-kernel::suite:kernel']?.target,
      'tests/proj/py_sub/fast_kernel_kernel_test.rs',
    );

    // Slice carries effective language
    const rsSlice = sliceAlgorithmContext(validRes.graph, 'proj/py-sub/fast-kernel');
    assert.equal(rsSlice?.algorithm?.language, 'rust');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolves extension-free logical target paths by effective language and warns on language leakage', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-lang-agnostic-'));
  try {
    mkdirSync(join(dir, 'py'), { recursive: true });
    writeFileSync(
      join(dir, 'arch.gnd'),
      `---
kind: module
id: demo
target: src/
language: typescript
---
## Responsibility
Root.
## Grounding
- Submodules:
  - [py](./py/module.gnd): Python submodule.
- Algorithms:
  - \`export\` [clean-run](./@clean-run.gnd): Pure pseudo-code algorithm.
`,
    );
    writeFileSync(
      join(dir, '@clean-run.gnd'),
      `---
kind: algorithm
id: demo/clean-run
module: demo
target: src/clean-run
---
## Description
Test algorithm.
## Signature
- Input: \`items: List[Number]\`
- Output: \`Async[Number]\`
## Examples
- Input: sample
- Output: result
## Steps
1. Filter finite numbers and sum them.
## TestSuites
### Suite: \`basic\` -> \`tests/clean-run\`
- \`[TC-1]\` Sums numbers: valid list -> sum.
`,
    );
    writeFileSync(
      join(dir, 'py', 'module.gnd'),
      `---
kind: module
id: demo/py
target: src/py/
language: python
---
## Responsibility
Python stats.
## Grounding
- DataStructures:
  - \`export\` [BadType](./#bad-type.gnd): Leaks Python types.
- Algorithms:
  - \`export\` [leaky-fn](./@leaky-fn.gnd): Leaks target APIs.
`,
    );
    writeFileSync(
      join(dir, 'py', '#bad-type.gnd'),
      `---
kind: data-structure
id: demo/py/bad-type
module: demo/py
target: src/py/bad-type
---
## Description
Leaky data structure.
## Fields
- \`mapping\` (\`dict[str, float]\`): Leaks Python dict.
- \`grid\` (\`boolean[][]\`): Leaks primitive array syntax.
- \`legacy\` (\`List<String>\`): Uses angle-bracket generic syntax.
`,
    );
    writeFileSync(
      join(dir, 'py', '@leaky-fn.gnd'),
      `---
kind: algorithm
id: demo/py/leaky-fn
module: demo/py
target: src/py/leaky-fn
---
## Description
Test algorithm.
## Signature
- Input: \`xs: list[float]\`
- Output: \`Promise<Number>\`
## Examples
- Input: sample
- Output: result
## Steps
1. Check \`Number.isFinite(x)\`, \`await run()\`, \`AbortSignal\`, and \`x === 1\`.
## TestSuites
### Suite: \`basic\` -> \`tests/test_leaky.py\`
- \`[TC-2]\` Runs: xs -> result.
`,
    );

    const res = compileWorkspace(dir);
    assert.equal(res.ok, true);
    // Extension-free logical target & suite paths resolved cleanly per effective language
    assert.equal(res.graph.algorithms['demo/clean-run']?.target, 'src/clean-run.ts');
    assert.equal(res.graph.testSuites['demo/clean-run::suite:basic']?.target, 'tests/clean-run.test.ts');
    assert.equal(res.graph.algorithms['demo/py/leaky-fn']?.target, 'src/py/leaky_fn.py');

    // Clean node has zero warnings; leaky node triggers WARN_LANGUAGE_LEAKAGE (including await, AbortSignal, and hardcoded .py suite)
    const cleanWarnings = res.diagnostics.filter((d) => d.nodeId === 'demo/clean-run');
    assert.equal(cleanWarnings.length, 0);

    const leakyWarnings = res.diagnostics.filter((d) => d.code === 'WARN_LANGUAGE_LEAKAGE');
    assert.ok(leakyWarnings.length >= 8, `expected leakage warnings, got ${JSON.stringify(leakyWarnings)}`);
    assert.ok(leakyWarnings.some((d) => d.message.includes('angle-bracket generic')));
    assert.ok(leakyWarnings.some((d) => d.message.includes('await')));
    assert.ok(leakyWarnings.some((d) => d.message.includes('AbortSignal')));
    assert.ok(leakyWarnings.some((d) => d.message.includes('tests/test_leaky.py')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('enforces "@" filename prefix on all algorithm specification files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-alg-prefix-'));
  try {
    writeFileSync(
      join(dir, 'arch.gnd'),
      `---
kind: module
id: demo
target: src/
language: typescript
---
## Responsibility
Root.
## Grounding
- Algorithms:
  - \`export\` [bad-name](./bad-name.gnd): Missing @ prefix.
  - \`export\` [good-name](./@good-name.gnd): Valid @ prefix.
`,
    );
    writeFileSync(
      join(dir, 'bad-name.gnd'),
      `---
kind: algorithm
id: demo/bad-name
module: demo
target: src/bad-name
---
## Description
Test algorithm.
## Signature
- Input: \`x: Int\`
- Output: \`Int\`
## Examples
- Input: sample
- Output: result
## Steps
1. Return \`x\`.
## TestSuites
### Suite: \`basic\` -> \`tests/bad-name\`
- \`[TC-BAD-01]\` Returns x: x -> x
`,
    );
    writeFileSync(
      join(dir, '@good-name.gnd'),
      `---
kind: algorithm
id: demo/good-name
module: demo
target: src/good-name
---
## Description
Test algorithm.
## Signature
- Input: \`x: Int\`
- Output: \`Int\`
## Examples
- Input: sample
- Output: result
## Steps
1. Return \`x\`.
## TestSuites
### Suite: \`basic\` -> \`tests/good-name\`
- \`[TC-GOOD-01]\` Returns x: x -> x
`,
    );

    const res = compileWorkspace(dir);
    assert.equal(res.ok, false);
    const filenameErrors = res.diagnostics.filter((d) => d.code === 'ERR_ALGORITHM_FILENAME');
    assert.equal(filenameErrors.length, 1);
    assert.equal(filenameErrors[0]?.nodeId, 'demo/bad-name');
    assert.ok(filenameErrors[0]?.message.includes('@bad-name.gnd'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('enforces "#" filename prefix for data-structure, supports pure data modules, and checks cross-module type references', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vcc-type-refs-'));
  try {
    mkdirSync(join(dir, 'proto'), { recursive: true });
    mkdirSync(join(dir, 'providers'), { recursive: true });

    writeFileSync(
      join(dir, 'arch.gnd'),
      `---
kind: module
id: app
target: src/
language: typescript
---
## Responsibility
Root.
## Grounding
- Submodules:
  - [proto](./proto/module.gnd): Pure data-structure protocol module (no algorithms required).
  - [providers](./providers/module.gnd): Provider implementations.
`,
    );

    // proto has ONLY DataStructures (zero algorithms!) and NO depends,
    // yet HttpFetchPort references HttpSpec declared downstream in providers -> ERR_TYPE_DEPENDENCY_VIOLATION
    writeFileSync(
      join(dir, 'proto', 'module.gnd'),
      `---
kind: module
id: app/proto
target: src/proto/
---
## Responsibility
Zero-dependency protocol layer.
## Grounding
- DataStructures:
  - \`export\` [HttpFetchPort](./#http-fetch-port.gnd): Outbound HTTP contract.
  - \`internal\` [SecretToken](./secret-token.gnd): Missing # prefix + internal-only token structure.
`,
    );

    writeFileSync(
      join(dir, 'proto', '#http-fetch-port.gnd'),
      `---
kind: data-structure
id: app/proto/http-fetch-port
module: app/proto
target: src/proto/http-fetch-port
---
## Description
HTTP port request contract.
## Fields
- \`spec\` ([HttpSpec](../providers/#http-spec.gnd)): Inverted dependency on downstream providers.
- \`payload\` (\`UnknownPayload\`): Undeclared type reference.
`,
    );

    writeFileSync(
      join(dir, 'proto', 'secret-token.gnd'),
      `---
kind: data-structure
id: app/proto/secret-token
module: app/proto
target: src/proto/secret-token
---
## Description
Internal secret token.
## Fields
- \`raw\` (\`String\`): Secret string value.
`,
    );

    writeFileSync(
      join(dir, 'providers', 'module.gnd'),
      `---
kind: module
id: app/providers
target: src/providers/
depends:
  - app/proto
---
## Responsibility
Providers depending on proto.
## Grounding
- DataStructures:
  - \`export\` [HttpSpec](./#http-spec.gnd): Outbound HTTP request spec.
- Algorithms:
  - \`export\` [fetch](./@fetch.gnd): Runs HTTP fetch.
`,
    );

    writeFileSync(
      join(dir, 'providers', '#http-spec.gnd'),
      `---
kind: data-structure
id: app/providers/http-spec
module: app/providers
target: src/providers/http-spec
---
## Description
HTTP request parameters.
## Fields
- \`url\` (\`String\`): Target request URL.
`,
    );

    // providers depends on proto, so HttpFetchPort is valid, but SecretToken is internal -> ERR_TYPE_VISIBILITY_VIOLATION
    writeFileSync(
      join(dir, 'providers', '@fetch.gnd'),
      `---
kind: algorithm
id: app/providers/fetch
module: app/providers
target: src/providers/fetch
---
## Description
Test algorithm.
## Signature
- Input: \`spec: HttpSpec\`, \`port: HttpFetchPort\`, \`tok: SecretToken\`
- Output: \`Void\`
## Examples
- Input: sample
- Output: result
## Steps
1. Execute fetch.
## TestSuites
### Suite: \`basic\` -> \`tests/fetch\`
- \`[TC-F1]\` Fetches: spec -> void
`,
    );

    const res = compileWorkspace(dir);
    assert.equal(res.ok, false);
    const codes = new Set(res.diagnostics.map((d) => d.code));
    // Pure data-structure module proto must NOT trigger ERR_EMPTY_MODULE
    assert.equal(codes.has('ERR_EMPTY_MODULE'), false);
    assert.ok(codes.has('ERR_DATA_STRUCTURE_FILENAME'), `expected ERR_DATA_STRUCTURE_FILENAME in ${[...codes]}`);
    assert.ok(codes.has('ERR_TYPE_DEPENDENCY_VIOLATION'), `expected ERR_TYPE_DEPENDENCY_VIOLATION in ${[...codes]}`);
    assert.ok(codes.has('ERR_TYPE_VISIBILITY_VIOLATION'), `expected ERR_TYPE_VISIBILITY_VIOLATION in ${[...codes]}`);
    assert.ok(codes.has('WARN_UNKNOWN_TYPE'), `expected WARN_UNKNOWN_TYPE in ${[...codes]}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
