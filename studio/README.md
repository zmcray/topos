# Topos writing room

A web app that moves a writer from first thought to finished paper. It asks, presses and argues back. It never supplies wording for the paper.

- `npm run studio` runs it locally. Without the Claude runtime it saves in the browser and uses built-in questions.
- `npm run studio:build` writes one self-contained page to `dist/studio/index.html`.
- To update the live page, publish that file to https://claude.ai/artifact/LKVyy6C6LLvEeWkURvqPh5. Its capabilities are `sample` (with web search), `db`, `user`, `dictation` and `downloads`.

| File | Job |
|---|---|
| `src/model.ts` | The paper and every edit to it |
| `src/path.ts` | The 6 steps and the next move |
| `src/guard.ts` | Ties notes to real sentences and catches offered wording |
| `src/partner.ts` | What Topos asks the model, and how replies are checked |
| `src/store.ts` | Saving, recovery and two devices |
| `src/runtime.ts` | The Claude page runtime |
| `src/ui/` | The shelf, the room and the page |
