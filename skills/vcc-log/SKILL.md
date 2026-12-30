---
name: vcc-log
version: 0.2.3
gnd_spec: "0.1"
repository: https://github.com/bowen-xu/vibe-coding-compiler
description: >-
  EXPLICIT INVOCATION ONLY: Use ONLY when the user explicitly invokes vcc-log
  (e.g., "/vcc-log" or explicitly asks to review the conversation and log
  findings for improving VCC / GND into vcc-log.md). Do NOT auto-activate.
---

# VCC-Log (`v0.2.3`) — Conversation Review & Compiler Improvement Logger

Use this skill when the user explicitly asks to review the current conversation and capture concrete insights, friction points, bugs, or enhancement ideas that can improve **VCC (Vibe Coding Compiler)** and **GND (Grounded Natural Description Language)** into `vcc-log.md`.

## Target Log File Resolution

1. Prefer the central VCC repository log file if accessible:
   `/Users/bowenxu/Codes/vibe-coding-compiler/vcc-log.md`
2. If the user specifies another path, or the central path is not accessible in the current environment, write to `vcc-log.md` in the active workspace root.

## Procedure

### 1. Review the Current Conversation Critically
Scan the conversation history for evidence-backed observations that affect VCC or GND, such as:
- **Grammar (`gnd.peggy` / `gnd-spec.md`)**: Awkward syntax, missing language constructs, ambiguous Markdown edge cases, multi-language conventions.
- **Checker & Graph (`graph.ts` / `checker.ts`)**: False positives, missed architectural violations, unclear diagnostic messages or repair hints.
- **Code Audit (`audit.ts`)**: Non-TS language support gaps (Python/Go/Rust import or test scanning), false positives on shallow test detection, drift detection gaps.
- **Agent Query & Harness (`query.ts` / `cli.ts`)**: Context slice bloat or missing fields, plan/impact inaccuracies, write-fence friction, Bubble-Up workflow ergonomics.
- **WebUI (`web/`)**: Layout readability, edge clutter, missing visual indicators, interaction friction.
- **Skill Workflow (`skills/vcc/SKILL.md`)**: Agent misunderstandings, skipped steps, or missing prompt guidance.

### 2. Read Existing `vcc-log.md` First (Deduplicate)
- Read the existing `vcc-log.md` before writing.
- Do **not** duplicate an issue already logged; instead, if the same issue recurred with new evidence or a sharper root cause, append a brief follow-up note under that existing entry or merge cleanly.
- Do **not** invent hypothetical problems that did not actually surface in the conversation.
- Never include API keys, credentials, or sensitive private data.

### 3. Append Structured English Entries
Append new findings under `## Entries` using this concise, actionable format (keep the log in English):

```markdown
### [YYYY-MM-DD] <Short Imperative Title>
- **Category**: `Grammar` | `Checker` | `Audit` | `Graph & Query` | `WebUI` | `Skill Workflow`
- **Source Project**: <project name or context>
- **Priority**: `P0` | `P1` | `P2`
- **Observation**: What happened during real usage (grounded in this conversation).
- **Root Cause / Gap**: Why VCC or GND fell short.
- **Proposed Improvement**: Concrete, general fix or design change to make in VCC/GND.
```

### 4. Report Back Concisely
After updating `vcc-log.md`, summarize to the user:
- Which `vcc-log.md` file was updated (clickable link),
- How many new entries were added or merged (with short bullet titles),
- Any open design question worth deciding before implementing the logged improvements.

## Version & Updating

- **Skill version**: `v0.2.3` (`gnd-spec v0.1`, Git tag `v0.2.3`)
- Keep `vcc-log` updated alongside `vcc` and `vcc-build` from `https://github.com/bowen-xu/vibe-coding-compiler`.
