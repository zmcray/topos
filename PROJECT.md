# Topos

A workspace that makes a portfolio of in-flight theses legible and resumable over the staged writing factory, with a per-stage agent (**Cicero**) and a voice/AI-tells harness. Customer-zero (Zack); external is a deferred hypothesis.

## Identity

| Field | Value |
|-------|-------|
| Linear | https://linear.app/mcraygroup/project/topos-81f9d56f4dcc |
| GitHub | none |

**Latest PRD:** [Topos MVP](docs/strategy/2026-06-17-topos-mvp-prd.md) (v1, shipped 2026-06-17)
**Linear Project:** https://linear.app/mcraygroup/project/topos-81f9d56f4dcc
**Project Registry:** https://app.notion.com/p/382e3aa05a838185ac58c132ad7cf9e9
**Stage:** M2 Yours in progress; MCR-268 context-aware stage agent build started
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

Scoped. PRD shipped to Linear with 10 MVP issues and 5 deferred backlog issues. Linear Initiative is manual-pending because the connector could not create initiatives in this session.

## Build Log

| Date | What happened |
|------|---------------|
| 2026-06-17 | Repo wired into build system. Linear: Topos. GitHub: none. |
| 2026-06-17 | Topos MVP PRD shipped to Linear: MCR-264 through MCR-278. Initiative: MANUAL-PENDING. |
| 2026-06-17 | M1 Legibility build started on `feat/m1-legibility`; CEO and engineering plan reviews cleared. |
| 2026-06-17 | M1 Legibility implemented and verified; plan archived at `docs/plans/archive/plan-2026-06-17-m1-legibility.md`. |
| 2026-06-17 | PR opened: https://github.com/zmcray/topos/pull/1. GitHub checks: none configured. |
| 2026-06-17 | MCR-268 Context-aware stage agent build started on `zack/mcr-268-context-aware-stage-agent`; plan reviews cleared in `docs/plans/plan-2026-06-17-context-aware-stage-agent.md`. |
