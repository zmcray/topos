---
Created: 2026-06-17T20:09:06Z
Flow: standard
Linear Project: Topos
Linear Issue: MCR-270
Linear Branch: zack/mcr-270-voice-rules-harness
Task: Load voice and AI-tells rules, check draft text, and surface violations in draft/eval flow.
---

## Context

MCR-270 is `flow:standard` and `prd-source`, so strategy is already covered by the Topos MVP PRD. This plan translates the PRD anchor `voice-rules-harness` into an executable slice on top of the MCR-269 draft canvas.

Acceptance criteria:

- Loads the canonical voice and AI-tells rule files.
- Runs checks against draft text and surfaces specific rule violations.
- Supports user-added rules without editing code.
- Integrates with draft-time flow and eval output.

## Scope

In:

- Load rule sources from scanned markdown files:
  - canonical `ai-tells.md`
  - canonical `voice-and-style.md`
  - user-added markdown files named `voice-rules.md`, `house-rules.md`, `topos-rules.md`, or `rules.md`
- Parse simple user-maintainable rule lines from markdown bullets and numbered lists.
- Prefer quoted/backticked phrases as exact literal checks; fall back to `avoid|ban|never use|watch for` phrasing when present.
- Check selected draft text and report violations with source file, rule label, line number, and excerpt.
- Add a quiet `Voice & rules` surface inside the draft canvas.
- Add the same harness summary to the eval stage side stack so eval output has the voice-gate signal available before M3's full eval runner.
- Keep rule files out of the thesis board when they live in `00_Context`.

Out:

- LLM-based voice judgment.
- Full binary/depth eval runner.
- Regex authoring UI.
- Editing rule files from the app.
- Per-thesis rule inheritance beyond "all scanned rule files apply to the current draft."

## Design

Add a pure TypeScript rules domain:

```ts
buildVoiceRulesHarness(inventory: WorkspaceInventory, draftText: string): VoiceRulesHarness
```

Core types:

- `VoiceRuleSource`: source path, kind, display label.
- `VoiceRule`: stable id, source path, label, literal pattern, severity.
- `VoiceRuleViolation`: rule id, source path, line, excerpt, matched text.
- `VoiceRulesHarness`: sources, rules, violations, status summary.

Rule loading:

1. Inspect `inventory.files`, not parsed theses, because voice files are workspace context rather than thesis stages.
2. Match source files by lowercased basename.
3. Ignore empty/comment-only lines.
4. For each list item:
   - Use first quoted or backticked phrase as the literal pattern.
   - Else use text after `avoid`, `ban`, `never use`, `watch for`, or `catch`.
   - Else skip the line to avoid turning long explanatory bullets into noisy checks.
5. Deduplicate source/path/pattern pairs.

Violation detection:

- Case-insensitive literal matching only.
- Report first meaningful line/excerpt around each match.
- Limit display count to keep the panel scannable; retain total count for status.

UI integration:

- `DraftCanvas` receives a harness object.
- Show loaded source count, rule count, and violation count in a compact toolbar/panel.
- List the first few violations with source filename and excerpt.
- In eval stage, render the same voice/rules panel in the side stack using the persisted draft artifact content.

Data ownership:

- No new Tauri command is needed. Existing scanner reads markdown files and the app evaluates rules locally.
- `00_Context` files should not become fake theses on the board; update parser ignore rules while preserving raw inventory access for the harness.

## Test Plan

Write tests before implementation:

- Domain:
  - loads canonical `ai-tells.md` and `voice-and-style.md`.
  - loads user-added rule files without code changes.
  - extracts quoted/backticked literals from markdown list items.
  - reports line, excerpt, source, and match for draft violations.
  - produces clean status when no rule source exists.
- Parser:
  - ignores `00_Context` files as thesis candidates.
- App:
  - draft canvas renders voice/rules summary and specific violation.
  - eval stage side stack renders voice/rules signal from the persisted draft.

Verification:

- `npm test`
- `npm run typecheck`
- `npm run build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `git diff --check`
- localhost smoke if dev server is available.

## Self-Review

Feasibility:

- The harness stays in pure TypeScript and reuses the scanner payload, so no additional desktop file-write or permission surface is introduced.

Scope:

- This is not an evaluator or style model. It is a literal-rule gate over scanned markdown config files, which matches the PRD's "config plus a check" feasibility note.

Security:

- No regex execution from user-authored files and no shell/file writes. Rule matching is escaped literal matching over already-scanned markdown content.

Failure modes:

- Missing rule files produce an empty, non-blocking panel.
- Long or vague bullets are skipped unless they contain a clear quoted/backticked phrase or supported action phrase.
- Large files remain bounded by existing scanner limits.

Rollback:

- Removing the new domain module and UI panel returns the app to the MCR-269 draft canvas without changing persisted data.

NO UNRESOLVED DECISIONS

## Outcome

Shipped in stacked PR https://github.com/zmcray/topos/pull/4 against `zack/mcr-269-draftingmarkup-canvas`.

Implemented a pure TypeScript voice/rules harness over scanned markdown files. The app now loads canonical `ai-tells.md` and `voice-and-style.md` files plus user-authored `voice-rules.md`, `house-rules.md`, `topos-rules.md`, or `rules.md` files, extracts literal phrases from supported list-item syntax, and reports draft violations with match text, source path, line, and excerpt.

The draft canvas now includes a `Voice & rules` panel, the eval stage shows an `Eval voice signal`, and `00_Context` rule files stay out of the thesis board while remaining available from the raw scan inventory.

Verification passed:

- `npm test`
- `npm run typecheck`
- `npm run build` (passes with Vite chunk-size warning from CodeMirror)
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `git diff --check`
- `curl -I --max-time 10 http://127.0.0.1:1420/`

Residuals: none filed.
