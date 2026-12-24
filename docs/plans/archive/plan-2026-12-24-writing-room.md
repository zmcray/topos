---
Created: 2026-12-24T04:15:00Z
Flow: design
Linear Project: Topos
Linear Issue: MCR-6412
Linear Branch: claude/project-thread-925w6x
Task: Build a writing room that moves a person from first thought to finished paper, and never writes it for them
---

# The writing room

## Problem

The June app sorts writing into stages. Its scores and suggestions are word matching, so it can say a scrambled draft is ready. The writer needs a partner that asks the next useful question, presses on weak reasons and argues the other side, while every sentence stays theirs.

## Decisions

1. **New app in `studio/`.** It shares the repo's React, CodeMirror, Vite and Vitest. `src/` and `src-tauri/` are untouched. Removing them is Zack's call.
2. **Published as a private Claude artifact.** The model runs on the viewer's own Claude account, so there are no keys and no server. It opens on a Mac or a phone.
3. **Six steps, none of them a gate.** Think, Claim, Argue, Draft, Defend, Finish. A pure function works out the next move from the paper's state. The writer can go anywhere at any time.
4. **The model never supplies prose for the paper.** The prompts say so, and `guard.ts` enforces it: a reply that offers replacement wording, or puts words in quotation marks that the writer never wrote, is dropped. The page has no button that inserts model text. The only insert buttons place the writer's own earlier words.
5. **A note must point at a real sentence.** A quote that can't be found in the draft is dropped. If the writer changes the sentence, the note asks whether the change answers it.
6. **One document per paper** in the viewer's private area. Edits save after a short pause, one write at a time, with a copy kept in the browser until the save is confirmed.

## Data

`Piece`: talk (question and answer pairs), claim (text, locked, past versions), reasons (claim, proof, sources, objection, answer), sections (opening, one per reason, closing), notes, attacks, reading.

## Architecture pass

| Risk | What happens |
|---|---|
| Model unavailable or declined | Every step still works by hand. Think and "I'm stuck" fall back to built-in questions. |
| Model returns bad JSON or ghostwriting | Nothing is applied. The writer sees one line and can ask again. |
| Answer arrives after the paper changed | Results apply to the latest state, and quotes are looked up again. |
| Two devices edit at once | With no unsaved edits, the newer copy is taken. With unsaved edits, the other copy is kept as a separate paper. |
| Save fails | The browser copy stays and the status line says so. |
| Page is republished mid-sentence | The open paper is handed across the reload. |
| Paper over the 256 KB store limit | The save is refused with a plain message and the browser copy stays. |
| Private text in web searches | Only "Find sources" searches. It sends 1 reason, and the button says so. |

## Units (tests first for the logic)

1. `model.ts`, `path.ts`: shape, edits, step state, next move
2. `guard.ts`: finding quotes, catching offered wording
3. `partner.ts`: prompts, reply checks
4. `store.ts`, `runtime.ts`: saving, recovery, two devices
5. `export.ts`: Markdown
6. `ui/`: shelf, six steps, page editor
7. Drive a paper from first thought to finished at desktop and phone width

## Outcome

Built in `studio/` and running as a private artifact: https://claude.ai/artifact/LKVyy6C6LLvEeWkURvqPh5

- All 7 units are done. A scripted run takes a paper from first thought to finished at desktop and phone width, with stand-in model replies. It also covers undo, reload, a failed save, two devices editing at once, stopping a request and a usage limit.
- Not checked: the quality of the questions with the live model. The build container has no signed-in model, so the first real session is the test.
- Added while building: the question on the table is saved with the paper, so it is still there the next day. A reply that offers wording gets 1 retry before the writer hears about it.
