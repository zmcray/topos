---
Created: 2026-06-23T10:09:00-04:00
Flow: design
Linear Project: Topos
Linear Issue: MCR-275
Linear Branch: zack/mcr-275-voice-learning-loop
Task: Turn accepted draft edits into explicit learned voice-rule suggestions.
---

# Voice-Learning Loop

## Summary

Use accepted draft edits as local training signal for Topos's voice harness. The loop should inspect accepted edit decisions, derive concise voice-rule suggestions, and let Zack apply them to a thesis-local `voice-rules.md` file. The system should learn from prose without silently rewriting global style files.

## Activation Note

MCR-275 was deferred because the full self-improving voice file needs months of prose. The current backlog-completion goal activates it now, so this plan ships a bounded first loop: accepted edits become inspectable, explicitly applied rule suggestions.

## Requirements

- R1. Accepted draft edit decisions with `Original` and `Replacement` lines produce learned voice suggestions.
- R2. Learned suggestions show the avoided wording and preferred replacement when both are available.
- R3. Suggestions dedupe against existing rule text and previously generated suggestions.
- R4. Zack can apply suggestions to a readable thesis-local `voice-rules.md` file.
- R5. Applying voice learning uses the existing local markdown write boundary and re-scans the workspace.
- R6. Global `00_Context/voice-and-style.md` and `ai-tells.md` are not mutated implicitly.

## Technical Design

Add derived voice-learning state to `src/domain/rules.ts`:

- Parse scanned `DECISIONS.md` files for accepted draft edits.
- Extract `Original` and `Replacement` pairs.
- Generate conservative suggestions:
  - short removed phrases become "Avoid ..." rules,
  - replacement phrasing becomes the preferred alternative.
- Target `${thesis.folder}/voice-rules.md`.
- Build a canonical write that appends a "Learned from accepted edits" section to the target file.

The UI reuses the existing Voice & rules panel and adds a compact learned-voice section with an apply button when suggestions exist.

## Architecture Pass

- **Data model:** Extend the existing voice harness domain rather than creating a new persistence layer.
- **Persistence:** Store learned rules as readable markdown in the thesis folder. This fits the existing custom rule-source parser and avoids mutating global house files.
- **Approval boundary:** Accepted edits are already an approval signal, but writing new standing rules still gets a separate explicit button.
- **Failure mode:** If writing fails, the draft text and decision state stay visible; the learned suggestion can be retried after refresh.
- **Security:** No new filesystem powers. The write goes through `saveStageArtifact`, which constrains markdown writes inside the thesis folder.

## Implementation Units

### U1. Voice Learning Domain

- Add learned suggestion and write helpers to `src/domain/rules.ts`.
- Test parsing accepted edit decisions and generating a `voice-rules.md` write.

### U2. UI Apply Loop

- Surface learned suggestions in `VoiceRulesPanel`.
- Add apply handler that writes the generated markdown and updates inventory.
- Add app coverage for applying a learned voice suggestion.

### U3. Docs And Learnings

- Update project status, learnings, and archive this plan with outcome.

## Verification

- `npm test -- --run`
- `npm run typecheck`
- `npm run build`

## Outcome

Implemented a thesis-local voice-learning loop. Accepted draft edit decisions now generate deduped learned voice suggestions, the Voice & rules panel surfaces them, and an explicit apply action writes readable rules to `${thesis.folder}/voice-rules.md` through the existing safe markdown write boundary. Verification passed with `npm test -- --run`, `npm run typecheck`, and `npm run build`.
