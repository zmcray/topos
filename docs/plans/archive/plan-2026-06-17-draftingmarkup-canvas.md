---
Created: 2026-06-17T15:48:25-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-269
Linear Branch: zack/mcr-269-draftingmarkup-canvas
Task: Ship the scoped drafting and markup canvas for Topos prose-stage work.
---

# MCR-269 Drafting/Markup Canvas Plan

## Routing

- Flow: `design`
- PRD source: yes, from `docs/strategy/2026-06-17-topos-mvp-prd.md` anchor `drafting-markup-canvas`
- Think phase: skipped because `prd-source` is present
- Required gates before implementation: CEO review and engineering architecture review
- Branch: `zack/mcr-269-draftingmarkup-canvas`
- Stack base: `zack/mcr-268-context-aware-stage-agent`

## Problem

Topos currently reads draft markdown but does not let Zack write inside the product. MCR-269 turns the draft stage into a real work surface: editable markdown, inline notes/markup, local review of proposed agent edits, and persistence back to the local workspace source of truth.

The PRD boundary is strict: this must be built on an editor library, not a from-scratch editor. It should be good enough to write and mark up the draft now, while leaving richer agent orchestration and voice checks to later M2 issues.

## Product Scope

In scope:

- Select CodeMirror 6 as the editor foundation for markdown-rich drafting.
- Add a draft-stage canvas that appears when the selected stage is `draft`.
- Keep the existing reader for non-draft stages.
- Load the draft artifact into the editor when it exists.
- Create an in-memory starter draft when the draft artifact is missing, with a clear disabled persistence state until a real workspace path exists.
- Track dirty state and save status.
- Persist draft text through a narrow Tauri `save_draft` command when a real workspace is selected.
- Re-scan after saving so the app state stays derived from markdown.
- Support MVP inline notes/markup by inserting markdown comments at the current cursor/selection.
- Support MVP agent edit review with local proposed replacements that can be accepted or rejected before text changes.

Out of scope:

- Live LLM/API calls.
- Voice/rules checks; MCR-270 owns the harness.
- Auto decision capture; MCR-271 owns decision logging.
- Rich text/WYSIWYG editing.
- Collaborative editing, comments database, or external sync.
- Semantic diffing or downstream dirty propagation.
- Rewriting the workspace scanner into a general write API.

## Library Decision

Use CodeMirror 6 directly:

- `codemirror` for `basicSetup`.
- `@codemirror/view` and `@codemirror/state` for React integration and state updates.
- `@codemirror/lang-markdown` for markdown language support.

Why this choice:

- The PRD names CodeMirror as an acceptable scoped editor option.
- It is a focused text editor, not a broad rich-text document model, which fits markdown-as-source-of-truth.
- It can be hosted in a React component without making React own every keystroke.
- Its transaction model gives a clean place to observe document changes and future voice/rules diagnostics.

Rejected for this slice:

- TipTap/ProseMirror: strong rich-text model, but heavier than needed for markdown file editing and accept/reject text proposals.
- Lexical: good editor framework, but would push this issue toward designing a document model instead of editing canonical markdown.
- Plain `<textarea>`: easiest, but violates the PRD's editor-library constraint and gives us no durable path to editor diagnostics.

## Architecture

### Frontend

Add a dedicated draft canvas layer:

- `src/components/MarkdownEditor.tsx`
  - Owns the CodeMirror `EditorView` lifecycle.
  - Accepts `value`, `onChange`, `onSelectionChange`, `disabled`, and `ariaLabel`.
  - Applies a Topos dark theme through CodeMirror theme extensions and CSS.
- `src/domain/draft.ts`
  - Derives a `DraftCanvasState` from the selected thesis and draft artifact.
  - Provides helpers for inline note insertion and local proposed edit application.
  - Keeps agent-edit review as plain typed objects, not hidden editor state.
- `src/App.tsx`
  - Shows `DraftCanvas` when `selectedStage === "draft"`.
  - Keeps `reader` behavior for all other stages.
  - Holds the draft buffer, dirty state, save status, selected range, and local proposal state.
  - Calls `commands.saveDraft(...)` and then `commands.scanWorkspace()` on save.

### Tauri Boundary

Add one narrow write command:

```rust
save_draft(
  thesis_folder: String,
  relative_path: Option<String>,
  expected_modified_at: Option<u64>,
  content: String,
) -> Result<WorkspaceInventory, CommandError>
```

Rules:

- Requires a selected workspace in app settings.
- Canonicalizes the selected workspace root.
- Rejects absolute paths, `..` components, empty path components, and non-normal path components in both `thesis_folder` and `relative_path`.
- If `relative_path` is present, it must stay under the selected workspace and must be a markdown file.
- If no `relative_path` exists, write to `<thesis_folder>/draft.md` under the selected workspace.
- Reject path traversal, absolute paths, non-markdown paths, symlink paths, and files above the existing 1 MB markdown cap.
- For existing files, compare `expected_modified_at` with current filesystem metadata before writing. If the file changed since the last scan, reject with `DraftWriteConflict` and require a refresh.
- Create the thesis folder only when the target is the derived `<thesis_folder>/draft.md` path.
- After writing, return a fresh `WorkspaceInventory` from `scan_workspace_root`.

This preserves the M1 rule that React does not receive broad filesystem authority. The frontend asks to save the draft for the selected thesis; Rust decides where that is allowed to land.

### Markup And Agent Edit MVP

Inline notes:

- Button: `Add note`.
- Behavior: insert `<!-- note: ... -->` after the selected text or at the cursor.
- Initial note text can be edited in a compact field before insertion.

Agent edit review:

- No live agent call in MCR-269.
- Provide a local "Propose tightening" action that creates a deterministic `DraftProposal` against the current selection.
- Show proposed replacement in a review strip.
- `Accept` replaces the selected range with the proposal.
- `Reject` dismisses it.

This gives MCR-270 and MCR-271 a real draft-time surface to attach to without pretending an agent exists yet.

## Data Contracts

```ts
interface DraftCanvasState {
  artifactId?: string;
  relativePath?: string;
  modifiedAt?: number;
  title: string;
  content: string;
  persisted: boolean;
  writable: boolean;
}

interface DraftSelection {
  from: number;
  to: number;
  text: string;
}

interface DraftProposal {
  id: string;
  label: string;
  from: number;
  to: number;
  original: string;
  replacement: string;
}
```

## UX

- Draft canvas replaces the read-only `pre` only for the draft stage.
- The top rail shows file path, dirty state, word count, and Save.
- Controls are compact: Add note, Propose edit, Accept, Reject.
- No instructional feature text in the app. Labels name actions and state only.
- The editor should feel like a quiet command surface, not a document preview.
- Missing draft in sample mode is editable in memory but Save is disabled with a direct status label.

## Test Plan

Test-first implementation:

- `tests/draft.test.ts`
  - derives draft canvas state from an existing draft artifact.
  - derives a starter draft for a missing draft artifact.
  - inserts markdown notes at cursor and selection.
  - creates, accepts, and rejects deterministic draft proposals without changing unrelated text.
  - refuses invalid proposal ranges.
- `tests/app.test.tsx`
  - selecting Draft renders the canvas, not the read-only `pre`.
  - editing draft text sets dirty state and enables Save when workspace persistence is available.
  - Add note inserts markdown comment text.
  - proposal accept/reject updates the visible buffer correctly.
  - save calls `commands.saveDraft`, refreshes inventory, and clears dirty state.
  - save conflict surfaces `DraftWriteConflict` and keeps dirty text in the editor.
- Rust tests in `src-tauri/src/commands.rs` or a new module:
  - `save_draft_to_existing_relative_path` writes a markdown file under root.
  - missing draft writes `<thesis_folder>/draft.md`.
  - invalid `thesis_folder` traversal is rejected.
  - path traversal is rejected.
  - absolute paths are rejected.
  - non-markdown targets are rejected.
  - symlink targets are rejected.
  - stale `expected_modified_at` is rejected with `DraftWriteConflict`.
  - oversized writes are rejected.

Verification:

- `npm test`
- `npm run typecheck`
- `npm run build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `git diff --check`
- local browser/dev smoke for draft edit, note insertion, proposal accept/reject, and disabled sample save.

## Risks

- **Write safety:** highest risk. Keep the Rust command narrow and heavily tested.
- **External edits:** blind overwrite would break markdown-as-source-of-truth. Compare `expected_modified_at` on existing draft files and surface `DraftWriteConflict`.
- **Editor lifecycle:** CodeMirror owns its DOM; React must initialize/destroy cleanly and update only when the selected artifact changes.
- **Test environment:** JSDOM may not support every CodeMirror behavior. Keep domain operations testable outside the editor component and use app tests for the visible workflow.
- **Scope creep:** accept/reject must stay local and deterministic. Live agent edits belong later.
- **Stacked PR drift:** this branch depends on MCR-268. PR base should be `zack/mcr-268-context-aware-stage-agent`, not `main`.

## Rollback

- Revert the frontend canvas and CodeMirror dependencies.
- Remove `save_draft` from the command surface and invoke handler.
- Existing markdown remains portable; only explicit saves mutate draft files.

## Implementation Tasks

- [ ] **D1 (P1)** — Tests — Add draft-domain tests and failing app tests for draft canvas behavior.
- [ ] **D2 (P1)** — Dependencies — Install CodeMirror 6 packages and lock the dependency versions.
- [ ] **D3 (P1)** — Domain — Add `src/domain/draft.ts` for draft canvas state, note insertion, selection ranges, and proposals.
- [ ] **D4 (P1)** — Editor — Add `src/components/MarkdownEditor.tsx` with CodeMirror lifecycle and Topos theme.
- [ ] **D5 (P1)** — UI — Replace the reader with `DraftCanvas` only on the draft stage; wire dirty/save/note/proposal flows.
- [ ] **D6 (P1)** — Persistence — Add `save_draft` to Tauri commands and frontend command interface.
- [ ] **D7 (P1)** — Rust Tests — Cover safe write, new draft creation, traversal, absolute path, non-markdown, symlink, and oversized rejection.
- [ ] **D8 (P2)** — Verification — Full frontend/Rust verification and local smoke.

## Review Checklist

- Does the plan select and integrate an editor library without building an editor from scratch?
- Does persistence preserve markdown as the source of truth?
- Does the new write command avoid broad filesystem authority?
- Are inline notes and agent edit review scoped enough for MVP?
- Are MCR-270 voice checks and MCR-271 decisions left as future integrations, not hidden scope?

## CEO Review Outcome

CLEAR.

- Scope held to PRD: writing canvas, inline notes, local proposal review, and draft persistence.
- No live agent calls, voice checks, decision capture, collaboration, or rich-text model added.
- Product shape is stronger with CodeMirror because it satisfies the "library, not editor company" constraint while preserving markdown as the source of truth.
- 10x temptation rejected: richer comments, true tracked changes, and live Cicero edits are later-stage work.
- Critical gaps: 0.

## Engineering Review Outcome

CLEAR after one architecture hardening item was folded into the plan.

Architecture review:

```text
React App
  ├─ parses scanned WorkspaceInventory
  ├─ derives selected Thesis + StageArtifact
  ├─ DraftCanvas (draft stage only)
  │    ├─ Draft domain helpers (notes, proposals, ranges)
  │    └─ MarkdownEditor (CodeMirror EditorView)
  └─ ToposCommands.saveDraft(...)
        └─ Tauri save_draft
             ├─ selected workspace from Rust settings
             ├─ path normalization + containment checks
             ├─ expected_modified_at conflict check
             ├─ markdown write
             └─ scan_workspace_root(...)
```

Data paths:

- Happy path: existing draft loads from scan, CodeMirror edits buffer, Save validates path and modification time, Rust writes markdown, Rust re-scans, React updates inventory and clears dirty state.
- Nil path: no selected thesis keeps the existing empty state; no draft artifact creates a starter buffer and writes `<thesis_folder>/draft.md` only when a real workspace exists.
- Empty path: empty draft text is valid markdown and can be saved; empty note text is ignored.
- Error path: missing workspace, invalid path, symlink target, non-markdown target, oversized content, stale modified time, and scan/write failures surface named `CommandError` codes.

State machine:

```text
clean ──edit──▶ dirty ──save──▶ saving ──success──▶ clean
  ▲               │              │
  │               │              ├─ DraftWriteConflict ─▶ dirty + conflict status
  │               │              └─ error ─────────────▶ dirty + error status
  └──stage swap── reset from selected artifact
```

Findings folded into plan:

1. `expected_modified_at` is required for existing-file writes to avoid blind overwrite of externally edited markdown.
2. `thesis_folder` needs the same normal-component validation as `relative_path`.
3. JSDOM/editor risk is handled by keeping note/proposal behavior in pure domain tests and limiting app tests to visible integration paths.

Test review:

```text
CODE PATHS
[+] src/domain/draft.ts
  ├── [GAP] derive existing draft canvas state
  ├── [GAP] derive missing draft starter
  ├── [GAP] insert note at cursor and selection
  ├── [GAP] create deterministic proposal
  ├── [GAP] accept proposal
  ├── [GAP] reject proposal
  └── [GAP] invalid proposal ranges

[+] src/components/MarkdownEditor.tsx
  ├── [GAP] initializes with selected value
  ├── [GAP] emits change and selection
  └── [GAP] resets when selected artifact changes

[+] src-tauri save_draft
  ├── [GAP] writes existing draft
  ├── [GAP] creates missing draft
  ├── [GAP] rejects traversal / absolute / non-markdown / symlink
  ├── [GAP] rejects oversized content
  └── [GAP] rejects stale modified time

USER FLOWS
[+] Draft stage
  ├── [GAP] open draft canvas
  ├── [GAP] edit and save
  ├── [GAP] insert inline note
  ├── [GAP] accept/reject proposal
  └── [GAP] save conflict keeps dirty buffer visible
```

Performance review:

- No database or network paths.
- CodeMirror handles one selected draft document at a time.
- Existing 1 MB markdown cap bounds editor and write payload size.
- Fresh scan after save is acceptable for M2 and keeps state derived from disk.

Critical gaps: 0.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | HOLD_SCOPE, 0 critical gaps |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | missing | Not run |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | 3 issues folded into plan, 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | missing | UI scope detected; not required by gate |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | missing | Not run |

- **VERDICT:** CEO + ENG CLEARED — ready to implement.

NO UNRESOLVED DECISIONS

## Outcome

Shipped in stacked PR https://github.com/zmcray/topos/pull/3 against `zack/mcr-268-context-aware-stage-agent`.

Implemented a CodeMirror-backed draft canvas for the draft stage, local inline note insertion, deterministic local tightening proposals with accept/reject controls, and a narrow `save_draft` Tauri command. The Rust write boundary validates markdown targets, keeps writes inside the selected thesis folder, rejects symlinks and traversal, caps write size, and requires modified-time freshness before overwriting an existing draft.

Verification passed:

- `npm test`
- `npm run typecheck`
- `npm run build` (passes with Vite chunk-size warning from CodeMirror)
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `git diff --check`
- `curl -I --max-time 10 http://127.0.0.1:1420/`

Residuals: none filed.
