---
Created: 2026-06-18T13:17:01Z
Flow: design
Linear Project: Topos
Linear Issue: MCR-272
Linear Branch: zack/mcr-272-eval-runner
Task: Eval runner
---

# MCR-272 Eval Runner Plan

## Source Scope

MCR-272 is the first M3 Rigor issue from the Topos MVP PRD. The PRD calls for an eval runner that grades drafts against the binary ship-gate rubric every iteration and the 100-point depth lens at milestones, then surfaces what to fix instead of only returning a score.

This issue is `prd-source` and `flow:design`. Strategy is already set by the PRD, but implementation must pass CEO and engineering plan reviews before branching or coding.

## Product Outcome

When Zack opens the Eval stage for a thesis, Topos should show:

- Whether the draft is currently blocked, failing, or passing the ship gate.
- Which assertion failed, with concrete evidence and the next repair.
- A 100-point depth lens with category scores, not a single opaque grade.
- The existing voice/rules signal as one input to the eval, not a separate side concern.

## What Already Exists

- `src/domain/topos.ts` already parses the workspace into typed thesis records, stage artifacts, resume context, locked beats, and recent decisions.
- `src/domain/cicero.ts` already defines the Eval stage mission and required upstream context.
- `src/domain/rules.ts` already loads `ai-tells.md`, `voice-and-style.md`, and custom rule files, then returns structured voice violations.
- `src/App.tsx` already has a special side-stack voice signal for the Eval stage.
- Tests already follow a useful pattern: pure domain tests in `tests/*.test.ts`, app-level JSDOM tests in `tests/app.test.tsx`.

## Recommended Shape

Build the eval runner as a pure TypeScript domain module first, then render it in the existing Eval stage UI.

```
WorkspaceInventory
  |
  v
parseWorkspaceInventory()
  |
  v
Thesis + StageArtifact[] + ResumeContext
  |
  +--------------------+
  | VoiceRulesHarness  |
  +--------------------+
          |
          v
buildEvalRun({ thesis, voiceRulesHarness, workspaceFiles })
          |
          v
EvalStagePanel in App.tsx
```

This keeps the first Rigor slice local, testable, and useful without adding a live LLM call, API key handling, background job state, or a new Tauri write command. The domain shape should leave a clean seam for a future LLM adjudicator by returning explicit rubric assertions, evidence, repair advice, and score categories.

## Implementation Scope

1. Add `src/domain/evaluation.ts`.
   - Export `buildEvalRun({ thesis, voiceRulesHarness, workspaceFiles })`.
   - Return a typed `EvalRun` with status, binary assertions, depth categories, total score, blockers, and repair priorities.
   - Treat missing draft, premise/spine, beats, or proof as blockers/failures with direct recovery advice.
   - Use the existing voice harness summary as a scored input.
   - Detect rubric source files such as `RUBRIC.md` and `RUBRIC-ARGUMENT.md` when present, and report which rubric source informed the run.
   - Use simple deterministic evidence extraction from thesis sentence, locked beats, proof dossier, draft text, and recent decisions.

2. Update workspace parsing for rubric files.
   - Keep scanned rubric files available in raw `WorkspaceInventory.files`.
   - Prevent root/factory rubric files such as `RUBRIC.md`, `RUBRIC-ARGUMENT.md`, and `_Factory/RUBRIC.md` from becoming fake thesis cards in `parseWorkspaceInventory`.
   - Add parser regression coverage for root rubric files.

3. Add `tests/evaluation.test.ts`.
   - Write failing tests first for complete, missing-input, voice-violation, and weak-coverage cases.
   - Cover empty draft, missing rules, and sparse workspace behavior.
   - Cover rubric source detection for factory-level rubric files and the no-rubric fallback.

4. Replace the Eval stage primary panel.
   - In `src/App.tsx`, render `EvalStagePanel` when `selectedStage === "eval"`.
   - Keep `VoiceRulesPanel` in the side stack, but make the primary panel show that voice status has been included in the score.
   - Preserve existing Cicero behavior for all other stages.

5. Add app tests.
   - Verify the Eval stage renders the ship-gate status, failed assertion, depth score, and repair list.
   - Verify voice violations change the Eval status without crashing.
   - Verify sparse workspaces show blockers instead of a generic empty panel.

6. Update sample data if needed.
   - Add enough draft/proof/eval context to make the sample Eval view demonstrate the runner without making the board noisy.

## Binary Gate Draft

Initial assertions should be deterministic and evidence-backed:

| Assertion | Pass Condition | Failure Repair |
|---|---|---|
| Required inputs loaded | Premise, beats, proof, and draft artifacts exist | Return to the missing stage and load/create the artifact |
| Thesis preserved | Draft shares meaningful terms with the thesis sentence or spine | Re-anchor the opening to the thesis sentence |
| Locked beats represented | Each locked beat has a meaningful token overlap with the draft | Reintroduce the missing beat or revise the beat |
| Proof available | Proof dossier exists and has meaningful content | Attach receipts before evaluating prose quality |
| Voice gate clean | Existing voice/rules harness has zero violations | Fix the flagged phrases before sign-off |
| Rubric source visible | Factory rubric files are detected when present, or built-in MVP rubric is explicitly named | Show which rubric source is active before Zack trusts the result |
| Repair path named | At least one concrete next repair exists for every failure | Show an explicit repair for each failed assertion |

## Depth Lens Draft

The 100-point score should be category-based:

| Category | Points | Signal |
|---|---:|---|
| Mechanism | 25 | Thesis/spine is present and draft carries a clear because-chain |
| Necessity | 20 | Locked beats are represented and not skipped |
| Proof | 20 | Proof artifact exists and the draft uses concrete evidence language |
| Voice | 15 | Voice/rules harness is clean or has few violations |
| Continuity | 20 | Decisions and upstream context are visible enough to resume/repair |

If required inputs are missing, still render category scores, but mark the overall status as `blocked` and put blockers above the score.

## UX Scope

Use the current dark scholarly command surface from `DESIGN.md`:

- Primary Eval panel: compact status header, score block, assertion list, repair list.
- Status language: `Blocked`, `Needs repair`, `Ready to sign off`.
- Avoid checkmark-as-completion language for stages; preserve the lock/review vocabulary.
- Use lucide icons already in the project, likely `AlertTriangle`, `Check`, and a score/target icon if available.
- No new landing page, modal, or wizard.

## Not In Scope

- Live LLM grading or Anthropic API integration. The runner should be shaped for this later, but this issue should not introduce secrets, network errors, model refusals, retry policy, or cost controls.
- Persisting generated eval reports back to `eval.md`. This would need a new Tauri command and overwrite/conflict policy similar to draft saves.
- Dirty-flag propagation. That is MCR-273 and should stack after this.
- Smart semantic propagation. PRD explicitly deferred it to MCR-274.
- Changing the workspace scan model or Rust file-access boundary.

## Deferred Follow-Ups From CEO Review

- Persist generated eval reports to `eval.md` once the report shape proves useful. Rationale: this needs a new Rust write command, modified-time conflict policy, and report-format ownership, so it should not be smuggled into the first runner slice.
- Eval history/trend display is skipped for now. Rationale: score history depends on durable eval persistence; without it, a trend either resets every scan or implies false continuity.

## CEO Review Summary

Mode: Selective Expansion.

Baseline scope held: a deterministic local eval runner, shaped for a future LLM judge but not dependent on one.

Accepted expansion:

- Rubric-source detection. The runner should detect factory-level rubric files such as `RUBRIC.md` and `RUBRIC-ARGUMENT.md` when present, then show which rubric source informed the run.

Deferred or skipped:

- Persisting generated eval reports to `eval.md` is deferred until the report shape proves useful.
- Eval history/trend display is skipped until persistence exists.

CEO verdict: clear for engineering review. The plan solves the right M3 problem without pulling live LLM grading, write persistence, or history state into the first runner slice.

## Error And Failure Model

```
Eval input path

selected thesis
  |
  +-- missing thesis?          -> no eval panel rendered
  +-- missing draft?           -> blocked assertion
  +-- empty draft?             -> blocked assertion
  +-- missing upstream stage?  -> failed required-input assertion
  +-- no voice rules?          -> neutral voice category, not app error
  +-- voice violations?        -> failed voice assertion + repair
  +-- rubric file scanned?     -> named rubric source in EvalRun
  +-- no rubric file scanned?  -> built-in MVP rubric source named
  +-- no proof?                -> failed proof assertion
  v
deterministic EvalRun
```

The runner should not throw for normal sparse-workspace states. Throwing is only acceptable for programmer errors in tests, not missing user artifacts.

## Test-First Plan

1. Domain tests:
   - `buildEvalRun` returns `blocked` when draft is missing.
   - Complete thesis with premise, beats, proof, draft, and clean voice rules returns passing required-input and voice assertions.
   - Missing locked beat produces a failing beat assertion and a repair mentioning that beat.
   - Voice violations lower the voice category and fail the voice assertion.
   - No rule sources remains non-blocking.
   - Root/factory rubric files are detected by the runner but do not become thesis cards.

2. App tests:
   - Eval stage renders the runner instead of the generic stage text.
   - Eval stage includes score, assertion statuses, and repair list.
   - Existing `Eval voice signal` side panel still renders.

3. Regression tests:
   - Non-eval stages still render `StageChatPanel`.
   - Existing draft voice harness tests keep passing.

Run sequence after implementation:

```bash
npm test
npm run typecheck
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

## Branch And Sync Plan

After CEO and engineering plan review gates clear:

1. Create or switch to `zack/mcr-272-eval-runner`.
2. Run baseline tests before implementation.
3. Move `MCR-272` to In Progress and comment with the plan path.
4. Implement test-first.
5. Open a PR stacked on the current M2 branch if the M2 PR stack remains open.

## M3 Stack Note

After MCR-272 lands locally and the PR is open, continue M3 with `MCR-273 Dirty-flag propagation` on top of the eval-runner branch. MCR-273 should use eval output as a downstream stage that becomes stale when premise, beats, proof, or draft changes.

## Outcome

Shipped in PR #6: https://github.com/zmcray/topos/pull/6

Implementation commit: `546a659 feat: add eval runner [MCR-272]`

Implemented:

- Deterministic local Eval runner for the Eval stage.
- Binary ship-gate assertions with concrete evidence and repairs.
- 100-point depth lens categories.
- Rubric-source detection for `RUBRIC.md` and `RUBRIC-ARGUMENT.md`.
- Parser guard so root/factory rubric files remain available to eval but do not become thesis cards.
- Project log, learnings, domain tests, parser regression, and app coverage.

Verification:

- `npm test`
- `npm run typecheck`
- `npm run build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- Local dev smoke: `http://127.0.0.1:1420/` returned `HTTP/1.1 200 OK`.

GitHub checks: none reported on the branch.

Residuals filed: none.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | Selective Expansion: 3 proposals, 1 accepted, 1 deferred, 1 skipped |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | NOT RUN | none |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | 1 issue found and folded into plan: eval runner receives raw workspace files for rubric detection |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | NOT RUN | none |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | NOT RUN | none |

**VERDICT:** CEO + ENG CLEARED — ready to implement.
NO UNRESOLVED DECISIONS
