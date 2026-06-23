# Topos

A workspace that makes a portfolio of in-flight theses legible and resumable over the staged writing factory, with a per-stage agent (**Cicero**) and a voice/AI-tells harness. Customer-zero (Zack); external is a deferred hypothesis.

## Identity

| Field | Value |
|-------|-------|
| Linear | https://linear.app/mcraygroup/project/topos-81f9d56f4dcc |
| GitHub | https://github.com/zmcray/topos |

**Latest PRD:** [Topos Native Block Workspace](docs/strategy/2026-06-19-topos-native-block-workspace-prd.md) (v1, shipped 2026-06-19)
**Linear Project:** https://linear.app/mcraygroup/project/topos-81f9d56f4dcc
**Project Registry:** https://app.notion.com/p/382e3aa05a838185ac58c132ad7cf9e9
**Stage:** M4-M6 completion implemented on `zack/mcr-280-through-mcr-290`; package build and local app launch verified
**Council mode:** Selective Expansion

## Naming

- **Topos** ... the product. Greek for "place": both the seats an argument is drawn from (the *topoi*) and the place your arguments live.
- **Cicero** ... the host agent / resident rhetor who walks you through the stages. Other personas summonable.
- **topoi** ... the reusable argument-moves and saved patterns that accumulate in the corpus.

## One thing it does better than anything else

Makes a portfolio of weeks-long, in-flight arguments legible and resumable, and keeps the finished writing unmistakably yours.

## MVP at a glance (10 features, 3 milestones)

- **M1 Legibility:** portfolio board, per-thesis stage pipeline + section nav, resume-with-context, local folder = source of truth.
- **M2 Yours:** Cicero (context-aware stage agent), drafting/markup canvas (scoped), voice & rules harness, auto-captured decision log.
- **M3 Rigor:** eval runner (binary + 100-pt depth lens), dirty-flag propagation.

## Next expansion (12 scoped issues, 3 milestones)

- **M4 Native Block Workspace:** stage-native blocks, structured spine, argument roles, in-app block creation, block movement, canonical markdown persistence, import intake, provenance and decision trail.
- **M5 Cicero Live Loop:** local provider/key config, streaming Cicero chat, spine-aware structured action proposals, approved agent writes.
- **M6 Dogfood Packaging:** local Tauri app packaging and a real workspace dogfood pass.

## Open before build

- Who builds it (Zack + AI coding assist, or a contractor) ... determines calendar risk.
- Build surface (desktop app vs local web server), editor library, agent integration, data-model relationship to the `_Factory` folders.

## Held line

Infrastructure for the buy-build-hold thesis engine, not a return to the retired software-products line. Must not metastasize into a SaaS that eats the pre-deal-one calendar. (Encoded as a Kill Condition in the PRD.)

## Current Status

M2 Yours implemented and in review: MCR-268 through MCR-271 are linked to PRs #2-#5, with local verification green and no residuals filed.

M3 Rigor continued with MCR-272 Eval runner: deterministic local ship gate, 100-point depth lens, rubric-source detection, and repair guidance are implemented and locally verified. MCR-273 Dirty-flag propagation is implemented locally on `zack/mcr-273-dirty-flag-propagation`: timestamp-derived stage review state marks stale downstream artifacts, surfaces non-blocking needs-review UI, and reuses block `needs-review` status.

Post-MVP backlog activation has started with MCR-274 Smart semantic propagation on `zack/mcr-274-smart-semantic-propagation`: stale downstream review state now carries deterministic impact targets for likely affected beats, sections, and blocks.

MCR-275 Voice-learning loop is implemented on `zack/mcr-275-voice-learning-loop`: accepted draft edit decisions produce deduped learned voice suggestions, and Zack can apply them to thesis-local `voice-rules.md` through the existing markdown write path.

MCR-276 Overlap detection across theses is implemented on `zack/mcr-276-overlap-detection-across-theses`: Topos now computes deterministic shared-concept overlap pairs from scanned thesis markdown and surfaces the strongest portfolio-card overlap for inspection.

MCR-277 Proof-dossier research automation is implemented on `zack/mcr-277-proof-dossier-research-automation`: Proof and Research stages now derive a local research brief with support, counterargument, verification, and source-intake tasks and write it to thesis-local `research.md` after explicit approval.

MCR-278 Corpus / golden-pairs few-shot is implemented on `zack/mcr-278-corpus-golden-pairs-few-shot`: Cicero now receives local few-shot examples from accepted draft edits and signed-off prose, and the stage workspace shows the corpus signal available for the active thesis.

M4-M6 expansion shipped in PRD v1 and then sharpened around the argument spine: Native Block Workspace before full Cicero write powers, then local packaging for daily dogfooding. MCR-279 Native stage block + argument-role model is Done. MCR-280 through MCR-290 are implemented on `zack/mcr-280-through-mcr-290`: editable stage blocks, canonical markdown persistence, import intake, provenance/decision trail, local Cicero provider settings, streaming local Cicero proposals with approval-gated writes, and Tauri `.app` packaging.

Local app package command: `npm run tauri -- build`. Latest verified bundle: `src-tauri/target/release/bundle/macos/Topos.app`.

## Build Log

| Date | What happened |
|------|---------------|
| 2026-06-17 | Repo wired into build system. Linear: Topos. GitHub: none. |
| 2026-06-17 | Topos MVP PRD shipped to Linear: MCR-264 through MCR-278. Initiative: MANUAL-PENDING. |
| 2026-06-17 | M1 Legibility build started on `feat/m1-legibility`; CEO and engineering plan reviews cleared. |
| 2026-06-17 | M1 Legibility implemented and verified; plan archived at `docs/plans/archive/plan-2026-06-17-m1-legibility.md`. |
| 2026-06-17 | PR opened: https://github.com/zmcray/topos/pull/1. GitHub checks: none configured. |
| 2026-06-17 | MCR-268 Context-aware stage agent build started on `zack/mcr-268-context-aware-stage-agent`; plan reviews cleared in `docs/plans/plan-2026-06-17-context-aware-stage-agent.md`. |
| 2026-06-17 | MCR-268 Context-aware stage agent implemented and verified; PR #2 opened against `main`; plan archived at `docs/plans/archive/plan-2026-06-17-context-aware-stage-agent.md`. |
| 2026-06-17 | MCR-269 Drafting/markup canvas implemented and verified; PR #3 opened against MCR-268; plan archived at `docs/plans/archive/plan-2026-06-17-draftingmarkup-canvas.md`. |
| 2026-06-17 | MCR-270 Voice & rules harness implemented and verified; PR #4 opened against MCR-269; plan archived at `docs/plans/archive/plan-2026-06-17-voice-rules-harness.md`. |
| 2026-06-17 | MCR-271 Auto-captured decision log implemented and verified; PR #5 opened against MCR-270; plan archived at `docs/plans/archive/plan-2026-06-17-auto-captured-decision-log.md`. |
| 2026-06-17 | M2 wrap complete: Linear MCR-268 through MCR-271 moved to In Review; tests passed (`npm test`, `npm run typecheck`, `npm run build`, `cargo test --manifest-path src-tauri/Cargo.toml`); GitHub checks: none reported. |
| 2026-06-18 | MCR-272 Eval runner implemented and verified on `zack/mcr-272-eval-runner`; PR #6 opened against MCR-271; plan archived at `docs/plans/archive/plan-2026-06-18-eval-runner.md`. |
| 2026-06-19 | Topos Native Block Workspace PRD shipped: M4-M6 issues MCR-279 through MCR-290 created, then real Linear milestones were attached. First build issue: MCR-279. |
| 2026-06-19 | MCR-279 Native stage block + argument-role model build started on `zack/mcr-279-native-stage-block-argument-role-model`; CEO and engineering plan reviews cleared in `docs/plans/plan-2026-06-19-native-stage-block-argument-role-model.md`; baseline passed (`npm test`, `npm run typecheck`, `npm run build`, `cargo test --manifest-path src-tauri/Cargo.toml`). |
| 2026-06-19 | MCR-279 Native stage block + argument-role model implemented and verified; PR #7 opened against `main`; plan archived at `docs/plans/archive/plan-2026-06-19-native-stage-block-argument-role-model.md`. |
| 2026-06-19 | MCR-280 through MCR-290 implemented on `zack/mcr-280-through-mcr-290`; verification passed (`npm test`, `npm run typecheck`, `npm run build`, `cargo test --manifest-path src-tauri/Cargo.toml`, `npm run tauri -- build`); packaged app launched from `src-tauri/target/release/bundle/macos/Topos.app`; dogfood checkpoint recorded at `docs/checkpoints/2026-06-19-m4-m6-dogfood-pass.md`. |
| 2026-06-23 | MCR-273 Dirty-flag propagation implemented on `zack/mcr-273-dirty-flag-propagation`; verification passed (`npm test`, `npm run typecheck`, `npm run build`, `cargo test --manifest-path src-tauri/Cargo.toml`). |
| 2026-06-23 | MCR-274 Smart semantic propagation implemented on `zack/mcr-274-smart-semantic-propagation`; verification passed (`npm test -- --run`, `npm run typecheck`, `npm run build`). |
| 2026-06-23 | MCR-275 Voice-learning loop implemented on `zack/mcr-275-voice-learning-loop`; verification passed (`npm test -- --run`, `npm run typecheck`, `npm run build`). |
| 2026-06-23 | MCR-276 Overlap detection across theses implemented on `zack/mcr-276-overlap-detection-across-theses`; verification passed (`npm test -- --run`, `npm run typecheck`, `npm run build`). |
| 2026-06-23 | MCR-277 Proof-dossier research automation implemented on `zack/mcr-277-proof-dossier-research-automation`; verification passed (`npm test -- --run`, `npm run typecheck`, `npm run build`). |
| 2026-06-23 | MCR-278 Corpus / golden-pairs few-shot implemented on `zack/mcr-278-corpus-golden-pairs-few-shot`; verification passed (`npm test -- --run`, `npm run typecheck`, `npm run build`). |
