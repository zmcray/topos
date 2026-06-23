---
Created: 2026-06-23T10:28:00-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-277
Linear Branch: zack/mcr-277-proof-dossier-research-automation
Task: Add local proof-dossier research automation.
---

# Proof-Dossier Research Automation

## Summary

Ship the first local research-automation loop without adding a hidden web crawler, account surface, or opaque research store. Topos should derive a research brief from the selected thesis context, show what claims need support, split work into research-for, research-against, and verification tasks, then write the approved brief to thesis-local `research.md` through the existing markdown write path.

## What Already Exists

- `src/domain/topos.ts` already parses `proof`, `research`, `beats`, `spine`, and `premise` artifacts into a `Thesis`.
- `src/domain/cicero.ts` already treats Proof and Research as first-class stages with stage missions, required inputs, and missing-input recovery.
- `src/domain/blocks.ts` already imports proof/research material as evidence and counterargument blocks and persists canonical `research.md`.
- `src/App.tsx` already has the safe `saveStageArtifact` and `appendDecision` flow for explicit user-approved writes.

## Scope

### In Scope

- Add a pure `src/domain/research.ts` planner that derives deterministic research tasks from thesis sentence, spine, beats, proof dossier, and existing research content.
- Classify tasks into `support`, `counterargument`, `verification`, and `source-intake`.
- Detect obvious source candidates from URLs and citation-like lines already present in proof/research markdown.
- Surface the generated brief in the Proof/Research workspace with an explicit "write research brief" action.
- Persist the brief to `${thesis.folder}/research.md` through `saveStageArtifact` and append a decision log entry.
- Cover sparse workspaces, existing research preservation, source-candidate extraction, UI render, and successful write.

### NOT in Scope

- Live web scraping or browser automation. That requires a separate permission model, network error handling, source trust policy, and security review.
- Automatic external source verification. This slice produces a verification queue, not a truth oracle.
- Background jobs, queues, or scheduled monitoring.
- Multi-user research collaboration.

## Architecture

```
Thesis markdown scan
  -> parseWorkspaceInventory()
  -> buildResearchAutomation(thesis)
       -> claim/task extraction
       -> source candidate extraction
       -> markdown brief generation
  -> Proof/Research workspace panel
       -> user reviews generated brief
       -> saveStageArtifact(research.md)
       -> appendDecision(blocks/research)
       -> re-scan workspace
```

The planner stays pure and synchronous. It receives a parsed `Thesis`, never fetches remote URLs, and returns inspectable markdown. The app owns only display state, save status, and error display.

## Error & Rescue Map

| Codepath | What can go wrong | Rescue action | User sees |
|---|---|---|---|
| `buildResearchAutomation(thesis)` | Missing premise/spine/beats/proof | Return missing-input tasks and no write blocker | Brief shows what context is missing |
| `buildResearchAutomation(thesis)` | Empty thesis text | Return empty task lists and `available: false` | Panel says no research automation is available yet |
| `saveResearchBrief()` | `saveStageArtifact` conflict or file error | Keep generated brief visible and store normalized error | Inline error with code/message |
| `appendDecision()` after save | Decision append fails | Same catch path as existing block writes | Inline error; no false saved state |

## Test Plan

- Unit: strong thesis context produces support, counterargument, verification, and source-intake tasks.
- Unit: sparse thesis context stays quiet and marks automation unavailable.
- Unit: existing `research.md` source URLs/citation lines are preserved as source candidates.
- App: Proof/Research workspace renders the research automation brief.
- App: clicking the write action calls `saveStageArtifact` for `research.md` and appends a decision.

## Failure Modes

- **Silent overclaiming:** Mitigated by phrasing generated items as research tasks, not factual conclusions.
- **Source trust confusion:** Mitigated by listing candidate sources as "needs verification" unless already in user markdown.
- **Write conflict:** Existing Tauri save boundary rejects stale modified times; UI keeps the brief visible and shows the error.
- **No context:** The panel shows missing inputs instead of generating fake research.

## Rollback

Revert the PR. No migrations, settings, secrets, external accounts, or new persisted schema are introduced. User-created `research.md` content remains readable markdown.

## Implementation Units

- Add `src/domain/research.ts` and `tests/research.test.ts`.
- Wire research automation state/actions into `src/App.tsx`.
- Add compact styles for the panel in `src/styles.css`.
- Extend app tests for render and write behavior.
- Update project log and learnings, then archive this plan with outcome.

## Verification

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`

## Outcome

Shipped the local proof-dossier research automation slice. Topos now derives deterministic research-for, research-against, verification, and source-intake tasks from thesis context, surfaces them in Proof/Research stages, and writes an approved `research.md` brief through the existing artifact and decision-log command boundary.

Verification passed on 2026-06-23:

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | Native fallback: held scope to local research automation; deferred live scraping |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | not run | none |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | Native fallback: pure planner, explicit write path, no new permissions |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | not run | compact existing-stage panel only |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | not run | none |

- **VERDICT:** CEO + ENG CLEARED via native fallback. Ready to implement.
NO UNRESOLVED DECISIONS
