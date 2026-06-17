---
title: Topos MVP
product: topos
agent: cicero
mode: NEW
scope: project
type: hybrid
created: 2026-06-17
version: 1
status: shipped
council_mode: selective
linear_initiative: MANUAL-PENDING
linear_project: eb141d9c-7d27-4bee-9029-ae3b8dad39eb
linear_issues: [MCR-264, MCR-265, MCR-266, MCR-267, MCR-268, MCR-269, MCR-270, MCR-271, MCR-272, MCR-273, MCR-274, MCR-275, MCR-276, MCR-277, MCR-278]
project_registry: https://app.notion.com/p/382e3aa05a838185ac58c132ad7cf9e9
author: Zachary McRay
---

# Topos MVP ... PRD

> **Name locked (2026-06-17).** Product: **Topos**. Host agent: **Cicero**. Reusable building blocks: **topoi**. See Naming & Brand Architecture below.

## Press Release

**Topos ... where your arguments get built, not generated.**

Topos is a workspace for the theses you develop over weeks, not the ones you crank out in an afternoon. Every argument sits on a board showing where it is in the pipeline and where it overlaps with the others. Open one and its full context loads ... thesis sentence, argument spine, proof dossier, live decision log. At each stage Cicero, your resident rhetor, works alongside you with the depth of a research team and the speed of a fast editor, but the thinking stays yours. A voice harness catches the AI tells before you do, so the finished piece reads like you wrote it, because you did. You mark up the draft directly, leave notes, and lock it when it holds.

> "My thinking, my voice, with AI depth in the research and speed in the editing ... and none of the copy-pasted-chatbot smell." ... Zack McRay, McRay Group

## Naming & Brand Architecture

One self-reinforcing vocabulary, three words:

- **Topos** (the product). Greek *tópos*, "place." In rhetoric the *topoi* are the seats an argument is drawn from (Aristotle's *Topics*). The double meaning carries both halves of the product: a topos is the structural building block of an argument *and* "place" is the portfolio idea ... the place where your arguments live and you see where each sits.
- **Cicero** (the host agent). The patron saint of argument, who codified the parts of an oration (exordium, narratio, confirmatio, refutatio, peroratio). Cicero is the through-line rhetor who walks you through the stages; other personas (a cutter, a researcher, a red-teamer) are summoned for specific work, mirroring how the firm's existing personas (Caspian, Hagen, Luce, Mercer) are called onstage. As an in-product character, "Cicero" sidesteps the trademark/domain collisions (e.g., Meta's CICERO AI) that would have dogged it as a product brand.
- **topoi** (the building blocks). Lowercase. The reusable argument-moves and saved patterns that accumulate in the corpus ... "this argument is built from these topoi." Closes the loop: you build in *Topos*, *Cicero* guides you, your reusable moves are *topoi*.

This fits the firm's established split of products (places: Forge, Pulse, Atlas, Racconto) from personas (voices: Caspian, Hagen, Luce, Mercer). Optional flavor layers considered and deliberately left out of MVP to avoid over-building a mythology: a toggleable "Cicero Mode," and Ciceronian Latin names for the pipeline stages.

## Problem Statement

> Zack runs multiple living thesis arguments in parallel that drive McRay Group's strategic direction. He already has a working folder-based factory that produces high-quality papers, but it loses the portfolio. Today he can't see what theses exist, where each sits in the pipeline, how they overlap, or resume one cleanly with its context loaded ... the thinking gets stranded in markdown across scattered folders, and picking back up means hunting for the right file. With Topos, he opens one workspace, sees every thesis and exactly where he left it, resumes in seconds with full context, and writes inside a staged pipeline where an agent helps at each step and the prose stays unmistakably his.

## Mode

**Selective Expansion.** New build, but the methodology is already validated, so the baseline is "rebuild the working pipeline as a real app for customer-zero." Two high-leverage expansions are pulled forward (the portfolio board with resume-with-context, and the in-app drafting/markup canvas); everything else holds or defers. The binding constraint is Zack's calendar before deal one, so the ambition dial is set to push up only where the leverage is clear and the build cost is low.

## Strategic Fit

**Flywheel served:** Acquisitions / Holdco (thesis engine). Topos is infrastructure *for* the buy-build-hold thesis work, not a return to the retired software-products line. The papers it produces are the capital-raise memo, the sector-pick rationale, and the public Operator's Moment credibility writing ... the assets that determine whether the firm gets funded and sourced.

**Leverage hypothesis:** A legible, resumable thesis portfolio lowers the cost of keeping multiple strategic arguments alive at once, which is exactly the mode Zack is entering as the paper count grows. Faster resumption and a reliable voice gate mean more shipped thinking per hour, on the work that drives direction.

**Build vs buy:** No off-the-shelf tool combines staged argument-building, a context-aware agent per stage, a portfolio view, and an enforceable personal voice/AI-tells harness. Generic AI writing tools produce the exact "copy-pasted-chatbot smell" this product exists to eliminate. The methodology and rubric already exist as files; the build is the wrapper, and the wrapper is now cheap.

**Closed-loop signal:** Each paper run through Topos feeds the decision log and (later) the corpus, so the agent's help compounds. Customer-zero usage also tests, at zero external risk, whether the workflow is good enough that others would eventually pay for it.

## Features

| Feature | Status | Milestone | Linear |
|---|---|---|---|
| Thesis portfolio board (sidebar + cards by stage) | MVP | M1 | MCR-264 |
| Per-thesis stage pipeline + section nav (7 stations) | MVP | M1 | MCR-265 |
| Resume-with-context (open thesis, full context loads) | MVP | M1 | MCR-266 |
| Local folder = source of truth (files stay markdown) | MVP | M1 | MCR-267 |
| Context-aware stage agent (knows stage job + upstream) | MVP | M2 | MCR-268 |
| Drafting/markup canvas (scoped, on an editor library) | MVP | M2 | MCR-269 |
| Voice & rules harness (house AI-tells + your own) | MVP | M2 | MCR-270 |
| Auto-captured decision log (live per stage) | MVP | M2 | MCR-271 |
| Eval runner (binary ship-gate + 100-pt depth lens) | MVP | M3 | MCR-272 |
| Dirty-flag propagation (upstream edit flags downstream) | MVP | M3 | MCR-273 |
| Smart semantic propagation (which beat a change breaks) | Defer | - | MCR-274 |
| Voice-learning loop (app learns and updates voice file) | Defer | - | MCR-275 |
| Overlap detection across theses | Defer | - | MCR-276 |
| Proof-dossier research automation | Defer | - | MCR-277 |
| Corpus / golden-pairs few-shot | Defer | - | MCR-278 |
| From-scratch Proof-grade editor | Kill | - | - |
| External / multi-user / accounts | Kill | - | - |

## Success Criteria

**Quantitative:**
- All current living theses (the 3-4 active + any new) are loaded into Topos within 2 weeks of M1.
- Resume-to-writing in under 90 seconds from opening the app, versus minutes of folder-hunting today.
- 100% of new thesis work happens in Topos, not the old folder system, within 30 days of M2.

**Qualitative:**
- Zack stops losing theses and stops hunting for the right markdown file.
- Finished prose clears the voice gate with zero AI-tells before Zack reads it.
- Topos becomes "where I think and write," not another tool that gets abandoned after a week.

**Leverage realized:**
- Net-positive writing throughput on direction-driving papers, with no net-negative impact on the acquisition and F&F-raise calendar (the binding constraint).

## Kill Conditions

We stop building if any of the following hold:

- Zack reverts to the old folder system for any new paper within 30 days of M1 (the switch-cost assumption failed).
- M1 does not ship within a focused build window and starts slipping repeatedly (signal it is harder than the collapsed-build-cost premise assumed).
- Build work materially delays the F&F capital-raise memo or the sector pick (the opportunity-cost tradeoff went the wrong way ... this is the one Red Team finding that survives and it is encoded here on purpose).

## Out of Scope

- External users, accounts, authentication, multi-tenant anything.
- Mobile / native apps (single primary surface for MVP).
- Overlap intelligence across theses.
- Semantic propagation diffing (which specific beat a spine change invalidates).
- The voice-learning loop (a voice file that auto-updates from your writing).
- Research automation (auto research-for/against, source scraping, verification).
- A from-scratch rich-text editor.

## Tradeoffs / What We're Giving Up

**Chosen approach:** A (skin the existing factory) as the foundation, sequencing toward B (purpose-built), with two B-grade pieces pulled forward into MVP ... the portfolio board with resume-with-context, and the drafting/markup canvas. Reason: those two are exactly what the folder system cannot do and exactly the pain named, so they are the wedge, not polish.

**Alternatives not taken:**
- **Approach B (full purpose-built workspace):** would have given the richest data model, custom editor, voice-learning, and overlap intelligence up front. Parked for the calendar; sequenced toward, not abandoned.
- **Approach C (the cockpit, not the word processor ... lateral):** would have skipped the editor entirely and used an existing tool's graph for overlap. Rejected because Zack does not use Obsidian (the premise the lateral rested on) and wants to mark up his own prose on one unified surface. C's overlap-via-graph idea is donated as the model for the deferred overlap feature.

**What this version is deliberately NOT:**
- Not an external SaaS, not a general-purpose writing tool, not overlap intelligence, not a custom editor. Each boundary trades reach and polish for a calendar-safe build that ships.

**Strongest argument against this shape:**
- Without overlap detection and the voice-learning loop, is Topos "just a nicer folder system"? The answer rests on three things the folder system genuinely cannot do ... resume-with-context, the in-stage agent, and an enforceable voice gate ... but this is the live minority view and it should be re-tested after M1 ships.

**What we lose by the key cuts:**
- *Overlap detection:* lose the "see how they overlap" view Zack asked for. Bet: at 3-4 theses he can eyeball it.
- *Semantic propagation:* lose auto-detection of which beat a change breaks; the dirty-flag makes re-checking manual.
- *Voice-learning loop:* lose the self-improving voice file; the static `ai-tells.md` harness covers most of the value now.
- *Research automation:* research stays as manual as it is today.
- *Corpus few-shot:* lose compounding agent quality until enough papers have run through the app.

**Red Team adjudication:** The Red Team's core prescription (a 2-week no-code validation gate living inside Obsidian's graph) was rejected ... the Obsidian premise is dead (Zack no longer uses it) and the portfolio pain is already known firsthand. Its one premise-independent point, opportunity cost against the acquisition and raise, is preserved here and encoded as a Kill Condition rather than a build gate.

## Dependencies

**Hard dependencies** (cannot ship without):
- Anthropic API access with adequate rate limits for stage-agent and eval calls ... [status: available].
- A rich-text/markdown editor library for the scoped drafting canvas (TipTap/ProseMirror, CodeMirror, or Lexical) ... [status: not selected].
- A local file-access model (desktop app or local server) since the folder is the source of truth ... [status: not decided].

**Soft dependencies** (harder without, but possible):
- The existing Claude skills (Luce, thesis-eval) and the `RUBRIC.md` / `RUBRIC-ARGUMENT.md` / `ai-tells.md` / `voice-and-style.md` files, wrapped as the stage agents and the voice/eval config.
- The existing `_Factory` folder structure as the initial data model to read and write.

**Assumptions** (if broken, trigger Kill Conditions):
- Zack actually switches from the folder system to Topos for new work.
- The build is calendar-safe with AI coding assistants and/or a contractor.
- Base-model quality on thesis-grade argument help and grading is at or above what the current skills already deliver.

## Feature Details

### Thesis portfolio board
**Description:** A left sidebar listing all theses, plus a board/cards view showing each thesis and its current stage in the pipeline. The home screen that makes the portfolio legible at a glance.
**Cagan Risk Assessment:**
- **Value:** High need, low risk. Directly answers "what am I running and where does it sit."
- **Usability:** Low risk. Familiar board/sidebar pattern.
- **Feasibility:** Low risk. Reads stage state from the folder structure.
- **Viability:** Low risk. Cheap to build, central to the wedge.

### Per-thesis stage pipeline + section nav
**Description:** Click a thesis and its sections drop down (capture, premise/spine, beats, proof, draft, eval, signed-off). Navigate directly to any station; see what is done and what is next.
**Cagan Risk Assessment:**
- **Value:** High. The structural spine of the whole UI.
- **Usability:** Low risk. Maps to the 7 stations Zack already thinks in.
- **Feasibility:** Low risk. Folder-to-UI mapping.
- **Viability:** Low risk.

### Resume-with-context
**Description:** Opening a thesis loads its full working context ... thesis sentence, argument spine, locked beats, proof dossier, and the most recent decisions ... so Zack is back in the work without reassembling state.
**Cagan Risk Assessment:**
- **Value:** High. This is the pain, in one feature.
- **Usability:** Medium. The risk is showing the *right* context without clutter.
- **Feasibility:** Medium. Requires assembling and rendering several artifacts coherently.
- **Viability:** Low risk.

### Local folder = source of truth
**Description:** Topos works in a folder on the computer. Files stay as markdown; the app is a layer over them, not a replacement store. No lock-in, full portability, and the existing `_Factory` content opens directly.
**Cagan Risk Assessment:**
- **Value:** High (explicit requirement; trust and portability).
- **Usability:** Low risk once the access model is chosen.
- **Feasibility:** Medium. Drives the desktop-vs-local-server decision (see Open Questions).
- **Viability:** Low risk.

### Context-aware stage agent
**Description:** At each stage, an agent that knows the stage's job and the upstream artifacts (the spine for beat-locking, the beats for drafting, etc.) and helps the way the live Caspian/Luce sessions do. Wraps the existing skills.
**Cagan Risk Assessment:**
- **Value:** High. "The agent there with each step, like we do here."
- **Usability:** Medium. Risk is the agent feeling generic if it does not actually load stage context.
- **Feasibility:** Medium. Agent orchestration with per-stage prompts and artifact context.
- **Viability:** Medium. Token cost per session worth monitoring.

### Drafting/markup canvas (scoped)
**Description:** A writing surface for the prose stage where Zack drafts, marks up inline, leaves notes, and accepts or rejects agent edits. Built on an existing editor library, not from scratch.
**Cagan Risk Assessment:**
- **Value:** High. The unified write-and-mark-up surface; no external editor he would otherwise use.
- **Usability:** Medium. Editor UX is familiar, but the agent-edit accept/reject flow needs care.
- **Feasibility:** Medium (scoped). High if built from scratch ... hence the scope constraint.
- **Viability:** Medium. The most build cost in the MVP; controlled by leaning on a library.

### Voice & rules harness
**Description:** House rules (the `ai-tells.md` patterns and `voice-and-style.md` bans) plus Zack's own added rules, enforced at draft time and in the eval. Catches AI tells before Zack reads the prose.
**Cagan Risk Assessment:**
- **Value:** High. The core differentiation ("none of the copy-pasted-chatbot smell").
- **Usability:** Low-medium. Surfacing flags without nagging.
- **Feasibility:** Medium. Config plus a check; reuses existing files.
- **Viability:** Low risk. Cheap relative to its differentiation value.

### Auto-captured decision log
**Description:** Live per-stage decision capture (the `DECISIONS.md` discipline), appended as decisions land during agent sessions. Feeds resume-with-context and, later, the corpus.
**Cagan Risk Assessment:**
- **Value:** Medium-high. The training signal and a key input to clean resumption.
- **Usability:** Low risk if capture is automatic and unobtrusive.
- **Feasibility:** Medium. Requires the agent to emit decisions reliably.
- **Viability:** Low risk.

### Eval runner (binary + depth lens)
**Description:** Run the binary ship-gate rubric every iteration (pass/fail per assertion with evidence) and the 100-point depth-argument lens at milestones. Surfaces what to fix, not just a score.
**Cagan Risk Assessment:**
- **Value:** High. The "lock it when it holds" gate; reuses the validated rubrics.
- **Usability:** Medium. Presenting assertion-level results clearly.
- **Feasibility:** Medium. LLM-graded rubric machinery; the depth lens is a second rubric on the same engine.
- **Viability:** Low-medium. Depth-lens runs are heavier; gated to milestones.

### Dirty-flag propagation
**Description:** Any edit to an upstream artifact (thesis sentence, spine, beats) flags the downstream stages "needs review." Not semantic diffing ... a dirty-flag that honors "changes felt downstream" at near-zero cost.
**Cagan Risk Assessment:**
- **Value:** Medium-high. Addresses the documented stale-beats failure mode cheaply.
- **Usability:** Medium. Risk of false-flag fatigue if over-applied.
- **Feasibility:** Low risk in the dirty-flag form.
- **Viability:** Low risk.

## Deferred Features

| Feature | Why Deferred | Target Milestone |
|---|---|---|
| Smart semantic propagation | Hard to do well, easy to do annoyingly; dirty-flag covers the need for now | Post-MVP |
| Voice-learning loop | Static harness covers ~80%; needs months of prose to learn from | Post-MVP |
| Overlap detection across theses | At 3-4 theses, eyeballing suffices; pain is find-and-resume, not overlap | Post-MVP |
| Proof-dossier research automation | Meaty build; research works manually today | Post-MVP |
| Corpus / golden-pairs few-shot | Needs volume of signed papers to matter; only one golden pair exists | Post-MVP |

## Killed Features

| Feature | Why Killed |
|---|---|
| From-scratch Proof-grade editor | Months of work; building on a library delivers the surface without becoming an editor company |
| External / multi-user / accounts | Customer-zero only; building for hypothetical others now contradicts the locked strategy. If the external case proves out, it is a new PRD |

## Milestones

**M1 ... Legibility**
- Thesis portfolio board
- Per-thesis stage pipeline + section nav
- Resume-with-context
- Local folder = source of truth
End-state: every thesis is visible, navigable, and resumable with full context. Useful even if nothing else ships.

**M2 ... Yours**
- Context-aware stage agent
- Drafting/markup canvas (scoped)
- Voice & rules harness
- Auto-captured decision log
End-state: Zack writes inside Topos with an agent at each stage and a voice gate that keeps the prose his.

**M3 ... Rigor**
- Eval runner (binary + depth lens)
- Dirty-flag propagation
End-state: drafts are graded against the validated rubrics and upstream changes reliably flag downstream work.

## Open Questions

- **Build surface:** desktop app (Electron/Tauri) or a local web server? The folder-as-source-of-truth requirement pushes toward local file access.
- **Who builds it:** Zack with AI coding assistants, or a contractor? This determines pace and the calendar risk the Kill Conditions guard against.
- **Editor library:** TipTap/ProseMirror, CodeMirror, or Lexical for the scoped canvas?
- **Agent integration:** reuse the Claude Agent SDK / existing skills (Luce, thesis-eval) as the stage agents, or a custom integration?
- **Data model relationship:** does Topos read and write the existing `_Factory` files directly, or keep its own store that exports to them?
- **Name:** "Topos" is a working placeholder.

## Decision Log

### 2026-06-17 ... initial creation
- **Audience locked as:** customer-zero (Zack), external as a deferred, untested hypothesis. He chose "external eventually," but every articulated pain was personal; type set to hybrid, internal-first.
- **Premise challenge outcome:** premise survived but the wedge moved ... the folder system fails at the *portfolio* (legibility, resume, overlap), not at the writing mechanics, which already work. Strategic-fit tension (software-products line was retired) resolved: the papers are the thesis engine, so Topos is infrastructure for buy-build-hold, not a competing venture, on the condition it does not metastasize into a SaaS that eats the pre-deal-one calendar.
- **Press release iteration:** v3 locked. v1 over-weighted the workspace/legibility; Zack corrected to elevate the voice/anti-AI-tell harness ("your thinking, your voice, AI depth in research and speed in editing"). Final headline: "where your arguments get built, not generated."
- **Council mode:** Selective Expansion. Baseline = skin the working pipeline; cherry-picks = board+resume and drafting canvas.
- **Approach chosen:** A (skin the factory) sequencing toward B, with two B-grade cherry-picks pulled forward. Lateral C (cockpit, no editor) rejected ... Obsidian premise dead, unified markup surface wanted. B parked for the calendar.
- **Cut revision:** the 100-point depth-eval lens was initially Killed-from-MVP, then restored to MVP at Zack's push ... it grades mechanism and logical necessity (the point of a thesis argument) and shares the binary runner's machinery, so the feasibility cost is low.
- **Killed:** from-scratch editor (*what we lose:* nothing material; a library delivers the surface); external/multi-user (*what we lose:* nothing now; out of strategy scope).

### 2026-06-17 ... Red Team pass
- **Finding held (rejected prescription):** Red Team urged a 2-week no-code validation gate living in Obsidian's graph before building. Held/rejected because the Obsidian premise is dead (Zack no longer uses it) and the portfolio pain is already known firsthand. Logged so the path is recoverable.
- **Finding accepted (encoded, not gated):** opportunity cost against the acquisition and F&F raise is real and premise-independent. Preserved as a Tradeoffs note and a Kill Condition rather than a build gate.
- **Finding pushed back:** Red Team said cut both the drafting canvas and the voice harness as over-attachments. Pushed back ... it was blind to the real `ai-tells.md` system (voice harness is differentiation, not attachment) and assumed a fallback editor exists (it does not; Zack uses no external markup surface). Both held in MVP, canvas scoped to a library.
- **What everyone missed:** the Red Team named the calendar/opportunity-cost risk most sharply; it was the same flag raised in Phase 2, now on the record as a Kill Condition.

### 2026-06-17 ... naming locked
- **Product renamed Spine → Topos.** "Spine" was always a placeholder.
- **Brand architecture locked:** Topos (product) + Cicero (host agent) + topoi (reusable building blocks). Rationale: Topos's double meaning (seat-of-argument + place-your-arguments-live) fits both halves of the product; Cicero as an in-product persona keeps the conceptual power of the name while sidestepping the external trademark/domain collisions (Meta's CICERO AI) that ruled it out as a product brand. Fits the firm's existing product-vs-persona naming split.
- **Considered and deferred:** "Cicero Mode" toggle and Latin stage names ... held out of MVP to avoid an over-built mythology (Jobs/focus).

## References

- The `_Factory` system: `01-mcray-group/00-thesis/papers/_Factory/` (README, RUBRIC.md, RUBRIC-ARGUMENT.md, FACTORY-LEARNINGS.md, PAPER_TEMPLATE/, _corpus/).
- Voice surface: `00_Context/voice-and-style.md` and `00_Context/ai-tells.md`.
- Firm strategy: `00_Context/McRayGroup.md`, `00_Context/about-me.md`.
- Golden pair: `_Factory/_corpus/golden-pairs/absorption-gap/`.
