---
name: vcc-build
version: 0.2.3
gnd_spec: "0.1"
repository: https://github.com/bowen-xu/vibe-coding-compiler
description: >-
  EXPLICIT INVOCATION ONLY: Use ONLY when the user explicitly invokes
  vcc-build (e.g., "/vcc-build", "use vcc-build", or explicitly asks the
  agent to build/compile .gnd specifications into target source code and
  1:1 tests). Do NOT auto-activate on ordinary coding tasks.
---

# VCC-Build (`v0.2.3`) — Deterministic Agent Build Driver for GND (`.gnd`)

Use this skill to act as the **middle-end LLM compiler** for a **GND (`.gnd`)** project: deterministically compiling validated `.gnd` specifications into clean target source code and 1:1 test suites under strict graph guardrails.

## Locating the Bundled VCC CLI

Run the zero-dependency VCC CLI from the sibling `vcc` skill directory, passing `--root <project-dir>` uniformly:

```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs <command> [args...] --root <project-dir>
```

Replace `<this-skill-dir>` with the directory containing this `SKILL.md`.

## Strict Compilation Protocol

Execute the following steps in order. **Never** skip `check`, `plan`, `slice`, `writeFence`, real test execution, or `audit`.

### Step 0 — Confirm Target Scope
- If the user named a specific `<algorithm-id>` or `<module-id>`, restrict compilation to that target (and its uncompiled dependencies).
- Otherwise compile the whole GND workspace in topological order.

### Step 1 — Spec Compliance Gate (`check`)
Run:
```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs check --root <project-dir> --json
```
- If `ok` is `false`, **halt compilation immediately** and report the structured diagnostics (`code`, `file`, `line`, `message`, `hint`) to the user.
- Do **not** silently alter the user's `.gnd` architecture specs to bypass errors unless the user explicitly asks you to fix the specs first.

### Step 2 — Topological Compilation Order (`plan`)
Run:
```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs plan --root <project-dir> --json
```
- Compile strictly bottom-up from `Level 0` to the highest level so every callee exists and is verified before compiling its callers.
- Independent algorithms within the same level may be compiled in sequence or via parallel subagents since their `writeFence` paths are disjoint.

### Step 3 — Scoped Code & Test Generation (`slice`)
For each `data-structure` or `algorithm` node `<node-id>` in the topological `plan`, first fetch its exact minimal context slice:
```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs slice <node-id> --root <project-dir> --json
```

Apply these **non-negotiable compilation rules**:
1. **Target Language Mapping**: Translate the language-agnostic GND abstract types (`List<T>`, `Map<K, V>`, `Optional<T>`, `Result<T, E>`, `Async<T>`, `CancelSignal`), `data-structure` fields, and structured pseudo-code in `steps` idiomatically into the node's effective `language` (inherited from `arch.gnd` or locally overridden). Write to the resolved physical paths in `target` and `testSuites[*].target`.
2. **Invariants**: Satisfy every rule in `inheritedInvariants`.
3. **Encapsulation**: Rely only on `usedDataStructures`, `callees` signatures, and owning module's `dataStructures`. Never import unapproved modules or another module's `internal` data structures or algorithms.
4. **Write-Scope Fence (`writeFence`)**: You may create or modify **ONLY** the files listed in `writeFence` (`[algorithm.target, ...suiteTargets]`). Never perform unsolicited refactoring outside `writeFence`.
5. **1:1 Test Accountability**:
   - Create every `TestSuite` target file declared in `algorithm.testSuites`.
   - Implement every `[TC-xxx]` case as an explicit test whose title embeds the exact `[TC-xxx]` tag (e.g., `test("[TC-TURN-01] ...", ...)`).
   - Every test must include meaningful assertions verifying the declared expected outcome. **Never** use `.skip`, `.todo`, or assertion-free placeholders.
6. **Bloat Guard (`limits.maxLines`)**: Keep the generated target file within `algorithm.limits.maxLines` (when declared). If the logic genuinely cannot fit cleanly within the limit, **do not cram it** — stop and emit a **Split Proposal** suggesting how to decompose the algorithm into smaller nested `@<sub-alg>.gnd` sub-algorithms.

### Step 4 — Bubble-Up Protocol (Never Bypass Architecture)
If compiling an algorithm exposes a genuine contradiction with an ancestor module's `Data`, `Invariants`, or `depends` allowlist:
- **Do not** silently edit upper `.gnd` files or work around the boundary in code.
- Pause compilation for the blocked node and present a concise **Bubble-Up Proposal**:
  - **Blocked Algorithm**: `<alg-id>`
  - **Conflict**: Which parent contract/invariant/dependency blocks implementation and why
  - **Proposed Spec Change**: Exact minimal update needed in `.gnd`
  - **Impact**: Result of `vcc impact <parent-id> --root <project-dir> --json`

### Step 5 — Execute Real Tests & Reverse Code Audit (`audit`)
After generating code and tests for a level (or target):
1. Run the project's actual test runner for the target language (e.g., `node --test`, `pnpm test`, `pytest`, `go test`, `cargo test`) and verify every `[TC-xxx]` passes.
2. Run VCC reverse code audit:
   ```bash
   node <this-skill-dir>/../vcc/scripts/vcc.mjs audit --root <project-dir> --json
   ```
3. **Bounded Repair Loop (max 3 retries per algorithm)**:
   - If tests fail or `audit` reports `ERR_ILLEGAL_CODE_IMPORT`, `ERR_MISSING_TESTCASE_IMPL`, `ERR_SKIPPED_TESTCASE`, or `ERR_SHALLOW_TESTCASE`, repair strictly within `writeFence` and re-run both tests and `audit`.
   - If `audit` reports `ERR_SPLIT_REQUIRED`, stop and present a **Split Proposal** instead of hacking line counts.
   - If still failing after 3 retries, stop and report the exact failure to the user.

### Step 6 — Compilation Report
Finish with a concise summary containing:
- Compiled algorithms (by topological level) and written files (clickable links),
- Real test run results and `vcc audit` status (`ok: true` / `0 diagnostics`),
- Any pending `Split Proposals` or `Bubble-Up Proposals` requiring user decision.

## Version & Updating

- **Skill version**: `v0.2.3` (`gnd-spec v0.1`, Git tag `v0.2.3`)
- Check active compiler version: `node <this-skill-dir>/../vcc/scripts/vcc.mjs version --json`
- Update together with sibling `vcc` and `vcc-log` skills from `https://github.com/bowen-xu/vibe-coding-compiler` (via `git pull && pnpm build` if symlinked, or by replacing the three skill folders if copied).
