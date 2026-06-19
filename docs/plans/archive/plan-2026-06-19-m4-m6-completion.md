---
Created: 2026-06-19T02:34:00-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-280..MCR-290
Linear Branch: zack/mcr-280-through-mcr-290
Task: Complete remaining M4 Native Block Workspace, M5 Cicero Live Loop, and M6 Dogfood Packaging scope
---

# M4-M6 Completion Plan

## Scope

Finish the remaining PRD-backed milestone issues after MCR-279:

- M4: create blocks, move/reassign blocks, persist canonical markdown, import ambiguous markdown into intake, show provenance, and append decision records for block operations.
- M5: configure a local Cicero provider/key, show a clear blocked state when missing, stream stage-context chat locally, generate structured proposals, and require explicit approval before writes.
- M6: enable Tauri bundling and document a dogfood pass against a real workspace.

## Product Shape

The MVP remains local-folder-first. Topos should not introduce an opaque database or a hosted dependency. Stage blocks are represented as readable markdown sections with recoverable metadata comments. Cicero can help propose changes, but all writes run through the same validated local command boundary as draft and decision writes.

## Implementation

1. Extend the block domain with canonical metadata, editable block operations, markdown serialization, import intake behavior, and proposal validation.
2. Add Tauri commands for applying approved block writes and persisting local Cicero settings.
3. Replace the read-only block summary with a compact block workspace that supports create, reassign, spine-link, provenance review, and save.
4. Add a local Cicero loop in the stage workbench: provider settings, blocked/configured states, streaming text, structured proposals, review, reject, and approve.
5. Enable local app bundling in `src-tauri/tauri.conf.json` and document the build/dogfood path.

## Risk Review

- **Filesystem safety:** Writes must stay under the selected workspace and thesis folder, reject traversal, and keep markdown targets regular files.
- **Persistence clarity:** Metadata must be visible/recoverable but not make the writing surface noisy.
- **Agent boundaries:** Cicero must never mutate files from chat alone. Accepted proposals call the same validated write command as manual block changes.
- **Scope discipline:** No hosted deployment, autonomous background writes, or generalized block database.

## Verification

- Unit tests for block serialization/import/proposals.
- App tests for block create/move/save, provider blocked/configured states, streaming chat, and proposal approval boundaries.
- Cargo tests for settings and block write command safety.
- `npm test`, `npm run typecheck`, `npm run build`, and `cargo test --manifest-path src-tauri/Cargo.toml`.

## Outcome

Implemented MCR-280 through MCR-290 on `zack/mcr-280-through-mcr-290`.

- M4 now supports editable stage blocks, role/stage/spine reassignment, canonical readable markdown persistence, low-confidence import intake, provenance display, and decision trail appends.
- M5 now supports local provider/key settings, blocked/configured Cicero states, local streaming stage-context chat, structured action proposals, and explicit approval-gated writes.
- M6 now has Tauri `.app` bundling enabled, a successful local bundle at `src-tauri/target/release/bundle/macos/Topos.app`, and a dogfood checkpoint at `docs/checkpoints/2026-06-19-m4-m6-dogfood-pass.md`.

Verification passed: `npm test`, `npm run typecheck`, `npm run build`, `cargo test --manifest-path src-tauri/Cargo.toml`, and `npm run tauri -- build`.
