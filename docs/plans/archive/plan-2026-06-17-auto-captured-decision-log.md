---
Created: 2026-06-17T20:21:11Z
Flow: standard
Linear Project: Topos
Linear Issue: MCR-271
Linear Branch: zack/mcr-271-auto-captured-decision-log
Task: Auto-capture accepted draft-agent decisions into local thesis decision logs.
---

## Context

MCR-271 is `flow:standard` and `prd-source`, so strategy is already covered by the Topos MVP PRD. This plan implements the smallest useful decision-capture slice on top of the MCR-269 draft canvas and MCR-270 rules signal.

Acceptance criteria:

- Captures decisions with enough context to explain what changed and why.
- Stores decisions in the local thesis workspace.
- Makes recent decisions available to resume-with-context.
- Avoids noisy logging of non-decisions.

## Scope

In:

- Auto-capture when the user accepts a draft proposal in the draft canvas.
- Append a structured markdown entry to `<thesis_folder>/DECISIONS.md`.
- Include stage, accepted edit summary, original text, replacement text, and why the decision was captured.
- Re-scan after append so recent decisions appear in resume context without a manual refresh.
- Parse `DECISIONS.md` files as decision sources for resume context.
- Surface decision capture status quietly in the draft canvas.

Out:

- Logging rejected proposals.
- Logging every save, keystroke, rule violation, or note.
- Agent session protocol or LLM-side decision emission.
- User editing UI for `DECISIONS.md`.
- Corpus export.

## Design

Frontend domain:

- Add `src/domain/decisions.ts`.
- Build a `DraftDecisionInput` from an accepted proposal.
- Reject non-decisions when original/replacement are empty or unchanged after trim.
- Format a stable markdown block for local storage:

```markdown
## <timestamp> - Draft

- Decision: Accepted draft edit.
- Why: Local draft proposal accepted in Topos.
- Original: ...
- Replacement: ...
```

Tauri write boundary:

- Add `append_decision(...) -> WorkspaceInventory`.
- Inputs:
  - `thesis_folder: String`
  - `stage: String`
  - `decision: String`
  - `why: String`
  - `original: Option<String>`
  - `replacement: Option<String>`
- Validate `thesis_folder` as a relative normal path.
- Target exactly `<thesis_folder>/DECISIONS.md`.
- Reject symlink or non-file targets.
- Append with `OpenOptions::create(true).append(true)`, then re-scan the workspace root.

Parser:

- Treat files named `DECISIONS.md` as decision sources for resume context.
- Do not make `DECISIONS.md` a visible stage artifact unless it also matches a canonical stage.
- Include recent decisions extracted from decision files in `resumeContext.recentDecisions`.

UI:

- On proposal acceptance, apply the text change immediately.
- If the workspace is writable and the accepted edit is a real decision, call `commands.appendDecision`.
- Show quiet status: `Decision captured`, `Decision pending`, or the command error.
- Do not block the accepted text edit if the decision append fails; show the error and leave the edited draft dirty/savable.

## Test Plan

Write tests before implementation:

- Domain:
  - builds accepted-edit decision content with original/replacement context.
  - refuses unchanged or empty accepted edits.
- Parser:
  - extracts recent decisions from `DECISIONS.md`.
- Rust:
  - creates `<thesis>/DECISIONS.md` and appends a decision.
  - appends to an existing decision log.
  - rejects traversal/symlink/non-directory workspace cases.
- App:
  - accepting a proposal calls `appendDecision` with thesis folder, stage, and edit context.
  - append success updates inventory and shows captured status.
  - append failure keeps the accepted draft edit visible and shows the error.

Verification:

- `npm test`
- `npm run typecheck`
- `npm run build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `git diff --check`
- localhost smoke if dev server is available.

## Self-Review

Feasibility:

- The write path mirrors the already-tested draft save boundary but targets one fixed markdown filename under the thesis folder.

Scope:

- Capturing accepted draft proposals is the first concrete "agent decision" in M2. It avoids noisy logging of saves, typing, notes, and rejected edits.

Security:

- No user-authored regex or shell behavior. The only write target is a validated relative thesis folder plus fixed `DECISIONS.md`.

Failure modes:

- Append failure does not undo the accepted draft edit.
- Missing existing log creates a new file.
- Existing symlink or non-file target is rejected.

Rollback:

- Removing the append command and decision-status UI returns behavior to MCR-270. Existing `DECISIONS.md` files are plain markdown and remain readable.

NO UNRESOLVED DECISIONS

## Outcome

Shipped in PR #5: https://github.com/zmcray/topos/pull/5

- Accepted draft proposals append structured entries to local `<thesis>/DECISIONS.md` files through a guarded Tauri command.
- Decision logs re-scan into resume context and the draft canvas surfaces pending/captured/error status without blocking accepted edits.
- The append path validates relative thesis folders, fixed target filename, symlink/non-file targets, and the markdown size limit.

Verification:

- `npm test` passed: 35 tests.
- `npm run typecheck` passed.
- `npm run build` passed; Vite emitted the existing non-failing large chunk warning.
- `cargo test --manifest-path src-tauri/Cargo.toml` passed: 14 Rust tests.
- `git diff --check` passed.

Residuals filed: none.
