# GND Language Specification (v0.1)

This document defines the syntax, static semantics, test contracts, and deterministic checking rules for **GND (Grounded Natural Description Language)** specification files (`.gnd`), compiled by **Vibe Coding Compiler (VCC)** via the formal Peggy grammar in [grammar/gnd.peggy](../grammar/gnd.peggy).

This specification is designed to be read by both **human architects** and **LLM coding agents**. Coding agents must treat `.gnd` files as **first-class source code—never disposable design docs**: always inspect existing architecture (`vcc overview`) before editing, evolve incrementally, disclose renames or deletions explicitly, and review structural changes with `vcc diff`. Non-compliant specifications are rejected by `vcc check` for automated revision.

> **Compilation Boundary**: Specification authoring, validation (`vcc check`), graph querying, refactoring (`vcc rename`, `vcc fmt`, `vcc diff`, `vcc refs`), and visualization (`vcc serve`) operate strictly on `.gnd` files. Coding agents must **only compile or generate target source code and test code when the user explicitly invokes `vcc build` (or `/vcc-build`)**.

---

## 1. Core Model: Three First-Class Node Kinds

GND defines exactly three first-class specification kinds, declared via the `kind` field in YAML frontmatter:

1. **`module` (Architecture & Responsibility Space)**
   - Describes a cohesive unit of responsibility with explicit boundaries, non-goals, inheritable invariants, and dependency allowlists.
   - **The top-level system architecture (`architecture`) is simply the root `module`** (`arch.gnd`, a `module` with no parent). No separate architecture kind exists.
   - A `module` decomposes recursively into child `module`s and **grounds** onto concrete `data-structure`s and/or `algorithm`s.
2. **`data-structure` (Data Shape & Invariant Space — `#<name>.gnd`)**
   - Describes a pure, language-agnostic data structure: what it models (`## Description`), its fields/elements (`## Fields`), structural invariants (`## Invariants`), and optional `## TestSuites`.
   - **No type-system syntax lock-in**: GND intentionally does **not** make `Union`, `Trait`, `Protocol`, or `Alias` first-class syntax constraints; those are target-language implementation choices or module-level design conventions.
   - Every `data-structure` belongs to exactly one `module`, inherits ancestor invariants and `language`, and can link to other visible `data-structure`s in `## Fields` (`USES` edges).
3. **`algorithm` (Execution & Computation Space — `@<name>.gnd`)**
   - Describes how executable operations are organized so they can be compiled directly into target source code.
   - Every `algorithm` belongs to exactly one `module` and automatically inherits all invariants and dependency rules from its owning `module` ancestor chain.
   - **Algorithms can nest/call other algorithms** (analogous to function calls) and use visible `data-structure`s.
   - Every `algorithm` **must** declare explicit `TestSuites` and `TestCases` that map 1:1 to concrete test files and test cases.

```text
[module: root-architecture (arch.gnd)]
  ├── [module: subsystem-a (module.gnd)]            <-- module nests module (decomposition)
  │     ├── (ground) -> [data-structure: #state]    <-- module grounds onto data-structure
  │     ├── (ground) -> [algorithm: @entry-alg]     <-- module grounds onto algorithm
  │     │                 ├── (uses) -> [#state]
  │     │                 └── (call) -> [@helper-1] <-- algorithm nests algorithm
  │     └── [module: sub-a1]
  └── [module: subsystem-b]
```

---

## 2. File Naming & Directory Conventions

- **File extension**: All GND specifications must use the `.gnd` suffix (optionally pair with `.gitattributes`: `*.gnd linguist-language=Markdown` so GitHub and editors retain Markdown syntax highlighting while signaling first-class source code).
- **Required Root Architecture File (`arch.gnd`)**:
  - Every GND project **must contain exactly one `arch.gnd`** serving as the root `module` (`kind: module`).
  - `arch.gnd` **must declare the project's default target programming `language`** in frontmatter (e.g., `language: typescript`, `language: python`, `language: go`, `language: rust`).
  - All other `.gnd` files (child `module`s and `algorithm`s) **inherit `language` top-down** from `arch.gnd` through their ancestor chain, and may optionally declare `language: <override>` in frontmatter to override the target language for a specific submodule subtree or algorithm.
  - Every non-root `module` must be reachable from `arch.gnd` via `## Grounding -> Submodules` (no detached orphan modules).
- **Required Data Structure Filename Prefix (`#<name>.gnd`)**:
  - Every `data-structure` (`kind: data-structure`) specification file **must have a filename starting with `#`** (e.g., `#session-state.gnd`, `#slide.gnd`).
  - `vcc check` enforces this rule deterministically via `ERR_DATA_STRUCTURE_FILENAME`.
- **Required Algorithm Filename Prefix (`@<algorithm-name>.gnd`)**:
  - Every `algorithm` (`kind: algorithm`) specification file **must have a filename starting with `@`** (e.g., `@run-turn.gnd`, `@dispatch-tools.gnd`).
  - `vcc check` enforces this rule deterministically via `ERR_ALGORITHM_FILENAME`. Using `#` for data structures and `@` for algorithms visually distinguishes them from `arch.gnd` / `module.gnd`, groups them cleanly at the top of each module directory, and remains valid across Windows, macOS, Linux, Git, shells, and Markdown.
- **Recommended isomorphic layout**: Directory nesting mirrors the `module` hierarchy:
  - The root architecture lives at `arch.gnd`.
  - Each child `module` lives in its own directory with `module.gnd` as its specification file.
  - Data structures owned by a module live in the same directory as `#<name>.gnd`.
  - Algorithms owned by a module live in the same directory as `@<algorithm-name>.gnd`.
  - Child modules live in subdirectories (`<submodule-name>/module.gnd`).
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
limits:                       # Optional (omit by default unless explicitly requested). Bloat thresholds triggering split warnings/errors.
  maxSubmodules: 7
  maxAlgorithms: 8
---
```

### 3.2 Standard Sections

Semantic blocks use level-2 Markdown headings (`##`):

| Section | Required | Semantics |
| --- | --- | --- |
| `## Responsibility` | Yes | States what this module owns. Supports `- Non-Goal: ...` lines to explicitly forbid out-of-scope behavior and prevent unsolicited refactoring. |
| `## Invariants` | Recommended | Hard architectural rules with unique short IDs (e.g., `- [INV-CORE-01] ...`). **Automatically inherited** by all descendant `module`s, `data-structure`s, and `algorithm`s. |
| `## Grounding` | Yes | Declares how this module decomposes and grounds into `Submodules`, `DataStructures`, and/or `Algorithms`. All references must use standard Markdown relative links. Each item under `DataStructures` and `Algorithms` must be prefixed with `` `export` `` (public boundary) or `` `internal` `` (module-private). Inline `## Data` in `module.gnd` is disallowed (`ERR_DEPRECATED_DATA_SECTION`). |
| `## TestSuites` | No | Optional module-level integration tests using the exact same syntax as `algorithm` `## TestSuites`. |
| `## Reference Implementation` | No | Optional reference links (Markdown links or URLs) and fenced code snippets (```` ```<language> ````) pointing to prior art or sample implementations (not linted for language leakage or type references). |
| `## Notes` | No | Optional freeform notes for rationale, trade-offs, references, or extra remarks (not linted for language leakage or type references). |

### 3.3 Example `module` (`core/module.gnd`)

```markdown
---
kind: module
id: zener/core
target: src/core/
depends:
  - zener/shared
---

## Responsibility
Drives the core agentic scheduling loop, streaming event dispatch, and tool orchestration.
- Non-Goal: Must not contain domain-specific prompts, UI rendering code, or vendor-specific HTTP transport logic.

## Invariants
- [INV-CORE-01] Module dependencies must remain strictly acyclic.
- [INV-CORE-02] Every external write-capable tool must pass through a policy approval hook before execution (deny by default).

## Grounding
- Submodules:
  - [context](./context/module.gnd): Token budget accounting and history compaction.
- DataStructures:
  - `export` [SessionState](./#session-state.gnd): Ordered message history, step counter, and extensible session metadata.
  - `internal` [PendingToolCall](./#pending-tool-call.gnd): Buffered tool invocation extracted from a single model stream.
- Algorithms:
  - `export` [run-turn](./@run-turn.gnd): Executes the main model-sampling and tool-feedback turn loop.
  - `internal` [dispatch-tools](./@dispatch-tools.gnd): Validates, authorizes, and executes tool call batches.

## TestSuites

### Suite: `core-integration` -> `tests/core/core.integration`
- `[TC-CORE-01]` Minimal closed loop: With a mock provider and one read-only tool and zero extensions, completes a 2-step turn and emits ordered events.
```

---

## 3.5 `data-structure` Specification (`kind: data-structure`, `#<name>.gnd`)

A `data-structure` describes pure data shape and structural invariants without imposing target-language type-system keywords (`Union`, `Trait`, `Protocol`, `Alias` are not first-class GND syntax).

### Frontmatter

```yaml
---
kind: data-structure               # Required. Literal "data-structure".
id: zener/core/session-state       # Required. Globally unique path-style identifier.
module: zener/core                 # Required. Owning module ID.
target: src/core/session-state     # Required. Logical target path (extension auto-derived from effective language).
language: rust                     # Optional. Inherits from owning module / arch.gnd if omitted.
limits:                            # Optional (omit by default unless explicitly requested).
  maxLines: 120
---
```

### Standard Sections

| Section | Required | Semantics |
| --- | --- | --- |
| `## Description` | Yes | States what this data structure models (supports optional `- Non-Goal: ...` lines). |
| `## Fields` | Yes | Lists fields/elements as `- \`fieldName\` (\`Type\`): description` or `- \`fieldName\` ([OtherDS](./#other.gnd)): description`. Links to other `data-structure`s build `USES` edges checked against module visibility and `depends`. |
| `## Invariants` | Recommended | Structural invariants (`[INV-xxx]`), combined with inherited ancestor module invariants. |
| `## TestSuites` | No | Optional 1:1 test suites verifying structural invariants or serialization. |
| `## Reference Implementation` | No | Optional reference links (Markdown links or URLs) and fenced code snippets (```` ```<language> ````) showing prior art or target-language struct/schema examples (not linted for language leakage or type references). |
| `## Notes` | No | Optional freeform notes for rationale, trade-offs, references, or extra remarks (not linted for language leakage or type references). |

---

## 4. `algorithm` Specification (`kind: algorithm`)

### 4.1 Frontmatter

```yaml
---
kind: algorithm               # Required. Literal "algorithm".
id: zener/core/run-turn       # Required. Globally unique identifier.
module: zener/core            # Required. Owning module ID.
target: src/core/run-turn     # Required. Logical target path (extension auto-derived from effective language, or explicit).
language: rust                # Optional. Inherits from owning module / arch.gnd if omitted.
recursive: false              # Optional. Must be true if self-recursion is intentional.
limits:                       # Optional (omit by default unless explicitly requested). Triggers split guidance when exceeded.
  maxLines: 180
---
```

### 4.2 Standard Sections

| Section | Required | Semantics |
| --- | --- | --- |
| `## Description` | Yes | Concisely summarizes what this algorithm does and why it exists (supports optional `- Non-Goal: ...` lines). |
| `## Signature` | Yes | Declares `Input`, `Output`, and `Effects` (observable side effects). |
| `## Examples` | Yes | Concrete `- Input: ...` / `- Output: ...` example pair(s) illustrating expected runtime behavior without polluting formal `## Signature`. |
| `## Invariants` | No | Local invariants and edge-case rules (`[INV-xxx]`), combined with all inherited ancestor module invariants. |
| `## Steps` | Yes | Organizes executable operations (sequence, branching, loops, concurrency/cancellation, error handling, rollback). **Nested calls to other algorithms must use standard Markdown relative links `[name](./@path.gnd)`** so the compiler builds an exact call graph. |
| `## TestSuites` | **Yes** | Declares mandatory test suites and 1:1 test cases verifying this algorithm. |
| `## Reference Implementation` | No | Optional reference links (Markdown links or URLs) and fenced code snippets (```` ```<language> ````) showing prior art or sample code (not linted for language leakage or type references). |
| `## Notes` | No | Optional freeform notes for rationale, trade-offs, references, or extra remarks (not linted for language leakage or type references). |

### 4.3 Language-Agnostic Pseudo-Code & Abstract Types

GND is an **upper-level, target-language-agnostic specification language**. While `arch.gnd.md` (and optional overrides) choose the compilation backend `language`, **`## Data`, `## Signature`, and `## Steps` must remain language-agnostic pseudo-code** so specs stay clean and portable across target languages:

- **Abstract Type Vocabulary** *(use square brackets `[...]` for generic type parameters, never angle brackets `<...>`)*:
  - Scalars: `Bool`, `Int`, `Float`, `Number`, `String`, `Bytes`, `Void`, `Any`
  - Composites: `List[T]`, `Map[K, V]`, `Set[T]`, `Optional[T]`, `Tuple[A, B]`, `Record { field: Type }`, `Union(A | B)`, `Result[T, E]`, `Stream[T]`, `Async[T]`
- **Language-Agnostic Steps (Structured Pseudo-Code)**:
  - Express operations using universal control flow and semantics (`for each`, `while`, `if / else`, `filter finite numbers`, `clamp to [min, max]`, `escape HTML`, `fail(ERROR_CODE)`, `call [helper](./@helper.gnd)`).
  - **Avoid target-specific syntax or runtime APIs** (e.g., do not write angle-bracket generics like `List<T>` / `Map<K, V>`, `Promise<T>`, `await`, `throw`, `try/catch`, `AbortSignal`, `Date.now()`, `new Map()`, `RangeError`, `Number.isFinite`, `math.isfinite`, `list[T]`, `dict[K, V]`, `boolean[][]`, `Record<K, V>`, `===`, `std::`, or `statistics.median`). `vcc check` emits `WARN_LANGUAGE_LEAKAGE` when target-language syntax or runtime idioms leak into specs.
- **Extension-Free Logical `target` & `TestSuite` Paths**:
  - Algorithms and `### Suite:` targets should omit target-language file extensions (e.g., `target: src/chart/render-svg-chart` and `### Suite: \`core-flow\` -> \`tests/core/run-turn.flow\``). VCC derives physical file paths from each node's effective `language` (`typescript` -> `.ts` / `.test.ts`, `javascript` -> `.js` / `.test.js`, `python` -> snake_case `.py` / `test_<snake>.py`, `go` -> snake_case `.go` / `_test.go`, `rust` -> snake_case `.rs` / `_test.rs`). Hardcoding a target-language extension in `### Suite:` triggers `WARN_LANGUAGE_LEAKAGE`.

### 4.4 Example `algorithm` (`core/@run-turn.gnd`)

```markdown
---
kind: algorithm
id: zener/core/run-turn
module: zener/core
target: src/core/run-turn
---

## Description
Executes the main iterative model-sampling and tool-feedback turn loop until completion, cancellation, or step-budget exhaustion.

## Signature
- Input: `state: SessionState`, `provider: ModelProvider`, `cancelSignal: CancelSignal`, `maxSteps: Int`
- Output: `Async[TurnResult]`
- Effects: Emits structured turn events; may trigger authorized tool executions.

## Examples
- Input: `state = { messages: [{ role: "user", content: "List open issues" }] }`, `maxSteps = 4`
- Output: `{ status: "completed", steps: 2, messages: [..., { role: "assistant", content: "Found 3 open issues." }] }`

## Invariants
- [INV-TURN-01] Abort immediately when `cancelSignal` is triggered without committing partial tool results to `state`.
- [INV-TURN-02] Never swallow tool execution failures; always feed structured error results back to the model.

## Steps
1. Set `step = 0`.
2. Loop until a terminal `TurnResult` is returned:
   - If `cancelSignal` is aborted -> emit `turn_canceled` and return `canceled`.
   - If `step >= maxSteps` -> emit `turn_failed(BUDGET_EXCEEDED)` and return `failed`.
   - Increment `step` and call [context/prepare-window](./context/@prepare-window.gnd) to build a budget-compliant `window`.
   - Stream chunks from `provider.stream(window, cancelSignal)`:
     - Forward text and reasoning deltas as events in real time.
     - Append tool invocation requests to `pendingCalls`.
   - If `pendingCalls` is empty -> append assistant message to `state`, emit `turn_completed`, and return `completed`.
   - Else -> call internal algorithm [dispatch-tools](./@dispatch-tools.gnd), append results to `state` in original call order, and continue the loop.

## TestSuites

### Suite: `core-flow` -> `tests/core/run-turn.flow`
- `[TC-TURN-01]` Single-step text completion: Model streams text with no tool calls -> completes in 1 step with ordered `text_delta* -> turn_completed` events.
- `[TC-TURN-02]` Multi-step tool feedback: Step 1 emits 2 tool calls and step 2 produces the final answer -> tool results are appended in original order and turn returns `completed` after 2 steps.

### Suite: `abort-and-error` -> `tests/core/run-turn.error`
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
   - Every GND workspace must contain exactly one `arch.gnd` (`kind: module`) declaring `language`.
   - `arch.gnd` cannot be nested inside another module, and all other modules must descend from it (no orphan modules).
   - `language` inherits top-down (`arch.gnd` -> descendant `module` -> `algorithm`), with local frontmatter `language` overriding for its node (and subtree if declared on a `module`).
2. **Grounding Completeness**:
   - Every `module` must declare at least one `Submodule`, `DataStructure`, or `Algorithm` under `## Grounding` (no empty leaf modules; pure data/protocol modules grounding onto `DataStructures` alone are valid).
   - Every `data-structure` file must start with `#` (`#<name>.gnd`) and be registered under `## Grounding -> DataStructures` in its owning `module.gnd` (no orphan data structures).
   - Every `algorithm` file must start with `@` (`@<name>.gnd`) and be registered under `## Grounding -> Algorithms` in its owning `module.gnd` (no orphan algorithms).
   - Inline `## Data` sections inside `module.gnd` are disallowed (`ERR_DEPRECATED_DATA_SECTION`).
3. **Top-Down Invariant Inheritance**:
   - The effective invariant set for any `data-structure` or `algorithm` is the union of all `Invariants` along its ancestor chain (`root module -> ... -> owning module -> node`). Lower nodes cannot waive ancestor invariants.
4. **Nested Algorithm Call & Data Structure Usage Visibility Matrix**:
   When node `A` (owned by `module M`) calls algorithm `B` or uses data structure `D` (owned by `module N`):
   - `N == M` (same module): allowed to reference both `export` and `internal` items.
   - `N` is a direct child module of `M`: allowed to reference `export` items of `N` only (`internal` is forbidden).
   - `N` is listed in `M.depends`: allowed to reference `export` items of `N` only (`internal` is forbidden).
   - All other cross-module references: **illegal** and rejected by `vcc check`.
5. **Cross-Module Type Reference Validation**:
   - Custom types referenced inside `## Fields` or `## Signature` (`Input` / `Output`) are checked against all `kind: data-structure` nodes (by declared name or PascalCase slug) and the built-in abstract GND type vocabulary.
   - Referencing a `data-structure` declared in a module outside `depends` triggers `ERR_TYPE_DEPENDENCY_VIOLATION`; referencing an `internal` `data-structure` across a module boundary triggers `ERR_TYPE_VISIBILITY_VIOLATION`; referencing an undeclared type triggers `WARN_UNKNOWN_TYPE`.
6. **Acyclicity**:
   - The `module` dependency graph must be a Directed Acyclic Graph (DAG).
   - Algorithm call cycles are forbidden by default unless `recursive: true` is explicitly declared on a self-recursive algorithm.
7. **External Read-Only Modules & Specs (`+` Prefix / `external: true`)**:
   - External third-party libraries, SDKs, or upstream modules that must **never be modified** by this project can be modeled as read-only contracts using a `+`-prefixed directory (e.g., `+openai/module.gnd`) or `+`-prefixed standalone files (`+#type.gnd`, `+@fn.gnd`), or frontmatter `external: true` (enforced to use `+` naming via `ERR_EXTERNAL_NAMING`).
   - All `#<name>.gnd` and `@<name>.gnd` files inside a `+` external module directory automatically inherit `external: true` (and `target` in frontmatter may be omitted or set to an external package/vendor path).
   - External `algorithm` specs may omit `## Examples`, `## Steps`, and `## TestSuites`, while still participating in `depends`, visibility, `CALLS`, `USES`, and `impact` analysis.
   - `vcc plan` skips external nodes, `vcc fence` returns `[]` (strictly read-only), and `vcc audit` skips external source/test auditing while still checking internal callers' dependency allowlists.
