---
Created: 2026-06-23T10:36:00-04:00
Flow: standard
Linear Project: Topos
Linear Issue: MCR-278
Linear Branch: zack/mcr-278-corpus-golden-pairs-few-shot
Task: Use local corpus and golden-pair signals as Cicero few-shot examples.
---

# Corpus / Golden-Pairs Few-Shot

## Summary

Add a local corpus few-shot layer that extracts approved writing examples from scanned markdown and feeds them into Cicero's stage workspace. The first slice should use accepted draft-edit decisions and signed-off artifacts as inspectable examples; it should not introduce a vector DB, hidden fine-tuning, or a new corpus store.

## Requirements

- R1. Parse accepted draft edit pairs from scanned `DECISIONS.md` files.
- R2. Parse signed-off/final artifacts as finished-prose examples.
- R3. Exclude the active thesis from its own few-shot set when possible.
- R4. Surface the examples in Cicero's stage workspace and include them in local chat-turn context.
- R5. Keep the feature deterministic, local, and testable.

## Plan Gate Review

- **Feasibility:** Pass. Accepted edit parsing already exists in `rules.ts`; this can use the same decision-log shape without adding persistence.
- **Scope:** Pass. This is a few-shot context layer, not a training loop or embedding corpus.
- **Security:** Pass. No network calls, secrets, or new write targets.
- **Failure modes:** Pass. Sparse workspaces show "not enough corpus signal" and Cicero still works.
- **Rollback:** Revert the PR; no data migration or generated artifacts are introduced.

## Architecture

```
WorkspaceInventory.files
  -> buildCorpusFewShotContext(inventory, activeThesis)
      -> accepted draft edit examples from DECISIONS.md
      -> signed-off prose examples from signed-off/final artifacts
      -> dedupe + limit
  -> StageChatPanel corpus panel
  -> buildCiceroChatTurn(..., corpusFewShots)
```

## Implementation Units

- Add `src/domain/corpus.ts` plus unit coverage for accepted edits, signed-off examples, active-thesis exclusion, and sparse workspaces.
- Add optional `corpusFewShots` to `buildCiceroChatTurn` so local Cicero responses know when examples are available.
- Render a compact Corpus examples panel in the stage workbench.
- Add app tests for panel rendering and chat context inclusion.

## Verification

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`

## Outcome

Shipped the local corpus few-shot layer. Topos now extracts accepted draft-edit pairs and signed-off prose examples from scanned markdown, excludes the active thesis from its own examples, surfaces corpus examples in the stage workspace, and includes the examples in Cicero chat-turn context.

Verification passed on 2026-06-23:

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | not required | standard flow with PRD source |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | not run | none |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR | Native standard gate: pure local extractor, no new persistence |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | not run | compact existing-stage panel only |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | not run | none |

- **VERDICT:** ENG CLEARED via native standard gate. Ready to implement.
NO UNRESOLVED DECISIONS
