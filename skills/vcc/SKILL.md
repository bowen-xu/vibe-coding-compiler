---
name: vcc
repository: https://github.com/bowen-xu/vibe-coding-compiler
description: >-
  EXPLICIT INVOCATION ONLY: Use ONLY when the user explicitly invokes vcc
  (e.g., "/vcc", "use vcc", "author with vcc", or explicitly asks to author,
  validate, refactor, diff, audit, or visualize Grounded Natural Description
  Language .gnd specifications). Do NOT auto-activate on ordinary coding tasks.
---

# VCC — Vibe Coding Compiler & GND (`.gnd`) Workflow

Use this skill to design, evolve, validate, navigate, refactor, diff, and visualize projects specified in **GND (Grounded Natural Description Language, `.gnd`)** using the bundled zero-dependency **VCC** compiler.

Before authoring or editing any `.gnd` file for the first time in a conversation, read [references/gnd-spec.md](references/gnd-spec.md). For incremental compilation, `.vcc/lock.json`, and hard-boundary audit rules, see [references/incremental-build-and-audit.md](references/incremental-build-and-audit.md).

## Non-Negotiable Guardrails

1. **Specification-Only by Default (No Unsolicited Compilation)**:
   - When `/vcc` is invoked, operate strictly on `.gnd` specifications, static validation (`vcc check`), graph queries (`overview`, `search`, `slice`, `impact`, `plan`, `fence`), language tooling (`diff`, `refs`, `rename`, `fmt`), and WebUI visualization (`vcc serve`).
   - **Do NOT compile, generate, or modify target source code or test files unless the user explicitly invokes `vcc build` (or `/vcc-build`).**
2. **GND Files Are First-Class Source Code (Never Disposable Design Docs)**:
   - Treat `.gnd` files (`arch.gnd`, `module.gnd`, `#<name>.gnd`, `@<algorithm>.gnd`) with the same discipline as production source code—never rewrite an existing spec tree from scratch when requirements expand.
   - When `arch.gnd` already exists, always run `vcc overview --root <project-dir>` first, evolve specs incrementally, never silently overwrite, rename, or delete existing modules, data structures, algorithms, or `[INV-*]` invariants, and review structural changes with `vcc diff --root <project-dir>`.
3. **Mandatory Filename Prefixes (`#` for Data Structures, `@` for Algorithms)**:
   - Every `kind: data-structure` specification file **must** start with `#` (`#<name>.gnd`, e.g., `#session-state.gnd`) and be registered under `## Grounding -> DataStructures:` in its owning `module.gnd` (`ERR_DATA_STRUCTURE_FILENAME`). Inline `## Data` in `module.gnd` is disallowed (`ERR_DEPRECATED_DATA_SECTION`). Keep `data-structure` specs focused purely on data shape and invariants—do not force `Union`, `Trait`, `Protocol`, or `Alias` as first-class syntax.
   - Every `kind: algorithm` specification file **must** start with `@` (`@<algorithm-name>.gnd`, e.g., `@run-turn.gnd`), include a required `## Description` section summarizing its purpose, include concrete `## Examples` (`Input` / `Output`), and be registered under `## Grounding -> Algorithms:` (`ERR_ALGORITHM_FILENAME`).
   - **External Read-Only Specs (`+` Prefix)**: External modules/libraries that must never be modified use a `+`-prefixed directory (e.g., `+openai/module.gnd`) or `+#<name>.gnd` / `+@<name>.gnd` (`ERR_EXTERNAL_NAMING`). Specs inside a `+` directory automatically inherit read-only `external: true` status (algorithms may omit `## Steps`, `## Examples`, and `## TestSuites`; `vcc plan` skips them and `vcc fence` returns `[]`).
   - All three node kinds (`module`, `data-structure`, `algorithm`) support an optional `## Reference Implementation` section (for reference links and fenced code snippets like ```` ```<language> ````, exempt from language-leakage checks) and an optional `## Notes` section (for freeform rationale, trade-offs, or extra remarks).
4. **Keep GND Strictly Language-Agnostic & Type-Safe**:
   - Author `## Fields`, `## Signature`, and `## Steps` using abstract types with square-bracket generics (`Bool`, `Int`, `Float`, `Number`, `String`, `Bytes`, `Void`, `List[T]`, `Map[K, V]`, `Set[T]`, `Optional[T]`, `Result[T, E]`, `Stream[T]`, `Async[T]`, `CancelSignal`) and structured pseudo-code. Do not use angle-bracket generics (`List<T>`, `Map<K, V>`).
   - Never leak target-language syntax or runtime idioms (`Promise<T>`, `await`, `throw`, `try/catch`, `AbortSignal`, `Date.now()`, `new Map()`, `Number.is*`, `Array.*`, `list[...]`, `dict[...]`, `boolean[]`, `===`, `std::`, etc.).
   - Use extension-free logical `target` paths (e.g., `target: src/core/run-turn`) and extension-free logical `TestSuite` paths (e.g., `### Suite: \`core-flow\` -> \`tests/core/run-turn.flow\``); hardcoding `.test.ts` / `.py` / `.go` / `.rs` in suite targets triggers `WARN_LANGUAGE_LEAKAGE`.
   - Declare all custom data structures referenced in `## Fields` or `## Signature` as `kind: data-structure` (`#<name>.gnd`) within the owning module or an allowed `depends` module (`ERR_TYPE_DEPENDENCY_VIOLATION` / `ERR_TYPE_VISIBILITY_VIOLATION` / `WARN_UNKNOWN_TYPE`).
5. **No Default `limits` Constraints**:
   - Do **not** add `limits` (`maxSubmodules`, `maxDataStructures`, `maxAlgorithms`, `maxLines`) to `.gnd` frontmatter by default. Only declare `limits` when the user explicitly requests specific thresholds.

## Running the Bundled VCC CLI

All VCC commands run offline with zero external runtime dependencies via Node (`>= 20`), and uniformly accept `--root <project-dir>`:

```bash
node <this-skill-dir>/scripts/vcc.mjs <command> [args...] --root <project-dir>
```

Replace `<this-skill-dir>` with the directory containing this `SKILL.md`.

## Mandatory Specification Workflow

Follow these phases in strict order. Never bypass `overview`, `impact`, `check`, or `diff`.

### Phase 1 — Navigate Before Editing (Use the Graph, Not Blind Grep)

1. For an existing GND project, always inspect the live architecture first:
   ```bash
   node <skill-dir>/scripts/vcc.mjs overview --root <project-dir> --depth 2
   node <skill-dir>/scripts/vcc.mjs search "<keyword>" --root <project-dir> --exported --json
   node <skill-dir>/scripts/vcc.mjs refs "<symbol>" --root <project-dir>
   ```
2. Before modifying an existing module's `Data` or an exported algorithm's `Signature`, inspect downstream blast radius:
   ```bash
   node <skill-dir>/scripts/vcc.mjs impact <node-id> --root <project-dir> --json
   ```
3. To rename an existing module or algorithm safely without leaving orphan files or broken links, use atomic `rename`:
   ```bash
   node <skill-dir>/scripts/vcc.mjs rename <old-id> <new-id> --root <project-dir> --dry-run
   node <skill-dir>/scripts/vcc.mjs rename <old-id> <new-id> --root <project-dir>
   ```
4. For a brand-new GND project (no `arch.gnd` yet), start top-down by creating the single required root architecture file `arch.gnd` (`kind: module`, declaring default `language`), then decompose into child `module.gnd` files, define shared `kind: data-structure` (`#<name>.gnd`) files, and ground onto concrete `kind: algorithm` (`@<algorithm-name>.gnd`) files with explicit `## TestSuites` and 1:1 `[TC-xxx]` test cases.

### Phase 2 — Format, Validate & Review Architectural Diff

After creating or editing any `.gnd` file:

1. Format specs canonically (optional `--check` in CI):
   ```bash
   node <skill-dir>/scripts/vcc.mjs fmt --root <project-dir>
   ```
2. Run deterministic static validation:
   ```bash
   node <skill-dir>/scripts/vcc.mjs check --root <project-dir> --json
   ```
   - If `ok` is `false` **or** any `WARN_LANGUAGE_LEAKAGE` / `WARN_UNKNOWN_TYPE` warning appears, fix every reported diagnostic (using the exact `code`, `file`, `line`, `nodeId`, and `hint`) and re-run `check --json` until `ok: true` with zero errors and zero warnings.
3. For existing Git-tracked projects, review the semantic architectural diff before finishing:
   ```bash
   node <skill-dir>/scripts/vcc.mjs diff --root <project-dir> --base HEAD
   ```
   - Explicitly disclose any removed/renamed modules, removed `[INV-*]` invariants, or `[BREAKING]` exported signature changes to the user.

### Phase 3 — Compilation Handoff (Explicit Invocation Only)

- **Stop after Phase 2** unless the user explicitly asks to compile with `vcc build` (or `/vcc-build`).
- When the user explicitly invokes `vcc build` / `/vcc-build`, follow the dedicated build driver in `../vcc-build/SKILL.md` (`check -> plan -> slice + writeFence -> real test runner -> audit`).

## Interactive Architecture WebUI

Whenever the user wants to visually inspect the architecture tree, call graph, inherited invariants, or diagnostics:

```bash
node <skill-dir>/scripts/vcc.mjs serve --root <project-dir> --audit --port 4173
```

## Command Quick Reference

All subcommands accept `--root <dir>` uniformly:

| Command | Purpose |
| --- | --- |
| `check [root] [--root dir] [--json]` | Parse `.gnd` via Peggy grammar and check all static graph, naming, type, and leakage rules |
| `audit [root] [--root dir] [--json]` | Check specs + audit source LOC, imports, 1:1 `[TC-xxx]` tests, and lockfile drift warnings |
| `status [root] [--root dir] [--json]` | Inspect incremental build & lockfile drift status (`CLEAN`, `NOTES_ONLY`, `NEW`, `SPEC_CHANGED`, `UPSTREAM_CHANGED`, `CODE_REFINED`, `DRIFTED`) |
| `lock [node-id...] [--root dir] [--json]` | Seal verified spec, contract, target, and test hashes into `.vcc/lock.json` |
| `overview [root] [--root dir] [--depth N] [--json]` | Progressive module hierarchy overview with effective languages |
| `search [query] [--root dir] [--kind K] [--exported] [--json]` | Search modules, data structures, algorithms, invariants, or test cases |
| `slice <node-id> [root] [--root dir] [--incremental] [--json]` | Minimal compilation context + incremental `specDelta`/`upstreamDeltas`/`testPolicy` + `writeFence` |
| `fence <node-id> [root] [--root dir] [--incremental] [--json]` | Output writable file allowlist (strips read-only test files under `--incremental`) |
| `impact <node-id> [root] [--root dir] [--json]` | Compute downstream affected modules, data structures, algorithms, and `[TC-xxx]` |
| `plan [root] [--root dir] [--dirty] [--json]` | Compute topological compilation levels (`--dirty` prunes up-to-date nodes) |
| `diff [root] [--root dir] [--base ref\|graph.json] [--json]` | Semantic architecture diff vs Git ref or baseline graph JSON |
| `refs <symbol> [root] [--root dir] [--json]` | Find definitions and references for a module, algorithm, invariant, or `## Data` type |
| `rename <old-id> <new-id> [root] [--root dir] [--dry-run] [--json]` | Atomically rename a module/algorithm, move files, and rewrite all `.gnd` links |
| `fmt [root] [--root dir] [--check] [--json]` | Canonically format `.gnd` frontmatter, `depends`, and section spacing |
| `graph [root] [--root dir] [--audit]` | Dump full `VccGraph` JSON |
| `serve [root] [--root dir] [--port 4173] [--audit]` | Launch live-reloading WebUI graph visualizer |
| `version [--json]` | Print installed VCC compiler & GND spec version |

## Version & Updating

- **Version manifest**: [scripts/version.json](scripts/version.json)
- **Check installed version**:
  ```bash
  node <this-skill-dir>/scripts/vcc.mjs version --json
  ```
- **If installed via symlinks (recommended)**: pull and rebuild inside your local clone — all linked skills update automatically:
  ```bash
  cd /path/to/vibe-coding-compiler && git pull && pnpm install && pnpm build
  ```
- **If installed as standalone copied folders**: fetch the latest release from `https://github.com/bowen-xu/vibe-coding-compiler`, replace `vcc/`, `vcc-build/`, and `vcc-log/` in your skills directory from the updated `skills/` folder, and verify with `node <this-skill-dir>/scripts/vcc.mjs version`.
