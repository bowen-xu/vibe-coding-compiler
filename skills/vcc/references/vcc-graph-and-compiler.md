# VCC Graph Representation & Compiler Architecture

This document defines the **internal graph intermediate representation (`VccGraph`)**, its **interactive WebUI visualization model**, **how LLM coding agents leverage the graph**, and the **compiler architecture** for Vibe Coding Compiler (VCC).

---

## 1. Compiler Mission

The VCC compiler sits between **GND (`.gnd`)** specifications and target source code to enforce three core capabilities:

1. **Spec Compliance Gate (Reject-and-Revise Loop)**: Deterministically parse `.gnd` files using the formal Peggy PEG grammar (`grammar/gnd.peggy`) and validate them against [gnd-spec.md](gnd-spec.md). Whenever a specification violates syntax, grounding, visibility, type dependency, or test-case conventions, reject it with structured, graph-located diagnostics so the LLM agent can fix it precisely.
2. **Canonical Graph IR (`VccGraph`) + WebUI Visualization**: Compile the specification workspace into a typed directed graph (`VccGraph`) that can be serialized to JSON and explored visually in an interactive WebUI across abstraction levels.
3. **Graph-Driven Agent Control**: Expose graph queries, context slicing, compilation planning, write-scope fencing, and post-generation code auditing as deterministic tools so LLM coding agents operate with surgical precision rather than ad-hoc repo guessing.

---

## 2. Internal Graph Representation (`VccGraph`)

`VccGraph` captures the entire system using **5 node types** and **6 directed edge types**:

### 2.1 Node Types

| Node Type | Source | Key Properties |
| --- | --- | --- |
| `ModuleNode` | `kind: module` (`arch.gnd` / `module.gnd`) | `id`, `relPath`, `target`, `language`, `responsibility`, `nonGoals`, `depends[]`, `limits`, `health` |
| `DataStructureNode` | `kind: data-structure` (`#<name>.gnd`) | `id`, `name`, `moduleId`, `visibility` (`export` \| `internal`), `target`, `language`, `description`, `fields[]`, `fieldsHash`, `health` |
| `AlgorithmNode` | `kind: algorithm` (`@<name>.gnd`) | `id`, `moduleId`, `visibility` (`export` \| `internal`), `target`, `language`, `description`, `signature`, `examples[]`, `stepsRaw`, `recursive`, `limits`, `signatureHash`, `health` |
| `InvariantNode` | `[INV-xxx]` entries | `id`, `ownerId`, `ownerKind`, `statement` |
| `TestSuiteNode` / `TestCaseNode` | `## TestSuites` | `name`, `target`, `id`, `title`, `description`, `status` (`passed` \| `failed` \| `missing` \| `skipped` \| `unknown`) |

### 2.2 Edge Types

| Edge Type | Direction | Semantics |
| --- | --- | --- |
| `CONTAINS` | `Module -> Submodule` | Hierarchical architecture tree (drives collapsible compound views and invariant/language inheritance). |
| `GROUNDS` | `Module -> DataStructure / Algorithm` | Connects a module to the concrete data structures and algorithms implementing it; carries `visibility: export \| internal`. |
| `DEPENDS` | `Module -> Module` | Declared module dependency allowlist; statically checked to remain a DAG. |
| `USES` | `Algorithm / DataStructure -> DataStructure` | Explicit link or named PascalCase type dependency checked against module `depends` and `export` visibility. |
| `CALLS` | `Algorithm -> Algorithm` | Nested algorithm invocations extracted from `## Steps` links (and cross-checked against actual code imports in both directions). |
| `VERIFIES` | `TestSuite / TestCase -> Node` | Links every specification test artifact to the node it verifies. |

### 2.3 WebUI Visualization Model

The WebUI renders `VccGraph` as a **zoomable compound graph** (nested containers rather than an unreadable flat hairball):

- **Progressive Zoom**: Displays top-level modules cleanly by default (`depth = 2`). Clicking any module expands into its child modules, grounded `export`/`internal` algorithms, and nested call edges.
- **Live Health Coloring**:
  - **Green**: Spec valid, code isomorphic, all `[TC-xxx]` passed.
  - **Amber**: Spec updated or code drifted (recompilation needed).
  - **Red**: Spec/visibility/cycle error, failed or missing `[TC-xxx]`, or `maxLines` threshold exceeded (`SPLIT_REQUIRED`).
- **Synchronized Inspector**: Selecting any node displays its `.gnd` source, full inherited invariant chain, linked `TestCases`, structured diagnostics, and target file mapping.

---

## 3. How LLM Agents Leverage `VccGraph`

Without a structured graph, coding agents rely on `grep` and broad file reads—leading to lost context, architectural drift, duplicate utilities, and unintended edits. With `VccGraph` exposed via CLI/tools, agents operate with six deterministic capabilities:

### 3.1 Progressive Map Navigation (Replacing Blind Repo Scanning)
Before touching code, an agent queries the graph instead of trawling raw source files:
- `graph.overview(depth=2)`: Reads L0–L1 modules and responsibilities to grasp the overall architecture in seconds.
- `graph.search(query, kind, exportedOnly)`: Finds which module owns a responsibility and whether an `export` algorithm already exists for nested reuse—eliminating context amnesia and duplicated logic.

### 3.2 Minimal Subgraph Context Slicing
When compiling a specific `algorithm`, the agent does not manually assemble context. The graph engine extracts the exact minimal sufficient subgraph via `graph.slice(algorithmId)`:
- Walks `CONTAINS` upward to the root to collect **all inherited `Invariants`**.
- Walks `CALLS` outward by 1 hop to collect **only the `Signature` and relevant `Data` of called algorithms** (never leaking their internal implementations).
- Includes the target algorithm's own `Steps` and full `TestSuites`.

Regardless of whether the repository has 5,000 or 500,000 lines of code, each compilation turn sees only a few kilobytes of clean, zero-noise context.

### 3.3 Topological Compilation Planning & Parallel Execution
Using `DEPENDS` and `CALLS`, `graph.plan()` computes the topological compilation order for dirty nodes:
- Compiles lower-level callee `algorithm`s first and verifies their `TestSuites` pass before compiling callers.
- Independent algorithms on the same topological level can be compiled **in parallel** by separate subagents with zero merge conflicts.
- If a callee's `Steps` change while its `Signature` remains intact, the planner prunes unaffected callers from unnecessary recompilation.

### 3.4 Pre-Edit Blast-Radius Analysis
Before modifying a module's `Data` contract or an `export` algorithm's `Signature`, the agent runs `graph.impact(nodeId)`:
- Traverses `CALLS` and `DEPENDS` in reverse to enumerate every affected downstream algorithm and `[TC-xxx]` test case.
- Ensures affected `.gnd` specs are updated together before code generation—eliminating "fix one thing, silently break three others."

### 3.5 Graph-Located Diagnostics for the Reject-and-Revise Loop
When an agent submits new or updated `.gnd` files, `vcc check --json` returns deterministic, graph-coordinate diagnostics rather than vague prose:
- `ERR_ORPHAN_ALGORITHM`: Algorithm is not registered in its owning module's `Grounding` section.
- `ERR_VISIBILITY_VIOLATION`: Algorithm `A` calls an `internal` algorithm in module `B` or a module outside `depends`.
- `ERR_MODULE_CYCLE`: Reports the exact cycle chain (e.g., `M1 -> M2 -> M3 -> M1`).
- `ERR_MISSING_TESTCASE` / `ERR_DUPLICATE_TESTCASE`: Missing mandatory `TestSuites` or duplicate `[TC-xxx]` IDs.

With exact node IDs, file locations, and remediation hints, agents converge on valid specs within 1–2 turns without drifting.

### 3.6 Write-Scope Fencing & Reverse Graph Alignment
- **Compile-Time Write Fence**: Before code generation for an `algorithm`, the graph emits the strict writable path allowlist (`[alg.target, ...suites.map(s => s.target)]`). Any attempt by the coding agent to edit files outside this fence is rejected—physically preventing unsolicited "helpful refactoring."
- **Post-Generation Reverse Projection**: The compiler parses generated source imports, line counts, and test file `[TC-xxx]` markers, projecting them back onto `VccGraph`:
  - Undeclared cross-module imports -> flagged as red violation edges and rejected.
  - Missing, skipped, or failing `[TC-xxx]` -> rejected until fixed.
  - File length exceeding `limits.maxLines` -> triggers `SPLIT_REQUIRED`, prompting the human and agent to decompose the node on the graph before recompiling.
- **Bubble-Up Proposals**: If target implementation reveals a genuine flaw in an ancestor module's contract or dependency allowlist, the agent must not secretly alter upper `.gnd` files; it emits a structured **Bubble-Up Proposal** for human approval.

### 3.7 Standard Language Tooling Suite (`diff`, `refs`, `rename`, `fmt`)
Like production programming language toolchains (`gofmt`, `buf breaking`, `tsserver`), VCC exposes everyday structural tools directly over `VccGraph`:
- `vcc diff [--base <git-ref|graph.json>]`: Semantic architecture diff highlighting added/removed/renamed/modified modules, algorithms, breaking exported signature changes, and dropped invariants.
- `vcc refs <symbol>`: Finds definitions and all cross-workspace references for modules, algorithms, `[INV-*]` invariants, and `## Data` types.
- `vcc rename <old-id> <new-id> [--dry-run]`: Atomically renames a module or algorithm, moves files/directories, updates `id`/`module`/`depends`, and rewrites all relative `.gnd` links.
- `vcc fmt [--check]`: Deterministically formats `.gnd` frontmatter key order, sorted `depends`, and section spacing.

### 3.8 Incremental Compilation & Lockfile (`status`, `plan --dirty`, `slice --incremental`, `lock`)
To avoid expensive full-workspace recompilation while keeping spec-to-code state tracked deterministically across any target programming language, VCC implements a language-agnostic incremental engine (documented in full in [incremental-build-and-audit.md](incremental-build-and-audit.md)):
- **Committed Build Lockfile (`.vcc/lock.json`) + Per-File Mirrored Snapshot Cache (`.vcc/cache/snapshots/`)**: `vcc lock` records slim per-node hashes (`specHash`, `coreSpecHash`, `contractHash`, `testsHash`, `upstreamContractHashes`, `targetHash`, `testFiles`) into Git-tracked `.vcc/lock.json`, while writing `O(1)` per-node mirrored snapshots (`.vcc/cache/snapshots/<specFile>.json` + `_invariants.json`) for uncommitted delta diffs.
- **Deterministic Incremental State Machine (`vcc status` & `vcc plan --dirty`)**: Classifies nodes into `CLEAN`, `NOTES_ONLY`, `NEW`, `SPEC_CHANGED`, `UPSTREAM_CHANGED`, `CODE_REFINED` (`WARN_CODE_REFINED`), and `DRIFTED`, pruning unchanged nodes and callers whose upstream `contractHash` did not change.
- **Delta Context & Player/Referee Separation (`vcc slice --incremental`)**: Attaches exact `specDelta`, `upstreamDeltas`, and `existingTarget` for surgical code patching, and automatically locks existing unchanged test files read-only (`testsReadOnly: true`) so code edits cannot weaken test assertions.

---

## 4. Compiler Package Architecture

The repository is structured as a modular TypeScript package with strict unidirectional dependencies:

1. **`src/core`** (pure deterministic engine; zero UI and zero LLM runtime dependencies):
   - `parser`: Parses `.gnd` frontmatter and sections via the Peggy PEG grammar into typed spec records.
   - `graph`: Builds and serializes `VccGraph` (nodes, edges, inherited invariants, content hashes, logical target & suite resolution).
   - `checker`: Runs all syntax, grounding, DAG, visibility, cross-module type reference, language-leakage, and `TestSuites` checks; produces structured diagnostics.
   - `audit`: Audits generated target code (existence, `maxLines` bloat, illegal imports, and 1:1 `[TC-xxx]` test verification).
   - `lock`: Manages `.vcc/lock.json`, computes language-agnostic `vcc status`, dirty-only `vcc plan --dirty`, incremental `specDelta` / `upstreamDeltas` / `testPolicy` context slices, and `vcc lock` sealing.
   - `query`: Implements `overview`, `search`, `slice`, `impact`, `fence`, and topological `plan`.
   - `diff`: Computes semantic architecture diffs (`vcc diff`) against Git refs or baseline graph snapshots.
   - `tooling`: Implements `vcc refs`, atomic `vcc rename`, and canonical `vcc fmt`.
2. **`src/cli.ts`**:
   - Human- and agent-friendly CLI with uniform `--root <dir>` support (`check`, `audit`, `status`, `lock`, `graph`, `overview`, `search`, `slice`, `impact`, `plan`, `fence`, `diff`, `refs`, `rename`, `fmt`, `serve`, `version`).
3. **`src/web`**:
   - Interactive WebUI served by `vcc serve`, watching `.gnd` changes in real time and rendering the zoomable compound `VccGraph` alongside a synchronized spec/diagnostics inspector.
