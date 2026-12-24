---
Created: 2026-12-24T17:00:00Z
Flow: design
Linear Project: Topos
Linear Issue: MCR-6412
Linear Branch: claude/project-thread-925w6x
Task: Test the writing room with an agent swarm and rebuild it so it shows where an argument is weak
---

# The writing room, round 2

## Problem

The first version marked a reason as done once its boxes were filled. A weak argument could look finished.

## Decisions

- 4 steps in place of 6: Claim, Case, Draft, Read. Thinking folds into Claim, and defending folds into Case and Read.
- Each reason gets 4 tests. Code decides the label from the answers, and any edit clears it.
- The writer meets the strongest case against the whole claim before drafting.
- A drawing of the argument stays in view and shows which reasons lack proof, an answer or a place on the page.
- A writer can start from a draft they already have.
- The writer can overrule any verdict. Claude still never supplies wording for the paper.

## Outcome

Built and tested in 2 rounds. Round 1 used 8 agents: writers, live answerers and critics. Round 2 used 3 new writers and 3 answerers, and all 3 writers said the app improved their argument. The fixes from round 2 were checked with unit tests and a scripted browser run, without another round of writers.

Left open: splitting a pasted draft into sections, dictation, and typing on a real phone.
