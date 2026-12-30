# Changelog

All notable changes to **Vibe Coding Compiler (VCC)** and **GND (Grounded Natural Description Language)** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

---

## [0.3.3] - 2026-12-31

### Added
- **External Read-Only Modules & Specs (`+` Prefix / `external: true`)**:
  - Supported modeling third-party libraries, SDKs, or upstream modules as strictly read-only GND contracts via `+`-prefixed directories (e.g., `+openai/module.gnd`), standalone `+#<name>.gnd` / `+@<name>.gnd` files, or frontmatter `external: true` (enforced with `ERR_EXTERNAL_NAMING`).
  - Automatically inherited `external: true` across all nested modules, `#` data structures, and `@` algorithms inside a `+` directory; allowed external specs to omit `target` (and external algorithms to omit `## Examples`, `## Steps`, and `## TestSuites`).
  - Excluded external nodes from `vcc plan`, `vcc audit`, `vcc status`, and `vcc lock` (returning empty `writeFence: []` and rejecting direct `vcc lock <external-id>` with `ERR_EXTERNAL_READONLY`) while preserving full `depends`/visibility checks, `vcc impact` propagation, `upstreamContractHashes` / `UPSTREAM_CHANGED` cascade into internal callers, `vcc rename` `+`-prefix preservation, `vcc overview` `[EXTERNAL]` badges, `vcc slice` `external` flags, `vcc diff` tracking, and WebUI `EXT` tags.
- **Standalone Skill Sync Script (`npm run sync:skills` / `npm run build:sync`)**:
  - Added `scripts/sync-skills.ts` to copy `skills/{vcc,vcc-build,vcc-log}` as standalone directories into `~/.gemini/config/skills/` (or any custom target directory), avoiding cross-workspace symlink boundary rejections in sandboxed agents like Antigravity.

---

## [0.3.2] - 2026-12-31

### Changed
- **Per-File Mirrored Snapshot Cache (`.vcc/cache/snapshots/<specFile>.json` + `_invariants.json`)**:
  - Replaced the monolithic `.vcc/cache/snapshots.json` with a 1:1 directory-mirrored per-node snapshot tree for `O(1)` incremental reads and writes on large workspaces, automatically cleaning up legacy monolithic `snapshots.json` files and pruning obsolete snapshot files/directories on full `vcc lock`.
- **Zero-Guessing Safety for Removed/Reclaimed Targets**:
  - `vcc status` now emits `removedLockedDetails` (`targetFile`, `testFiles`, and `claimedByNodeId` when a new spec targets the same file) under `[REMOVED_IN_SPEC]`, while keeping manually created specs targeting an old path strictly `NEW` (`dirty: true`, `testsReadOnly: false`) instead of guessing a rename.

### Added
- **Explicit `vcc rename` Lock & Snapshot Migration**: `renameWorkspaceNode` now migrates `.vcc/lock.json` keys (`id`, `moduleId`, `specFile`, `upstreamContractHashes`) and moves the corresponding mirrored snapshot file without masking real contract/signature changes on callers.

---

## [0.3.1] - 2026-12-31

### Changed
- **Slim Git-Tracked `.vcc/lock.json` + Local Deduplicated `.vcc/cache/snapshots.json`**:
  - Removed inline `snapshot` blobs from `.vcc/lock.json` so committed lockfiles store only deterministic paths and hashes (~10x smaller diffs across repos).
  - Moved last-locked node snapshots into gitignored `.vcc/cache/snapshots.json` with a top-level deduplicated `invariants` table (and auto-generated `.vcc/cache/.gitignore`), enabling accurate incremental deltas across multiple uncommitted `.gnd` edits while degrading gracefully when absent on fresh clones.
- **Unified Diff Primitives**: Extracted shared `diffFieldLists`, `diffSignatureDetails`, `diffInvariantMaps`, `diffTestCaseMaps`, and `diffOrderedLines` into `src/core/diff.ts` so `vcc diff` and `vcc slice --incremental` share one canonical diff engine.

### Fixed
- **Order-Preserving `## Steps` Diff (`diffOrderedLines`)**: Replaced the set-based line diff in `src/core/lock.ts` with a dynamic-programming LCS line diff (with 1-line hunk context) so reordering identical lines in `## Steps` is accurately reported with `-` / `+` markers instead of producing an empty `stepsDiff`.
- Updated `.gitignore` to ignore nested `**/.vcc/cache/` directories across workspaces and re-locked all three bundled examples.

---

## [0.3.0] - 2026-12-31

### Added
- **Language-Agnostic Incremental Build Lockfile (`.vcc/lock.json`) & State Machine (`src/core/lock.ts`)**:
  - Added `vcc status` and `vcc lock [node-id...]` CLI commands to seal and track per-node `specHash`, `coreSpecHash` (excluding `## Notes`), `contractHash` (`visibility`/`language`/`target`/`Signature`/`Fields`/`Invariants`/`depends`), `testsHash`, `upstreamContractHashes`, `targetHash`, `testFiles`, and structured `snapshot`s.
  - Classified workspace nodes deterministically into `CLEAN`, `NOTES_ONLY`, `NEW`, `SPEC_CHANGED`, `UPSTREAM_CHANGED`, `CODE_REFINED` (non-blocking `WARN_CODE_REFINED` warning suggesting `vcc lock`), and `DRIFTED`.
- **Dirty-Only Topological Planning (`vcc plan --dirty`)**:
  - Prunes `CLEAN`, `NOTES_ONLY`, and `CODE_REFINED` nodes and only cascades recompilation downstream when an upstream node's `contractHash` changes—internal `## Steps` edits no longer invalidate callers.
- **Context-Aware Incremental Delta Slicing & Player/Referee Test Isolation (`vcc slice --incremental`, `vcc fence --incremental`)**:
  - Enriches `SubgraphSlice` with `incremental` metadata (`mode`, `state`, `reasons`, `specDelta` with `## Steps` line diff, `upstreamDeltas`, `existingTarget`, `existingTests`, and `testPolicy`).
  - Automatically sets `testsReadOnly: true` and removes existing unchanged test files from `writeFence` when `## TestSuites` has not changed and all `[TC-xxx]` tests are intact.
- **Architecture Documentation & Tests**:
  - Added [docs/incremental-build-and-audit.md](docs/incremental-build-and-audit.md) (synced to `skills/vcc/references/`), updated [docs/vcc-graph-and-compiler.md](docs/vcc-graph-and-compiler.md), WebUI status badges, `skills/vcc/SKILL.md`, `skills/vcc-build/SKILL.md`, committed `.vcc/lock.json` across all three bundled examples, and added `tests/incremental-audit.test.ts`.

---

## [0.2.6] - 2026-12-31

### Changed
- **Square-Bracket Generic Syntax (`List[T]`, `Map[K, V]`, `Optional[T]`, `Result[T, E]`, `Async[T]`)**:
  - Standardized GND abstract composite types to square-bracket syntax across `docs/gnd-spec.md`, `skills/vcc/SKILL.md`, `skills/vcc-build/SKILL.md`, all three bundled examples (`game-of-life`, `markdown-slide-deck`, `svg-chart-studio`), and tests.
  - Added an angle-bracket generic rule to `WARN_LANGUAGE_LEAKAGE` in `src/core/checker.ts` so `List<T>` / `Map<K, V>` etc. are flagged with a hint to use `List[T]` / `Map[K, V]`.
  - Tightened Markdown link label matching in `grammar/gnd.peggy`, `src/core/type-refs.ts`, and `src/core/tooling.ts` so nested square-bracket links like `List[[Item](./#item.gnd)]` parse, resolve type references, and rename cleanly.

---

## [0.2.5] - 2026-12-31

### Added
- **Optional `## Reference Implementation` Section Across All GND Node Kinds**:
  - Added `ReferenceImplementationSection` (also accepting `## Reference Implementations`, `## References`, `## Reference`) to `grammar/gnd.peggy` and extracted `language` + `code` from `FencedCodeBlock`.
  - Parsed reference links (Markdown links and bare `http(s)://` URLs) and multi-language fenced code snippets (` ```<language> `) onto `module`, `data-structure`, and `algorithm` nodes, `vcc slice`, `vcc search`, non-breaking `vcc diff`, and the WebUI Inspector panel without triggering `WARN_LANGUAGE_LEAKAGE` or `WARN_UNKNOWN_TYPE`.
- **Default Patch Bump in `vcc-release`**: Updated `.agents/skills/vcc-release/SKILL.md` so invoking `/vcc-release` without an explicit version automatically increments the patch version (`X.Y.(Z+1)`) from `version.json`.

---

## [0.2.4] - 2026-12-31

### Added
- **Optional `## Notes` (or `## Note`) Section Across All GND Node Kinds**:
  - Added a formal `NotesSection` rule in `grammar/gnd.peggy` and first-class `notes` fields on `module`, `data-structure`, and `algorithm` specs, graph nodes, and `vcc slice` outputs for freeform rationale, trade-offs, references, or extra remarks.
  - Indexed `notes` in `vcc search`, tracked non-breaking `notes` updates in `vcc diff`, rendered `Notes` in the WebUI Inspector panel, and kept `## Notes` free from `WARN_LANGUAGE_LEAKAGE` and `WARN_UNKNOWN_TYPE` lints.
- **Single-Source-of-Truth `version.json`**: Added root `version.json` (`vccVersion`, `gndSpecVersion`, `repository`) as the canonical release manifest.

### Changed
- **Automated Version Sync & Zero-Touch Markdown Releases**: Updated `scripts/build.ts` to sync `package.json`, `src/core/version.ts`, `dist/`, and `skills/vcc/scripts/version.json` directly from root `version.json`, removed hardcoded version numbers from `README.md` and `skills/*/SKILL.md` (linking to `version.json` instead), and simplified `.agents/skills/vcc-release/SKILL.md` accordingly.

---

## [0.2.3] - 2026-12-31

### Added
- **Mandatory `## Description` & Structured `## Examples` on `kind: algorithm`**:
  - Added a formal `ExamplesSection` rule to `grammar/gnd.peggy` parsing paired `Input` / `Output` examples (bullet and fenced-block forms) into structured `AlgorithmExample` entries on `AlgorithmNode` and `vcc slice` output.
  - Enforced non-empty `## Description` on both `algorithm` and `data-structure` specs (`ERR_MISSING_SECTION`, `ERR_EMPTY_DESCRIPTION`) and at least one non-empty `Input` / `Output` example pair on every `algorithm` (`ERR_MISSING_SECTION`, `ERR_INVALID_EXAMPLE`).
  - Rendered algorithm `Description` and `Examples` directly in the WebUI Algorithm Inspector panel.
- **Implicit Named Type `USES` Edges**: Extracted shared `src/core/type-refs.ts` (`BUILTIN_ABSTRACT_TYPES`, `extractReferencedTypeNames`, `stripFencedCode`) and wired `src/core/graph.ts` to emit `USES` edges whenever `## Signature` or `## Fields` reference a visible `data-structure` by PascalCase type name, ensuring accurate `vcc plan` topological levels and `vcc impact` propagation.

### Fixed
- **`vcc rename` Type Reference Sync**: Enhanced `renameWorkspaceNode` in `src/core/tooling.ts` to rewrite whole-word PascalCase type references inside backticks across `## Signature` and `## Fields` when renaming a `data-structure`, eliminating stale `WARN_UNKNOWN_TYPE` warnings after renames.
- **WebUI Search Dimming**: Updated module search matching in `src/web/ui.ts` to inspect `dataStructureIds` and nested child modules recursively so matching data-structure nodes no longer dim their enclosing module.
- **Stale Test Extension Hint**: Updated `src/core/parser.ts` diagnostic hint for `TestSuites` to recommend extension-free logical paths (`tests/...`) instead of `.test.ts`.
- Updated all 9 algorithm specs across the three bundled examples (`game-of-life`, `markdown-slide-deck`, `svg-chart-studio`), `docs/gnd-spec.md`, `package.json`, `README.md`, `src/core/version.ts`, `skills/vcc/scripts/version.json`, and all three distributed `SKILL.md` files to `v0.2.3`.

---

## [0.2.2] - 2026-12-31

### Changed
- **No Default `limits` Constraints**: Added an explicit guardrail in `skills/vcc/SKILL.md` and `docs/gnd-spec.md` clarifying that `limits` (`maxSubmodules`, `maxDataStructures`, `maxAlgorithms`, `maxLines`) must be omitted by default unless the user explicitly requests specific thresholds.
- Removed default `limits:` blocks from `docs/gnd-spec.md` examples and all three bundled examples (`game-of-life`, `markdown-slide-deck`, `svg-chart-studio`), while keeping optional compiler enforcement when `limits` are explicitly declared.
- Updated `package.json`, `README.md`, `src/core/version.ts`, `skills/vcc/scripts/version.json`, and all three distributed `SKILL.md` files to `v0.2.2`.

---

## [0.2.1] - 2026-12-31

### Added
- **First-Class `kind: data-structure` Specifications (`#<name>.gnd`)**: Introduced a pure, language-agnostic `data-structure` node kind (`## Description`, `## Fields`, `## Invariants`, optional `## TestSuites`) without locking GND grammar to target-language type-system constructs (`Union`, `Trait`, `Protocol`, `Alias`).
- **`#` Filename Prefix & Grounding Rules**: Enforced `#<name>.gnd` via `ERR_DATA_STRUCTURE_FILENAME`, `## Grounding -> DataStructures:` registration via `ERR_ORPHAN_DATA_STRUCTURE`, and allowed pure data-structure modules (zero algorithms) to validate cleanly without `ERR_EMPTY_MODULE`.
- **Graph, Query, Audit, Tooling & WebUI Support for `data-structure`**: Added `dataStructures` and `USES` edges to `VccGraph`, field-level breaking diffs in `vcc diff`, atomic `#<old>.gnd -> #<new>.gnd` renaming in `vcc rename`, `vcc refs`/`slice`/`fence`/`impact`/`plan`/`audit` coverage, and `#DataStructure` cards + `USES` edges in WebUI.

### Changed
- **Removed Inline `## Data` in `module.gnd`**: Inline `## Data` sections now emit `ERR_DEPRECATED_DATA_SECTION` directing authors to standalone `kind: data-structure` (`#<name>.gnd`) files.
- Fixed `resolveSpecLink` in `src/core/workspace.ts` to preserve `#`-prefixed filenames when stripping post-`.gnd` `#fragment` anchors.
- Migrated all three bundled examples (`game-of-life`, `markdown-slide-deck`, `svg-chart-studio`), docs, tests, and skills to `kind: data-structure` and `v0.2.1`.

---

## [0.2.0] - 2026-12-31

### Breaking Changes
- **Dedicated `.gnd` File Extension**: Migrated canonical specification filenames from `.gnd.md` to `.gnd` (`arch.gnd`, `module.gnd`, `@<algorithm>.gnd`) to signal first-class source code rather than disposable Markdown docs. Added `.gitattributes` (`*.gnd linguist-language=Markdown`) to preserve Markdown syntax highlighting on GitHub and editors.

### Added
- **Semantic Architecture Diff (`vcc diff`)**: Compares the live `VccGraph` against a Git ref (default `--base HEAD`, resolved cleanly in memory) or a baseline graph JSON, reporting added/removed/renamed/modified modules, algorithms, breaking exported signature changes, and dropped `[INV-*]` invariants.
- **Standard Language Tooling Suite (`vcc refs`, `vcc rename`, `vcc fmt`)**:
  - `vcc refs <symbol>`: Finds definitions and all cross-workspace references for modules, algorithms, `[INV-*]` invariants, and `## Data` types.
  - `vcc rename <old-id> <new-id> [--dry-run]`: Atomically renames a module or algorithm, moves files/directories, cascades descendant IDs and `depends`, and rewrites all relative `.gnd` links.
  - `vcc fmt [--check]`: Canonically formats `.gnd` frontmatter key order, sorted `depends`, and section spacing.
- **Cross-Module Type Reference Validation**: Indexes all `## Data` types and built-in abstract GND types to catch undeclared types (`WARN_UNKNOWN_TYPE`), cross-module `internal` type leaks (`ERR_TYPE_VISIBILITY_VIOLATION`), and inverted/out-of-allowlist type dependencies (`ERR_TYPE_DEPENDENCY_VIOLATION`).
- **Logical `TestSuite` Target Paths & Expanded Leakage Lint**: Supports extension-free `### Suite: <name> -> <logical-path>` resolution by effective language, flags hardcoded suite file extensions as `WARN_LANGUAGE_LEAKAGE`, and expands leakage detection to `await`, `throw`, `try/catch`, `AbortSignal`/`AbortController`, `Date.now()`, `new Map/Set/Error`, and JS/Python/Rust/Go runtime idioms.
- **Uniform `--root <dir>` Flag & Argument-Order Hints**: All CLI subcommands now accept `--root <dir>` uniformly, and node-first commands (`slice`, `fence`, `impact`, `refs`) detect swapped directory/ID arguments and print an exact usage hint.
- **Project-Local Maintainer Release Skill**: Added `.agents/skills/vcc-release/SKILL.md` documenting the deterministic VCC release and verification workflow.

### Changed
- Strengthened `skills/vcc/SKILL.md` and `skills/vcc-build/SKILL.md` with first-class source-code editing discipline, specification-only default boundaries (compile only on explicit `vcc build` / `/vcc-build`), `@`-prefixed algorithm filenames, and the full `diff`/`refs`/`rename`/`fmt`/`--root` CLI reference.
- Migrated all three bundled examples (`game-of-life`, `markdown-slide-deck`, `svg-chart-studio`), docs, and tests to `.gnd` with extension-free logical suite paths, and added `.archive` to workspace ignored directories.
- Updated `package.json`, `README.md`, `src/core/version.ts`, `skills/vcc/scripts/version.json`, and all three distributed `SKILL.md` files to `v0.2.0`.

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
