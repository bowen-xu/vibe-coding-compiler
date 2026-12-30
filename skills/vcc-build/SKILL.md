---
name: vcc-build
repository: https://github.com/bowen-xu/vibe-coding-compiler
description: >-
  EXPLICIT INVOCATION ONLY: Use ONLY when the user explicitly invokes
  vcc-build (e.g., "/vcc-build", "use vcc-build", or explicitly asks the
  agent to build/compile .gnd specifications into target source code and
  1:1 tests). Do NOT auto-activate on ordinary coding tasks.
---

# VCC-Build — Deterministic Incremental Agent Build Driver for GND (`.gnd`)

Use this skill to act as the **middle-end LLM compiler** for a **GND (`.gnd`)** project: incrementally compiling validated `.gnd` specifications into clean target source code and 1:1 test suites under **Hard-Boundary, Soft-Interior** guardrails backed by `.vcc/lock.json`.

For full architectural details on `.vcc/lock.json`, incremental status transitions, and hard-boundary audit rules, see [../vcc/references/incremental-build-and-audit.md](../vcc/references/incremental-build-and-audit.md).

## Locating the Bundled VCC CLI

Run the zero-dependency VCC CLI from the sibling `vcc` skill directory, passing `--root <project-dir>` uniformly:

```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs <command> [args...] --root <project-dir>
```

Replace `<this-skill-dir>` with the directory containing this `SKILL.md`.

## Strict Incremental Compilation Protocol

Execute the following steps in order. **Never** skip `check`, `status`, `plan --dirty`, `slice --incremental`, player/referee test isolation, real test execution, `audit`, or `lock`.

### Step 0 — Confirm Target Scope (Incremental by Default)
- **Incremental by default**: Never recompile `CLEAN`, `NOTES_ONLY`, or `CODE_REFINED` nodes unless the user explicitly demands a full rebuild from scratch.
- If the user named a specific `<node-id>` or `<module-id>`, restrict compilation to dirty nodes within that target (and any uncompiled upstream dependencies).

### Step 1 — Spec Compliance Gate (`check`)
Run:
```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs check --root <project-dir> --json
```
- If `ok` is `false`, **halt compilation immediately** and report the structured diagnostics (`code`, `file`, `line`, `message`, `hint`) to the user.
- Do **not** silently alter the user's `.gnd` architecture specs to bypass errors unless the user explicitly asks you to fix the specs first.

### Step 2 — Incremental Dirty Inspection & Topological Order (`status` + `plan --dirty`)
Run:
```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs status --root <project-dir> --json
node <this-skill-dir>/../vcc/scripts/vcc.mjs plan --root <project-dir> --dirty --json
```
- If `plan --dirty` returns `levels: []`:
  - If `status` shows only `NOTES_ONLY` or `CODE_REFINED` nodes, run the project's test runner + `vcc audit`, and if green, seal `.vcc/lock.json` via `vcc lock --root <project-dir>` and finish in zero code-generation tokens!
  - If everything is `CLEAN`, report that the workspace is already up to date and stop.
- Otherwise compile strictly bottom-up from `Level 0` to the highest dirty level so every upstream data structure and callee is verified before compiling its callers.
- Independent nodes within the same level may be compiled in sequence or via parallel subagents since their `writeFence` paths are disjoint.

### Step 3 — Context-Aware Delta Slice & Two-Stage Generation (`slice --incremental`)
For each dirty `data-structure` or `algorithm` `<node-id>` in `plan --dirty`, fetch its incremental context slice:
```bash
node <this-skill-dir>/../vcc/scripts/vcc.mjs slice <node-id> --root <project-dir> --incremental --json
```

Apply these **non-negotiable compilation rules**:
1. **Surgical Patching over Blind Rewrites**:
   - When `incremental.mode === "patch"`, inspect `incremental.reasons`, `incremental.specDelta`, `incremental.upstreamDeltas`, and `incremental.existingTarget.content`.
   - Patch the existing implementation surgically to reflect the delta while preserving valid internal helper decompositions and refinements.
2. **Target Language Mapping & Invariants**:
   - Translate the language-agnostic GND abstract types (`List[T]`, `Map[K, V]`, `Optional[T]`, `Result[T, E]`, `Async[T]`, `CancelSignal`), `data-structure` fields, and structured pseudo-code in `steps` idiomatically into the node's effective `language`, satisfying all `inheritedInvariants`.
3. **Player-vs-Referee Test Isolation (`incremental.testPolicy`)**:
   - **If `testPolicy.testsReadOnly === true`**: `TestSuites` did not change and all `[TC-xxx]` tests exist on disk. Test files are omitted from `writeFence`—**you MUST NOT modify test files** while patching implementation code.
   - **If `testPolicy.twoStageRequired === true`**:
     - **Stage A (Referee)**: Author or update ONLY the editable test files declared in `testPolicy.editableTestFiles` directly from `.gnd` (`signature`/`fields`, `examples`, `inheritedInvariants`, and `[TC-xxx]` descriptions). Embed exact `[TC-xxx]` tags in test titles with concrete assertions (never `.skip`, `.todo`, or shallow placeholders).
     - **Stage B (Player)**: Treat those test files as **read-only** from this point forward; implement or patch ONLY `target` until all tests pass. If a Stage A test has a genuine bug contradicting `.gnd`, fix the test strictly to match `.gnd`—never weaken an assertion to accommodate a broken implementation.
4. **Encapsulation & Write-Scope Fence (`writeFence`)**:
   - Write **ONLY** to paths in `writeFence`; never perform unsolicited refactoring outside `writeFence`.
   - **External Read-Only Specs (`external: true` / `+` prefix)**: Nodes under `+`-prefixed directories (e.g., `+openai/`) or `+#`/`+@` files are strictly read-only external contracts (`writeFence: []`, skipped by `plan` and `audit`). Never generate, modify, or write tests for external nodes—consume their `usedDataStructures` and `callees` contracts as read-only dependencies only.
   - Rely only on `usedDataStructures`, `callees` signatures, and owning module's `dataStructures`; never import unapproved modules or another module's `internal` items.
5. **Bloat Guard (`limits.maxLines`)**: Keep the target file within `limits.maxLines` when declared; otherwise emit a **Split Proposal** rather than cramming code.

### Step 4 — First-Class Bubble-Up / Split Exit (Never Hack Around Architecture)
If compiling a node exposes a genuine contradiction with an ancestor module's `DataStructures`, `Signature`, `Invariants`, `Effects: None`, or `depends` allowlist:
- **Do not** write ad-hoc workarounds, escape hatches, or unauthorized edits to upper `.gnd` files.
- Pause compilation for the blocked node and present a concise **Bubble-Up Proposal** (including `vcc impact <parent-id> --root <project-dir> --json`). Stopping cleanly with an evidence-backed proposal is a first-class successful outcome.

### Step 5 — Execute Real Tests, Reverse Code Audit (`audit`) & Seal Lockfile (`lock`)
After generating/patching code for a level (or target):
1. Run the project's actual test runner (`node --test`, `pnpm test`, `pytest`, `python3 -m unittest`, `go test`, `cargo test`) and verify every `[TC-xxx]` passes.
2. Run VCC reverse code audit:
   ```bash
   node <this-skill-dir>/../vcc/scripts/vcc.mjs audit --root <project-dir> --json
   ```
3. **Bounded Repair Loop (max 3 retries per node)**:
   - Repair strictly within `writeFence` (keeping read-only tests untouched!) and re-run both tests and `audit`.
   - If `audit` reports `ERR_SPLIT_REQUIRED` or an upstream contract conflict, stop and emit a **Split Proposal** / **Bubble-Up Proposal**.
   - If still failing after 3 retries, stop and report the exact failure to the user.
4. **Seal `.vcc/lock.json` (`lock`)**:
   Once real tests pass and `vcc audit` reports 0 errors, seal the verified build hashes so subsequent runs stay incremental:
   ```bash
   node <this-skill-dir>/../vcc/scripts/vcc.mjs lock --root <project-dir> --json
   ```
   *(If only specific nodes were compiled, pass `lock <node-id...> --root <project-dir>`.)*

### Step 6 — Compilation Report
Finish with a concise summary containing:
- Dirty nodes compiled (by topological level), skipped `CLEAN` node count, and written files (clickable links),
- Real test run results, `vcc audit` status (`ok: true` / `0 diagnostics`), and `.vcc/lock.json` lock status,
- Any pending `Split Proposals` or `Bubble-Up Proposals` requiring user decision.

## Version & Updating

- **Version manifest**: [../vcc/scripts/version.json](../vcc/scripts/version.json)
- Check active compiler version: `node <this-skill-dir>/../vcc/scripts/vcc.mjs version --json`
- Update together with sibling `vcc` and `vcc-log` skills from `https://github.com/bowen-xu/vibe-coding-compiler`.
