# Topos Native Block Workspace Caspian Phase 8 Checkpoint

Date: 2026-06-19

## Linear

- Project: Topos (`eb141d9c-7d27-4bee-9029-ae3b8dad39eb`)
- Project URL: https://linear.app/mcraygroup/project/topos-81f9d56f4dcc
- Initiative: MANUAL-PENDING
- PRD: `docs/strategy/2026-06-19-topos-native-block-workspace-prd.md`

## Milestones

- M4 Native Block Workspace
- M5 Cicero Live Loop
- M6 Dogfood Packaging

## Locked Product Decisions

- Topos is native-first: most work starts inside Topos, and import is a compatibility path.
- The model is `source docs -> blocks -> stage assignments -> canonical artifacts`.
- Imported material uses pull-in semantics: create an editable working block in the target stage, keep the original source text intact, and preserve provenance.
- Stage columns organize blocks by argument function, not source folder structure.
- No hosted web deployment yet; local desktop packaging comes after the block and Cicero loop are useful.

Update: real Linear project milestones are now created and assigned.

- `M4 Native Block Workspace`
- `M5 Cicero Live Loop`
- `M6 Dogfood Packaging`

The `mvp:m4`, `mvp:m5`, and `mvp:m6` labels remain on issues as useful filters.

## Issues

### M4 Native Block Workspace

- MCR-279 ... Native stage block + argument-role model
- MCR-280 ... Create blocks inside Topos
- MCR-281 ... Move and assign blocks across stages
- MCR-282 ... Canonical markdown persistence
- MCR-283 ... Import parser and unsorted intake
- MCR-284 ... Block provenance and decision trail

### M5 Cicero Live Loop

- MCR-285 ... Local provider and key configuration
- MCR-286 ... Streaming Cicero chat with stage context
- MCR-287 ... Cicero structured action proposals
- MCR-288 ... Approved agent writes to blocks and artifacts

### M6 Dogfood Packaging

- MCR-289 ... Tauri local app packaging
- MCR-290 ... Real workspace dogfood pass

## Manual Follow-Up

- Create or attach a Linear Initiative for `Topos Native Block Workspace` if desired. The prior Topos MVP PRD also had `MANUAL-PENDING` because initiative creation was unavailable.
- Publish the new PRD as a Linear project document if/when the tool surface supports documents.

## Next Build

Start with MCR-279 (`zack/mcr-279-native-stage-block-argument-role-model`). It is `flow:design` because the block model changes the core persistence and agent-write substrate and now owns the structured argument-role model.
