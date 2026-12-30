# Changelog

All notable changes to **Vibe Coding Compiler (VCC)** and **GND (Grounded Natural Description Language)** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

---

## [0.1.2] - 2026-12-31

### Added
- **Mandatory `@` Prefix for Algorithm Spec Filenames (`ERR_ALGORITHM_FILENAME`)**: `vcc check` now deterministically enforces that every `kind: algorithm` specification file starts with `@` (e.g., `@run-turn.gnd.md`), visually separating executable algorithms from `arch.gnd.md` / `module.gnd.md` while staying safe across Windows, macOS, Linux, Git, shells, and Markdown.
- **Explicit Compilation Boundary in Spec & Docs**: Documented that `/vcc` specification workflows must never compile or generate target source/test code unless the user explicitly invokes `vcc build` (or `/vcc-build`).

### Changed
- Renamed all algorithm `.gnd.md` files across the three bundled examples (`markdown-slide-deck`, `svg-chart-studio`, `game-of-life`) to `@<name>.gnd.md` and updated all relative grounding/call links; all three examples pass `vcc audit` and their native test suites with zero diagnostics.
- Updated `docs/gnd-spec.md`, `README.md`, `package.json`, `src/core/version.ts`, `skills/vcc/scripts/`, and `skills/vcc/references/gnd-spec.md` to `v0.1.2`.

---

## [0.1.1] - 2026-12-31

### Added
- **Language-Agnostic GND Pseudo-Code Specification**: Defined a target-independent abstract type vocabulary (`Bool`, `Int`, `Float`, `Number`, `String`, `List<T>`, `Map<K, V>`, `Optional<T>`, `Record`, `Union`, `Result<T, E>`, `Stream<T>`, `Async<T>`) and structured pseudo-code rules in `docs/gnd-spec.md`, `skills/vcc/SKILL.md`, and `skills/vcc-build/SKILL.md`.
- **Extension-Free Logical `target` Resolution**: Algorithm `target` paths can now omit file extensions (e.g., `src/chart/render-svg-chart`); VCC automatically derives physical paths from each node's effective `language` (`.ts`, `.js`, snake_case `.py`, `.go`, `.rs`).
- **Language Leakage Lint (`WARN_LANGUAGE_LEAKAGE`)**: `vcc check` now flags target-language syntax or standard library APIs leaking into `## Data`, `## Signature`, or `## Steps` (such as `Promise<T>`, `Number.isFinite`, `math.isfinite`, `list[...]`, `dict[...]`, `boolean[][]`, `===`).

### Changed
- Rewrote all `.gnd.md` specs across the three bundled examples (`markdown-slide-deck`, `svg-chart-studio`, `game-of-life`) into pure language-agnostic pseudo-code with extension-free logical targets, verified with zero errors and zero warnings.
- Updated `package.json`, `README.md`, `skills/vcc/scripts/version.json`, and all three `SKILL.md` bundles to `v0.1.1`.

---

## [0.1.0] - 2026-12-30

### Added
- **GND Language Specification (`v0.1`, `.gnd.md`)**:
  - Dual first-class model (`module` + `algorithm`) with mandatory single root `arch.gnd.md` declaring default target `language` and top-down language inheritance/overriding.
  - Mandatory 1:1 `TestSuites` and `[TC-xxx]` test-case mapping on every algorithm.
- **Formal Peggy PEG Grammar & Deterministic Compiler Core**:
  - Zero-runtime-dependency PEG parser generated from `grammar/gnd.peggy` (no ad-hoc regex parsing).
  - Canonical `VccGraph` intermediate representation (4 node types, 5 directed edge types, inherited invariants, effective language).
  - Static compliance checker (`vcc check`) enforcing `arch.gnd.md` root, grounding completeness, acyclic module DAG, algorithm call visibility, and `TestSuite` uniqueness.
  - Six graph-driven agent query tools (`overview`, `search`, `slice`, `impact`, `plan`, `fence`) plus `vcc version`.
  - Deterministic reverse code auditor (`vcc audit`) checking target existence, `maxLines` bloat (`ERR_SPLIT_REQUIRED`), cross-module `import` violations, and 1:1 `[TC-xxx]` anti-cheat verification across JS/TS (`node:test`) and Python (`unittest`).
- **Interactive Architecture Graph WebUI (`vcc serve`)**:
  - Live-reloading compound graph visualization with zoom/pan, collapsible modules, health coloring, edge toggles, search, and synchronized details/diagnostics/slice/spec inspector.
- **Explicit-Invocation Agent Skills (`skills/`)**:
  - Zero-dependency `vcc`, `vcc-build`, and `vcc-log` skills with version metadata and update instructions, plus `vcc-log.md`.
- **Three Runnable End-to-End Examples with Screenshots**:
  - `examples/markdown-slide-deck` (TypeScript, standalone interactive HTML slide deck).
  - `examples/svg-chart-studio` (TypeScript + Python, CSV-to-SVG vector chart).
  - `examples/game-of-life` (TypeScript, terminal Unicode frames + playable HTML5 canvas).
