# Learnings

## 2026-06-17 — M1 Legibility

What worked:

- Locking the local-first Tauri boundary during plan review kept implementation decisions crisp: React owns display state, Rust owns workspace selection, settings, canonicalization, and scanning.
- A parser-first contract (`parseWorkspaceInventory(inventory): ParsedWorkspace`) kept folder heuristics out of the board/detail UI and made the first useful tests straightforward.
- Installing Rust locally was necessary to prove the Tauri build, not just the web shell.

What the plan missed:

- Tauri config validation requires an app icon even when distribution polish is out of scope. M1 includes a tiny placeholder icon; real icon/signing/updater remain deferred.
- Homebrew's Rust install updated shared dependencies and broke the existing Node link; reinstalling Node fixed the local toolchain before final verification.

New pattern:

- For local-first desktop apps, keep persisted workspace paths inside Rust-owned settings and expose narrow commands (`choose_workspace`, `scan_workspace`, `save_selection`) instead of letting frontend state become the file-access authority.

## 2026-06-17 — M2 Context-Aware Stage Agent

What worked:

- Keeping Cicero as a pure TypeScript context composer first made the stage-agent contract testable without introducing premature LLM, Tauri, or markdown-write behavior.
- Rendering missing upstream artifacts beside present inputs made the UI useful for sparse workspaces instead of treating incomplete thesis state as an error.

What the plan missed:

- The first M2 slice needed visual alignment with `DESIGN.md` earlier than expected; shipping the panel against the prior light shell would have made the agent feel bolted on.

New pattern:

- For stage-aware agents, define a typed stage context object with mission, required inputs, missing-input recovery moves, wrapper hook, and compact prompt bullets before connecting any live model call.

## 2026-06-17 — M2 Drafting/Markup Canvas

What worked:

- Using CodeMirror directly kept drafting scope on the writing workflow instead of drifting into a custom editor build.
- Keeping notes/proposals as pure draft-domain transforms made the JSDOM app tests stable while still covering the user-visible accept/reject and save paths.

What the plan missed:

- The write boundary needed stricter same-thesis validation in addition to root containment; otherwise a valid workspace-relative markdown path could write into another thesis folder.
- Existing-file saves must reject missing modified-time expectations, not merely check stale expectations when provided.

New pattern:

- For local markdown writes, pass both the thesis folder and optional target path, normalize both as plain relative paths, require the target to start with the thesis folder, reject symlinks, and require a modified-time token before overwriting.

## 2026-06-17 — M2 Voice Rules Harness

What worked:

- Keeping rule evaluation as a pure TypeScript inventory transform let the app reuse the scanner without adding another Tauri command or permission surface.
- Treating `00_Context` as raw workspace context instead of a thesis kept the portfolio board clean while preserving those files for rule loading.

What the plan missed:

- The draft canvas tests needed selection/save waits once the panel added more rerenders around the editor. Querying the current DOM node inside `waitFor` made those tests stable.

New pattern:

- For user-editable rule config, load markdown files from raw scan inventory, parse only explicit list-item patterns, match them literally, and make missing rule files a non-blocking status rather than an app error.

## 2026-06-17 — M2 Auto-Captured Decision Log

What worked:

- Capturing only accepted draft proposals kept the decision log useful without turning normal typing, saves, notes, or rejected edits into noise.
- Reusing the scan-after-write pattern made new `DECISIONS.md` entries immediately available to resume context without adding another frontend data path.

What the plan missed:

- Broken symlinks need direct `symlink_metadata` validation; `Path::exists()` can miss them before an append opens the path.
- App tests that inspect derived panels should wait for the settled restored-workspace state, not the first panel render.

New pattern:

- For local decision logs, keep the frontend decision builder pure, send only structured accepted-decision fields over Tauri, and let Rust own fixed-target append validation plus the re-scan.

## 2026-06-18 — M3 Eval Runner

What worked:

- Keeping the first eval runner deterministic made the M3 rigor loop testable without adding model credentials, network retries, or report persistence.
- Passing raw scanned workspace files into the evaluator let rubric-source detection see root and factory rubrics while the thesis parser keeps those files out of the portfolio board.

What the plan missed:

- Root/factory rubric files created a parser edge case: they are workspace inputs for eval, but they should not become standalone thesis cards.

New pattern:

- For scoring surfaces, return a typed run object with blockers, assertions, category scores, rubric provenance, and repairs so UI, future persistence, and future LLM adjudication can share one contract.

## 2026-06-19 — M4 Native Block Workspace

What worked:

- Keeping the first block workspace as a pure derived model made argument roles, stage ownership, spine coverage, diagnostics, and UI rendering testable without adding persistence or write semantics early.
- Rendering diagnostics and weak spine slots in the side panel kept ambiguous markdown visible instead of pretending the importer understood every paragraph.

What the plan missed:

- `So What` headings needed slot-specific mapping even though they still share the `stakes` argument role.
- Spine completeness needs distinct `missing` and `weak` counts; weak slots should not be counted as missing.

New pattern:

- For markdown-to-structured model migrations, ship a read-only derived contract first with deterministic IDs, source metadata, confidence, diagnostics, and coverage math, then let later issues add creation, movement, and canonical persistence against that contract.

## 2026-06-19 — M4-M6 Editable Blocks And Local Cicero

What worked:

- Using readable metadata comments inside stage markdown let Topos persist block role, stage, status, confidence, spine slot, and source path without introducing an opaque app database.
- Keeping Cicero proposals deterministic and typed made approval-gated writes testable before wiring any external model transport.
- Treating unmatched markdown as low-confidence Capture intake preserved messy source material without pretending the parser knew more than it did.

What the plan missed:

- The draft canvas already used "Ready" as a status label, so the new block workspace needed block-specific status text to avoid UI/test ambiguity.
- Tauri packaging was already structurally present, but `bundle.active` still had to be turned on and verified with an actual `.app` launch.

New pattern:

- For local agent writes, generate typed proposals in the frontend domain, apply them only through an explicit acceptance handler, serialize stage blocks back to readable markdown, append a decision record, and re-scan the workspace as the single source of truth.

## 2026-06-23 — M3 Dirty-Flag Propagation

What worked:

- Deriving needs-review state from scanned artifact `modifiedAt` values kept dirty-flag propagation aligned with the local folder as source of truth.
- Reusing the existing block `needs-review` status avoided a parallel stale-state vocabulary in the block workspace.

What the plan missed:

- Canonical block metadata can persist `status="locked"`, but stale upstream artifacts must override that status; otherwise old locked blocks hide downstream review debt.

New pattern:

- For stage-level propagation, attach review state to `StageArtifact` and let downstream derived models consume it, with missing timestamps treated as no dirty comparison rather than a false-positive warning.

## 2026-06-23 — MCR-274 Smart Semantic Propagation

What worked:

- Layering semantic impact targets onto the existing timestamp dirty flag kept stale-state detection conservative while making the review work more specific.
- Using deterministic markdown bullets, headings, line ranges, and token overlap made semantic propagation testable without introducing an LLM dependency or a hidden store.

What the plan missed:

- Existing app tests could observe the draft editor before its load effect settled; waiting for the loaded draft value made the save test match the UI's actual async boundary.

New pattern:

- For semantic review features, keep the coarse stage-level dirty flag as the fallback and add optional narrowed impacts that downstream block/UI models can consume when confidence is high enough.

## 2026-06-23 — MCR-275 Voice-Learning Loop

What worked:

- Treating accepted edit decisions as the training signal let Topos learn from user-approved prose without adding telemetry, accounts, or a model fine-tuning loop.
- Writing learned rules to thesis-local `voice-rules.md` kept the loop readable and recoverable while avoiding implicit mutation of global house files.

What the plan missed:

- The safe write boundary already allowed thesis-local markdown updates, so the first voice-learning slice did not need a new Tauri command.

New pattern:

- For self-improving writing behavior, derive suggestions from approved local decisions, show them for inspection, and only persist standing rules through an explicit apply action.

## 2026-06-23 — MCR-276 Overlap Detection

What worked:

- Keeping overlap detection as a pure domain index made it easy to test related and sparse portfolios without touching app state, network calls, or persistence.
- Showing the strongest overlap on thesis cards made conceptual collision visible while preserving the board's stage/status scan pattern.

What the plan missed:

- The app test should assert the user-visible overlap signal and stable concepts, not the full sorted badge phrase; the domain test owns exact concept evidence.

New pattern:

- For portfolio intelligence, compute deterministic derived indexes from scanned markdown and expose readable evidence first; avoid hidden graph stores until the user actually needs cross-thesis workflow actions.

## 2026-06-23 — MCR-277 Proof-Dossier Research Automation

What worked:

- Keeping the research loop local and deterministic avoided a premature crawler/security surface while still turning proof context into concrete research work.
- Reusing `saveStageArtifact` plus `appendDecision` kept generated research briefs explicit, reviewable, and recoverable as markdown.

What the plan missed:

- The compact UI preview should show task intent, not the full generated markdown section structure; tests should assert the visible work queue and separately assert markdown output in the domain layer.

New pattern:

- For automation that could become external/networked later, first ship a pure planner that names work and verification criteria, then require explicit user approval before writing any generated artifact.

## 2026-06-23 — MCR-278 Corpus Few-Shots

What worked:

- Raw scanned files are the right input for corpus examples because they can include decision logs and signed-off files without changing thesis parsing.
- Excluding the active thesis from its own few-shot set keeps Cicero from echoing the current draft as if it were an external standard.

What the plan missed:

- Few-shot chat inclusion is easier to verify in the Cicero domain test than through the streaming UI, where text arrives incrementally.

New pattern:

- For compounding agent quality, start with inspectable local examples in prompt context before adding embeddings, vector stores, or training infrastructure.

## 2026-12-24 — MCR-6412 The Writing Room

What worked:

- Turning "never write for me" into code (`studio/src/guard.ts`) made the promise testable. The prompt asks for it, and the guard throws out replies that break it.
- Looking a note's quote up in the text after every edit, instead of tracking positions, made notes, highlights and "you changed this sentence" the same small function.
- One pure function for the next move drives the room, the shelf and the tests.

What the plan missed:

- A question the model has already asked is worth saving. Without that, closing the page threw it away and coming back cost another request.
- Prompts need a live model to judge. Stand-in replies prove the plumbing and say nothing about whether the questions are good.

New pattern:

- To publish a Vite app as a Claude artifact, fold the script and styles into one HTML file, publish it, then declare capabilities. Declare first when an existing page gains a capability.

## 2026-12-24 — MCR-6412 The Writing Room, round 2

What worked:

- Agents who each brought a real argument and worked it through the app, with live Claude answering, found problems that scripted runs had passed. Filled boxes read as finished, notes vanished after a small edit, and an untested answer counted as an answer.
- Asking the model 4 yes or no questions and letting code pick the label gave steadier verdicts than asking for a label.
- Tying each verdict to a fingerprint of the words it judged means an edit clears it with no extra bookkeeping.

What the plan missed:

- The wording guard threw out 11 of 23 good questions on the hard cases. Test a filter on real replies before trusting it.
- Buttons that only moved the writer to another step felt broken. The next move should do the thing it names.

New pattern:

- Test a writing tool in 2 rounds with different writers. Let the first round decide what to cut, and use the second to find what the rebuild broke.

## 2026-12-24 — Writing room, round 3 (100 agents)

What worked:

- Writing the same papers with and without Topos and judging them blind. All 12 writers said the first version helped. The judges preferred the papers written without it, 40 to 29.
- Judging again after the rebuild. It came out worse, 65 to 7, and showed why: the objections talked writers into smaller asks.
- After the prompts were changed to improve the plan instead of the claim, Topos won 5 of 6. That was one judge, two writers and topics used before, so it is a good sign and no proof.

What the plan missed:

- "Holds up under attack" and "convinces someone" are different goals. Every extra condition helped the first and hurt the second.
- A tool that always finds one more thing never lets a paper end. Each test now has a way to say "nothing stronger is left".

New pattern:

- For any tool that coaches, compare finished work blind against work done without it. Ask the user what was annoying, never whether it helped.
