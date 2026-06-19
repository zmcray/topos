---
title: Topos Native Block Workspace
product: topos
agent: cicero
mode: EXPAND
scope: project
type: hybrid
created: 2026-06-19
version: 1
status: shipped
council_mode: selective
linear_initiative: MANUAL-PENDING
linear_project: eb141d9c-7d27-4bee-9029-ae3b8dad39eb
linear_issues: [MCR-279, MCR-280, MCR-281, MCR-282, MCR-283, MCR-284, MCR-285, MCR-286, MCR-287, MCR-288, MCR-289, MCR-290]
project_registry: https://app.notion.com/p/382e3aa05a838185ac58c132ad7cf9e9
author: Zachary McRay
references:
  - docs/strategy/2026-06-17-topos-mvp-prd.md
---

# Topos Native Block Workspace ... PRD

## Press Release

**Topos becomes the place thesis work starts.**

Topos no longer assumes a clean folder already maps to the argument pipeline. Zack can start a thought directly in Capture, Premise, Beats, Proof, or Draft, and Topos files it to the right markdown artifact behind the scenes. Each block carries both its workflow stage and its argument role: thesis, reason, warrant, evidence, counterargument, rebuttal, caveat, or stakes. If he points Topos at a messy folder, it parses the docs into usable blocks, keeps their source trail, and lets those blocks move into the right stage and spine slot. Cicero then works on real argument material, not brittle file-name guesses.

> "I can start in Topos, pull a loose thought into beats, send a weak beat back to premise, and see whether the argument has a thesis, proof burden, strongest objection, and answer before I start polishing prose."

## Problem Statement

Zack needs Topos to be the native workbench for thesis development because the current app is still too dependent on file and folder mapping. Today, imported docs get classified by rough keyword heuristics, and stage work is treated like whole-file placement. With a native block workspace, Zack creates and moves blocks by argument function, while Topos handles the canonical markdown persistence underneath. The product truth is not just "this text belongs to Proof"; it is "this text is evidence for Beat 2" or "this text is the strongest objection the spine must answer."

## Mode

**Selective Expansion.** The core MVP shipped enough shell to expose the real next constraint: stage-native work units. We pull the block workspace forward before live agent writes, but keep web deployment, research automation, overlap intelligence, and voice learning deferred.

## Strategic Fit

**Flywheel served:** Acquisitions / Holdco thesis engine.

**Leverage hypothesis:** Topos becomes useful only when it reduces the cost of starting, sorting, and resuming argument work. A block layer turns the current stage UI into a real writing substrate and gives Cicero safe, inspectable units to act on. A structured spine turns those units into an argument instead of a pile of notes.

**Build vs buy:** Generic editors can store blocks, and generic AI tools can chat over text. Neither gives Zack a staged argument pipeline with local markdown persistence, voice/eval gates, and a resident rhetor that can move material through Capture, Premise, Beats, Proof, and Draft while tracking the argument role each block plays.

**Closed-loop signal:** Every block assignment, rewrite, promotion, role change, spine-slot fill, and stage move becomes structured signal for Cicero and the eventual corpus.

**Pull-in semantics:** Imported source documents are raw material. When Zack pulls a source block into Premise, Beats, Proof, or Draft, Topos creates an editable working block in the target stage and preserves provenance back to the original source. The imported source text is not silently deleted, moved, or rewritten.

## Argument Spine Contract

Cicero's classical structure is the shape of the finished argument; Topos stages are the process for building it. The app should not rename the pipeline into Latin rhetorical parts. It should make the spine a first-class artifact that later stages can inspect, preserve, and repair.

The `Premise / Spine` stage should produce a structured spine with these slots:

- **Live question:** the problem or question the argument answers.
- **Stakes:** why this argument matters now.
- **Thesis:** the claim in one sentence.
- **Because chain:** the causal or logical chain that carries the thesis.
- **Necessary beats:** the claims the reader must accept, in order.
- **Proof burden:** what must be shown for the thesis to hold.
- **Strongest objection:** the serious counterargument.
- **Answer / refutation:** why the thesis survives the objection.
- **Boundaries:** what this argument is not claiming.
- **So what:** what changes if the thesis is true.

Blocks should carry an `argumentRole` in addition to their `stage`:

```ts
type ArgumentRole =
  | "question"
  | "context"
  | "thesis"
  | "reason"
  | "warrant"
  | "evidence"
  | "counterargument"
  | "rebuttal"
  | "caveat"
  | "stakes"
  | "draft-prose";
```

This keeps M4 from becoming "blocks in buckets." A block is not merely in `proof`; it is evidence for a specific beat, a warrant that connects evidence to a claim, or a counterargument that the spine must answer.

## Features

| Feature | Status | Milestone | Linear |
|---|---|---|---|
| Native stage block + argument-role model | MVP | M4 Native Block Workspace | [MCR-279](https://linear.app/mcraygroup/issue/MCR-279/native-stage-block-argument-role-model) |
| Create blocks inside Topos | MVP | M4 Native Block Workspace | [MCR-280](https://linear.app/mcraygroup/issue/MCR-280/create-blocks-inside-topos) |
| Move and assign blocks across stages | MVP | M4 Native Block Workspace | [MCR-281](https://linear.app/mcraygroup/issue/MCR-281/move-and-assign-blocks-across-stages) |
| Canonical markdown persistence | MVP | M4 Native Block Workspace | [MCR-282](https://linear.app/mcraygroup/issue/MCR-282/canonical-markdown-persistence) |
| Import parser and unsorted intake | MVP | M4 Native Block Workspace | [MCR-283](https://linear.app/mcraygroup/issue/MCR-283/import-parser-and-unsorted-intake) |
| Block provenance and decision trail | MVP | M4 Native Block Workspace | [MCR-284](https://linear.app/mcraygroup/issue/MCR-284/block-provenance-and-decision-trail) |
| Local provider and key configuration | MVP | M5 Cicero Live Loop | [MCR-285](https://linear.app/mcraygroup/issue/MCR-285/local-provider-and-key-configuration) |
| Streaming Cicero chat with stage context | MVP | M5 Cicero Live Loop | [MCR-286](https://linear.app/mcraygroup/issue/MCR-286/streaming-cicero-chat-with-stage-context) |
| Cicero structured action proposals | MVP | M5 Cicero Live Loop | [MCR-287](https://linear.app/mcraygroup/issue/MCR-287/cicero-structured-action-proposals) |
| Approved agent writes to blocks and artifacts | MVP | M5 Cicero Live Loop | [MCR-288](https://linear.app/mcraygroup/issue/MCR-288/approved-agent-writes-to-blocks-and-artifacts) |
| Tauri local app packaging | MVP | M6 Dogfood Packaging | [MCR-289](https://linear.app/mcraygroup/issue/MCR-289/tauri-local-app-packaging) |
| Real workspace dogfood pass | MVP | M6 Dogfood Packaging | [MCR-290](https://linear.app/mcraygroup/issue/MCR-290/real-workspace-dogfood-pass) |
| Web deployment | Kill | - | - |
| Autonomous background agent writes | Kill | - | - |

## Success Criteria

**Quantitative:**
- Zack can create a new thesis and add at least 10 blocks across Capture, Premise, Beats, Proof, and Draft without manually touching the filesystem.
- Every created or imported block has a stage and argument role, with unclear imports marked low-confidence instead of overclassified.
- A thesis can expose a structured spine with live question, stakes, thesis, because chain, proof burden, strongest objection, answer, boundaries, and so-what slots.
- At least 1 messy imported folder produces an Unsorted/Capture intake view with block provenance intact.
- 100% of stage-native blocks persist to readable markdown files after app restart.
- Cicero can propose at least 3 structured actions on selected blocks, with user approval before any write.
- A local packaged app opens the real thesis workspace without running the dev command.

**Qualitative:**
- Zack thinks in stages and blocks, not in folders.
- Zack can see whether the argument is structurally complete before drafting prose.
- Pulling material from Capture to Beats, or Beats back to Premise, feels like argument work rather than file management.
- Cicero feels grounded because it acts on selected blocks with clear stage context.

**Leverage realized:**
- Topos becomes usable for daily thesis work before any hosted deployment exists.

## Kill Conditions

We stop or re-cut this milestone set if any of the following hold:

- M4 turns into a general-purpose block database instead of a staged writing workspace with argument roles and a structured spine.
- Canonical markdown persistence becomes lossy, opaque, or hard to inspect outside Topos.
- Cicero cannot produce structured actions that are reviewable before writes.
- Packaging work distracts from making one real thesis flow through the app end-to-end.

## Out of Scope

- Hosted web deployment.
- Multi-user accounts or sync.
- Research automation.
- Overlap detection across theses.
- Voice-learning loop.
- Smart semantic propagation beyond basic block movement and existing dirty-flag direction.
- Fully autonomous background writes.
- Non-markdown document import beyond basic text extraction from supported local files.

## Tradeoffs / What We're Giving Up

**Chosen approach:** A native block workspace sequenced before live Cicero writes. Reason: agent actions need a safe unit of work. Blocks give Cicero something concrete to classify, rewrite, promote, and persist. The key product correction is that blocks must be typed by argument role, not only by stage.

**Alternatives not taken:**
- **Wire Cicero directly into the current stage artifacts:** faster path to a chat demo, but it would harden the wrong abstraction around file-name mapping.
- **Deploy a hosted app now:** would force auth, file access, sync, and security questions before customer-zero usage is real.
- **Build a full knowledge graph:** would improve long-term overlap intelligence, but it misses the immediate writing workflow. The spine is the smaller, sharper model: enough structure to build and evaluate an argument without turning Topos into graph software.

**What this version is deliberately NOT:**
- Not a general note app, not a database-first block editor, and not a deployed SaaS.

**Strongest argument against this shape:**
- A block layer could become infrastructure drag if it over-models the work. The constraint is that every block feature must serve moving thesis material through the argument pipeline or proving the spine.

**What we lose by the key cuts:**
- *Web deployment:* lose easy access from other devices, but avoid premature file/security work.
- *Research automation:* proof gathering stays manual, but the proof stage gets a better substrate first.
- *Overlap detection:* cross-thesis intelligence waits until blocks are reliable.
- *Autonomous writes:* agent speed is lower, but trust is higher.

**Red Team adjudication:** The strongest Red Team critique is that "blocks" can become a product sinkhole. Accepted. The PRD constrains M4 to stage-native blocks and markdown persistence only. Rejected critique: skip M4 and wire Cicero first. That creates a more impressive demo but gives the agent unsafe write targets.

## Dependencies

**Hard dependencies:**
- Existing Tauri local file access and workspace scanner.
- Canonical stage vocabulary: Capture, Premise, Beats, Proof, Draft, Eval, Signed-off.
- Structured argument spine vocabulary: live question, stakes, thesis, because chain, necessary beats, proof burden, strongest objection, answer/refutation, boundaries, so-what.
- Existing save/append write guards in Rust.
- Existing Cicero stage context composer.

**Soft dependencies:**
- Existing `DECISIONS.md` append pattern.
- Existing eval and voice harness as downstream consumers of stage artifacts.
- Real `_Factory` thesis workspace for dogfood testing.

**Assumptions:**
- Most future work starts inside Topos.
- Imported folders are a compatibility path, not the default product spine.
- Markdown remains the durable source of truth.
- A local desktop app is enough for customer-zero usage.

## Feature Details

### Native stage block + argument-role model

**Description:** Introduce a typed block model for thesis material. Blocks have IDs, stage assignment, argument role, optional spine-slot or beat linkage, content, source metadata, order, status, confidence, and timestamps. Stage and argument role are the product truth; folders and files are persistence.

**Cagan Risk Assessment:**
- **Value:** High. Fixes the wrong abstraction exposed by dogfooding and prevents the block layer from becoming untyped notes.
- **Usability:** Medium. Must feel like writing, not database management.
- **Feasibility:** Medium. Requires parser and persistence changes across TS and Rust.
- **Viability:** High. Necessary before safe agent writes.

### Create blocks inside Topos

**Description:** Add block creation controls inside each stage so new work starts in Topos. A block created in Beats is a beat candidate; a block created in Proof is a proof point. Creation should offer role-aware defaults: thesis in Premise, reason in Beats, evidence or warrant in Proof, counterargument or rebuttal where relevant.

**Cagan Risk Assessment:**
- **Value:** High. Matches the expected default workflow.
- **Usability:** Medium-low risk. The creation surface should be minimal and fast.
- **Feasibility:** Medium. Needs UI, state, and markdown persistence.
- **Viability:** High. Keeps Topos from being only an importer.

### Move and assign blocks across stages

**Description:** Let users reassign blocks across Capture, Premise, Beats, Proof, and Draft and revise their argument roles. A loose thought can move from Capture to Beats; a weak beat can move back to Premise; an objection discovered during Proof can become the spine's strongest objection. Imported source blocks use pull-in semantics: the working block can change inside the target stage while the source document remains intact.

**Cagan Risk Assessment:**
- **Value:** High. This is the core argument-shaping behavior.
- **Usability:** Medium. Must avoid ambiguity between move, duplicate, and reference.
- **Feasibility:** Medium. Requires stable ordering and persistence semantics.
- **Viability:** High. Gives Cicero a safe action vocabulary and makes role changes auditable.

### Canonical markdown persistence

**Description:** Persist stage-native blocks into readable markdown artifacts such as `capture.md`, `premise.md`, `beats.md`, `proof.md`, `draft.md`, and `DECISIONS.md`. The structured spine should persist in readable markdown inside `premise.md` or `spine.md`; block role metadata should remain inspectable and recoverable without trusting an opaque app database. The filesystem follows the workflow.

**Cagan Risk Assessment:**
- **Value:** High. Preserves local-first trust.
- **Usability:** Low risk if invisible and inspectable.
- **Feasibility:** Medium-high. Existing write guards help, but multi-block writes need care.
- **Viability:** High. Prevents lock-in and keeps Topos honest.

### Import parser and unsorted intake

**Description:** Parse arbitrary markdown folders into blocks. Imported material lands in Unsorted or Capture with confidence and source trail instead of pretending file names perfectly map to stages. The parser should infer argument roles conservatively and mark ambiguous material as low-confidence for Cicero or Zack to classify.

**Cagan Risk Assessment:**
- **Value:** Medium-high. Important compatibility path.
- **Usability:** Medium. Classification confidence must not overclaim.
- **Feasibility:** Medium. Markdown blocks are tractable; other document formats stay out of scope.
- **Viability:** Medium-high. Helps onboarding old work without overbuilding.

### Block provenance and decision trail

**Description:** Preserve source path, heading path, and line ranges for imported blocks. Append decisions when blocks are pulled into a stage, promoted, moved, role-changed, spine-linked, rewritten, or accepted from Cicero.

**Cagan Risk Assessment:**
- **Value:** Medium-high. Makes block movement auditable.
- **Usability:** Low-medium. Provenance should be visible on demand, not noisy.
- **Feasibility:** Medium. Line ranges and heading paths need parser support.
- **Viability:** High. Feeds resume context and future corpus.

### Local provider and key configuration

**Description:** Add local settings for agent provider and API key. Keep secrets local and out of markdown artifacts.

**Cagan Risk Assessment:**
- **Value:** High. Required for live Cicero.
- **Usability:** Low risk. Simple settings surface.
- **Feasibility:** Medium. Needs secure local storage decision.
- **Viability:** High. No hosted backend required.

### Streaming Cicero chat with stage context

**Description:** Wire real Cicero chat to the existing stage context, structured spine, and selected blocks, with streaming responses in the stage workspace.

**Cagan Risk Assessment:**
- **Value:** High. Makes Cicero real.
- **Usability:** Medium. Responses must stay tied to selected material.
- **Feasibility:** Medium. Requires provider client and streaming UI.
- **Viability:** Medium-high. Token cost remains local/customer-zero.

### Cicero structured action proposals

**Description:** Cicero returns structured proposals such as classify block, set argument role, fill a spine slot, promote to stage, rewrite as premise, turn capture into beats, attach proof to beat, or turn an objection into a rebuttal requirement.

**Cagan Risk Assessment:**
- **Value:** High. Moves Cicero from chat to collaborator.
- **Usability:** Medium. Proposal review must be clear and reversible.
- **Feasibility:** Medium-high. Needs typed action schema and validation.
- **Viability:** High. Keeps agent actions bounded.

### Approved agent writes to blocks and artifacts

**Description:** Cicero cannot mutate files directly. It proposes a structured write; Zack accepts or rejects; Topos validates stage, argument role, spine linkage, and persistence target before writing.

**Cagan Risk Assessment:**
- **Value:** High. Trust boundary for the whole agent layer.
- **Usability:** Medium. Approval flow must be quick.
- **Feasibility:** Medium. Builds on existing proposal and decision capture patterns.
- **Viability:** High. Avoids unsafe autonomous writes.

### Tauri local app packaging

**Description:** Enable local app bundling and produce a `.app` for daily use on Zack's machine.

**Cagan Risk Assessment:**
- **Value:** Medium-high. Lowers daily open cost.
- **Usability:** High. App opens without command line.
- **Feasibility:** Medium. Tauri config, icons, signing/notarization choices.
- **Viability:** High. Supports dogfooding without web deployment.

### Real workspace dogfood pass

**Description:** Point the packaged app at the real thesis workspace and run one live thesis through block creation, movement, argument-role changes, structured spine work, Cicero proposals, draft persistence, and eval.

**Cagan Risk Assessment:**
- **Value:** High. Tests whether Topos is actually usable.
- **Usability:** High signal.
- **Feasibility:** Medium. Requires M4 and M5 working enough together.
- **Viability:** High. Prevents polish without usage.

## Killed Features

| Feature | Why Killed |
|---|---|
| Web deployment | Wrong next surface. Topos needs local file access and customer-zero use before hosted complexity. |
| Autonomous background agent writes | Trust boundary is not earned yet. Cicero proposes; Zack approves; Topos writes. |

## Milestones

**M4 ... Native Block Workspace**
- Native stage block + argument-role model
- Structured argument spine template
- Create blocks inside Topos
- Move and assign blocks across stages
- Canonical markdown persistence
- Import parser and unsorted intake
- Block provenance and decision trail
End-state: Topos is where thesis material starts, moves, gains an argument role, fills or challenges the spine, and persists cleanly.

**M5 ... Cicero Live Loop**
- Local provider and key configuration
- Streaming Cicero chat with stage context
- Cicero structured action proposals
- Approved agent writes to blocks and artifacts
End-state: Cicero can help classify, role-tag, rewrite, promote, spine-link, and file blocks with user approval.

**M6 ... Dogfood Packaging**
- Tauri local app packaging
- Real workspace dogfood pass
End-state: Zack opens Topos as a local app and uses it on a real thesis without the dev server ritual.

## Open Questions

- Should block moves preserve a visible source badge in the target stage, or only in block metadata?
- Should argument roles be visible as chips on every block, or only when filtering/inspecting?
- Should the structured spine live inside `premise.md`, a separate `spine.md`, or both with one canonical source?
- Should each stage persist as one markdown file per thesis, or should draft remain a separate richer artifact?
- Should imported blocks default to Unsorted or Capture?
- Which provider is first for Cicero: OpenAI, Anthropic, or a local abstraction that can switch?
- How much signing/notarization is needed for a customer-zero `.app`?

## Decision Log

### 2026-06-19 ... expansion creation
- **Mode:** EXPAND. Builds on Topos MVP v1, but the next theme is new: native blocks before live agent writes.
- **Problem correction:** file and folder mapping is not the product truth. Stage-native blocks are the product truth; markdown files are persistence.
- **Default workflow locked:** most work starts in Topos. Import is a compatibility path for messy existing folders.
- **Pull-in semantics locked:** imported docs remain raw source material; moving material into a stage creates an editable working block with provenance, not a destructive source-file move.
- **Sequence locked:** M4 Native Block Workspace, then M5 Cicero Live Loop, then M6 Dogfood Packaging.
- **Deployment decision:** no hosted web deploy yet. Local desktop packaging comes after the block and agent loop is useful.
- **Red Team accepted:** blocks can become a product sinkhole. Constraint added: every block feature must serve moving thesis material through the argument pipeline.
- **Red Team held:** wire Cicero before blocks. Held because it gives the agent unsafe write targets and hardens the wrong abstraction.

### 2026-06-19 ... argument-spine correction
- **Spine model sharpened:** Topos stages remain the build process, but the finished argument shape is represented by a structured spine: live question, stakes, thesis, because chain, necessary beats, proof burden, strongest objection, answer/refutation, boundaries, and so-what.
- **Block model sharpened:** blocks carry both `stage` and `argumentRole`. A proof block is not just "in Proof"; it should be evidence for a beat, a warrant, a counterargument, or another explicit role.
- **Product implication:** M4 should not ship as generic blocks in stage buckets. It must make argument structure visible enough that Cicero and Eval can detect missing proof, missing warrants, unhandled objections, and draft drift.

## References

- [Topos MVP PRD](2026-06-17-topos-mvp-prd.md)
- [PROJECT.md](../../PROJECT.md)
- [DESIGN.md](../../DESIGN.md)
- [LEARNINGS.md](../../LEARNINGS.md)
