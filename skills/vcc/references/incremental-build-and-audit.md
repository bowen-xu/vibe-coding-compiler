# Incremental Compilation & Lockfile Architecture

This document specifies VCC's **language-agnostic incremental compilation state machine (`.vcc/lock.json`)**, **context-aware delta slicing**, **player-vs-referee test isolation**, and future per-language adapter roadmap.

---

## 1. Core Design Principle: Hard Boundaries, Soft Interiors

GND specifications intentionally sit one abstraction level above target programming languages:
- If VCC only enforces loose path conventions, LLM coding agents drift from `.gnd` specifications or take ad-hoc shortcuts ("reward hacking").
- Conversely, if VCC requires every target-language helper, statement, or optimization to appear inside `.gnd`, GND collapses into a verbose programming language and loses its architectural abstraction value.
- Additionally, recompiling an entire workspace from scratch on every small spec edit wastes tokens and risks clobbering validated implementation refinements.

VCC resolves all three constraints through a **language-agnostic Hard-Boundary, Soft-Interior** contract backed by a committed build lockfile (`.vcc/lock.json`):

1. **Language-Agnostic Deterministic Boundaries (Active in Core)**:
   - Graph-enforced write-scope fencing (`writeFence`) and 1:1 `[TC-xxx]` test verification.
   - **Player-vs-referee write-fence separation**: existing passing test files automatically become read-only (`testsReadOnly: true`) during implementation patches when `## TestSuites` has not changed.
   - Hash-based drift and incremental dirty-state tracking via `.vcc/lock.json` (`specHash`, `coreSpecHash`, `contractHash`, `testsHash`, `upstreamContractHashes`, `targetHash`, `testFiles`).
2. **Soft Implementation Interiors (Full Engineering Freedom)**:
   - Within a node's target file, developers and agents retain complete freedom over private helper decomposition, target-language idioms, data layout details, and local optimizations across any target language.
   - Manual implementation refinements that keep all checks and tests green are classified as **`CODE_REFINED`** (`WARN_CODE_REFINED`) rather than errors, and can be sealed cleanly with `vcc lock`.

---

## 2. Deterministic Build Lockfile (`.vcc/lock.json`)

### 2.1 Git Tracking Policy & Cache Separation

VCC separates committed build state from local diff snapshots:
- **`.vcc/lock.json` (Committed to Git)**: Stores **only** deterministic paths and hashes (~12 lines per node, zero duplicated `.gnd` prose) so incremental build status (`vcc status`, `vcc plan --dirty`) and `testsReadOnly` isolation persist cleanly across branches, teammates, CI, and fresh agent sessions with minimal diff noise.
- **`.vcc/cache/snapshots/` (Gitignored Per-File Mirrored Snapshot Cache)**: Mirrors the workspace `.gnd` directory structure 1:1 (`.vcc/cache/snapshots/<specFile>.json` plus a single deduplicated `_invariants.json`), auto-creating `.vcc/cache/.gitignore`. Provides **`O(1)` per-node reads and writes** for large repositories, powers exact field- and line-level `specDelta` / `upstreamDeltas` across multiple uncommitted `.gnd` edits between Git commits, and automatically cleans up any legacy monolithic `.vcc/cache/snapshots.json`. If absent (e.g., fresh clone), `vcc status`, `vcc plan --dirty`, and `vcc slice --incremental` continue working cleanly and the next `vcc lock` repopulates it.

### 2.2 Lockfile Schema (`.vcc/lock.json`)

```json
{
  "lockVersion": "1",
  "nodes": {
    "zener/core/run-turn": {
      "kind": "algorithm",
      "moduleId": "zener/core",
      "specFile": "gnd/core/@run-turn.gnd",
      "specHash": "a1b2c3d4e5f60718",
      "coreSpecHash": "9f8e7d6c5b4a3210",
      "contractHash": "1122334455667788",
      "testsHash": "8877665544332211",
      "upstreamContractHashes": {
        "zener/core/session-state": "abcd1234ef567890",
        "zener/core/dispatch-tools": "0987654321fedcba"
      },
      "targetFile": "src/core/run-turn.ts",
      "targetHash": "f0e1d2c3b4a59687",
      "testFiles": {
        "tests/core/run-turn.flow.test.ts": "1234567890abcdef"
      }
    }
  }
}
```

### 2.3 Hash Granularity

Each hash captures a distinct semantic boundary so VCC only invalidates what genuinely needs recompilation:

| Hash Field | Covered Inputs | Purpose |
| --- | --- | --- |
| `specHash` | Full normalized `.gnd` content (including `## Notes`) | Detects any edit to the specification file. |
| `coreSpecHash` | All spec fields **except** freeform `## Notes` | Distinguishes `NOTES_ONLY` documentation edits (0 code rebuilds needed) from behavioral spec changes. |
| `contractHash` | `visibility` + `language` + `target` + (`signature` or `fields`) + effective `inheritedInvariants` + owning module `depends` | Determines whether **downstream callers/users** must be marked `UPSTREAM_CHANGED`. Changing internal `## Steps` alone does **not** change `contractHash`! |
| `testsHash` | Normalized `## TestSuites` (`suite.name`, `suite.target`, and `[TC-xxx]` IDs/titles/descriptions) | Determines whether test files may be edited or must be locked **read-only** (`testsReadOnly: true`). |
| `upstreamContractHashes` | Map of `<dependency-node-id> -> contractHash` for direct `USES` and `CALLS` targets | Pinpoints exactly which upstream dependency contract changed since the last verified build. |
| `targetHash` / `testFiles` | SHA-256 prefix of normalized target and test file contents on disk | Detects manual code edits or out-of-band drift. |
| `.vcc/cache/snapshots/<specFile>.json` + `_invariants.json` | Gitignored per-file mirrored snapshot cache (with deduplicated `_invariants.json`) | Enables `O(1)` per-node snapshot reads/writes and exact field- and line-level `specDelta` generation during incremental `vcc slice` **across multiple uncommitted edits between Git commits**. |

---

## 3. Incremental Node State Machine (`vcc status` & `vcc plan --dirty`)

Comparing the live `VccGraph`, workspace files on disk, code audit results, and `.vcc/lock.json` classifies every compilable node (`data-structure` and `algorithm`) into one of **7 deterministic states**:

| State | Condition | Action in `vcc plan --dirty` | Diagnostic in `vcc audit` |
| --- | --- | --- | --- |
| `CLEAN` | Node is locked; `specHash`, `upstreamContractHashes`, `targetHash`, `testFiles` all match; audit passes with 0 errors on this node. | **Skipped** (0 tokens). | None (`0 diagnostics`). |
| `NOTES_ONLY` | Only `## Notes` changed (`specHash` changed, `coreSpecHash` & `upstreamContractHashes` & code hashes unchanged, audit passes). | **Skipped** (refresh via `vcc lock`). | None. |
| `NEW` | Node has no entry in `.vcc/lock.json`, or target/test files do not exist yet. | **Included** (`mode: "create"`). | `ERR_MISSING_TARGET_FILE` / `ERR_MISSING_TEST_FILE` if unbuilt. |
| `SPEC_CHANGED` | `coreSpecHash` differs from lockfile (`signature`, `fields`, `steps`, `invariants`, `examples`, or `testSuites` changed). | **Included** (`mode: "patch"`). | `WARN_STALE_TARGET` (when lockfile exists) prompting incremental rebuild. |
| `UPSTREAM_CHANGED` | Node's own `coreSpecHash` is unchanged, but one or more `upstreamContractHashes` changed (or an upstream node in the current plan changed its `contractHash`). | **Included** (`mode: "patch"`). | `WARN_UPSTREAM_CONTRACT_CHANGED` prompting incremental rebuild. |
| `CODE_REFINED` | `coreSpecHash` and `upstreamContractHashes` match lockfile, `targetHash` or `testFiles` changed on disk, **and** all hard-boundary & test audits pass with 0 errors. | **Skipped** (seal via `vcc lock`). | `WARN_CODE_REFINED` (non-blocking warning reminding user/agent to run `vcc lock`). |
| `DRIFTED` | Target or test file exists (and was previously built or edited), **and** violates one or more hard-boundary audit errors (`ERR_*`). | **Included** (`mode: "patch"`). | Specific `ERR_*` boundary diagnostics (`ok: false`). |

### Transitive Dirty Propagation in `vcc plan --dirty`

- If node `A` is `NEW` or `SPEC_CHANGED` **and** its `contractHash` differs from its locked `contractHash` (or `A` was never locked), all direct and transitive callers/users of `A` are included in `vcc plan --dirty` in topological order (`Level 0 -> Level N`).
- If node `A` only changed its internal `## Steps` (so `A.contractHash === locked[A].contractHash`), **only `A` is scheduled in `vcc plan --dirty`**—all downstream callers remain `CLEAN` and untouched.

---

## 4. Context-Aware Incremental Delta Slicing (`vcc slice --incremental`)

During incremental compilation, regenerating a file from scratch wastes tokens and discards valid internal refinements. Running `vcc slice <node-id> --incremental` (or whenever `.vcc/lock.json` / existing target files are present) enriches `SubgraphSlice` with an `incremental` context payload:

1. **`mode`**: `"create"` (target file does not exist yet) or `"patch"` (surgical update to existing implementation).
2. **`status` & `reasons`**: Exact status (`SPEC_CHANGED`, `UPSTREAM_CHANGED`, `DRIFTED`, etc.) and human/agent-readable change reasons.
3. **`specDelta`** *(computed deterministically against `.vcc/cache/snapshots/<specFile>.json` when present)*:
   - `contractChanged`, `stepsChanged`, `testsChanged`, `invariantsChanged`, `examplesChanged` booleans.
   - `signatureChanges` / `fieldsAdded` / `fieldsRemoved` / `fieldsModified`.
   - `invariantsAdded` / `invariantsRemoved`.
   - `testCasesAdded` / `testCasesRemoved` / `testCasesModified`.
   - `stepsDiff`: Compact `-` / `+` line diff of `## Steps`.
4. **`upstreamDeltas`**: For each upstream dependency whose `contractHash` changed, summarizes what changed in that upstream data structure or callee signature so the agent adapts call sites surgically without reading unrelated files.
5. **`existingTarget`** & **`existingTests`**: Current on-disk content of the node's target file (and test files when editable), enabling minimal surgical edits.
6. **`testPolicy` (Player-vs-Referee Separation)**:
   - Empirical reward-hacking research shows coding agents frequently weaken test assertions when allowed to edit implementation and tests simultaneously under failure pressure.
   - When `testsChanged === false` and all declared test files already exist with every `[TC-xxx]` implemented (`ERR_MISSING_TEST_FILE` / `ERR_MISSING_TESTCASE_IMPL` absent):
     - `testPolicy.testsReadOnly` is set to **`true`**.
     - `writeFence` (and `vcc fence <id> --incremental`) **automatically strips test file paths**, restricting writes strictly to `[node.target]`!
   - When `mode === "create"` or `testsChanged === true`:
     - `testPolicy.twoStageRequired` is **`true`**: `vcc-build` executes **Stage A** (author/update test files from `.gnd` contract & examples only) followed by **Stage B** (treat test files as read-only and implement/patch `node.target` until all tests and `vcc audit` pass).

---

## 5. Deferred Roadmap: Per-Language Hard-Boundary Code Adapters

Because GND and VCC's core incremental engine (`lock.ts`, `status`, `plan --dirty`, `slice --incremental`, and `testsReadOnly` write-fence isolation) are **strictly target-language-agnostic**, language-specific source inspection rules are intentionally **not** enforced in the core compiler today.

The following per-language adapter capabilities are recorded here as future opt-in language plugins so the design is preserved:

1. **Bidirectional Source Origin Headers (`@gnd-id` / `@gnd-spec`) & Orphan File Scans**:
   - Language-aware comment headers and target-directory orphan detection (accounting for multi-file conventions such as C/C++ `.h`/`.cpp`, Rust `mod.rs`, or Go package layouts).
2. **AST-Level Exported Surface & Call-Graph Lower-Bound Checks**:
   - Per-language AST adapters verifying exported `data-structure` fields, `algorithm` entrypoints, and actual callee imports (`ERR_MISSING_CALLEE_IMPORT`) across TypeScript, Python, Go, Rust, and C++.
3. **Language-Specific Anti-Ad-Hoc Lints**:
   - Escape-hatch bans (`@ts-ignore`, `as any`, empty `catch {}`, `except: pass`) and `Effects: None` purity checks tailored to each target language's AST and standard library.

---

## 6. CLI & `vcc-build` Workflow Summary

| Command | Purpose |
| --- | --- |
| `vcc status [root] [--root dir] [--json]` | Inspect language-agnostic incremental build & drift state (`CLEAN`, `NOTES_ONLY`, `NEW`, `SPEC_CHANGED`, `UPSTREAM_CHANGED`, `CODE_REFINED`, `DRIFTED`). |
| `vcc plan [root] [--root dir] [--dirty] [--json]` | Compute bottom-up compilation levels (`--dirty` prunes `CLEAN`, `NOTES_ONLY`, and `CODE_REFINED` nodes). |
| `vcc slice <node-id> [--root dir] [--incremental] [--json]` | Emit minimal subgraph context + incremental `specDelta`, `upstreamDeltas`, `existingTarget`, and `testPolicy` (`testsReadOnly` write fence). |
| `vcc fence <node-id> [--root dir] [--incremental] [--json]` | Output active writable file allowlist (omits existing unchanged test files under `--incremental`). |
| `vcc audit [root] [--root dir] [--test-results file] [--json]` | Validate specs + audit target existence, `maxLines`, imports, 1:1 `[TC-xxx]`, and lockfile drift warnings. |
| `vcc lock [node-id...] [--root dir] [--json]` | Verify zero audit errors, seal slim hashes into `.vcc/lock.json`, and refresh mirrored `.vcc/cache/snapshots/` files. |
