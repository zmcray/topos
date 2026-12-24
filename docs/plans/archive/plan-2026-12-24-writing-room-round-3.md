---
Created: 2026-12-24T18:55:00Z
Flow: design
Linear Project: Topos
Linear Issue: MCR-6481
Linear Branch: claude/project-thread-925w6x
Task: Run a 100-agent pass on the writing room and fix what makes papers worse
---

# The writing room, round 3

## Problem

Round 2 was tested by asking writers if it helped. Nobody had checked whether the papers were better.

## Decisions

- 12 topics, each written with and without Topos by a separate agent, then judged blind.
- One test for the whole case in place of a button on every reason. The drawing beside the page is gone, and "Your argument" shows the same thing on one sheet.
- One reader decides if the paper is ready, and each test can say that nothing stronger is left.
- Objections must improve the plan. They may not push the writer into a smaller claim or a study.
- A pasted draft goes straight to the reader, split at its own headings.
- Two windows with different edits always keep both versions. Nothing is dropped.

## Outcome

| Version | Judgments | Topos | Without | Ties |
|---|---|---|---|---|
| Round 2 | 72 | 29 | 40 | 3 |
| First rebuild | 72 | 7 | 65 | 0 |
| Final prompts | 6 | 5 | 1 | 0 |

100 agents in all. The last row is 6 topics, 1 judge and 2 writers, so it shows the direction and little more. Four small fixes came after it and were checked with unit tests and a scripted browser run only: the reader's objection now stays beside the draft, an old claim is no longer offered as new, reasons are due another test after the claim changes, and the reader knows what the last one objected to.

Not tested: dictation, a real phone, and the live database with two real devices.
