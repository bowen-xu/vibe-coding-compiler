# VCC & GND Improvement Log

This log collects real-world friction points, bugs, grammar gaps, and workflow insights discovered while using **VCC (Vibe Coding Compiler)** and **GND (`.gnd`)** on actual projects. Entries are curated via the `vcc-log` skill to drive general, root-cause improvements to the compiler.

## Entries

<!-- New entries are appended below by the vcc-log skill -->

### [2026-12-31] Counter the LLM "Markdown = Disposable Design Doc" Bias & Add Semantic `vcc diff`
- **Category**: `Skill Workflow`
- **Source Project**: `Zener` (expanding an existing `protocols` + `core/scheduler` + `core/loop` GND tree with `secrets`, `providers`, `cli`, and `ui`)
- **Priority**: `P0`
- **Observation**: When new requirements were added to a project that already had a valid GND specification tree (`zener/protocols`, `zener/core/scheduler`, `zener/core/loop`), the agent authored a fresh set of specs from scratch, overwrote `arch.gnd.md` and `core/module.gnd.md`, silently renamed `zener/protocols` to `zener/protocol` and `zener/core/loop` to `zener/core/turn`, and left 3 orphaned directories on disk.
- **Root Cause / Gap**:
  1. **Cognitive prior bias**: LLMs treat `.ts`/`.py`/`.rs` files as live production source code (inspect first, edit surgically), but subconsciously treat `.md` files as disposable design drafts that can be rewritten cleanly from scratch whenever requirements expand.
  2. `skills/vcc/SKILL.md` does not explicitly counter this bias by framing GND files as **formal source code** requiring read-before-write (`vcc overview`) and explicit disclosure before renaming/deleting existing modules or algorithms.
  3. Unlike standard codebases where `git diff` or `buf breaking` makes structural refactoring loud and reviewable, VCC lacks a graph-level `vcc diff` summary to surface added/renamed/deleted modules, algorithms, and dropped invariants without forbidding legitimate refactoring.
- **Proposed Improvement**:
  1. Explicitly state in `skills/vcc/SKILL.md` that GND files are **first-class source code (never disposable design docs)**: when `arch.gnd.*` already exists, always inspect `vcc overview` first, evolve incrementally like editing `src/`, and communicate any intentional renames or deletions explicitly rather than doing them silently.
  2. Add `vcc diff [root] [--base <git-ref|graph.json>]` as a **semantic architecture review tool** (analogous to `git diff --stat` / `buf breaking`, not a ban on refactoring) that highlights added/modified/removed/renamed modules, algorithms, exported signatures, and `[INV-*]` invariants.

### [2026-12-31] Drop `.md` Suffix (Use `.gnd`) & Provide Standard Language Tooling Suite
- **Category**: `Grammar`
- **Source Project**: `Zener` / VCC ecosystem design review
- **Priority**: `P1`
- **Observation**: User noted that `.gnd.md` reinforces the "just a Markdown doc" perception for LLMs and requested that VCC offer the same standard language tooling programmers expect from real programming languages, while considering dropping `.md` in favor of a dedicated `.gnd` extension (given the full GND syntax is already bundled inside the `vcc` skill at `references/gnd-spec.md`).
- **Root Cause / Gap**:
  1. The `.gnd.md` double extension blurs the boundary between documentation and source code, weakening LLM "source-code editing" instincts and cluttering filenames (`@run-turn.gnd.md`).
  2. Beyond `check`/`audit`/`slice`/`plan`/`serve`, VCC currently lacks everyday language tooling that makes safe refactoring and navigation effortless (safe rename, find references, formatter, architectural diff, editor/LSP integration).
- **Proposed Improvement**:
  1. Evaluate migrating the canonical file extension from `.gnd.md` to `.gnd` (`arch.gnd`, `module.gnd`, `@alg.gnd`), paired with optional `.gitattributes` (`*.gnd linguist-language=Markdown`) or editor association so Markdown readability is preserved while clearly signaling first-class source code to both LLMs and tools.
  2. Plan a standard language-tooling layer in VCC:
     - `vcc rename <old-id> <new-id>` (atomic refactor updating filename, frontmatter `id`, `depends`, `## Grounding`, and all caller links),
     - `vcc refs <node-id|type-name>` / `vcc def` (cross-module symbol & caller lookup),
     - `vcc diff` (graph-level architectural diff against Git ref or baseline),
     - `vcc fmt` (canonical section/frontmatter formatting),
     - Optional lightweight LSP / VS Code syntax extension later.

### [2026-12-31] Expand `WARN_LANGUAGE_LEAKAGE` to Suite Extensions and Runtime Idioms
- **Category**: `Checker`
- **Source Project**: `Zener`
- **Priority**: `P1`
- **Observation**: While cleaning TypeScript hints out of `Zener/gnd/`, 10 algorithm specs still had hardcoded `-> tests/.../*.test.ts` suite paths, and `dispatch-tools.gnd.md` still contained `await` and `without throwing`. `vcc check` reported zero `WARN_LANGUAGE_LEAKAGE` warnings on them; they were only caught by manual regex scanning.
- **Root Cause / Gap**: The language-leakage checker covers selected syntax patterns (`Promise<`, `===`, `Number.is*`, `Array.*`) in `## Data` / `## Signature` / `## Steps`, but does not inspect `### Suite: <name> -> <path>` for hardcoded language file extensions (`.test.ts`, `.py`, `.go`, `.rs`) or catch common language/runtime idioms (`await`, `throw`, `try/catch`, `AbortSignal`, `Date.now()`, `new Map()`, `RangeError`).
- **Proposed Improvement**:
  1. Support extension-free logical test suite target paths (e.g., `-> tests/core/run-turn.flow`) resolved according to effective `language`, and emit `WARN_LANGUAGE_LEAKAGE` when a suite path hardcodes a target-language extension.
  2. Expand `checker.ts`'s leakage patterns to flag `await`, `throw`, `try/catch`, JS/Node built-ins (`AbortSignal`, `Date.now`, `new Map`, `RangeError`, `Uint8Array`, `Buffer`), and analogous Python/Go/Rust idioms inside language-agnostic sections.

### [2026-12-31] Detect Undeclared or Inverted Cross-Module Type References in `## Data` / `## Signature`
- **Category**: `Checker`
- **Source Project**: `Zener`
- **Priority**: `P1`
- **Observation**: `zener/protocol` (a zero-dependency leaf module) temporarily referenced `HttpSpec` inside `HttpFetchPort` even though `HttpSpec` was declared downstream in `zener/providers`. Separately, `CancelSignal` and `HttpFetchPort` were used in algorithm signatures before being declared in `zener/protocol`'s `## Data`. Neither issue was flagged by `vcc check`.
- **Root Cause / Gap**: `checker.ts` enforces module `depends` boundaries on algorithm `CALLS` edges, but does not cross-check custom type identifiers referenced in `## Data` or `## Signature` against declared types in the current module and its allowed `depends` modules.
- **Proposed Improvement**: Index all `export` and `internal` type names declared under `## Data` (plus the built-in abstract GND type vocabulary) and emit a diagnostic (`WARN_UNKNOWN_TYPE` / `ERR_TYPE_DEPENDENCY_VIOLATION`) when a spec references an undeclared type or a type owned by a module outside its `depends` allowlist.

### [2026-12-31] Standardize Workspace Root Handling Across CLI Subcommands (`vcc slice`)
- **Category**: `Graph & Query`
- **Source Project**: `Zener`
- **Priority**: `P2`
- **Observation**: Running `vcc slice /Users/bowenxu/Codes/Zener zener/core/scheduler/schedule-next` failed with `Algorithm "/Users/bowenxu/Codes/Zener" not found` because `check`/`overview`/`plan` place `[root]` first while `slice` expects `<algorithm-id> [root]`.
- **Root Cause / Gap**: Reversed positional argument ordering between graph-level commands (`<cmd> [root]`) and node-level commands (`slice <id> [root]`) causes unnecessary invocation errors for both users and LLM agents.
- **Proposed Improvement**: Accept a uniform `--root <dir>` flag on all subcommands, and when `vcc slice` sees an existing directory path as its first positional argument (or misses a node ID), print a clear usage hint (`vcc slice <algorithm-id> [root]` / `--root <dir>`).

### [2026-12-31] Enforce Hard-Boundary / Soft-Interior Spec-to-Code Mapping, Drift Lockfile & Incremental Build
- **Category**: `Audit`
- **Source Project**: `VCC` / `vcc-build` architecture design discussion
- **Priority**: `P0`
- **Observation**: Currently `vcc-build` only relies on unidirectional `target:` path declarations and `writeFence` constraints; VCC does not persist a spec-to-code build manifest, embed reverse source headers in generated code, detect untracked orphan files in `src/`, or distinguish stale specs from safe manual code refinements vs. breaking architectural drift.
- **Root Cause / Gap**: Without deterministic bidirectional binding and a hash-based lockfile, VCC cannot guarantee without an LLM that target code stays aligned with `.gnd` specifications—yet mapping every line of `## Steps` to target code statements would destroy GND's value as an upper-level abstraction.
- **Proposed Improvement**: Adopt a **Hard-Boundary, Soft-Interior** deterministic contract model (phased rollout):
  1. **Phase 1 (Language-agnostic core)**:
     - **Bidirectional file ownership**: Require machine-readable origin headers in generated target/test files (`@gnd-id`, `@gnd-spec`) and flag untracked orphan files under target source directories (with an explicit allowlist for glue/entry files).
     - **Call-graph lower bound**: In addition to blocking illegal imports (`ERR_ILLEGAL_CODE_IMPORT`), verify that declared nested calls (`[callee](./@b.gnd)`) actually import the callee's target module so agents cannot copy-paste callee logic inline.
     - **Hash lockfile (`.vcc/lock.json`) & incremental builds**: Record `specHash`, `contractHash` (`signatureHash`/`fieldsHash` + effective `invariants` + `depends`), `targetHash`, and `testHash` per node. Add `vcc status` / `vcc audit` drift classification (`CLEAN`, `STALE`, `CODE_REFINED` for internal edits that still pass all boundary/test checks and can be accepted via `vcc lock`, and `DRIFTED` hard-blocked) plus `vcc plan --dirty` incremental compilation.
  2. **Phase 2 (Per-language AST & test-runner verification)**:
     - **Exported API surface AST checks**: Verify target files export the expected `data-structure` fields and `algorithm` entrypoints/visibility while leaving private helpers, internal control flow, and optimizations completely free.
     - **Executable behavioral binding**: Ingest machine-readable test runner results (JSON/TAP/JUnit) into `vcc audit` to prove every `[TC-xxx]` passed on the latest build, with optional `[INV-xxx]` / `## Examples` traceability checks.

### [2026-12-31] Guard Against Ad-Hoc Boundary-Gaming Code During `vcc-build`
- **Category**: `Audit`
- **Source Project**: `VCC` / `vcc-build` architecture design discussion
- **Priority**: `P1`
- **Observation**: Under a Hard-Boundary / Soft-Interior compiler model, LLM agents can fall prey to Goodhart's Law—writing ad-hoc hacks solely to pass static boundary checks and fixed tests (e.g., special-casing test inputs, adding dead callee imports, swallowing errors with empty `catch {}`, using type-escape hatches, or smuggling hidden mutable state into a pure algorithm).
- **Root Cause / Gap**: Static boundary checks alone do not detect structural cheat fingerprints, pure-function side-effect violations, or test-only hardcoding, and workflows that pressure agents to "make the build pass at all costs" incentivize hacks over architecture updates.
- **Proposed Improvement**: Layer four complementary anti-ad-hoc defenses:
  1. **Deterministic cheat-fingerprint lints (`vcc audit`)**:
     - Enforce `Effects: None` purity (flag I/O imports, module-level mutable state, `Date.now()`, `Math.random()` inside pure algorithms as `ERR_UNDECLARED_EFFECT`).
     - Reject escape hatches (`catch {}`, `as any`, `@ts-ignore`, `# type: ignore`, lint-disable directives) and unused/discarded callee imports.
     - Warn when unique literal constants from `tests/` or `## Examples` appear hardcoded inside `src/` (`WARN_TEST_LITERAL_IN_SOURCE`).
     - Flag abnormal cyclomatic/branching complexity spikes relative to spec size (`WARN_COMPLEXITY_SPIKE`).
  2. **Invariant-driven property-based testing**: Encourage mapping `## Invariants` to randomized property tests so hardcoding against fixed `[TC-xxx]` examples fails deterministically.
  3. **Frictionless Bubble-Up / Split exits**: Treat stopping with a structured `Bubble-Up Proposal` or `Split Proposal` as a first-class successful outcome when parent contracts genuinely conflict with implementation reality.
  4. **Scoped 1:1 independent review**: Leverage the small 1-spec-to-1-file surface for optional read-only semantic review (human or independent critic) comparing `## Steps` + `## Invariants` against the target file.
