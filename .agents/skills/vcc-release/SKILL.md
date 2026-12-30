---
name: vcc-release
description: >-
  Release workflow for Vibe Coding Compiler (VCC) and its bundled agent skills
  (vcc, vcc-build, vcc-log). Use when the user asks to prepare, bump, verify,
  tag, or publish a new VCC release (e.g., "release v0.1.3", "bump version",
  "cut a release", "tag a new version", or "publish VCC skills").
---

# VCC Release Workflow

Follow this deterministic checklist whenever cutting a new release (`vX.Y.Z`) of **Vibe Coding Compiler (VCC)** and its bundled skills (`skills/vcc`, `skills/vcc-build`, `skills/vcc-log`).

All repository documentation, changelogs, commit messages, and tags must be written in **English**.

---

## 1. Pre-Flight Check

Before bumping versions:

1. Inspect the working tree and existing tags:
   ```bash
   git status --short
   git tag --sort=-v:refname | head -n 10
   ```
2. Determine the target SemVer version `X.Y.Z` (matching `vX.Y.Z` tag format) and confirm the tag does not already exist.
3. If compiler rules, PEG grammar (`grammar/gnd.peggy`), or `docs/gnd-spec.md` changed, confirm all bundled examples under `examples/` (`game-of-life`, `markdown-slide-deck`, `svg-chart-studio`) have already been updated to satisfy the new rules with zero errors and zero warnings.

---

## 2. Version Bump & File Update Checklist

### 2.1 Files to Update Manually

Update every file below to the new version `X.Y.Z` (and `vX.Y.Z`):

1. **`package.json`**
   - Update `"version": "X.Y.Z"` (single source of truth consumed by `scripts/build.ts`).
2. **`README.md`**
   - Top release line: `> **Current Release:** \`vX.Y.Z\` · **GND Language Spec:** \`v0.1\` · **Node.js:** \`>= 20\``
   - `### Updating Installed Skills`:
     - `- **Current version**: \`vX.Y.Z\` (\`gnd-spec v0.1\`, Git tag \`vX.Y.Z\`).`
     - Copy-install example tag reference `(e.g., \`vX.Y.Z\`)`.
   - Update any changed CLI or skill descriptions if behavior changed.
3. **`CHANGELOG.md`**
   - Prepend a new Keep a Changelog entry at the top:
     ```markdown
     ## [X.Y.Z] - YYYY-MM-DD

     ### Added / Changed / Fixed
     - ...
     ```
4. **Distributed Skill Entrypoints (`skills/*/SKILL.md`)**
   - Update version stamps and any newly added or revised rules/examples across all three distributed skills:
     - `skills/vcc/SKILL.md`
     - `skills/vcc-build/SKILL.md`
     - `skills/vcc-log/SKILL.md`
   - *Note*: Always access these files via their repository-local paths (`skills/*/SKILL.md`), not via symlinked global paths under `~/.gemini/config/skills/`.
5. **GND Specification Version (`GND_SPEC_VERSION`) — only if the spec itself bumped**
   - Update `GND_SPEC_VERSION` in `src/core/version.ts`, `gndSpecVersion` in `scripts/build.ts`, the heading in `docs/gnd-spec.md`, and the spec badge in `README.md`.

### 2.2 Files Auto-Synced by `npm run build` (`scripts/build.ts`)

Do **not** hand-edit these generated files; run `npm run build` (or `pnpm build`) so `scripts/build.ts` regenerates them deterministically from `package.json`, `grammar/`, `src/`, and `docs/`:

- `src/core/version.ts` (`VCC_VERSION` synced from `package.json`)
- `src/core/generated/gnd-parser.mjs` (compiled from `grammar/gnd.peggy`)
- `dist/` (local compiled output, gitignored)
- `skills/vcc/scripts/` (zero-dependency ESM bundle, `vcc.mjs` CLI entrypoint, and `version.json`)
- `skills/vcc/references/gnd-spec.md` & `skills/vcc/references/vcc-graph-and-compiler.md` (synced from `docs/`)

---

## 3. Mandatory Verification Gate

Run every check below and require exit code `0` with zero unexpected diagnostics before committing or tagging:

```bash
# 1. Build grammar, dist/, and bundled skill scripts/references
npm run build

# 2. Run full VCC compiler test suite (parser, checker, query, audit, CLI, WebUI)
npm test

# 3. Verify bundled zero-dependency skill CLI reports the exact new version
node skills/vcc/scripts/vcc.mjs version --json

# 4. Audit all three bundled examples using the bundled skill CLI (expect: OK: 0 diagnostics.)
node skills/vcc/scripts/vcc.mjs audit examples/game-of-life
node skills/vcc/scripts/vcc.mjs audit examples/markdown-slide-deck
node skills/vcc/scripts/vcc.mjs audit examples/svg-chart-studio

# 5. Run native unit tests for all bundled examples (TypeScript + Python)
node --test examples/game-of-life/tests/*.test.ts
node --test examples/markdown-slide-deck/tests/*.test.ts
node --test examples/svg-chart-studio/tests/*.test.ts
python3 -m unittest discover -s examples/svg-chart-studio/tests -v
```

Also verify no stale previous-version strings remain in `package.json`, `README.md`, `src/core/version.ts`, `skills/vcc/scripts/version.json`, or `skills/*/SKILL.md` (except historical entries in `CHANGELOG.md`).

---

## 4. Commit, Annotated Tag & Publish

1. Review `git status --short` and `git diff --stat` to ensure no untracked artifacts (e.g., `__pycache__`, temporary files, `.DS_Store`) are included.
2. Stage and commit the release:
   ```bash
   git add -A
   git commit -m "chore(release): release vX.Y.Z"
   ```
   *(If the release bundles a single cohesive feature/fix commit, a `feat:` / `fix:` commit message that notes `bump to vX.Y.Z` is also acceptable.)*
3. Create an **annotated Git tag** matching the exact version:
   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z: <concise summary of changes>"
   ```
4. Verify commit, tag, and clean tree:
   ```bash
   git log -n 2 --oneline --decorate
   git show --stat vX.Y.Z
   git status --short
   ```
5. **Push only with explicit user confirmation**:
   ```bash
   git push origin main --follow-tags
   ```
6. **Post-Release Check**:
   - Confirm symlinked local skills automatically pick up the new `skills/vcc/scripts/vcc.mjs` version.
   - If creating a GitHub Release, reuse the `## [X.Y.Z]` section from `CHANGELOG.md` as release notes.
