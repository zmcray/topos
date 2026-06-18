# Topos

A workspace that makes a portfolio of in-flight theses legible and resumable over the staged writing factory, with a per-stage agent (**Cicero**) and a voice/AI-tells harness. Customer-zero (Zack); external is a deferred hypothesis.

## Identity

| Field | Value |
|-------|-------|
| Linear | https://linear.app/mcraygroup/project/topos-81f9d56f4dcc |
| GitHub | https://github.com/zmcray/topos |

**Latest PRD:** [Topos MVP](docs/strategy/2026-06-17-topos-mvp-prd.md) (v1, shipped 2026-06-17)
**Linear Project:** https://linear.app/mcraygroup/project/topos-81f9d56f4dcc
**Project Registry:** https://app.notion.com/p/382e3aa05a838185ac58c132ad7cf9e9
**Stage:** M3 Rigor started; MCR-272 eval runner implemented on `zack/mcr-272-eval-runner`, MCR-273 next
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

## Open before build

- Who builds it (Zack + AI coding assist, or a contractor) ... determines calendar risk.
- Build surface (desktop app vs local web server), editor library, agent integration, data-model relationship to the `_Factory` folders.

## Held line

Infrastructure for the buy-build-hold thesis engine, not a return to the retired software-products line. Must not metastasize into a SaaS that eats the pre-deal-one calendar. (Encoded as a Kill Condition in the PRD.)

## Current Status

M2 Yours implemented and in review: MCR-268 through MCR-271 are linked to PRs #2-#5, with local verification green and no residuals filed.

M3 Rigor started with MCR-272 Eval runner: deterministic local ship gate, 100-point depth lens, rubric-source detection, and repair guidance are implemented and locally verified. MCR-273 Dirty-flag propagation remains next in the M3 stack.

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
| 2026-06-18 | MCR-272 Eval runner implemented and verified on `zack/mcr-272-eval-runner`; includes deterministic ship gate, depth lens, rubric-source detection, repair list, and parser guard for root/factory rubric files. |
