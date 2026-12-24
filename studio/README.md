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
| `src/ui/` | The shelf, the room, your argument on one sheet (`Argument.tsx`) and the page |

A reason holds when it passes up to 4 yes or no tests: it supports the claim, the proof shows it, it is separate from the other reasons, and it survives its objection if it has one. The model answers the tests and `path.ts` decides the label. "Test your case" runs every untested reason at once and brings the best case against the whole claim. Editing a reason clears its verdict, and a changed claim clears them all. The writer can overrule any verdict with "Keep it anyway".

One reader sees only the page and says whether it is ready. Ready means this reader could say yes to something today, and that their first objection is met. It doesn't mean they agree.

The rule behind every prompt: a good objection makes the plan better, and never makes the claim smaller. An earlier version pushed writers into "let's study it", and blind judges preferred papers written without Topos 65 to 7. If you change the prompts, judge papers blind against ones written without the app before you trust it. Writers liked every version, the worst one included.

Papers from older versions open without losing text. `readPiece` in `model.ts` does the conversion.
