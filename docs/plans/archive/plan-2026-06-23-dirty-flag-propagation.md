---
Created: 2026-06-23T00:00:00-04:00
Flow: standard
Linear Project: Topos
Linear Issue: MCR-273
Linear Branch: zack/mcr-273-dirty-flag-propagation
Task: Add cheap upstream-to-downstream dirty-flag propagation for thesis stages.
title: "feat: Add dirty-flag propagation"
type: feat
date: 2026-06-23
origin: docs/strategy/2026-06-17-topos-mvp-prd.md
---

# feat: Add dirty-flag propagation

## Summary

Add deterministic dirty flags to Topos so edits to upstream thesis artifacts mark downstream stages as needing review. The implementation stays local-first and cheap: it compares scanned artifact timestamps against a fixed stage dependency map, surfaces non-blocking review flags in the workspace, and avoids semantic diffing.

---

## Problem Frame

Topos already makes thesis state legible from markdown files, but it does not warn when a downstream artifact was produced before an upstream premise, spine, beat, proof, or draft changed. `MCR-273` closes that MVP rigor gap without expanding into the deferred smart semantic propagation feature.

---

## Requirements

**Dependency model**

- R1. Topos defines upstream/downstream dependencies across the thesis pipeline, including premise/spine into beats, proof, draft, eval, and sign-off.
- R2. Downstream stages with existing artifacts are marked needs-review when a newer upstream artifact exists.

**User-visible behavior**

- R3. Needs-review flags are visible on stage navigation and thesis/workspace surfaces without blocking normal stage work.
- R4. Dirty flags explain the upstream stage or artifact that made a downstream stage stale.

**Scope control**

- R5. The implementation does not infer which specific beat, paragraph, source, or claim changed.
- R6. Dirty state is derived from the scanned markdown inventory and does not introduce an opaque app database.

---

## Key Technical Decisions

- **Use scanned `modifiedAt` as the dirty signal:** The scanner already returns per-file modification tokens, and existing save flows re-scan after writes. Comparing upstream and downstream timestamps gives the MVP signal without tracking edit history.
- **Keep the dependency graph fixed and stage-level:** Stage-level dependencies match the PRD's dirty-flag intent and avoid drifting into `MCR-274` semantic propagation.
- **Attach review state to `StageArtifact`:** Stage artifacts are already the shared contract for board, nav, resume context, and block derivation, so this keeps dirty state close to the data it describes.
- **Propagate flagged stage blocks to `needs-review`:** The block workspace already has a `needs-review` block status, so stale downstream artifacts can reuse that visual language instead of creating a parallel status system.

---

## High-Level Technical Design

```mermaid
flowchart TB
  Scan["Scanned markdown inventory"] --> Parse["parseWorkspaceInventory"]
  Parse --> Dependencies["Stage dependency map"]
  Dependencies --> ReviewState["StageArtifact review state"]
  ReviewState --> StageUI["Stage nav and portfolio indicators"]
  ReviewState --> Blocks["Block workspace statuses"]
  Blocks --> Save["Existing save and rescan flow"]
  Save --> Scan
```

The loop remains derived: Topos scans files, computes review state from timestamps, renders flags, and relies on the existing re-scan after saves to refresh the result.

---

## Scope Boundaries

### In Scope

- Stage-level dependency mapping.
- Timestamp-based downstream needs-review derivation.
- Non-blocking UI indicators and explanatory copy for stale downstream stages.
- Domain and app tests covering the dirty-flag behavior.

### Deferred to Follow-Up Work

- Semantic propagation that identifies the specific beat, proof point, or draft paragraph affected by an upstream edit.
- Manual resolve/acknowledge controls for clearing a review flag without editing the downstream artifact.
- Persisted review history beyond what markdown timestamps and decision logs already provide.

---

## Implementation Units

### U1. Stage Dependency And Review-State Model

- **Goal:** Add a typed review-state contract to parsed thesis stage artifacts.
- **Requirements:** R1, R2, R4, R5, R6.
- **Dependencies:** None.
- **Files:** `src/domain/topos.ts`, `tests/topos.test.ts`.
- **Approach:** Define the stage dependency map in the domain parser, compute stale downstream artifacts after `stageArtifacts` are built, and attach a review state that includes status plus the upstream stale source. Treat missing downstream artifacts as incomplete, not dirty.
- **Execution note:** Start with failing parser tests for newer-upstream and newer-downstream timestamp cases.
- **Patterns to follow:** Keep the logic pure like `parseWorkspaceInventory`, `deriveCurrentStage`, and `extractResumeContext`.
- **Test scenarios:** A thesis with newer `spine.md` than `beats.md` marks Beats needs-review and names Spine as the upstream source. A thesis with newer `beats.md` than `spine.md` keeps Beats clean. Missing `draft.md` is not marked dirty just because upstream files exist. Stages with missing `modifiedAt` values do not create false-positive dirty flags.
- **Verification:** Parsed thesis artifacts expose stable review state and existing workspace parsing tests keep passing.

### U2. Block Workspace Review Propagation

- **Goal:** Reflect stale downstream artifacts inside the block workspace without inventing a second status language.
- **Requirements:** R2, R3, R4.
- **Dependencies:** U1.
- **Files:** `src/domain/blocks.ts`, `tests/blocks.test.ts`.
- **Approach:** When deriving blocks from a stage artifact marked needs-review, set those blocks to `needs-review` unless explicit canonical metadata already carries a stronger local status decision. Preserve low-confidence diagnostics separately.
- **Execution note:** Add a focused failing block-domain test before changing block creation.
- **Patterns to follow:** Reuse `BlockStatus` and `buildBlockWorkspace` rather than adding UI-only status calculation.
- **Test scenarios:** Blocks derived from stale `beats.md` receive `needs-review`. Blocks from clean artifacts stay `locked`. Low-confidence intake blocks still surface diagnostics and do not lose their existing needs-review semantics.
- **Verification:** Block status is deterministic from the parsed thesis model and canonical stage serialization still emits readable status metadata.

### U3. Non-Blocking UI Indicators

- **Goal:** Make dirty flags visible while keeping stage work usable.
- **Requirements:** R3, R4.
- **Dependencies:** U1, U2.
- **Files:** `src/App.tsx`, `src/styles.css`, `tests/app.test.tsx`.
- **Approach:** Add compact needs-review indicators to stage navigation, thesis cards or stage summaries, and the block workspace. The UI should explain which upstream stage is newer, but buttons, editors, and save controls remain enabled.
- **Execution note:** Start with a failing app test that renders a stale downstream stage from mock inventory.
- **Patterns to follow:** Match existing compact status treatments for diagnostics, spine slots, and save state rather than adding modal or blocking flows.
- **Test scenarios:** A stale Draft stage renders a needs-review indicator that references the upstream Beats or Proof source. Selecting the stale stage still opens the normal workspace. Saving or editing controls are not disabled by the review flag.
- **Verification:** The app shows review state in the stage workspace and remains operable in the same test.

### U4. Save/Rescan Integration Coverage

- **Goal:** Prove dirty flags update through the existing local write and re-scan path.
- **Requirements:** R2, R3, R6.
- **Dependencies:** U1, U3.
- **Files:** `tests/app.test.tsx`.
- **Approach:** Extend app-level command mocks to return a rescan where an upstream artifact has a newer timestamp than a downstream artifact after save. Verify the dirty flag appears from the refreshed inventory rather than from frontend-only mutation.
- **Execution note:** Keep this as integration coverage over existing commands; no new Tauri command is planned.
- **Patterns to follow:** Reuse the existing save-conflict and stage-block save tests that mock `saveStageArtifact` and `scanWorkspace`.
- **Test scenarios:** Editing an upstream block and receiving a refreshed inventory with a newer upstream timestamp marks downstream Draft or Eval needs-review. A subsequent refreshed inventory with downstream modified later clears the flag.
- **Verification:** Dirty state follows scanned markdown metadata, preserving the local folder as source of truth.

---

## Risks & Dependencies

- **Missing or coarse timestamps:** Some scan contexts may not provide reliable `modifiedAt`. The plan treats missing timestamps as no dirty comparison rather than flagging everything.
- **False-flag fatigue:** Stage-level dirty flags can over-warn. The UI must keep flags compact and non-blocking.
- **Scope creep into semantic diffing:** Any request to identify the exact affected beat, paragraph, or source belongs to the deferred semantic propagation issue.

---

## Sources & Research

- `MCR-273` acceptance criteria: defines upstream/downstream dependencies, marks downstream stages needs-review, keeps flags visible, and avoids semantic diffing.
- `docs/strategy/2026-06-17-topos-mvp-prd.md`: frames dirty-flag propagation as an MVP substitute for deferred smart semantic propagation.
- `src/domain/topos.ts`: parsed workspace and stage artifact contracts.
- `src/domain/blocks.ts`: existing block `needs-review` status and canonical metadata.
- `tests/topos.test.ts`, `tests/blocks.test.ts`, `tests/app.test.tsx`: existing pure-domain and app-level coverage patterns.
- `LEARNINGS.md`: prior patterns favor pure derived domain contracts, scan-after-write, and readable markdown over opaque app storage.

---

## Plan Gate Review

- **Feasibility:** Pass. Existing `modifiedAt` scan metadata and scan-after-write flows provide enough signal for stage-level dirty flags.
- **Scope:** Pass. The plan explicitly excludes semantic propagation and manual resolution controls.
- **Security:** Pass. No new filesystem permissions, network calls, secrets, or persistence stores are introduced.
- **Failure modes:** Pass with mitigation. Missing timestamps produce no dirty flag, and false positives remain non-blocking.
- **Rollback:** Pass. The change is isolated to derived frontend/domain state and tests; removing the review-state derivation restores current behavior.
- **Test strategy:** Pass. Parser, block-domain, and app-level tests cover the behavior without relying on runtime-only discovery.

## Outcome

Shipped in GitHub PR #9 and merged on 2026-06-23. Implemented derived stage-level dirty flags from scanned markdown timestamps, propagated stale downstream artifacts to block review state, surfaced non-blocking needs-review indicators in the UI, and added domain plus app coverage. Linear MCR-273 was moved to Done after merge.
