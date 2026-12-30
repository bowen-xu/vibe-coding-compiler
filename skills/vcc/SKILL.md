---
name: vcc
version: 0.1.1
gnd_spec: "0.1"
repository: https://github.com/bowen-xu/vibe-coding-compiler
description: >-
  EXPLICIT INVOCATION ONLY: Use ONLY when the user explicitly invokes vcc
  (e.g., "/vcc", "use vcc", "compile with vcc", or explicitly asks to author,
  validate, audit, or visualize Grounded Natural Description Language .gnd.md
  specifications). Do NOT auto-activate on ordinary coding tasks.
---

# VCC (`v0.1.1`) — Vibe Coding Compiler & GND (`.gnd.md`) Workflow

Use this skill to design, validate, navigate, compile, and audit projects specified in **GND (Grounded Natural Description Language, `.gnd.md`)** using the bundled zero-dependency **VCC** compiler.

Before authoring or editing any `.gnd.md` file for the first time in a conversation, read [references/gnd-spec.md](references/gnd-spec.md).

## Running the Bundled VCC CLI

All VCC commands run offline with zero external runtime dependencies via Node (`>= 20`):

```bash
node <this-skill-dir>/scripts/vcc.mjs <command> [args...]
```

Replace `<this-skill-dir>` with the directory containing this `SKILL.md`.

## Mandatory Compilation Workflow

Follow these four phases in strict order. Never bypass `check`, `slice`, `writeFence`, or `audit`.

### Phase 1 — Navigate Before Editing (Use the Graph, Not Blind Grep)

1. For an existing GND project, inspect architecture first:
   ```bash
   node <skill-dir>/scripts/vcc.mjs overview <project-dir> --depth 2
   node <skill-dir>/scripts/vcc.mjs search "<keyword>" --dir <project-dir> --exported --json
   ```
2. Before modifying an existing module's `Data` or an exported algorithm's `Signature`, inspect downstream impact:
   ```bash
   node <skill-dir>/scripts/vcc.mjs impact <node-id> <project-dir> --json
   ```
3. For a new GND project, start top-down by creating the single required root architecture file `arch.gnd.md` (`kind: module`, declaring default `language`), then decompose into child `module.gnd.md` files, and finally ground onto concrete `<alg>.gnd.md` files with explicit `## TestSuites` and 1:1 `[TC-xxx]` test cases.
4. **Keep GND Language-Agnostic**: Always author `## Data`, `## Signature`, and `## Steps` using language-agnostic abstract types (`List<T>`, `Map<K, V>`, `Record { ... }`, `Bool`, `Int`, `Number`, `String`, `Async<T>`) and structured pseudo-code — never leak target-language syntax or standard library APIs (`Promise<T>`, `Number.isFinite`, `math.isfinite`, `list[...]`, `dict[...]`, `boolean[][]`). Prefer extension-free logical `target` paths (e.g., `target: src/core/run-turn`) when appropriate.

### Phase 2 — Spec Compliance Gate (Reject-and-Revise Loop)

After creating or editing any `.gnd.md` file, run:

```bash
node <skill-dir>/scripts/vcc.mjs check <project-dir> --json
```

- If `ok` is `false` **or** any `WARN_LANGUAGE_LEAKAGE` warning appears, fix every reported diagnostic (using the exact `code`, `file`, `line`, `nodeId`, and `hint`) and re-run `check --json` until `ok: true` with zero errors and zero language-leakage warnings.
- Do **not** generate target source code while `vcc check` has errors.

### Phase 3 — Scoped, Topological Code Generation

> Note: When the user only wants to compile existing validated `.gnd.md` specs into target code, the dedicated `vcc-build` skill (`../vcc-build/SKILL.md`) can also be invoked directly.

1. Compute the topological compilation order:
   ```bash
   node <skill-dir>/scripts/vcc.mjs plan <project-dir> --json
   ```
   Compile algorithms level by level from `Level 0` upward (independent algorithms in the same level can be compiled in parallel).
2. Before generating or editing code for an algorithm `<alg-id>`, extract its exact minimal context slice and writable file fence:
   ```bash
   node <skill-dir>/scripts/vcc.mjs slice <alg-id> <project-dir> --json
   ```
3. **Strict Execution Rules**:
   - Generate code in the exact effective `algorithm.language` returned by `slice`.
   - Satisfy **every** invariant listed in `inheritedInvariants`.
   - Only rely on `callees` signatures and `exportedData`; do not bypass module encapsulation.
   - **Write-Scope Fence**: Only create or modify files listed in `writeFence` (`[algorithm.target, ...suiteTargets]`). Do not perform unsolicited refactoring on other files.
   - **1:1 Test Accountability**: Create every `Suite` target file and embed each exact `[TC-xxx]` ID in its test title (e.g., `test("[TC-TURN-01] ...", ...)`). Never use `.skip`, `.todo`, or assertion-free placeholders.
4. **Bubble-Up Protocol**: If implementation reveals a genuine conflict with a parent module's `Data`, `Invariants`, or `depends` allowlist, **do not silently edit upper `.gnd.md` files or bypass boundaries**. Stop and present a structured **Bubble-Up Proposal** explaining the conflict and proposed spec change for user approval.

### Phase 4 — Post-Generation Audit & Test Verification

1. Run the project's actual test runner to verify all generated tests pass.
2. Run VCC reverse code audit:
   ```bash
   node <skill-dir>/scripts/vcc.mjs audit <project-dir> --json
   ```
3. Handle audit failures deterministically:
   - `ERR_ILLEGAL_CODE_IMPORT`: Remove out-of-allowlist imports or raise a Bubble-Up Proposal.
   - `ERR_SPLIT_REQUIRED`: File exceeded `limits.maxLines` — do not cram more code into it; split the algorithm into smaller nested sub-algorithms in `.gnd.md` (with user alignment if architecture changes), re-run `check`, and recompile.
   - `ERR_MISSING_TEST_FILE` / `ERR_MISSING_TESTCASE_IMPL` / `ERR_SKIPPED_TESTCASE` / `ERR_SHALLOW_TESTCASE`: Fix tests until all `[TC-xxx]` cases are genuinely implemented and passing.

## Interactive Architecture WebUI

Whenever the user wants to visually inspect the architecture tree, call graph, inherited invariants, or diagnostics:

```bash
node <skill-dir>/scripts/vcc.mjs serve <project-dir> --audit --port 4173
```

## Command Quick Reference

| Command | Purpose |
| --- | --- |
| `check [dir] [--json]` | Parse `.gnd.md` via Peggy grammar and check all static graph rules |
| `audit [dir] [--json]` | Check specs + audit source LOC, imports, and 1:1 `[TC-xxx]` tests |
| `overview [dir] [--depth N] [--json]` | Progressive module hierarchy overview with effective languages |
| `search [query] [--dir dir] [--kind K] [--exported] [--json]` | Search modules, algorithms, invariants, or test cases |
| `slice <alg-id> [dir] [--json]` | Minimal compilation context + inherited invariants + `writeFence` |
| `fence <alg-id> [dir] [--json]` | Output writable file allowlist for an algorithm |
| `impact <node-id> [dir] [--json]` | Compute downstream affected modules, algorithms, and `[TC-xxx]` |
| `plan [dir] [--json]` | Compute topological compilation levels |
| `graph [dir] [--audit]` | Dump full `VccGraph` JSON |
| `serve [dir] [--port 4173] [--audit]` | Launch live-reloading WebUI graph visualizer |
| `version [--json]` | Print installed VCC compiler & GND spec version |

## Version & Updating

- **Bundled version**: `v0.1.1` (`gnd-spec v0.1`, Git tag `v0.1.1`)
- **Check installed version**:
  ```bash
  node <this-skill-dir>/scripts/vcc.mjs version --json
  ```
- **If installed via symlinks (recommended)**: pull and rebuild inside your local clone — all linked skills update automatically:
  ```bash
  cd /path/to/vibe-coding-compiler && git pull && pnpm install && pnpm build
  ```
- **If installed as standalone copied folders**: fetch the latest release from `https://github.com/bowen-xu/vibe-coding-compiler`, replace `vcc/`, `vcc-build/`, and `vcc-log/` in your skills directory from the updated `skills/` folder, and verify with `node <this-skill-dir>/scripts/vcc.mjs version`.
