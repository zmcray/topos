---
Created: 2026-06-23T10:17:00-04:00
Flow: standard
Linear Project: Topos
Linear Issue: MCR-276
Linear Branch: zack/mcr-276-overlap-detection-across-theses
Task: Surface deterministic conceptual overlap across active theses.
---

# Overlap Detection Across Theses

## Summary

Add a local overlap signal that helps Zack see where active theses share concepts. This should be deterministic and inspectable: compare thesis context and stage content, identify shared meaningful terms, and surface the strongest overlaps on the portfolio board.

## Requirements

- R1. Topos computes overlap pairs across parsed theses without network calls or external embeddings.
- R2. Overlap evidence includes the other thesis, strength, and shared concepts.
- R3. Thesis cards surface the strongest overlap without replacing stage/status information.
- R4. Sparse workspaces and single-thesis workspaces show no overlap noise.
- R5. The implementation remains derived from scanned markdown and does not add an opaque graph store.

## Plan Gate Review

- **Feasibility:** Pass. Existing parsed thesis artifacts already provide enough text for a lexical concept overlap signal.
- **Scope:** Pass. This is an explicit overlap surface, not a full graph database or embedding search.
- **Security:** Pass. No new permissions, persistence, network calls, or secrets.
- **Failure modes:** Pass. Weak overlap produces no badge; strong overlap shows shared concepts so the user can judge it.

## Implementation Units

- Add `src/domain/overlap.ts` with deterministic shared-concept scoring.
- Add unit coverage for strong overlaps and sparse no-overlap cases.
- Surface top overlap on portfolio thesis cards and add app coverage.

## Verification

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`

## Outcome

Shipped deterministic lexical overlap detection for thesis portfolios. Topos now builds local thesis-pair overlap evidence from scanned markdown, keeps sparse portfolios quiet, and surfaces the strongest overlap on portfolio thesis cards with shared concepts for inspection.

Verification passed on 2026-06-23:

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`
