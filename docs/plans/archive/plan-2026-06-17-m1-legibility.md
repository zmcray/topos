---
Created: 2026-06-17T11:54:47-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-264, MCR-265, MCR-266, MCR-267
Linear Branch: feat/m1-legibility
Task: Ship M1 Legibility: portfolio board, stage navigation, resume context, and local folder source of truth.
---

# M1 Legibility Plan

## Source

- PRD: `docs/strategy/2026-06-17-topos-mvp-prd.md`
- Milestone: M1 Legibility
- Issues:
  - `MCR-264` Thesis portfolio board (`flow:design`, `prd-source`)
  - `MCR-265` Per-thesis stage pipeline + section nav (`flow:standard`, `prd-source`)
  - `MCR-266` Resume-with-context (`flow:design`, `prd-source`)
  - `MCR-267` Local folder = source of truth (`flow:design`, `prd-source`)

`prd-source` means the Think phase is skipped. Because this milestone includes new app surface area and local file-access architecture, route the milestone as `flow:design`.

## Outcome

M1 should make every thesis visible, navigable, and resumable with full context. The app does not need agent orchestration, editing, voice checks, evals, dirty flags, auth, external accounts, or a custom editor.

## Product Scope

1. Portfolio board
   - Left sidebar lists theses discovered in the selected workspace.
   - Main board groups thesis cards by current stage.
   - Cards show title, current stage, completed stage count, and short context signal.

2. Stage pipeline and section navigation
   - Selecting a thesis shows the seven canonical stations: capture, premise/spine, beats, proof, draft, eval, signed-off.
   - Each station shows whether a matching markdown artifact exists.
   - Selecting a station shows the matching markdown content and parsed section headings.

3. Resume-with-context
   - The selected thesis opens into a context dashboard with thesis sentence, argument spine, locked beats, proof dossier, and recent decisions.
   - Missing artifacts are explicit but not noisy; the app should still be useful with partial folders.

4. Local folder source of truth
   - Topos ships as a Tauri desktop app for M1, not a browser-only demo or localhost dev tool.
   - The user chooses a local workspace folder through the desktop shell.
   - Markdown files remain in that folder. The app reads them directly and does not create a proprietary store.
   - M1 is read-only: no markdown writes, no file mutation, and no background sync.
   - Rust owns the selected workspace grant. React must not pass arbitrary paths into scan commands.
   - Include in-memory sample theses so the UI is testable before a workspace is selected.

5. Resume continuity
   - Persist the most recent workspace and last selected thesis/stage in app-local settings.
   - On launch, restore the prior workspace and selection when permissions/path state allows it.
   - This app-local state must not modify the thesis markdown folder.
   - Settings are exposed through narrow Rust commands, not browser `localStorage` or broad frontend Store permissions.

6. Workspace scan diagnostics
   - Show a compact scan status with markdown files read, ignored/skipped files, warnings, and last scan time.
   - Include a manual Refresh action that reruns the read-only workspace scan.
   - Use named scan errors instead of generic warning text: `WorkspaceSelectionCanceled`, `WorkspaceAccessDenied`, `FileReadDenied`, `InvalidMarkdownEncoding`, `MarkdownFileTooLarge`, `SymlinkSkipped`, `ScanBudgetExceeded`, and `EmptyWorkspace`.
   - Skip symlinks in M1. Do not follow them, even when they resolve inside the selected workspace.
   - Skip markdown files larger than 1 MB and report them as `MarkdownFileTooLarge`.
   - Cap scans at 2,000 markdown files, 50 MB total markdown bytes, and depth 8. When a budget is hit, stop or skip safely and report `ScanBudgetExceeded`.
   - Do not auto-watch the filesystem in M1.

## Architecture

Use a Tauri read-only desktop foundation for M1:

- React + Vite for the Tauri frontend shell.
- `src/domain/topos.ts` for pure workspace parsing and stage/context derivation.
- `src/domain/scan.ts` for scan result and diagnostic types shared by the Tauri backend boundary and frontend.
- `src/sample-data.ts` for first-run/demo thesis records.
- `src/main.ts` for frontend state and rendering.
- `src/styles.css` for the visual system.
- `src-tauri/` for the desktop shell, workspace folder selection, app-local settings, and a custom Rust read-only recursive markdown scan command.
- `src-tauri/capabilities/default.json` for a minimal main-window capability set: no frontend `fs`, `shell`, `opener`, `http`, or broad Store permissions.
- `tests/topos.test.ts` for parser coverage outside Tauri.
- Rust unit tests under `src-tauri/src/` for scanner, path containment, app settings, diagnostics, and scan budgets.
- `package.json`, `tsconfig.json`, and build scripts for typecheck/test/build.

This commits M1 to the product shape implied by the PRD: a local desktop workspace over markdown folders. It avoids browser File System Access API lock-in while keeping the business logic portable and testable outside the shell. Distribution polish is explicitly not in M1: no updater, no signing/notarization, no app-store path, and no cross-platform packaging guarantee beyond a local development build.

React + Vite is the frontend choice for M1 because it keeps the board/detail UI straightforward now and leaves a better path to M2 editor and agent-panel surfaces than a vanilla DOM implementation.

## Data Model

The Tauri backend returns a sanitized read-only markdown file inventory plus scan diagnostics for the selected workspace. React does not receive broad filesystem authority; it invokes custom Rust commands and receives structured file records. The scanner owns the canonical selected root in Rust/app settings; `scan_workspace` accepts no arbitrary filesystem path from React and only scans the current stored workspace root after canonicalizing and validating containment. The TypeScript parser treats that inventory as a set of thesis folders containing markdown files. It should be forgiving because the existing `_Factory` structure may vary:

- Ignore hidden directories, dependency/build folders, and factory template/corpus folders.
- Detect thesis folders by markdown files under a top-level or nested thesis directory.
- Match stages by filename keywords:
  - capture: `capture`, `inbox`, `notes`, `readme`
  - premise/spine: `premise`, `spine`, `thesis`, `argument`
  - beats: `beats`, `beat-lock`, `outline`
  - proof: `proof`, `dossier`, `research`, `sources`
  - draft: `draft`, `paper`, `prose`
  - eval: `eval`, `rubric`, `review`
  - signed-off: `signed`, `final`, `complete`
- Derive current stage as the first incomplete stage after prior completed work, or signed-off when all stages exist.
- Extract context from headings and content heuristics rather than requiring a rigid schema.

The parser contract must be implemented before UI work: `parseWorkspaceInventory(inventory): ParsedWorkspace`. The UI consumes typed domain objects only:

- `ParsedWorkspace`
- `Thesis`
- `StageArtifact`
- `ResumeContext`
- `ScanDiagnostic`

## Selective Expansion Decisions

Accepted into M1:

- Persist recent workspace plus last selected thesis/stage in app-local settings.
- Show workspace scan diagnostics: files read, ignored/skipped files, warnings, and last scan time.
- Include manual Refresh for read-only rescans.

Deferred out of M1:

- Source-file open/reveal actions. Useful trust affordance, but it expands opener/shell permissions beyond the read-only scan surface.
- Automatic file watching. Useful later, but manual Refresh avoids debounce, partial-write, and platform watcher complexity in M1.
- Quick-open thesis/stage command palette. Useful once thesis volume grows, but not required to prove portfolio legibility.

## Test Plan

Baseline:
- There are no package scripts yet, so baseline is repository inspection plus the new test suite once created.

Implementation tests:
- Vitest parser tests group markdown files into thesis records.
- Stage matching recognizes common `_Factory`-style names.
- Current stage derivation handles partial and complete pipelines.
- Resume context extracts thesis sentence, spine, beats, proof, and decisions.
- Empty workspaces produce an empty state without crashing.
- Rust scanner/settings tests cover workspace selection cancellation, canonical root ownership, path containment, unreadable directories, non-markdown files, symlinks, malformed UTF-8, oversized files, scan budgets, and stale stored workspaces.
- App-local settings tests cover restoring recent workspace and last thesis/stage without mutating workspace markdown or accepting arbitrary frontend paths.
- Scan diagnostics tests cover read counts, skip counts, warnings, `ScanBudgetExceeded`, and manual refresh timestamp updates.
- Frontend tests use mocked narrow Tauri commands for loading, empty state, diagnostics rendering, selection persistence, and manual refresh behavior.

Verification:
- `npm test` (Vitest)
- `npm run typecheck`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `npm run tauri build` or the closest available local Tauri build command once the scaffold exists.
- Manual desktop smoke test: launch app, load sample data, select a workspace, inspect board/stages/context, cancel folder selection, and verify read-only behavior.

## Architecture Pass

- Data model: markdown files remain canonical; derived UI state is ephemeral and rebuilt from read-only folder scans.
- Auth/security: no accounts, no network, no external API calls. Custom Rust commands enforce the filesystem boundary: Rust-owned selected workspace root, markdown-only reads, 1 MB per-file markdown size cap, 2,000-file/50 MB/depth-8 scan budgets, structured diagnostics, and no frontend access to arbitrary filesystem APIs. `choose_workspace` stores the canonical root; `scan_workspace` scans only that stored root; `load_app_state`, `save_selection`, and `clear_workspace` are narrow settings commands.
- Capability surface: add a minimal main-window capability file under `src-tauri/capabilities/default.json`. Do not grant frontend `fs`, `shell`, `opener`, `http`, or broad Store permissions in M1.
- Symlink policy: M1 never follows symlinks. Symlink entries are skipped and counted as `SymlinkSkipped` diagnostics to avoid scanning outside the selected workspace through path indirection.
- Failure modes: folder selection cancellation returns to sample/onboarding state; unreadable files are skipped with visible warnings; empty folders show an onboarding state; backend errors are surfaced as named UI errors.
- Error model: scanner emits typed errors/diagnostics for selection cancellation, workspace access denial, file read denial, invalid markdown encoding, oversized markdown, skipped symlinks, scan budget exhaustion, and empty workspace. Each error maps to explicit UI copy and a focused test.
- Rollback: app files are isolated to the new desktop surface and can be reverted without data migration.
- Scope control: no writes in M1, no agent calls, no editor library, no rich markdown rendering beyond readable text, no signing/notarization/updater/distribution polish.

## CEO Review Outcome

Mode: Selective Expansion.

The PRD scope remains the baseline. The review changed the implementation approach from browser/static app to a Tauri read-only desktop foundation, accepted two small M1 additions that strengthen resume/trust, and rejected or deferred anything that pulls M1 toward M2.

### What Already Exists

- `docs/strategy/2026-06-17-topos-mvp-prd.md`: defines the product, milestones, killed/deferred features, and M1 acceptance shape.
- `docs/checkpoints/2026-06-17-caspian-phase-8-topos-mvp.md`: maps M1 to `MCR-264` through `MCR-267`.
- Existing `_Factory` folders referenced by the PRD are the external source model to read, not code in this repo.
- No application code exists yet, so M1 is a greenfield implementation over the PRD.

### Not In Scope

- Markdown writes or file mutation: M1 is read-only to keep trust and rollback simple.
- Agent orchestration, Cicero UI, prompt calls, and evals: M2/M3 scope.
- Drafting/markup editor: M2 scope, likely on an editor library.
- Voice/rules harness: M2 scope.
- Dirty flags, semantic propagation, overlap intelligence: M3/post-MVP scope.
- Source-file open/reveal actions: deferred because they add opener/shell permissions beyond the read-only scanner.
- Automatic file watching: deferred to avoid debounce, partial-write, and platform watcher complexity.
- Quick-open command palette: deferred until real thesis volume proves keyboard-jump need.
- Signing, notarization, updater, app-store flow, and polished distribution: deferred. M1 only needs local development build/run.

### Dream State Delta

```
CURRENT STATE                 M1 PLAN                          12-MONTH IDEAL
scattered markdown       ->   desktop portfolio shell      ->   local-first thesis OS
folder hunting                read-only scan + resume           read/write pipeline
manual context reload          board + stage context             Cicero + editor + evals
```

M1 moves toward the 12-month ideal by locking the local-first desktop shell and read model without prematurely taking on the agent/editor/eval stack.

### System Architecture

```
┌──────────────────────────────┐
│ Tauri App                    │
│                              │
│  React + Vite WebView        │
│  ┌────────────────────────┐  │
│  │ Board / Sidebar UI     │  │
│  │ Stage Detail UI        │  │
│  │ Diagnostics UI         │  │
│  └───────────┬────────────┘  │
│              │ invoke        │
│              ▼               │
│  Rust Commands               │
│  ┌────────────────────────┐  │
│  │ choose_workspace       │  │
│  │ scan_workspace         │  │
│  │ load/save app settings │  │
│  └───────────┬────────────┘  │
└──────────────┼───────────────┘
               │ read-only markdown scan
               ▼
        selected workspace folder
        ├── thesis-a/*.md
        └── thesis-b/*.md
```

React never receives broad filesystem authority. It receives structured inventory and diagnostics from the custom Rust scanner.

### Data Flow

```
User selects folder
  │
  ▼
Tauri dialog returns path
  │ cancel -> WorkspaceSelectionCanceled -> sample/onboarding state
  ▼
Rust scan command
  │ denied       -> WorkspaceAccessDenied
  │ symlink      -> SymlinkSkipped
  │ > 1 MB       -> MarkdownFileTooLarge
  │ bad UTF-8    -> InvalidMarkdownEncoding
  │ read denied  -> FileReadDenied
  ▼
Markdown inventory + diagnostics
  │ empty -> EmptyWorkspace
  ▼
TypeScript parser
  ▼
Thesis records + stage states + resume context
  ▼
React board/detail/diagnostics render
```

### State Machine

```
SampleMode
  │ choose workspace
  ▼
SelectingWorkspace
  │ cancel
  ├──────────────▶ SampleMode
  │ success
  ▼
Scanning
  │ fatal access error
  ├──────────────▶ ErrorState
  │ no markdown
  ├──────────────▶ EmptyWorkspaceState
  │ inventory
  ▼
WorkspaceLoaded
  │ select thesis/stage
  ▼
ContextLoaded
  │ manual refresh
  └──────────────▶ Scanning
```

Invalid transitions: React cannot jump directly to filesystem reads; every scan goes through the Rust command boundary.

### Error Flow

```
Rust scanner error/diagnostic
  │
  ├─ fatal workspace-level error -> blocking UI message + keep prior/sample state
  │
  └─ file-level diagnostic -> skip file + show warning count/details
```

Fatal workspace-level errors: `WorkspaceAccessDenied`, unrecoverable scan command failure.

Recoverable diagnostics: `FileReadDenied`, `InvalidMarkdownEncoding`, `MarkdownFileTooLarge`, `SymlinkSkipped`, `EmptyWorkspace`.

### Deployment Sequence

```
npm install
  ▼
npm test
  ▼
npm run typecheck
  ▼
npm run tauri dev
  ▼
manual desktop smoke test
```

M1 distribution is a local development build/run only. Packaged release, updater, signing, and notarization are explicit follow-ups.

### Rollback Flow

```
Bad M1 build
  │
  ├─ no data migration
  ├─ no workspace writes
  └─ git revert branch/commit restores repo state
```

Rollback does not touch user markdown because M1 never writes to the selected workspace.

### Error & Rescue Registry

| Codepath | What can go wrong | Error/diagnostic | Rescue action | User sees |
|---|---|---|---|---|
| Workspace selection | User cancels picker | `WorkspaceSelectionCanceled` | Keep sample/prior state | Non-blocking canceled state |
| Workspace selection | OS denies folder access | `WorkspaceAccessDenied` | Keep sample/prior state | Clear access-denied message |
| Rust scan | File cannot be read | `FileReadDenied` | Skip file, count warning | Scan warning with file path |
| Rust scan | Markdown is invalid UTF-8 | `InvalidMarkdownEncoding` | Skip file, count warning | Encoding warning |
| Rust scan | Markdown exceeds 1 MB | `MarkdownFileTooLarge` | Skip file, count warning | Oversized-file warning |
| Rust scan | Symlink encountered | `SymlinkSkipped` | Do not follow, count warning | Skipped symlink warning |
| Rust scan | File/depth/byte scan budget is exceeded | `ScanBudgetExceeded` | Stop or skip safely, count warning | Budget warning with partial results |
| Rust scan | No markdown files found | `EmptyWorkspace` | Show empty state | Empty workspace guidance |
| App settings | Stored workspace no longer exists | `WorkspaceAccessDenied` or empty restore | Fall back to sample/onboarding | Restore failed message |
| App settings | Frontend attempts to scan an arbitrary path | rejected command input | Ignore path, scan only Rust-owned root | Access error/no-op |

### Failure Modes Registry

| Codepath | Failure mode | Rescued? | Test? | User sees? | Logged/diagnostic? |
|---|---|---|---|---|---|
| `choose_workspace` | User cancels | Yes | Yes | Canceled/no-op state | Yes |
| `scan_workspace` | Permission denied | Yes | Yes | Access error | Yes |
| `scan_workspace` | Symlink points outside root | Yes | Yes | Skipped count | Yes |
| `scan_workspace` | Huge markdown file | Yes | Yes | Oversized warning | Yes |
| `scan_workspace` | Too many files, too many bytes, or too much depth | Yes | Yes | Budget warning and partial/empty state | Yes |
| `scan_workspace` | Invalid UTF-8 | Yes | Yes | Encoding warning | Yes |
| `scan_workspace` | Empty workspace | Yes | Yes | Empty state | Yes |
| `scan_workspace` | Arbitrary path passed from frontend | Yes | Yes | Access error/no-op | Yes |
| Parser | Unknown folder shape | Yes | Yes | Partial/empty derived state | Diagnostics |
| Settings restore | Last thesis missing | Yes | Yes | Workspace opens with safe default selection | Yes |

No critical gap remains after the accepted review findings.

### Implementation Tasks

- [x] **T1 (P1, human: ~4h / CC: ~45min)** — Tauri shell — Scaffold React + Vite + Tauri with local development scripts and minimal capabilities.
  - Surfaced by: CEO architecture review and eng review D4.
  - Files: `package.json`, `tsconfig.json`, `src/`, `src-tauri/`, `src-tauri/capabilities/default.json`.
  - Verify: `npm test`, `npm run typecheck`, `cargo test --manifest-path src-tauri/Cargo.toml`, `npm run tauri dev`.
- [x] **T2 (P1, human: ~4h / CC: ~45min)** — Scanner boundary — Implement custom Rust read-only workspace scan command with Rust-owned root and traversal budgets.
  - Surfaced by: Filesystem boundary decision, eng review D2, and eng review D7.
  - Files: `src-tauri/src/`.
  - Verify: `cargo test --manifest-path src-tauri/Cargo.toml` covers cancellation, canonical root ownership, path containment, denied reads, symlinks, 1 MB file size, invalid UTF-8, and `ScanBudgetExceeded`.
- [x] **T3 (P1, human: ~3h / CC: ~30min)** — Domain parser — Build pure TypeScript `parseWorkspaceInventory(inventory): ParsedWorkspace` contract.
  - Surfaced by: Data model, code quality review D5, and test review.
  - Files: `src/domain/topos.ts`, `src/domain/scan.ts`, `tests/topos.test.ts`.
  - Verify: Vitest parser tests cover stages, partial folders, empty workspace, current-stage derivation, context extraction, and diagnostic pass-through.
- [x] **T4 (P1, human: ~4h / CC: ~45min)** — UI — Build board, sidebar, stage navigation, context detail, diagnostics, and manual refresh.
  - Surfaced by: M1 product scope and UX review.
  - Files: `src/main.tsx`, `src/styles.css`, UI components under `src/`.
  - Verify: mocked-command frontend tests for sample mode, board rendering, diagnostics, selection, manual refresh, plus manual desktop smoke test.
- [x] **T5 (P1, human: ~2h / CC: ~20min)** — App settings — Persist recent workspace and last selected thesis/stage behind narrow Rust commands.
  - Surfaced by: Selective expansion decision and eng review D3.
  - Files: `src-tauri/src/`, `src/`.
  - Verify: Rust and frontend tests cover restore, stale workspace fallback, last thesis/stage fallback, and no workspace markdown mutation.

## Eng Review Outcome

Mode: Full Review.

- Step 0 scope challenge: full Tauri M1 accepted as-is despite the greenfield file-count smell. Do not reduce scope during implementation.
- Architecture review: 3 issues found and accepted.
  - Rust owns the selected workspace grant; React cannot scan arbitrary paths.
  - App settings live behind narrow Rust commands.
  - Tauri capabilities must be explicit and minimal for the main window.
- Code quality review: 1 issue found and accepted.
  - Implement `parseWorkspaceInventory(inventory): ParsedWorkspace` before UI work so UI code consumes typed domain objects, not raw file heuristics.
- Test review: 1 gap found and accepted.
  - Use both Rust unit tests for scanner/settings and Vitest for parser/frontend command-boundary behavior.
- Performance review: 1 issue found and accepted.
  - Add scanner budgets: 2,000 markdown files, 50 MB total markdown bytes, depth 8, and `ScanBudgetExceeded`.
- TODOs: no new `TODOS.md` items proposed. Deferred work is already captured in PRD/plan scope boundaries.
- Outside voice: skipped; no explicit user authorization to delegate to a subagent, and no separate outside-review tool was required for the repo workflow.
- Parallelization: implementation can run in five sequential lanes because the parser and Rust boundary define the contracts the UI needs.
- Lake Score: 6/6 recommendations chose the complete option.

## Outcome

M1 Legibility shipped on `feat/m1-legibility`.

PR: https://github.com/zmcray/topos/pull/1
GitHub checks: none configured.

Implemented:

- React + Vite + Tauri desktop shell with local dev/build scripts.
- Portfolio board, sidebar thesis list, seven-stage pipeline, markdown reader, section headings, resume context, diagnostics, and manual refresh.
- Rust-owned workspace selection and settings commands: `choose_workspace`, `scan_workspace`, `load_app_state`, `save_selection`, and `clear_workspace`.
- Read-only scanner boundary with canonical root ownership, path containment, markdown-only reads, symlink skipping, 1 MB file cap, 2,000-file/50 MB/depth-8 budgets, and named diagnostics.
- Pure TypeScript parser contract: `parseWorkspaceInventory(inventory): ParsedWorkspace`.
- In-memory sample thesis workspace for first-run and browser/dev testing.
- Minimal Tauri capability file with no frontend `fs`, `shell`, `opener`, `http`, or broad store permissions.
- Placeholder app icon required by Tauri config validation; polished distribution/icon work remains out of M1 scope.

Verification:

- `npm test -- --reporter=dot` — 8 passed.
- `npm run typecheck` — passed.
- `npm run build` — passed.
- `cargo test --manifest-path src-tauri/Cargo.toml` — 6 passed.
- `npm audit --audit-level=low` — 0 vulnerabilities.
- `npm run tauri -- build` — passed; release binary built at `src-tauri/target/release/topos`.
- Local Vite smoke: `http://127.0.0.1:1420/` returned HTTP 200 and served the app shell.

Residuals:

- None filed. M1 distribution polish, signing/notarization/updater, source-file reveal, file watching, and quick-open remain deferred by plan.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | 7 proposals, 4 accepted, 3 deferred |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | - | Not run |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | 6 issues, 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | - | Not run |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | - | Not run |

**VERDICT:** CEO + ENG CLEARED — ready to implement.
NO UNRESOLVED DECISIONS
