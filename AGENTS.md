# Vibe Coding Compiler (VCC) — Agent Guidelines & Engineering Guardrails

## 1. Project Mission

**Vibe Coding Compiler (VCC)** is an open-source compiler toolchain for **GND (Grounded Natural Description Language, `.gnd.md`)** that controls how LLM coding agents author `.gnd.md` specifications and compile them into maintainable target code.

All public documentation, specifications, diagnostics, code comments, and user-facing copy in this repository **must be written in English** to serve a global audience.

## 2. Core Design Guardrails

1. **Specification as Single Source of Truth**:
   - Keep `.gnd.md` specifications (human-controlled architecture and algorithm intent) cleanly separated from generated target code. Never silently overwrite or drift between the two without explicit detection.
2. **Deterministic First, Scoped LLM Execution**:
   - All `.gnd.md` parsing must be driven by the formal Peggy grammar (`grammar/gnd.peggy`), not ad-hoc regular expressions. Parsing, graph construction, static validation, visibility/dependency checking, bloat detection, test 1:1 verification, and drift detection **must be 100% deterministic** with zero runtime LLM dependency.
   - LLM agents operate strictly within compiler-enforced boundaries (minimal subgraph context, write-scope fencing, structured diagnostic rejection loops, and bubble-up proposals).
3. **Graph-Centric Architecture**:
   - All validation, agent queries (`overview`, `search`, `slice`, `impact`, `plan`), and WebUI visualizations derive from the single canonical `VccGraph` intermediate representation.
4. **Small, Modular, Acyclic Codebase**:
   - Keep modules cohesive and single-purpose with strict unidirectional dependencies (`parser` -> `graph` -> `checker` / `query` / `code-audit` -> `cli` / `web`). Avoid monolithic files and circular dependencies.
5. **Prior-Art Before Invention**:
   - Research established libraries (e.g., Markdown AST tooling, static import analyzers, compound graph renderers) before building custom infrastructure; verify licenses and maintenance health before adopting dependencies.

## 3. Documentation & Testing Standards

- **Audience Boundary**:
  - `docs/`: Living, public-facing documentation for users, contributors, and LLM coding agents (specifications, architecture, CLI/tool contracts).
  - `.agents/`: Internal working notes, unlanded plans (`plans/`), and review records (`review/`).
- **Deterministic Tests**:
  - Every compiler stage (parser, graph builder, checker, query engine, code auditor) must have fast, deterministic unit tests that run completely offline without external LLM APIs.
- **Diagnostics Quality**:
  - All validation errors must emit stable error codes (e.g., `ERR_VISIBILITY_VIOLATION`, `ERR_MODULE_CYCLE`), exact file/node coordinates, and actionable remediation hints so LLM agents can repair specs deterministically.

## 4. Security & Secrets

- Never hardcode or commit API keys, tokens, credentials, or sensitive host paths into source code, logs, fixtures, or documentation.
- If a `confidential/` directory exists locally, never scan, reference, or commit its contents.
