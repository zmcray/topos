---
Created: 2026-06-17T15:25:09-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-268
Linear Branch: zack/mcr-268-context-aware-stage-agent
Task: Ship Cicero's context-aware stage-agent foundation for each Topos stage.
---

# MCR-268 Context-Aware Stage Agent Plan

## Source

- PRD: `docs/strategy/2026-06-17-topos-mvp-prd.md`
- Milestone: M2 Yours
- Issue: `MCR-268` Context-aware stage agent (`flow:design`, `prd-source`)

`prd-source` means the Think phase is skipped. Because this adds the agent layer and future integration surface, route as `flow:design`: plan, CEO review, engineering review, then execute.

## Outcome

Cicero should be visibly present at each stage and should not feel generic. For the selected thesis and stage, Topos should show what Cicero is responsible for, which upstream artifacts it is using, what is missing, and stage-appropriate help that can later be handed to a real model or wrapped skill.

This issue should ship the foundation, not a live LLM call. The PRD still leaves agent integration open, and the acceptance criteria emphasize responsibilities, prompt/context inputs, upstream artifact loading, and room to wrap existing skills. A deterministic, typed context composer is the right first layer before API/model/tool invocation.

## Product Scope

1. Stage responsibilities
   - Define Cicero's job for all seven stages: capture, premise/spine, beats, proof, draft, eval, and signed-off.
   - Each stage definition includes the stage mission, required context inputs, expected help output, and future wrapper hook.
   - Keep language work-focused and tied to thesis-building, not generic chat.

2. Context loading
   - Build a pure domain function that receives a thesis and active stage and returns a `CiceroStageContext`.
   - Include the active artifact, relevant upstream artifacts, resume-context summary, missing required inputs, and compact context signal.
   - Load upstream context by stage:
     - capture: current capture notes when present.
     - premise: capture.
     - beats: premise/spine.
     - proof: premise/spine and beats.
     - draft: premise/spine, beats, and proof.
     - eval: premise/spine, beats, proof, and draft.
     - signed-off: draft, eval, and decision context.

3. Stage-appropriate help
   - Generate deterministic suggested moves and prompt bullets from the stage context.
   - Suggestions must change by stage and by missing/present artifacts.
   - Missing upstream context should produce explicit "load or create this first" guidance rather than fake confidence.

4. UI surface
   - Add a Cicero panel to the selected thesis detail view.
   - The panel shows the active stage role, upstream inputs in use, missing inputs, next moves, and future wrapper hook.
   - Preserve the existing M1 board, stage list, reader, resume context, and read-only local-folder model.

5. Future integration room
   - Do not add API keys, network calls, hidden prompts, background jobs, or model selection in this issue.
   - Shape the domain output so a later command can pass the same context packet to Claude/OpenAI/local skills without rewriting UI state.
   - Name wrapper hooks for existing skills where clear, but do not invoke them.

## Architecture

- Add `src/domain/cicero.ts` for pure stage-agent definitions and context composition.
- Reuse existing `Thesis`, `StageArtifact`, `StageKey`, `STAGES`, and resume-context types from `src/domain/topos.ts`.
- Add parser/domain tests in `tests/cicero.test.ts` before implementation.
- Update `src/App.tsx` to derive `buildCiceroStageContext(selectedThesis, selectedStage)` and render a new `CiceroPanel`.
- Update `src/styles.css` for the new side panel using the existing restrained dashboard style.
- Leave `src-tauri/` unchanged unless the engineering review identifies a required command boundary change. No filesystem writes or external network access are needed for this issue.

## Data Contract

`CiceroStageContext` should be serializable and stable enough for future Tauri/agent calls:

- `stage`: active `StageKey`.
- `stageLabel`: user-facing stage name.
- `mission`: Cicero's responsibility for the active stage.
- `contextInputs`: ordered inputs with stage, label, presence, relative path, excerpt, and reason used.
- `missingInputs`: required upstream artifacts not present.
- `nextMoves`: stage-specific suggested help actions.
- `promptBullets`: compact bullets suitable for a future model/system prompt.
- `wrapperHook`: named future wrapper direction such as Luce, thesis-eval, or local Topos helper.

Keep excerpts short and derived from already-loaded markdown content. Do not introduce another source of truth.

## Acceptance Mapping

- Defines per-stage agent responsibilities and prompt/context inputs:
  - Covered by the stage definitions and `CiceroStageContext` contract.
- Loads relevant upstream artifacts for the active stage:
  - Covered by ordered `contextInputs` and `missingInputs` generated from the selected thesis artifacts.
- Produces stage-appropriate help without ignoring the current thesis state:
  - Covered by stage-specific `nextMoves` that react to present and missing artifacts.
- Leaves room for existing skills such as Luce and thesis-eval to be wrapped rather than rewritten:
  - Covered by explicit `wrapperHook` values and no live model implementation.

## Test Plan

Test-first unit coverage:

- Building context for draft loads premise/spine, beats, proof, and active draft artifacts.
- Missing required upstream artifacts appear in `missingInputs` and alter `nextMoves`.
- Each canonical stage has a mission, required inputs, prompt bullets, and wrapper hook.
- Stage suggestions differ between beats, draft, and eval.
- Context excerpts are compact and do not dump entire markdown files.

Frontend coverage:

- App renders the Cicero panel for sample data.
- Changing stages changes the Cicero panel heading and inputs.
- Missing artifacts show as missing inputs rather than crashing.

Verification:

- `npm test`
- `npm run typecheck`
- `npm run build`

Manual smoke:

- Start the app, inspect the sample workspace, switch between premise/beats/proof/draft/eval stages, and verify Cicero's context inputs and suggested moves change with the stage.

## Security / Failure Modes

- No new network, auth, filesystem, shell, opener, or Tauri capability surface.
- No model invocation or API secret handling.
- No mutation of markdown folders.
- If a workspace has sparse artifacts, Cicero reports missing inputs and still gives the narrow next best action.
- If future LLM integration is added, the typed context packet becomes the boundary where token budgeting, provenance, and model policy can be enforced.

## Rollback

The change is isolated to domain composition, frontend rendering, and tests. Reverting this issue removes the Cicero panel and context composer without affecting workspace scanning, local settings, or markdown data.

## CEO Review Outcome

Mode: HOLD_SCOPE fallback. The issue is PRD-sourced and the plan already chose the typed context composer approach. No scope expansion was accepted.

Reviewed approach: typed Cicero context composer plus UI. This stays inside `MCR-268` while leaving a clean handoff point for later live model or skill invocation.

### System Audit

- Base branch: `main`; GitHub remote: `git@github.com:zmcray/topos.git`.
- Recent history: repo setup, PRD shipment, and M1 desktop shell.
- Worktree before review: clean except this active MCR-268 plan file.
- Stashes: none.
- `TODOS.md`: none.
- TODO/FIXME scan: no actionable source TODOs; package-lock `XXX` hits are integrity hashes.
- Design scope detected: yes. `DESIGN.md` is authoritative and currently points to a dark scholarly command surface. The committed M1 UI is still a light board/card surface, so the Cicero work must not deepen that mismatch.

### What Already Exists

- `src/domain/topos.ts` already parses workspaces into typed `Thesis`, `StageArtifact`, `ResumeContext`, `StageKey`, and canonical stage labels.
- `src/domain/scan.ts` already defines the frontend inventory and diagnostic boundary.
- `src/App.tsx` already owns thesis/stage selection and can derive an active stage artifact.
- `src/sample-data.ts` gives enough partial/present artifacts to test missing and loaded Cicero context.
- `src-tauri/src/commands.rs` and scanner/settings code already preserve the read-only local-folder boundary. This issue should not add a new Tauri command.

### NOT In Scope

- Live LLM/API calls: deferred until the agent integration decision is made.
- API keys, model selection, token budgets, retries, or network error handling: no new network path in this issue.
- Markdown writes or decision-log mutation: `MCR-271` owns auto-captured decisions.
- Draft editing, inline suggestions, accept/reject controls: `MCR-269` owns the canvas.
- Voice/rules scoring: `MCR-270` owns the harness.
- Reworking all M1 IA into the final dark selected-thesis surface: noted as design debt, but only Cicero's new surface is in this issue.

### Dream State Delta

```text
CURRENT STATE                  THIS PLAN                         12-MONTH IDEAL
read-only thesis context   ->   typed Cicero context packet   ->  live staged rhetor
stage reader + resume UI        visible stage-specific help       wraps skills/models
no agent boundary               no live model dependency          cites artifacts, logs decisions
```

This plan moves toward the 12-month version by creating the context boundary first. It avoids the wrong irreversible move: bolting live model calls onto an unreviewed prompt/data contract.

### System Architecture

```text
Workspace markdown
      │
      ▼
Tauri read-only scanner
      │  WorkspaceInventory
      ▼
parseWorkspaceInventory
      │  ParsedWorkspace / Thesis / StageArtifact / ResumeContext
      ├──────────────▶ existing board, reader, resume panel
      │
      ▼
buildCiceroStageContext(thesis, stage)
      │  CiceroStageContext
      ▼
CiceroPanel
      ├─ mission
      ├─ upstream inputs in use
      ├─ missing required inputs
      ├─ next moves
      └─ future wrapper hook
```

### Data Flow And Shadow Paths

```text
selectedThesis + selectedStage
  │
  ├─ nil thesis        -> no Cicero panel; existing empty workspace state remains
  ├─ invalid stage     -> `STAGES` typing prevents normal invalid input; tests cover active stage changes
  ├─ missing artifact  -> context input marked missing; next moves tell the user what to create/load
  ├─ empty content     -> input is present with empty excerpt; no fake confidence
  └─ present content   -> compact excerpt + provenance path flow into prompt bullets
```

### Error & Rescue Registry

| Method / Codepath | What can go wrong | Error class | Rescued? | Rescue action | User sees |
|---|---|---|---|---|---|
| `buildCiceroStageContext(thesis, stage)` | Required upstream artifact absent | none, expected sparse state | yes | Mark input missing and generate create/load guidance | Missing input row and narrower next move |
| `buildCiceroStageContext(thesis, stage)` | Artifact content empty | none, expected sparse state | yes | Keep provenance, omit excerpt, avoid invented summary | Present input with no excerpt |
| `buildCiceroStageContext(thesis, stage)` | Excerpt source is very long | none | yes | Clamp excerpt length in domain helper | Short excerpt only |
| `CiceroPanel` render | No selected thesis | none, existing empty state | yes | Do not render panel until thesis exists | Existing no-thesis empty state |
| Future live agent wrapper | Model timeout, malformed output, refusal, prompt injection | out of scope | n/a | Not implemented in this issue | No live agent surface yet |

### Failure Modes Registry

| Codepath | Failure mode | Rescued? | Test? | User sees? | Logged? |
|---|---|---:|---:|---|---:|
| Cicero context composer | Draft stage ignores proof dossier | yes | yes | Proof input appears in context | n/a |
| Cicero context composer | Missing beats still yields draft-confidence language | yes | yes | Missing beats guidance | n/a |
| Cicero context composer | Full markdown file dumped into prompt bullets | yes | yes | Compact excerpt only | n/a |
| Cicero panel | Stage switch leaves stale Cicero context | yes | yes | Panel heading and inputs change | n/a |
| Cicero panel | Empty workspace crashes panel | yes | yes | Existing empty workspace state | n/a |

No critical silent failure gaps found for this deterministic, no-network scope.

### Security And Threat Model

- Attack surface: no new Tauri command, filesystem permission, shell/opener permission, network call, or persisted data.
- Prompt injection: not an active execution risk because no model call occurs. Still, prompt bullets should preserve provenance and excerpts rather than silently treating markdown as trusted instructions.
- Data exposure: the panel shows excerpts from already-loaded local markdown only.
- Dependency risk: no new package required.
- Audit logging: not needed for deterministic local render; future live model calls will need request provenance, model metadata, and refusal/error logging.

### Design And UX Review

Design finding: `DESIGN.md` says Topos should be a dark scholarly command surface with a selected-thesis focus and no full pipeline board above the selected paper. The existing M1 app is still light and board-forward. `MCR-268` should not add another light card stack. The Cicero panel should be styled as a compact command surface attached to the selected stage, with stage inputs and next moves ordered by user value.

User flow:

```text
Select thesis
  │
  ▼
Select stage
  │
  ├─ artifact/context present -> Cicero shows mission, inputs, next moves
  ├─ upstream missing         -> Cicero shows missing input and first recovery action
  └─ no thesis                -> existing empty workspace state
```

### Implementation Tasks

Synthesized from this review's findings. Each task derives from a specific finding above.

- [ ] **T1 (P1, human: ~45min / CC: ~10min)** — Cicero UI — Align the new panel with `DESIGN.md`
  - Surfaced by: Design & UX Review — current M1 surface conflicts with approved dark selected-thesis direction.
  - Files: `src/App.tsx`, `src/styles.css`
  - Verify: `npm test`, `npm run build`, visual smoke across stage changes.
- [ ] **T2 (P1, human: ~30min / CC: ~10min)** — Cicero domain — Clamp excerpts and preserve provenance for every context input
  - Surfaced by: Error & Rescue Map — long markdown must not dump full files into prompt bullets.
  - Files: `src/domain/cicero.ts`, `tests/cicero.test.ts`
  - Verify: unit test proving long content is compacted.
- [ ] **T3 (P2, human: ~30min / CC: ~10min)** — Cicero domain/UI — Treat missing upstream artifacts as first-class state
  - Surfaced by: Data Flow & Interaction Edge Cases — missing artifacts should produce create/load guidance rather than generic help.
  - Files: `src/domain/cicero.ts`, `src/App.tsx`, `tests/cicero.test.ts`, `tests/app.test.tsx`
  - Verify: unit and UI tests for missing beats/proof.

### CEO Completion Summary

```text
+====================================================================+
|            MEGA PLAN REVIEW — COMPLETION SUMMARY                   |
+====================================================================+
| Mode selected        | HOLD_SCOPE fallback                         |
| System Audit         | M1 exists; no stashes; no TODO blockers      |
| Step 0               | Typed composer approach held                 |
| Section 1  (Arch)    | 0 blocking issues, architecture diagram made |
| Section 2  (Errors)  | 5 paths mapped, 0 critical gaps              |
| Section 3  (Security)| 0 high severity issues                       |
| Section 4  (Data/UX) | 5 edge cases mapped, 0 unhandled blockers    |
| Section 5  (Quality) | 0 blocking issues                            |
| Section 6  (Tests)   | 3 implementation tasks                       |
| Section 7  (Perf)    | 0 issues                                     |
| Section 8  (Observ)  | 0 gaps for no-network deterministic scope     |
| Section 9  (Deploy)  | rollback is git revert                       |
| Section 10 (Future)  | Reversibility: 5/5                           |
| Section 11 (Design)  | 1 scope constraint added                     |
+--------------------------------------------------------------------+
| NOT in scope         | written (6 items)                            |
| What already exists  | written                                      |
| Dream state delta    | written                                      |
| Error/rescue registry| 5 rows, 0 critical gaps                       |
| Failure modes        | 5 rows, 0 critical gaps                       |
| TODOS.md updates     | 0 proposed                                   |
| Scope proposals      | 0 proposed, 0 accepted                        |
| CEO plan             | skipped (HOLD_SCOPE)                         |
| Outside voice        | skipped                                      |
| Diagrams produced    | system architecture, data flow, UX flow       |
| Stale diagrams found | 0                                            |
| Unresolved decisions | 0                                            |
+====================================================================+
```

## Eng Review Outcome

Mode: FULL_REVIEW. Scope accepted as-is. The plan touches fewer than 8 files and introduces one new domain module, so the complexity gate does not trigger.

### Step 0 Scope Challenge

- Existing leverage: reuse `parseWorkspaceInventory`, `Thesis`, `StageArtifact`, `ResumeContext`, stage labels, React selection state, and existing Vitest/Testing Library stack.
- Minimum complete change: one pure `cicero` domain module, one panel component/render path, CSS, and tests.
- Deferred work: no live agent call, no new Tauri command, no markdown writes, no new dependencies.
- Search check: no new unfamiliar framework/infrastructure pattern. This is Layer 1 React/domain composition over existing typed data.
- Completeness check: the plan chooses the complete deterministic context boundary, not a hardcoded UI-only shortcut.
- Distribution check: no new artifact type; existing `npm run build` remains the distribution verification.

### Architecture Review

No blocking architecture issues. The plan correctly keeps context composition in a pure domain module and leaves Tauri unchanged. This protects the M1 trust boundary: Rust owns local file access, React owns display state, and Cicero reads only already-loaded markdown-derived data.

Dependency graph:

```text
src/domain/topos.ts
      │ exports Thesis / StageArtifact / StageKey / labels
      ▼
src/domain/cicero.ts
      │ exports buildCiceroStageContext / stage definitions
      ▼
src/App.tsx
      │ renders CiceroPanel beside selected stage context
      ▼
src/styles.css
```

Architecture issue folded into implementation tasks:

- [P1] (confidence: 9/10) `DESIGN.md:10` says "Dark scholarly command surface" and `DESIGN.md:51` says "Do not show the full pipeline board above a selected paper", while `src/styles.css:30` and `src/styles.css:40` currently use light backgrounds and `src/App.tsx:197-198` renders the board before the selected detail. The MCR-268 implementation must add Cicero in the approved direction and avoid adding another light card-heavy surface.

### Code Quality Review

No blocking code quality issues. The plan's module split is right-sized: pure context composition stays testable, while React only renders derived state. Avoid adding a class or service object unless implementation pressure proves a need; plain typed functions match the current codebase.

Quality guardrails for implementation:

- Keep stage definitions as data plus small helpers, not duplicated switch blocks in the UI.
- Keep excerpting in the domain module so future live-agent calls and UI render the same provenance.
- Do not add a dependency for markdown parsing; existing heuristic parsing is enough for this scope.

### Test Review

Detected framework: Node + Vitest + Testing Library from `package.json:9-11` and `vitest.config.ts:6-10`.

Coverage diagram:

```text
CODE PATHS                                             USER FLOWS
[+] src/domain/cicero.ts                               [+] Stage selection updates Cicero
  ├── [GAP] build draft context                          ├── [GAP] premise -> beats changes mission/inputs
  │   ├── required: premise + beats + proof + draft       ├── [GAP] proof -> draft includes proof dossier
  │   └── missing: explicit missingInputs                 └── [GAP] missing upstream shows recovery action
  ├── [GAP] compact excerpt helper
  │   ├── long markdown clamps
  │   └── empty content stays present but empty
  └── [GAP] all stages have definitions

COVERAGE TARGET: all new paths covered before implementation passes.
QUALITY TARGET: ★★★ for domain branch tests; ★★ for UI render/state tests.
```

Required tests:

- `tests/cicero.test.ts`: every stage has mission, prompt bullets, wrapper hook, and required inputs.
- `tests/cicero.test.ts`: draft loads premise, beats, proof, and active draft artifacts.
- `tests/cicero.test.ts`: missing beats/proof appear in `missingInputs` and change `nextMoves`.
- `tests/cicero.test.ts`: long artifacts produce compact excerpts, not full markdown dumps.
- `tests/app.test.tsx`: Cicero panel renders on sample data and changes when the selected stage changes.
- `tests/app.test.tsx`: sparse thesis artifacts show missing inputs without crashing.

### Performance Review

No performance blockers. The context composer operates over the selected thesis's seven stage artifacts, so runtime is effectively constant per stage change. The only performance-sensitive requirement is excerpt clamping before rendering prompt bullets or future model payloads.

### Failure Modes

| Codepath | Failure mode | Test required | Handling |
|---|---|---|---|
| `buildCiceroStageContext` | Missing upstream artifacts | yes | Missing input rows and recovery next move |
| `buildCiceroStageContext` | Empty artifact content | yes | Present provenance with empty excerpt |
| `buildCiceroStageContext` | Very long markdown | yes | Compact excerpt helper clamps |
| `CiceroPanel` | Stage changes rapidly | yes | Derived context follows selected stage render |
| `CiceroPanel` | No selected thesis | yes | Existing empty workspace state, no crash |

Critical gaps: 0.

### Worktree Parallelization Strategy

Sequential implementation, no parallelization opportunity. The domain module, UI render path, CSS, and tests are small and coupled through one new context contract; splitting across worktrees would add merge overhead without reducing risk.

### Eng Implementation Tasks

- [x] **E1 (P1, human: ~1h / CC: ~15min)** — Domain — Implement `src/domain/cicero.ts` with stage definitions, context inputs, missing input handling, excerpt clamping, next moves, prompt bullets, and wrapper hooks.
  - Surfaced by: Architecture and Test Review.
  - Files: `src/domain/cicero.ts`, `tests/cicero.test.ts`
  - Verify: `npm test`
- [x] **E2 (P1, human: ~45min / CC: ~15min)** — UI — Render a Cicero panel that responds to selected thesis/stage and follows `DESIGN.md`.
  - Surfaced by: Architecture and Design alignment.
  - Files: `src/App.tsx`, `src/styles.css`, `tests/app.test.tsx`
  - Verify: `npm test`, `npm run build`, visual smoke.
- [x] **E3 (P2, human: ~30min / CC: ~10min)** — UI Tests — Cover missing upstream artifacts and stage-switch behavior.
  - Surfaced by: Test Review coverage diagram.
  - Files: `tests/app.test.tsx`
  - Verify: `npm test`

### Eng Completion Summary

- Step 0: Scope accepted as-is.
- Architecture Review: 1 design-alignment issue found, folded into tasks.
- Code Quality Review: 0 blocking issues found.
- Test Review: diagram produced, 6 required test areas identified.
- Performance Review: 0 issues found.
- NOT in scope: unchanged.
- What already exists: reused.
- TODOS.md updates: 0 proposed.
- Failure modes: 0 critical gaps.
- Outside voice: skipped.
- Parallelization: sequential implementation.

## Outcome

MCR-268 shipped on `zack/mcr-268-context-aware-stage-agent`.

PR: https://github.com/zmcray/topos/pull/2
GitHub checks: none configured/reported.

Implemented:

- Typed Cicero stage context composer for every Topos stage.
- Selected-stage Cicero UI with stage counsel, context inputs, missing inputs, next moves, and future wrapper signal.
- Stage-aware missing-input handling and compact context excerpts before content reaches the UI or future model payload.
- Focused domain and UI tests covering every stage, missing upstream artifacts, excerpt compaction, and stage switching.
- Dark scholarly command-surface styling aligned to `DESIGN.md`.

Verification:

- `npm test` — 15 passed.
- `npm run typecheck` — passed.
- `npm run build` — passed.
- `cargo test --manifest-path src-tauri/Cargo.toml` — 6 passed.
- `git diff --check` — passed.
- Local Vite smoke: `http://127.0.0.1:1420/` returned HTTP 200 and served the app shell.

Residuals:

- None filed. Live LLM/API calls, new Tauri commands, and markdown writes remain outside MCR-268 scope.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | HOLD_SCOPE fallback, 0 critical gaps, 3 implementation tasks |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | missing | Not run |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | 3 issues/tasks, 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | missing | UI scope detected; not required by MCR-268 gate |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | missing | Not run |

- **VERDICT:** CEO + ENG CLEARED — ready to branch and implement.

NO UNRESOLVED DECISIONS
