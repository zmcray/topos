---
Created: 2026-06-23T10:01:00-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-274
Linear Branch: zack/mcr-274-smart-semantic-propagation
Task: Add deterministic semantic impact targeting for stale downstream thesis artifacts.
---

# Smart Semantic Propagation

## Summary

Turn the existing stage-level dirty flag into a targeted review signal. When an upstream artifact is newer than a downstream artifact, Topos should identify likely affected downstream bullets, sections, or blocks by matching semantic anchors from the changed upstream artifact against downstream content. This stays local-first, deterministic, and explainable.

## Activation Note

MCR-274 was originally deferred because it is easy to make noisy. The current goal explicitly activates all remaining backlog items, so this plan scopes the feature to a bounded, testable post-MVP slice rather than an open-ended AI semantic diff.

## Requirements

- R1. Stale downstream review reasons include specific downstream impacts when a local heuristic can identify them.
- R2. Beat artifacts identify impacted individual beats, not just the whole Beats stage.
- R3. Sectioned artifacts such as proof, research, draft, and eval identify impacted sections or paragraphs when available.
- R4. Block workspace review status targets impacted blocks when impact data exists; it falls back to stage-level review only when no specific impact is available.
- R5. Review explanations remain non-blocking and cite the upstream stage plus the impacted downstream target.
- R6. The implementation uses existing scanned markdown content and timestamps only. No network calls, opaque database, or LLM dependency.

## Technical Design

Extend `StageReviewReason` with `impacts`, where each impact carries a stable ID, target label, source line range, snippet, and matched terms. The existing timestamp comparison still decides whether a downstream artifact is stale. The new semantic pass only narrows where to look inside that stale artifact.

Impact derivation:

- Extract meaningful anchor terms from the newer upstream artifact.
- Extract review targets from the downstream artifact:
  - bullets for Beats,
  - headed sections for structured artifacts,
  - paragraphs as fallback.
- Score downstream targets by overlapping normalized anchor terms.
- Keep the top matches above a conservative threshold.
- If no target qualifies, keep the stage-level dirty flag with empty `impacts`.

Block propagation:

- Blocks created from impacted beat IDs, heading paths, line ranges, or matching content snippets become `needs-review`.
- Blocks from the same stale artifact that do not match an impact stay locked/current.
- If a stale reason has no specific impacts, preserve current behavior and mark all blocks from that stale artifact as `needs-review`.

## Architecture Pass

- **Data model:** Add impact data to the existing review reason model rather than creating a separate semantic-propagation store. This keeps review state derived from the scan.
- **Source of truth:** Keep markdown files and `modifiedAt` as the only source. The scanner does not need new file metadata.
- **Failure mode:** A weak or absent match degrades to the existing coarse dirty flag. It must not silently declare a stale artifact current.
- **Noise control:** Conservative token filtering and a minimum score avoid flagging every generic overlap.
- **UI contract:** Reuse existing review banners and pipeline copy. Summaries can mention the first impacted target without adding a new review surface.
- **Security:** No new permissions, persistence, API calls, or secret handling.

## Implementation Units

### U1. Review Impact Model

- Add `StageReviewImpact` to `src/domain/topos.ts`.
- Extend stale review reasons with `impacts`.
- Add parser tests for impacted beat and section targeting.

### U2. Targeted Block Review

- Update block status derivation in `src/domain/blocks.ts`.
- Add block tests proving only impacted beats are marked `needs-review` when impact data exists.
- Preserve all-block fallback for stale artifacts with no impact data.

### U3. Review Summary Copy

- Update `formatStageReviewSummary` to mention the first impacted target.
- Add app coverage that renders the targeted review summary without blocking the workspace.

## Verification

- `npm test`
- `npm run typecheck`
- `npm run build`

Rust/Tauri tests are not expected to change because this is pure TypeScript domain/UI behavior.

## Outcome

Implemented deterministic semantic impact targeting for stale downstream artifacts. `StageReviewReason` now carries likely impacted beats, sections, or paragraphs; block review status narrows to impacted blocks when specific impact data exists; review summaries name the first likely impacted target. Verification passed with `npm test -- --run`, `npm run typecheck`, and `npm run build`.
