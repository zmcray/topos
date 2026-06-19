---
Created: 2026-06-19T01:53:43Z
Flow: design
Linear Project: Topos
Linear Issue: MCR-279
Linear Branch: zack/mcr-279-native-stage-block-argument-role-model
Task: Native stage block + argument-role model
---

# MCR-279 Native Stage Block + Argument-Role Model Plan

## Source Scope

MCR-279 is the first M4 Native Block Workspace issue from the Topos Native Block Workspace PRD. The PRD changes the core product truth from loose markdown files mapped into stages to stage-native thesis material represented as typed blocks with argument roles and optional structured-spine linkage.

This issue is `prd-source` and `flow:design`. Strategy is already set by the PRD, but implementation must pass CEO and engineering plan reviews before branching, baseline tests, or coding.

## Product Outcome

When Zack opens a thesis, Topos should be able to show a typed block workspace preview that answers:

- What material exists as blocks for this thesis?
- Which stage owns each block?
- What argument role does each block play?
- Which structured spine slots have material, and where are the gaps?
- Which derived blocks are low-confidence so later import or creation work does not pretend the model knows more than it does?

MCR-279 should make the model real and visible enough that MCR-280 through MCR-284 can build creation, movement, markdown persistence, import intake, provenance, and decision trails against a stable contract.

## What Already Exists

- `src/domain/topos.ts` parses scanned markdown into `Thesis`, `StageArtifact`, and `ResumeContext`.
- `src/domain/cicero.ts` composes stage-aware context from thesis artifacts and resume context.
- `src/domain/evaluation.ts` consumes thesis artifacts, voice signals, and raw scanned files to produce a typed eval run.
- `src/domain/draft.ts` owns a focused editable draft model with tests around local transforms.
- `src/App.tsx` renders selected-thesis views, stage pipeline, draft canvas, eval runner, lock ledger, Cicero context, and resume panels.
- `tests/topos.test.ts`, `tests/cicero.test.ts`, `tests/evaluation.test.ts`, and `tests/app.test.tsx` already cover the pure-domain-plus-JSDOM pattern.

## Recommended Shape

Add a new pure TypeScript domain module that derives a block workspace from the existing parsed thesis. Keep it read-only in this issue.

```
WorkspaceInventory
  |
  v
parseWorkspaceInventory()
  |
  v
Thesis + StageArtifact[]
  |
  v
buildBlockWorkspace(thesis)
  |
  +--> StageBlock[] with stage + argumentRole + confidence
  +--> ArgumentSpine with slots + linked blocks
  +--> SpineCompleteness coverage and BlockDiagnostic[] trust signals
  |
  v
BlockWorkspacePanel in selected thesis UI
```

This gives M4 a concrete data contract without prematurely adding Tauri write commands or a second persistence path. Existing markdown remains the durable source of truth until MCR-282 owns canonical markdown persistence.

## Domain Model Draft

Add `src/domain/blocks.ts` with exported types and builders:

```ts
export type ArgumentRole =
  | "question"
  | "context"
  | "thesis"
  | "reason"
  | "warrant"
  | "evidence"
  | "counterargument"
  | "rebuttal"
  | "caveat"
  | "stakes"
  | "draft-prose";

export type BlockStatus = "working" | "locked" | "needs-review";
export type BlockConfidence = "high" | "medium" | "low";
export type BlockDiagnosticSeverity = "info" | "warning";

export interface StageBlock {
  id: string;
  thesisId: string;
  stage: StageKey;
  argumentRole: ArgumentRole;
  content: string;
  order: number;
  status: BlockStatus;
  confidence: BlockConfidence;
  source: BlockSource;
  createdAt?: string;
  updatedAt?: string;
  spineSlot?: SpineSlotKey;
  beatId?: string;
}

export interface ArgumentSpine {
  thesisId: string;
  slots: SpineSlot[];
  completeness: SpineCompleteness;
}

export interface BlockDiagnostic {
  id: string;
  severity: BlockDiagnosticSeverity;
  message: string;
  stage?: StageKey;
  sourcePath?: string;
  blockId?: string;
}
```

Initial spine slots should reflect the PRD vocabulary: live question, stakes, thesis, because chain, necessary beats, proof burden, strongest objection, answer/refutation, boundaries, and so-what.

`SpineCompleteness` should report filled, missing, and weak/low-confidence slot counts plus the highest-leverage next missing slot. This is read-only scoring, not Eval persistence.

## Derivation Rules For MCR-279

- Derive `thesis` blocks from thesis sentence or premise/spine content.
- Derive `reason` blocks from locked beats.
- Derive `evidence` blocks from proof dossier content.
- Derive `draft-prose` blocks from draft content.
- Derive `context`, `question`, `stakes`, `counterargument`, `rebuttal`, `caveat`, and `warrant` only when headings or nearby text make the role explicit; otherwise mark the block `low` confidence instead of overclassifying.
- Preserve both `stage` and `argumentRole` on every block.
- Use deterministic IDs from thesis id, stage, role, source artifact, and order so UI tests are stable.
- Set `status` to `locked` for stages with existing artifacts that the current app treats as completed, otherwise `working` or `needs-review` based on confidence.
- Return diagnostics when content is skipped, treated as low-confidence, or assigned by a weak stage heuristic so the model never fails silently.
- Keep timestamps optional in the model because current scanned markdown artifacts expose `modifiedAt` but not block creation history.

## Implementation Scope

1. Add `src/domain/blocks.ts`.
   - Export the role, status, confidence, source, spine-slot, block, workspace, and completeness types.
   - Export `buildBlockWorkspace(thesis: Thesis): BlockWorkspace`.
   - Include `BlockWorkspace.diagnostics` for low-confidence and unclassified material.
   - Include `SpineCompleteness` with filled/missing/weak counts and the next missing slot.
   - Export helper predicates or label maps only if the UI/tests need them.
   - Keep parsing deterministic and side-effect free.

2. Add `tests/blocks.test.ts` first.
   - Cover required roles, stage assignment, optional spine slot linkage, stable IDs, confidence, and low-confidence handling.
   - Cover sparse theses without throwing.
   - Cover explicit headings for counterargument, rebuttal, warrant, caveat, stakes, and question.
   - Cover diagnostics for ambiguous material and skipped empty artifacts.
   - Cover spine coverage scoring for filled, missing, and low-confidence slots.

3. Integrate the block workspace into existing parsed thesis usage.
   - Prefer deriving it in `App.tsx` via `useMemo` for the selected thesis.
   - Do not mutate the existing `Thesis` shape unless engineering review decides the domain model should become part of `ParsedWorkspace`.
   - Keep Cicero and Eval working from their current inputs, but expose enough exports that later issues can feed blocks into them.

4. Add a selected-thesis UI panel.
   - Add a compact `BlockWorkspacePanel` for non-draft/non-eval stages or a side-stack block summary that does not displace the existing stage workbench.
   - Show stage, argument role, confidence, source path, and spine slot where present.
   - Show a structured spine summary with filled/missing/weak slots and the next missing slot.
   - Show a compact diagnostics summary for low-confidence or unclassified material.
   - Use existing dark scholarly command-surface styling, small role chips, stable list dimensions, and lucide icons already in the app.

5. Update sample data only enough to demonstrate the model.
   - Add explicit premise/proof headings if needed so the sample workspace shows more than generic low-confidence blocks.
   - Avoid bloating the sample portfolio.

6. Add app-level regression coverage.
   - Verify selected thesis view renders block role/stage metadata.
   - Verify low-confidence or unclassified material is visible without being overclassified.
   - Verify existing draft, eval, Cicero, and stage pipeline tests still pass.

## Not In Scope

- Creating blocks inside Topos. MCR-280 owns block creation controls and write flows.
- Moving blocks or assigning them across stages. MCR-281 owns movement semantics.
- Canonical markdown persistence for blocks. MCR-282 owns durable block format and round trip.
- Markdown serialization type design. MCR-282 should define the serialization contract with real parser/writer round-trip tests instead of freezing a persistence-shaped type here.
- Import parser and unsorted intake. MCR-283 owns messy folder intake.
- Block provenance and decision trail beyond a minimal `source` field. MCR-284 owns full provenance and decision history.
- Live Cicero calls, provider configuration, structured action proposals, or approved agent writes. Those belong to M5.
- New Rust/Tauri write commands.
- Data migration. Existing markdown artifacts remain readable and unchanged.

## Error And Failure Model

```
selected thesis
  |
  +-- no selected thesis       -> no block panel rendered
  +-- missing stage artifact   -> no blocks for that stage, spine slot remains missing
  +-- empty artifact content   -> no block, no app error
  +-- explicit role heading    -> role-specific block, medium/high confidence
  +-- generic content only     -> stage-appropriate block with low/medium confidence
  +-- ambiguous import text    -> low-confidence context block + diagnostic, never overclassified
  +-- duplicate text snippets  -> stable IDs include order and source artifact
  v
BlockWorkspace
```

The builder should not throw for normal sparse or ambiguous workspace states. Throwing is only acceptable for programmer errors in tests.

## Test-First Plan

1. Domain tests:
   - `buildBlockWorkspace` creates blocks that always include `stage` and `argumentRole`.
   - Supported roles include question, context, thesis, reason, warrant, evidence, counterargument, rebuttal, caveat, stakes, and draft-prose.
   - Blocks can link to spine slots or beat IDs when source text makes that possible.
   - Ambiguous material is marked low confidence.
   - Ambiguous and skipped material returns a diagnostic.
   - Spine completeness reports filled, missing, weak, and next missing slot values.
   - Sparse theses return an empty or partial block workspace without crashing.
   - Block IDs remain stable across repeated runs.

2. App tests:
   - Selected thesis view renders the block workspace panel.
   - The panel shows role chips, confidence, and source metadata.
   - The structured spine summary shows filled, missing, weak, and next missing slot values.
   - The panel surfaces diagnostics without replacing the stage workbench.
   - Existing draft/eval stage behavior remains intact.

3. Regression tests:
   - `parseWorkspaceInventory` behavior stays unchanged for existing stage artifacts.
   - Cicero stage context and Eval runner tests continue to pass without block data.

Run sequence after implementation:

```bash
npm test
npm run typecheck
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

## Branch And Sync Plan

After CEO and engineering plan review gates clear:

1. Create or switch to `zack/mcr-279-native-stage-block-argument-role-model`.
2. Run baseline tests before implementation.
3. Move `MCR-279` to In Progress and comment with the plan path.
4. Implement test-first.
5. Open a PR against the current integration base after local verification. If the M3/M2 PR stack is still open, inspect branch ancestry before choosing the base.

## CEO Review Decisions

- Implementation approach: derived model plus compact read-only UI.
- Accepted expansion: add `BlockWorkspace.diagnostics` so low-confidence and unclassified material is visible.
- Accepted expansion: add `SpineCompleteness` coverage scoring with filled, missing, weak, and next missing slot signals.
- Deferred expansion: markdown serialization shape belongs to MCR-282 with canonical markdown round-trip tests.

## Engineering Review Focus

- Decide whether `BlockWorkspace` stays as `buildBlockWorkspace(thesis)` for this issue or becomes embedded in `ParsedWorkspace`; default is derived until engineering review finds a strong reason to embed it.
- Keep the first UI surface compact and read-only. Do not make the selected stage workbench block-first until MCR-280/MCR-281 can create and move blocks.
- Model ambiguous material as low-confidence `context` unless explicit headings or existing stage semantics support a stronger argument role.
- Keep spine slots flat in MCR-279; nested child items for `because-chain` and `necessary-beats` can be introduced when movement/persistence semantics need them.

## CEO Review Summary

Mode: Selective Expansion.

Implementation approach accepted: derived block model plus compact read-only UI. This keeps MCR-279 useful in the product without stealing block creation, movement, import, provenance, or canonical markdown persistence from the later M4 issues.

Accepted expansions:

- Block diagnostics. `BlockWorkspace` should explain low-confidence and unclassified material so ambiguity is visible.
- Spine-slot coverage scoring. `SpineCompleteness` should report filled, missing, weak, and next missing slot signals.

Deferred:

- Markdown serialization shape is deferred to MCR-282, where parser/writer round-trip tests can define the durable contract.

CEO verdict: clear for engineering review. The plan solves the right first M4 problem by making the block/spine model real, typed, visible, and read-only before the write and persistence layers arrive.

## Engineering Review Summary

Mode: Full Review.

Step 0 scope challenge: proceed as planned. The implementation stays under the complexity trigger: one new domain module, one new domain test file, selected-thesis UI integration, app coverage, and optional sample/style updates. No scope reduction is needed.

Architecture review: clear. Keep `BlockWorkspace` derived through `buildBlockWorkspace(thesis)` for MCR-279. Do not embed block state into `ParsedWorkspace` until write/persistence semantics exist.

Code quality review: clear. The new module should mirror the existing pure-domain pattern used by `cicero.ts`, `rules.ts`, `draft.ts`, and `evaluation.ts`: typed inputs, deterministic outputs, no React or Tauri imports, and tests built from `WorkspaceInventory` fixtures.

Test review: one gap folded into this plan. The plan now includes an explicit coverage diagram and user-flow checklist for diagnostics, spine completeness, and non-displacement of Draft/Eval/Cicero surfaces.

Performance review: clear. The derived builder should be linear over selected-thesis artifact content and should cap snippets/blocks in the UI if needed. No new database, network, cache, or background-job concerns.

## Architecture And Data Flow Review

```
WorkspaceInventory
  |
  v
parseWorkspaceInventory()              existing parser contract
  |
  v
Thesis + StageArtifact[] + ResumeContext
  |
  v
buildBlockWorkspace(thesis)             new pure domain builder
  |
  +-- blocks[]                          stage + argumentRole + confidence
  +-- spine.slots[]                     flat canonical spine slots
  +-- spine.completeness                filled/missing/weak/next
  +-- diagnostics[]                     visible ambiguity / skipped material
  |
  v
BlockWorkspacePanel                     read-only selected-thesis UI
```

Shadow paths:

- Missing selected thesis: do not render the block panel.
- Missing stage artifact: no blocks for that stage; related spine slot remains missing.
- Empty artifact content: no block plus an info diagnostic if the artifact exists.
- Ambiguous text: low-confidence `context` block plus warning diagnostic.
- Existing Draft/Eval stages: keep `DraftCanvas` and `EvalStagePanel` primary; block summary must not replace them.

## Test Coverage Diagram

```
CODE PATHS                                             USER FLOWS
[+] src/domain/blocks.ts                               [+] Selected thesis block preview
  ├── buildBlockWorkspace(thesis)                        ├── [GAP] shows stage + role + confidence
  │   ├── [GAP] happy path with explicit headings        ├── [GAP] shows filled/missing/weak spine slots
  │   ├── [GAP] sparse thesis / missing artifacts        ├── [GAP] shows diagnostics for ambiguity
  │   ├── [GAP] empty artifact content                   └── [GAP] does not replace Draft/Eval primary panels
  │   ├── [GAP] ambiguous text -> low confidence
  │   ├── [GAP] stable deterministic IDs
  │   └── [GAP] role support for all PRD roles
  └── spine completeness
      ├── [GAP] filled slots
      ├── [GAP] missing slots
      └── [GAP] weak/low-confidence slots

COVERAGE TARGET: all new block-domain branches covered in `tests/blocks.test.ts`;
selected-thesis UI and non-displacement covered in `tests/app.test.tsx`.
```

Required test additions:

- `tests/blocks.test.ts`: role support, stage assignment, stable IDs, optional spine/beat linkage, explicit headings, sparse thesis, empty artifacts, ambiguous low-confidence context, diagnostics, and spine completeness.
- `tests/app.test.tsx`: selected thesis renders block workspace summary; diagnostics are visible; spine completeness appears; Draft and Eval primary panels still render when those stages are selected.
- Existing regression suite remains required: `tests/topos.test.ts`, `tests/cicero.test.ts`, `tests/evaluation.test.ts`, and draft/rules tests must continue passing.

## Failure Modes Registry

| Codepath | Failure mode | Rescued? | Test? | User sees? | Logged? |
|---|---|---:|---:|---|---|
| `buildBlockWorkspace(thesis)` | Sparse thesis has no useful artifacts | Yes | Required | Empty block/spine state, no crash | No log needed |
| `buildBlockWorkspace(thesis)` | Empty artifact content | Yes | Required | Info diagnostic | No log needed |
| Role derivation | Ambiguous paragraph would otherwise be overclassified | Yes | Required | Low-confidence context + diagnostic | No log needed |
| Spine completeness | Slot has only low-confidence linked block | Yes | Required | Weak slot count | No log needed |
| `BlockWorkspacePanel` | No selected thesis | Yes | Existing selected-thesis flow | Panel absent | No log needed |
| `BlockWorkspacePanel` | Draft/Eval selected | Yes | Required app regression | Draft/Eval primary panel remains | No log needed |

Critical gaps: none after the required tests above are included.

## Parallelization

Sequential implementation, no parallelization opportunity. The useful order is:

1. Add `src/domain/blocks.ts` and `tests/blocks.test.ts`.
2. Integrate `buildBlockWorkspace` into `src/App.tsx`.
3. Add `BlockWorkspacePanel` styles and app tests.
4. Run full verification.

Splitting this across worktrees would create more merge coordination than it saves because the app integration depends on the domain contract.

## Implementation Tasks

Synthesized from CEO and engineering review findings:

- [ ] **T1 (P1, human: ~2h / Codex: ~15min)** - Block model - implement diagnostics and spine completeness in the read-only block workspace.
  - Surfaced by: CEO selective expansion.
  - Files: `src/domain/blocks.ts`, `tests/blocks.test.ts`, `src/App.tsx`, `tests/app.test.tsx`.
  - Verify: `npm test`, `npm run typecheck`, `npm run build`.

- [ ] **T2 (P1, human: ~1h / Codex: ~10min)** - Test coverage - cover every new block-domain branch and selected-thesis UI regression.
  - Surfaced by: Eng test review.
  - Files: `tests/blocks.test.ts`, `tests/app.test.tsx`.
  - Verify: `npm test`.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | Selective Expansion: 3 proposals, 2 accepted, 1 deferred |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | NOT RUN | none |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | 1 issue found and folded into plan: explicit coverage diagram and UI regression tests |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | NOT RUN | none |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | NOT RUN | none |

**VERDICT:** CEO + ENG CLEARED - ready to implement.
NO UNRESOLVED DECISIONS

## Outcome

Shipped in PR #7: https://github.com/zmcray/topos/pull/7

Implementation commit: `a7f3803 feat: add native block workspace model [MCR-279]`

Implemented:

- Pure `buildBlockWorkspace(thesis)` domain model with argument roles, stage ownership, source metadata, deterministic IDs, confidence/status, diagnostics, and flat spine-slot completeness.
- Read-only Block workspace panel in the selected-thesis side stack, preserving Draft, Eval, Cicero, and lock-ledger primary surfaces.
- Explicit low-confidence diagnostics for ambiguous material instead of overclassifying imported or generic text.
- `So What` spine-slot mapping while preserving `stakes` as the argument role.
- Domain and app regression coverage for role support, stable IDs, diagnostics, completeness math, and auxiliary panel placement.

Verification:

- `npm test` - 52 passed.
- `npm run typecheck` - passed.
- `npm run build` - passed with existing Vite chunk-size warning.
- `cargo test --manifest-path src-tauri/Cargo.toml` - 14 passed.

GitHub checks: none reported on PR #7.
Residuals filed: none.
