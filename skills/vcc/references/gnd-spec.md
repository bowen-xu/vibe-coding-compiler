# GND Language Specification (v0.1)

This document defines the syntax, static semantics, test contracts, and deterministic checking rules for **GND (Grounded Natural Description Language)** specification files (`.gnd.md`), compiled by **Vibe Coding Compiler (VCC)** via the formal Peggy grammar in [grammar/gnd.peggy](../grammar/gnd.peggy).

This specification is designed to be read by both **human architects** and **LLM coding agents**. Coding agents must follow these rules strictly when authoring `.gnd.md` documents and compiling them into target code; non-compliant specifications are rejected by `vcc check` for automated revision.

> **Compilation Boundary**: Specification authoring, validation (`vcc check`), graph querying, and visualization (`vcc serve`) operate strictly on `.gnd.md` files. Coding agents must **only compile or generate target source code and test code when the user explicitly invokes `vcc build` (or `/vcc-build`)**.

---

## 1. Core Model: Two First-Class Node Kinds

GND defines exactly two first-class specification kinds, declared via the `kind` field in YAML frontmatter:

1. **`module` (Structural & Responsibility Space)**
   - Describes a cohesive unit of responsibility with explicit boundaries, non-goals, data contracts, inheritable invariants, and dependency allowlists.
   - **The top-level system architecture (`architecture`) is simply the root `module`** (a `module` with no parent). No separate architecture kind exists.
   - A `module` decomposes recursively into child `module`s and must ultimately **ground** its responsibilities onto concrete `algorithm`s.
2. **`algorithm` (Execution & Computation Space)**
   - Describes how executable operations are organized so they can be compiled directly into target source code.
   - Every `algorithm` belongs to exactly one `module` and automatically inherits all invariants and dependency rules from its owning `module` ancestor chain.
   - **Algorithms can nest/call other algorithms** (analogous to function calls) to decompose complex logic cleanly.
   - Every `algorithm` **must** declare explicit `TestSuites` and `TestCases` that map 1:1 to concrete test files and test cases.

```text
[module: root-architecture]
  ├── [module: subsystem-a]                        <-- module nests module (decomposition)
  │     ├── (ground) -> [algorithm: entry-alg]     <-- module grounds onto algorithm
  │     │                 ├── (call) -> [algorithm: helper-1]   <-- algorithm nests algorithm
  │     │                 └── (call) -> [algorithm: helper-2]
  │     └── [module: sub-a1]
  │           └── (ground) -> [algorithm: ...]
  └── [module: subsystem-b]
```

---

## 2. File Naming & Directory Conventions

- **File extension**: All GND specifications must use the `.gnd.md` suffix.
- **Required Root Architecture File (`arch.gnd.md`)**:
  - Every GND project **must contain exactly one `arch.gnd.md`** serving as the root `module` (`kind: module`).
  - `arch.gnd.md` **must declare the project's default target programming `language`** in frontmatter (e.g., `language: typescript`, `language: python`, `language: go`, `language: rust`).
  - All other `.gnd.md` files (child `module`s and `algorithm`s) **inherit `language` top-down** from `arch.gnd.md` through their ancestor chain, and may optionally declare `language: <override>` in frontmatter to override the target language for a specific submodule subtree or algorithm.
  - Every non-root `module` must be reachable from `arch.gnd.md` via `## Grounding -> Submodules` (no detached orphan modules).
- **Required Algorithm Filename Prefix (`@<algorithm-name>.gnd.md`)**:
  - Every `algorithm` (`kind: algorithm`) specification file **must have a filename starting with `@`** (e.g., `@run-turn.gnd.md`, `@dispatch-tools.gnd.md`).
  - `vcc check` enforces this rule deterministically via `ERR_ALGORITHM_FILENAME`. Using `@` visually distinguishes executable algorithms from `arch.gnd.md` / `module.gnd.md`, groups algorithms cleanly at the top of each module directory, and remains valid across Windows, macOS, Linux, Git, shells, and Markdown.
- **Recommended isomorphic layout**: Directory nesting mirrors the `module` hierarchy:
  - The root architecture lives at `arch.gnd.md`.
  - Each child `module` lives in its own directory with `module.gnd.md` as its specification file.
  - Algorithms owned by a module live in the same directory as `@<algorithm-name>.gnd.md`.
  - Child modules live in subdirectories (`<submodule-name>/module.gnd.md`).
- **Semantic anchors**: Tools treat Frontmatter `id`, `module`, and standard Markdown relative links as the authoritative semantic graph.

---

## 3. `module` Specification (`kind: module`)

### 3.1 Frontmatter

```yaml
---
kind: module                  # Required. Literal "module".
id: zener/core                # Required. Globally unique path-style identifier.
target: src/core/             # Required. Target source directory mapped to this module.
language: typescript          # Required in arch.gnd.md; optional override in child modules.
depends:                      # Optional. Allowlist of external/sibling module IDs.
  - zener/shared
limits:                       # Optional. Bloat thresholds triggering split warnings/errors.
  maxSubmodules: 7
  maxAlgorithms: 8
---
```

### 3.2 Standard Sections

Semantic blocks use level-2 Markdown headings (`##`):

| Section | Required | Semantics |
| --- | --- | --- |
| `## Responsibility` | Yes | States what this module owns. Supports `- Non-Goal: ...` lines to explicitly forbid out-of-scope behavior and prevent unsolicited refactoring. |
| `## Data` | No | Defines data structures, state models, or error contracts owned by this module. Each item is prefixed with `` `export` `` or `` `internal` ``. |
| `## Invariants` | Recommended | Hard architectural rules with unique short IDs (e.g., `- [INV-CORE-01] ...`). **Automatically inherited** by all descendant `module`s and `algorithm`s. |
| `## Grounding` | Yes | Declares how this module decomposes and grounds into `Submodules` and/or `Algorithms`. All references must use standard Markdown relative links. Each item under `Algorithms` must be prefixed with `` `export` `` (public boundary) or `` `internal` `` (module-private). |
| `## TestSuites` | No | Optional module-level integration tests using the exact same syntax as `algorithm` `## TestSuites`. |

### 3.3 Example `module` (`core/module.gnd.md`)

```markdown
---
kind: module
id: zener/core
target: src/core/
depends:
  - zener/shared
limits:
  maxAlgorithms: 8
---

## Responsibility
Drives the core agentic scheduling loop, streaming event dispatch, and tool orchestration.
- Non-Goal: Must not contain domain-specific prompts, UI rendering code, or vendor-specific HTTP transport logic.

## Data
- `export` `SessionState`: Ordered message history, step counter, and extensible session metadata.
- `export` `TurnResult`: Discriminated outcome `completed` | `canceled` | `failed(code, reason)`.
- `internal` `PendingToolCall`: Buffered tool invocation extracted from a single model stream.

## Invariants
- [INV-CORE-01] Module dependencies must remain strictly acyclic.
- [INV-CORE-02] Every external write-capable tool must pass through a policy approval hook before execution (deny by default).

## Grounding
- Submodules:
  - [context](./context/module.gnd.md): Token budget accounting and history compaction.
- Algorithms:
  - `export` [run-turn](./@run-turn.gnd.md): Executes the main model-sampling and tool-feedback turn loop.
  - `internal` [dispatch-tools](./@dispatch-tools.gnd.md): Validates, authorizes, and executes tool call batches.

## TestSuites

### Suite: `core-integration` -> `tests/core/core.integration.test.ts`
- `[TC-CORE-01]` Minimal closed loop: With a mock provider and one read-only tool and zero extensions, completes a 2-step turn and emits ordered events.
```

---

## 4. `algorithm` Specification (`kind: algorithm`)

### 4.1 Frontmatter

```yaml
---
kind: algorithm               # Required. Literal "algorithm".
id: zener/core/run-turn       # Required. Globally unique identifier.
module: zener/core            # Required. Owning module ID.
target: src/core/run-turn     # Required. Logical target path (extension auto-derived from effective language, or explicit).
language: rust                # Optional. Inherits from owning module / arch.gnd.md if omitted.
recursive: false              # Optional. Must be true if self-recursion is intentional.
limits:                       # Optional. Triggers split guidance when exceeded.
  maxLines: 180
---
```

### 4.2 Standard Sections

| Section | Required | Semantics |
| --- | --- | --- |
| `## Signature` | Yes | Declares `Input`, `Output`, and `Effects` (observable side effects). |
| `## Invariants` | No | Local invariants and edge-case rules (`[INV-xxx]`), combined with all inherited ancestor module invariants. |
| `## Steps` | Yes | Organizes executable operations (sequence, branching, loops, concurrency/cancellation, error handling, rollback). **Nested calls to other algorithms must use standard Markdown relative links `[name](./@path.gnd.md)`** so the compiler builds an exact call graph. |
| `## TestSuites` | **Yes** | Declares mandatory test suites and 1:1 test cases verifying this algorithm. |

### 4.3 Language-Agnostic Pseudo-Code & Abstract Types

GND is an **upper-level, target-language-agnostic specification language**. While `arch.gnd.md` (and optional overrides) choose the compilation backend `language`, **`## Data`, `## Signature`, and `## Steps` must remain language-agnostic pseudo-code** so specs stay clean and portable across target languages:

- **Abstract Type Vocabulary**:
  - Scalars: `Bool`, `Int`, `Float`, `Number`, `String`, `Bytes`, `Void`, `Any`
  - Composites: `List<T>`, `Map<K, V>`, `Set<T>`, `Optional<T>`, `Tuple<A, B>`, `Record { field: Type }`, `Union(A | B)`, `Result<T, E>`, `Stream<T>`, `Async<T>`
- **Language-Agnostic Steps (Structured Pseudo-Code)**:
  - Express operations using universal control flow and semantics (`for each`, `while`, `if / else`, `filter finite numbers`, `clamp to [min, max]`, `escape HTML`, `fail(ERROR_CODE)`, `call [helper](./helper.gnd.md)`).
  - **Avoid target-specific syntax or runtime APIs** (e.g., do not write `Promise<T>`, `Number.isFinite`, `math.isfinite`, `list[T]`, `dict[K, V]`, `boolean[][]`, `Record<K, V>`, `===`, `std::`, or `statistics.median`). `vcc check` emits `WARN_LANGUAGE_LEAKAGE` when target-language syntax leaks into specs.
- **Extension-Free Logical `target` Paths**:
  - Algorithms may omit the file extension in `target` (e.g., `target: src/chart/render-svg-chart`); VCC derives the physical target path from the effective `language` (`typescript` -> `.ts`, `javascript` -> `.js`, `python` -> snake_case `.py`, `go` -> snake_case `.go`, `rust` -> snake_case `.rs`). Explicit file extensions are also supported when needed.

### 4.4 Example `algorithm` (`core/@run-turn.gnd.md`)

```markdown
---
kind: algorithm
id: zener/core/run-turn
module: zener/core
target: src/core/run-turn
limits:
  maxLines: 180
---

## Signature
- Input: `state: SessionState`, `provider: ModelProvider`, `cancelSignal: CancelSignal`, `maxSteps: Int`
- Output: `Async<TurnResult>`
- Effects: Emits structured turn events; may trigger authorized tool executions.

## Invariants
- [INV-TURN-01] Abort immediately when `cancelSignal` is triggered without committing partial tool results to `state`.
- [INV-TURN-02] Never swallow tool execution failures; always feed structured error results back to the model.

## Steps
1. Set `step = 0`.
2. Loop until a terminal `TurnResult` is returned:
   - If `cancelSignal` is aborted -> emit `turn_canceled` and return `canceled`.
   - If `step >= maxSteps` -> emit `turn_failed(BUDGET_EXCEEDED)` and return `failed`.
   - Increment `step` and call [context/prepare-window](./context/@prepare-window.gnd.md) to build a budget-compliant `window`.
   - Stream chunks from `provider.stream(window, cancelSignal)`:
     - Forward text and reasoning deltas as events in real time.
     - Append tool invocation requests to `pendingCalls`.
   - If `pendingCalls` is empty -> append assistant message to `state`, emit `turn_completed`, and return `completed`.
   - Else -> call internal algorithm [dispatch-tools](./@dispatch-tools.gnd.md), append results to `state` in original call order, and continue the loop.

## TestSuites

### Suite: `core-flow` -> `tests/core/run-turn.flow.test.ts`
- `[TC-TURN-01]` Single-step text completion: Model streams text with no tool calls -> completes in 1 step with ordered `text_delta* -> turn_completed` events.
- `[TC-TURN-02]` Multi-step tool feedback: Step 1 emits 2 tool calls and step 2 produces the final answer -> tool results are appended in original order and turn returns `completed` after 2 steps.

### Suite: `abort-and-error` -> `tests/core/run-turn.error.test.ts`
- `[TC-TURN-03]` Mid-stream abort: `cancelSignal` fires during streaming -> stream stops immediately, returns `canceled`, and leaves no partial tool results in `state`.
- `[TC-TURN-04]` Step budget exceeded: Model keeps requesting tools beyond `maxSteps` -> halts exactly at budget limit and returns `failed(BUDGET_EXCEEDED)`.
- `[TC-TURN-05]` Tool failure feedback: A tool raises an error -> error is captured as a structured tool result and fed back to the model without crashing the loop.
```

---

## 5. `TestSuites` & `TestCases` Contract

1. **1 TestSuite = 1 Test Code File**:
   - Heading format:
     - Explicit target path: `` ### Suite: `<suite-name>` -> `<target-test-file>` ``
     - Implicit target path: `` ### Suite: `<suite-name>` `` (derived deterministically from project config, e.g., `tests/<module>/<algorithm>.<suite-name>.test.ts`).
   - Every `algorithm` must contain at least one `Suite`, and every `Suite` must contain at least one `TestCase`.
2. **1 TestCase = 1 Concrete Test**:
   - Item format:
     `` - `[TC-xxx]` <Title>: <Given / Input> -> <Expected Outcome> ``
   - Each `[TC-xxx]` ID must be unique within its owning specification (short module prefixes such as `TC-TURN-01` are recommended for workspace-wide search).
   - Generated test code **must embed the exact `[TC-xxx]` ID** in the test title (e.g., `test("[TC-TURN-01] Single-step text completion", ...)`).
3. **Anti-Cheating Verification**:
   - Every declared `Suite` file must exist.
   - Every declared `[TC-xxx]` must appear in its designated `Suite` file without `skip`/`todo` modifiers or empty assertion bodies.
   - Machine-readable test runner output must confirm `passed` status for every declared `[TC-xxx]`.

---

## 6. Static Semantics: Grounding, Inheritance & Visibility

1. **Single Root Architecture & Language Inheritance**:
   - Every GND workspace must contain exactly one `arch.gnd.md` (`kind: module`) declaring `language`.
   - `arch.gnd.md` cannot be nested inside another module, and all other modules must descend from it (no orphan modules).
   - `language` inherits top-down (`arch.gnd.md` -> descendant `module` -> `algorithm`), with local frontmatter `language` overriding for its node (and subtree if declared on a `module`).
2. **Grounding Completeness**:
   - Every `module` must declare at least one `Submodule` or `Algorithm` under `## Grounding` (no empty leaf modules).
   - Every `algorithm` file must be registered under `## Grounding -> Algorithms` in its owning `module.gnd.md` (no orphan algorithms).
2. **Top-Down Invariant Inheritance**:
   - The effective invariant set for any `algorithm` is the union of all `Invariants` along its ancestor chain (`root module -> ... -> owning module -> algorithm`). Lower nodes cannot waive ancestor invariants.
3. **Nested Algorithm Call Visibility Matrix**:
   When algorithm `A` (owned by `module M`) calls algorithm `B` (owned by `module N`) in `## Steps`:
   - `N == M` (same module): allowed to call both `export` and `internal` algorithms.
   - `N` is a direct child module of `M`: allowed to call `export` algorithms of `N` only (`internal` is forbidden).
   - `N` is listed in `M.depends`: allowed to call `export` algorithms of `N` only (`internal` is forbidden).
   - All other calls: **illegal** and rejected by `vcc check`.
4. **Acyclicity**:
   - The `module` dependency graph must be a Directed Acyclic Graph (DAG).
   - Algorithm call cycles are forbidden by default unless `recursive: true` is explicitly declared on a self-recursive algorithm.
