# Topos writing room

A web app that moves a writer from first thought to finished paper. It asks, presses and argues back. It never supplies wording for the paper.

- `npm run studio` runs it locally. Without the Claude runtime it saves in the browser and uses built-in questions.
- `npm run studio:build` writes one self-contained page to `dist/studio/index.html`.
- To update the live page, publish that file to https://claude.ai/artifact/LKVyy6C6LLvEeWkURvqPh5. Its capabilities are `sample` (with web search), `db`, `user`, `dictation` and `downloads`.

| File | Job |
|---|---|
| `src/model.ts` | The paper and every edit to it |
| `src/path.ts` | The 4 steps (Claim, Case, Draft, Read), when a reason holds, and the next move |
| `src/guard.ts` | Ties notes to real sentences and catches offered wording |
| `src/partner.ts` | What Topos asks the model, and how replies are checked |
| `src/store.ts` | Saving, recovery and two devices |
| `src/runtime.ts` | The Claude page runtime |
| `src/ui/` | The shelf, the room, the drawing of the argument (`Rail.tsx`) and the page |

A reason holds when it passes 4 yes or no tests: it supports the claim, the proof shows it, it is separate from the other reasons, and it survives its objection. The model answers the tests and `path.ts` decides the label. Any edit to the reason or the claim clears the verdict. The writer can overrule a verdict with "I'm standing on this".

Papers from the 6 step version open without losing text. `readPiece` in `model.ts` does the conversion.
