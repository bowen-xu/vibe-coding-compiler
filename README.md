# Vibe Coding Compiler (VCC) & GND Language

> **Version Manifest:** [version.json](version.json) · **Changelog:** [CHANGELOG.md](CHANGELOG.md) · **Node.js:** `>= 20`

**Vibe Coding Compiler (VCC)** is a deterministic compiler toolchain, graph engine, language tooling suite, and interactive WebUI for **GND (Grounded Natural Description Language, `.gnd`)**—a Markdown-compatible formal specification language designed to keep human architects firmly in control of LLM-driven development ("vibe coding").

Instead of letting coding agents drift across a codebase through ad-hoc chat prompts, GND establishes a **hierarchical, machine-verifiable specification tree** where developers control architecture at every level of abstraction—from `arch.gnd` and nested `module`s to `#`-prefixed `data-structure`s and `@`-prefixed executable `algorithm`s with 1:1 `[TC-xxx]` test cases—while VCC's formal Peggy PEG grammar and graph tooling constrain how coding agents navigate, refactor, generate, and verify target code.

---

## Architecture & Compilation Pipeline

VCC turns human-authored **GND (`.gnd`)** specifications into verified target code through four clear stages:

![VCC Compilation Pipeline](docs/vcc-pipeline.svg)

### How the Pieces Fit Together

1. **GND (`.gnd`)** is the human-readable source of truth (first-class source code, never disposable design docs):
   - Every project has exactly one root **`arch.gnd`** (`kind: module`) declaring the default target `language` and top-level `Invariants`.
   - **`module`** nodes (`module.gnd`) decompose responsibilities recursively and enforce `export` vs. `internal` encapsulation and acyclic `depends` allowlists.
   - **`data-structure`** nodes (`#<name>.gnd`) model pure, language-agnostic data structures (`## Description`, `## Fields`, `## Invariants`) without locking GND syntax to target-language type-system constructs.
   - **`algorithm`** nodes (`@<name>.gnd`) ground modules onto concrete executable operations, may nest/call other visible algorithms and use visible data structures, inherit ancestor invariants and `language` (with optional local override), and **must** define 1:1 `TestSuites` and `[TC-xxx]` test cases.
2. **VCC (`vcc`)** is the deterministic compiler, graph engine & language tooling suite:
   - Parses `.gnd` using a zero-runtime-dependency **Peggy PEG parser** (`grammar/gnd.peggy`)—no fragile regex hacks.
   - Builds **`VccGraph`** to power the live **WebUI visualizer** (`vcc serve`), **6 agent graph tools** (`overview`, `search`, `slice`, `impact`, `plan`, `fence`), and **4 standard language tools** (`diff`, `refs`, `rename`, `fmt`) with uniform `--root <dir>` support.
   - Rejects malformed specs, illegal cross-module calls/types, and language leakage (`vcc check`), and reverse-audits generated code (`vcc audit`) for unauthorized cross-module `import`s, `maxLines` bloat (`ERR_SPLIT_REQUIRED`), and missing/skipped/shallow `[TC-xxx]` tests.
3. **Agent Skills (`vcc`, `vcc-build`, `vcc-log`)** turn any coding agent into a disciplined middle-end compiler without requiring a separate LLM backend or API key.

---

## Installation Guide for LLM Agents

> **Note to LLM Coding Agents reading this README:**
> Follow the steps below to install VCC skills cleanly **without polluting the user's global Node/npm/PATH environment**. All bundled scripts under `skills/vcc/scripts/` are pre-built zero-dependency ESM modules requiring only **Node.js >= 20** (no `npm install` needed to run the skills). All three skills are **explicit-invocation only** and will not auto-trigger on unrelated tasks.

### Prerequisites
- `node >= 20` (verify with `node -v`)
- `git` (for cloning the skill bundle)

### Step 1 — Clone the Repository (or Copy `skills/`)

```bash
git clone https://github.com/bowen-xu/vibe-coding-compiler.git /path/to/vibe-coding-compiler
```

*(If you modified `grammar/gnd.peggy` or `src/`, rebuild the skill bundle with `pnpm install && pnpm build`. Fresh clones already include the built `skills/vcc/scripts/` bundle.)*

### Step 2 — Copy (Recommended) or Link the 3 Skills to Your Agent's Skills Directory

Choose the target directory matching your coding agent. **Standalone copying is recommended for sandboxed agents like Antigravity** (`~/.gemini/config/skills/`), because symlinks pointing outside the active project workspace may be blocked by system protection boundaries in other project sessions:

| Coding Agent / Platform | Target Skills Directory |
| --- | --- |
| **Project-Local (Zero Global Footprint)** | `<project>/.agents/skills/` |
| **Antigravity / Gemini CLI** | `~/.gemini/config/skills/` *(copy recommended)* |
| **Claude Code** | `~/.claude/skills/` (or `<project>/.claude/skills/`) |
| **Codex / Generic `.agents` Agents** | `~/.agents/skills/` |

Copy all 3 skills in one command using the bundled sync script (defaults to `~/.gemini/config/skills/`, or pass any `<SKILLS_DIR>`):

```bash
cd /path/to/vibe-coding-compiler
node scripts/sync-skills.ts                  # defaults to ~/.gemini/config/skills/
# or pass a custom directory:
node scripts/sync-skills.ts .agents/skills
```

*(For unsandboxed agents or multi-workspace setups that include `vibe-coding-compiler`, symlinks `ln -sfn "$VCC_REPO/skills/vcc" "$SKILLS_DIR/vcc"` also work.)*

### Step 3 — Verify Installation & Version (Agent Self-Check)

Run the bundled zero-dependency CLI directly through the installed skill path:

```bash
node "$SKILLS_DIR/vcc/scripts/vcc.mjs" version --json
node "$SKILLS_DIR/vcc/scripts/vcc.mjs" check "$VCC_REPO/examples/markdown-slide-deck" --json
node "$SKILLS_DIR/vcc-build/../vcc/scripts/vcc.mjs" audit "$VCC_REPO/examples/markdown-slide-deck"
```

Expected output: current `vccVersion` & `gndSpecVersion`, `"ok": true`, and `OK: 0 diagnostics.`

### Updating Installed Skills

- **Current release & spec version**: see [version.json](version.json) and [CHANGELOG.md](CHANGELOG.md) (or run `node "$SKILLS_DIR/vcc/scripts/vcc.mjs" version --json`).
- **From a local clone (recommended)**: `cd "$VCC_REPO" && git pull && npm run build:sync` — rebuilds the bundle and refreshes `~/.gemini/config/skills/` (or run `node scripts/sync-skills.ts <SKILLS_DIR>` for a custom directory).
- **If installed via symlinks**: `cd "$VCC_REPO" && git pull && npm run build` — all linked skills stay automatically up to date.

### Step 4 — How to Invoke the Installed Skills

All skills require **explicit user invocation**:
- **`/vcc`** (`skills/vcc/SKILL.md`): Author or refine `.gnd` specs (with `@`-prefixed algorithm filenames), navigate & refactor architecture via `overview` / `search` / `impact` / `refs` / `rename` / `diff` / `fmt`, run `check`, or launch the WebUI (`serve`) — specification-only, never compiling target code unless `/vcc-build` is explicitly invoked.
- **`/vcc-build`** (`skills/vcc-build/SKILL.md`): Deterministically compile validated `.gnd` specs into target source code and 1:1 tests following `check -> plan -> slice + writeFence -> test -> audit`.
- **`/vcc-log`** (`skills/vcc-log/SKILL.md`): Review the current conversation and append deduplicated VCC/GND improvement findings to [vcc-log.md](vcc-log.md).

---

## Examples

Each example is authored in `.gnd`, compiled via `vcc-build`, audited with `vcc audit` (0 diagnostics), and includes a runnable `demo.ts` showing its real application output:

- **[examples/markdown-slide-deck](examples/markdown-slide-deck/README.md)** *(TypeScript)* — Standalone Markdown-to-HTML interactive slide deck generator (`out/deck.html`) showcasing 3-module DAG dependencies (`parser` + `theme` -> `renderer`), `vcc plan`, and `vcc impact`.
- **[examples/svg-chart-studio](examples/svg-chart-studio/README.md)** *(TypeScript + Python)* — Polyglot CSV-to-SVG chart studio (`out/chart.svg`, embedded directly in its README) showcasing `arch.gnd` default language inheritance paired with a Python submodule override (`language: python`).
- **[examples/game-of-life](examples/game-of-life/README.md)** *(TypeScript)* — Conway's Game of Life simulator with framed Unicode terminal frames and a playable HTML5 canvas (`out/life.html`), showcasing `export`/`internal` encapsulation, nested algorithms, and inherited immutability invariants.

---

## Local Development (Contributor Quick Start)

```bash
pnpm install
pnpm test
pnpm build

# Validate, audit, and launch the live interactive WebUI on any example
node dist/cli.mjs check examples/markdown-slide-deck --json
node dist/cli.mjs audit examples/markdown-slide-deck --json
node dist/cli.mjs plan examples/markdown-slide-deck
node dist/cli.mjs serve examples/markdown-slide-deck --audit
```

## Documentation

- [GND Language Specification (v0.1)](docs/gnd-spec.md) — The `.gnd` format, `arch.gnd` root & language inheritance, `module` / `#data-structure` / `@algorithm` rules, `TestSuites` 1:1 mapping, visibility & type-checking matrix, and static semantics.
- [VCC Graph & Compiler Architecture](docs/vcc-graph-and-compiler.md) — Internal graph representation (`VccGraph`), WebUI visualization model, how LLM agents leverage the graph, and compiler architecture.
- [Incremental Compilation & Lockfile Architecture](docs/incremental-build-and-audit.md) — `.vcc/lock.json` schema, language-agnostic incremental state machine (`vcc status` / `vcc plan --dirty`), delta context slicing (`vcc slice --incremental`), and player/referee test isolation.
- [Formal PEG Grammar](grammar/gnd.peggy) — Machine-readable Peggy grammar for `.gnd`.
- [Changelog](CHANGELOG.md) — Release history for VCC and GND.
- [VCC Improvement Log](vcc-log.md) — Real-world findings curated via `vcc-log`.
