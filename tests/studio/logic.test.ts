import { describe as group, expect, it, vi } from "vitest";
import { blocks, fileName, toMarkdown } from "../../studio/src/export";
import { findQuote, offersWording } from "../../studio/src/guard";
import * as m from "../../studio/src/model";
import * as partner from "../../studio/src/partner";
import { claimMoved, isSettled, liveNotes, nextMove, openNotes, oppositionState, reasonState, stateWords, stepState } from "../../studio/src/path";
import { createSaver, MAX_BYTES } from "../../studio/src/store";

const full = (claim: string): m.Reason => ({ ...m.newReason(claim), proof: "p", objection: "o", answer: "a" });

function paper(): m.Piece {
  let p = m.newPiece(1);
  p.talk = [{ id: "t", question: "What do you want to argue?", answer: "Remote teams don't fail from distance. They fail from silence." }];
  p = m.lockClaim(m.setClaim(p, "Remote teams fail when managers stop writing things down."));
  p.reasons = [full("Written decisions survive time zones"), full("Silence gets read as agreement")];
  p = m.layOut(p);
  p.sections = p.sections.map((s, i) => ({ ...s, text: `Section ${i} says “something plain” about teams.` }));
  return p;
}

const verdict = (p: m.Piece, r: m.Reason, fails: m.ReasonTestId[] = []): m.Verdict => ({
  of: m.reasonPrint(r),
  tests: m.REASON_TESTS.map((id) => ({ id, holds: !fails.includes(id), why: "w" })),
  question: "q",
});
const opposed = (p: m.Piece, reply = ""): m.Opposition => ({
  of: p.claim.text, against: "No", question: "q", keystone: null, reply, judged: reply ? { of: reply, met: true, why: "w" } : null, stoodOn: "",
});
const reading = (p: m.Piece, ready = false): m.Reading => ({
  of: m.fingerprint(m.draftText(p)), understood: "u", moved: "No, because.", ready, against: "a", round: 1,
});

group("the path", () => {
  it("tests every reason again once the claim it served has changed", () => {
    let p = paper();
    p.reasons = p.reasons.map((r) => ({ ...r, verdict: verdict(p, r) }));
    p.opposition = opposed(p, "Because.");
    p = m.lockClaim(m.reopenClaim(p));
    expect(p.reasons.map((r) => reasonState(r).is)).toEqual(["holds", "holds"]);
    p = m.lockClaim(m.setClaim(m.reopenClaim(p), "Remote teams should write every decision down."));
    expect(p.reasons.map((r) => reasonState(r).is)).toEqual(["untested", "untested"]);
    expect(m.answers(p).map((a) => a.reply)).toEqual(["Because."]);
  });

  it("walks a paper from nothing to finished, one move at a time", () => {
    let p = m.newPiece();
    const say = () => nextMove(p).say;
    expect(say()).toBe("Say what you want to argue");
    p = m.setClaim(p, "  A claim. ");
    expect(isSettled(p, "claim")).toBe(false);
    p = m.lockClaim(p);
    expect(p.claim.text).toBe("A claim.");
    expect(say()).toBe("Give your first reason");
    p.reasons = [m.newReason("Because")];
    expect(say()).toBe("Test your case");
    p = m.editReason(p, p.reasons[0].id, { verdict: verdict(p, p.reasons[0]) });
    p.opposition = opposed(p);
    expect(say()).toBe("Answer the case against you");
    p.opposition = { ...opposed(p, "Yes"), judged: null };
    expect([isSettled(p, "case"), nextMove(p).act]).toEqual([false, "judge"]);
    p.opposition = opposed(p, "Yes");
    expect(isSettled(p, "case")).toBe(true);
    expect(say()).toBe("Start the draft");
    p = m.layOut(p);
    for (const s of p.sections) {
      expect(nextMove(p).target).toBe(s.id);
      p = m.editSection(p, s.id, { text: "Words." });
    }
    expect(nextMove(p)).toMatchObject({ say: "Get it read", act: "read" });
    p.reading = reading(p);
    p.notes = [{ id: "a", sectionId: p.sections[0].id, quote: "Words", text: "No", kind: "attack", state: "open" }];
    expect(nextMove(p)).toMatchObject({ say: "Deal with what stopped the reader", target: "a" });
    expect(isSettled(p, "read")).toBe(false);
    /* The writer has the last word, so leaving it as it is finishes the paper too. */
    expect(nextMove(m.settleNote(p, "a", "kept")).done).toBe(true);
    p = m.editSection(p, p.sections[0].id, { text: "Other." });
    expect(nextMove(p).say).toBe("Your paper changed. Get it read again");
    p.reading = reading(p, true);
    expect([nextMove(p).done, isSettled(p, "read"), isSettled(p, "draft")]).toEqual([true, true, true]);
  });

  it("points back past a draft only while the claim is open", () => {
    const p = paper();
    expect(nextMove(p).step).toBe("read");
    expect(nextMove(m.reopenClaim(p)).step).toBe("claim");
  });

  it("reads a brought draft first, unless it is too short to read", () => {
    const long: m.Piece = { ...m.newPiece(), step: "read", sections: m.splitDraft("All of it. ".repeat(30)) };
    expect(nextMove(long)).toMatchObject({ step: "read", act: "read" });
    /* Whoever goes on to work on the argument is not sent back to the read. */
    const p = m.lockClaim(m.setClaim({ ...long, step: "case" }, "C."));
    expect(nextMove(p)).toMatchObject({ step: "case", say: "Give your first reason" });
    expect(nextMove({ ...m.newPiece(), step: "claim", sections: m.splitDraft("All of it.") })).toMatchObject({ step: "claim", target: "claim" });
  });

  it("is never finished while the claim is open or the draft was written for another one", () => {
    let p = paper();
    p.sections = p.sections.map((s) => ({ ...s, forClaim: p.claim.text }));
    p.reading = reading(p, true);
    expect(isSettled(p, "read")).toBe(true);
    p = m.reopenClaim(p);
    expect(isSettled(p, "read")).toBe(false);
    p = m.lockClaim(m.setClaim(p, "Something else."));
    expect([isSettled(p, "read"), nextMove(p).say]).toEqual([false, "Check the draft against your new claim"]);
    expect(isSettled(m.stillFits(p), "read")).toBe(true);
  });

  it("never waits on a test when Claude can't be reached", () => {
    let p = paper();
    p.sections = [];
    expect(nextMove(p).say).toBe("Test your case");
    expect(nextMove(p, false).say).toBe("Start the draft");
    p = paper();
    expect(nextMove(p, false).step).toBe("read");
  });

  it("shows a claim as reopened only once it was locked, and remembers the old wording once", () => {
    expect(stepState(m.rememberClaim(m.setClaim(m.newPiece(), "One.")), "claim")).toBe("active");
    let p = m.reopenClaim(m.lockClaim(m.setClaim(m.newPiece(), "One.")));
    p = m.reopenClaim(m.lockClaim(p));
    expect(p.claim.past).toEqual(["One."]);
    expect(stepState(p, "claim")).toBe("reopened");
  });
});

group("an honest case", () => {
  it("never calls a reason good because its boxes are full", () => {
    let p = paper();
    const [r] = p.reasons;
    expect(reasonState(r).is).toBe("untested");
    p = m.editReason(p, r.id, { verdict: verdict(p, r, ["proof", "objection"]) });
    expect(reasonState(p.reasons[0])).toEqual({ is: "weak", test: "proof" });
    p = m.editReason(p, r.id, { stoodOn: m.reasonPrint(r) });
    expect(reasonState(p.reasons[0]).is).toBe("kept");
    p = m.editReason(p, r.id, { proof: "better" });
    expect(reasonState(p.reasons[0]).is).toBe("untested");
  });

  it("keeps the answer to the old case when the claim changes, and asks for a new test of everything", () => {
    let p = paper();
    p.sections = p.sections.map((s) => ({ ...s, text: "" }));
    for (const r of p.reasons) p = m.editReason(p, r.id, { verdict: verdict(p, r) });
    p.opposition = opposed(p, "Yes");
    expect(isSettled(p, "case")).toBe(true);
    p = m.lockClaim(m.setClaim(m.reopenClaim(p), "Something else."));
    expect(stateWords(p.reasons[0], true)).toBe("Changed since its test");
    /* The old case is over, and the answer to it is kept for the draft. */
    expect(oppositionState(p)).toBe("none");
    expect(p.answered).toMatchObject([{ against: "No", reply: "Yes" }]);
    expect(nextMove(p).say).toBe("Test your case");
    expect(m.layOut({ ...p, sections: paper().sections }).sections.some((s) => s.kind === "against")).toBe(false);
    expect(m.layOut({ ...p, sections: [] }).sections.map((s) => s.kind)).toEqual(["opening", "reason", "reason", "against", "closing"]);
    expect(p.claim.past).toContain("Remote teams fail when managers stop writing things down.");
    p.opposition = { ...opposed(p, "Yes"), keystone: p.reasons[0].id };
    expect(oppositionState(p)).toBe("answered");
    expect(oppositionState(m.removeReason(p, p.reasons[0].id))).toBe("stale");
  });

  it("says once that a draft was written for another claim", () => {
    let p = paper();
    p.sections = p.sections.map((s) => ({ ...s, text: "" }));
    for (const s of p.sections) p = m.editSection(p, s.id, { text: "Written." });
    expect(claimMoved(p)).toBe(false);
    p = m.lockClaim(m.setClaim(m.reopenClaim(p), "Something else."));
    /* A stray edit doesn't make a section fit the new claim. Only the writer can say so. */
    p = m.editSection(p, p.sections[1].id, { text: "Written. " });
    expect(claimMoved(p)).toBe(true);
    expect(claimMoved(m.stillFits(p))).toBe(false);
  });

  it("puts a question aside once", () => {
    const p = m.park(m.newPiece(), "How many?");
    expect(p.unknowns).toMatchObject([{ question: "How many?", found: "" }]);
    expect(m.park(p, "How many?")).toBe(p);
  });

  it("keeps a half-written answer when its question goes away", () => {
    const p = m.keepAnswer({ ...m.newPiece(), answering: " Because of June. " }, "Why?");
    expect([p.answering, p.talk[0].question, p.talk[0].answer]).toEqual(["", "Why?", "Because of June."]);
    expect(m.keepAnswer(p, "Why?")).toBe(p);
  });

  it("stops counting a note when its sentence is rewritten, but keeps it in view", () => {
    let p = paper();
    p.notes = [{ id: "n", sectionId: p.sections[1].id, quote: "Section 1 says", text: "t", kind: "leap", state: "open" }];
    expect(liveNotes(p)).toHaveLength(1);
    p = m.editSection(p, p.sections[1].id, { text: "All new." });
    expect([liveNotes(p).length, openNotes(p).length]).toEqual([0, 1]);
    p.notes = [{ ...p.notes[0], quote: "" }];
    expect(liveNotes(p)).toHaveLength(1);
  });
});

group("the page", () => {
  it("never loses written text when the argument changes", () => {
    let p = paper();
    const [first, second] = p.reasons;
    const words = p.sections.map((s) => s.text).sort();
    p = m.moveReason(p, second.id, -1);
    expect(p.sections.map((s) => s.reasonId)).toEqual([null, second.id, first.id, null]);
    p = m.removeReason(p, first.id);
    expect(p.sections.map((s) => s.kind)).toEqual(["opening", "reason", "loose", "closing"]);
    expect(p.sections.map((s) => s.text).sort()).toEqual(words);
  });

  it("gives a removed reason back with its section", () => {
    const p = paper();
    const [first] = p.reasons;
    const back = m.restoreReason(m.removeReason(p, first.id), first, 0, p.sections[1]);
    expect(back.reasons).toEqual(p.reasons);
    expect(back.sections).toEqual(p.sections);
  });

  it("keeps a section with its reason while the reason is being reworded", () => {
    let p = paper();
    p = m.editReason(p, p.reasons[0].id, { claim: "" });
    p = m.moveReason(p, p.reasons[0].id, 1);
    expect(p.sections.map((s) => s.kind)).toEqual(["opening", "reason", "reason", "closing"]);
  });

  it("reads a title off the top of a pasted draft, and only a title", () => {
    expect(m.splitTitle("# Open late\n\nThe library shuts at 6.")).toEqual({ title: "Open late", text: "The library shuts at 6." });
    expect(m.splitTitle("The library shuts at 6.\nWe pay.").title).toBe("");
    expect(m.splitTitle("Open late").title).toBe("");
  });

  it("leaves a draft the writer brought in one piece", () => {
    const p = { ...m.newPiece(), sections: [m.newSection("whole", null, "All of it.")], reasons: [full("A")] };
    expect(m.layOut(p)).toBe(p);
  });

  it("cuts a pasted draft at its own headings, and nowhere else", () => {
    const parts = m.splitDraft("Start here.\n\n## The cost\n\nIt costs 9.\n\n### **The gain** ##\nMore.\n#hashtag");
    expect(parts.map((s) => [s.kind, s.heading, s.text])).toEqual([
      ["whole", "", "Start here."],
      ["whole", "The cost", "It costs 9."],
      ["whole", "The gain", "More.\n#hashtag"],
    ]);
    expect(m.splitDraft("One.\n\nTwo.").map((s) => s.text)).toEqual(["One.\n\nTwo."]);
    const p = { ...m.newPiece(), sections: parts };
    expect(m.moveSection(p, parts[2].id, -1).sections.map((s) => s.heading)).toEqual(["", "The gain", "The cost"]);
    expect(m.moveSection(p, parts[0].id, -1)).toBe(p);
  });

  it("cuts at bold lines when a draft has no other headings, and makes parts of headings typed later", () => {
    expect(m.splitDraft("**The cost**\n\nIt costs 9.\n\n**It really does.**\n\n**The gain**\n\nMore.").map((s) => s.heading)).toEqual(["The cost", "The gain"]);
    expect(m.splitTitle("**Let buses go first**\n\nThey wait.").title).toBe("Let buses go first");
    let p: m.Piece = { ...m.newPiece(), sections: [m.newSection("whole", null, "One.\n\n## Two\n\nMore words."), m.newSection("whole", null, "Last.")] };
    p.notes = [{ id: "n", sectionId: p.sections[0].id, quote: "More words", text: "t", kind: "leap", state: "open" }];
    p = m.splitPart(p, p.sections[0].id);
    expect(p.sections.map((s) => [s.heading, s.text])).toEqual([["", "One."], ["Two", "More words."], ["", "Last."]]);
    expect(p.notes[0].sectionId).toBe(p.sections[1].id);
    expect(m.splitPart(p, p.sections[1].id)).toBe(p);
  });

  it("keeps a heading with nothing under it", () => {
    const p = { ...m.newPiece(), sections: m.splitDraft("# Part two\n\n## Costs\n\nNine.") };
    expect(toMarkdown(p)).toBe("## Part two\n\n## Costs\n\nNine.\n");
  });

  it("adds the writer's words after what is there", () => {
    let p = paper();
    const id = p.sections[0].id;
    p = m.placeWords(p, id, " more ");
    expect(p.sections[0].text.endsWith("teams.\n\nmore")).toBe(true);
    expect(m.placeWords(p, id, "  ")).toBe(p);
  });

  it("reads back what it stores and survives junk", () => {
    const p = paper();
    expect(m.readPiece(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(m.readPiece({ id: "x", reasons: "no", sections: [null, 4, {}], reading: [] })?.sections).toHaveLength(1);
    expect(m.readPiece(null)).toBeNull();
  });

  it("opens a paper saved by the second version without losing a word", () => {
    const now = JSON.parse(JSON.stringify(paper()));
    const p = m.readPiece({
      ...now,
      claimCheck: { of: "x", question: "q", tests: ["arguable", "specific", "size", "reader"].map((id) => ({ id, holds: id !== "size", why: "w" })) },
      reasons: [{ ...now.reasons[0], objection: "", rival: "A harder one", answer: "My answer" }],
      opponent: "I run a firm.",
      reading: { of: "x", understood: "u", moved: "m", before: "b", reasons: ["r"], lost: null, stillAsking: "s", verdict: "yes" },
      heard: ["h"],
      unknowns: undefined,
    });
    expect(p?.claimCheck?.tests.map((t) => t.id)).toEqual(["arguable", "specific", "reader"]);
    expect(p?.reasons[0]).toMatchObject({ objection: "A harder one", objectionBy: "topos", answer: "My answer" });
    expect(p?.reading).toMatchObject({ ready: true, against: "I run a firm.", round: 1 });
    expect(p?.unknowns).toEqual([]);
  });

  it("opens a paper saved by the first version without losing a word", () => {
    const old = {
      ...JSON.parse(JSON.stringify(paper())),
      step: "defend",
      claimCheck: { of: "x", question: "q", tests: [{ id: "single", holds: true, why: "" }] },
      footing: { reasonId: "r", question: "q" },
      opposition: "I run a firm.",
      attacks: [{ id: "a", sectionId: "s", quote: "q", text: "You are wrong", reply: "I am not, because of June.", state: "open" }],
      leads: undefined,
    };
    const p = m.readPiece(old);
    expect(p).toMatchObject({ step: "read", claimCheck: null, opposition: null });
    expect(p?.notes).toMatchObject([{ kind: "attack", state: "open", text: "You are wrong" }]);
    expect(p?.talk.at(-1)).toMatchObject({ question: "You are wrong", answer: "I am not, because of June." });
    expect(p?.sections.map((s) => s.text)).toEqual(paper().sections.map((s) => s.text));
  });
});

group("the guard", () => {
  it("finds quotes through curly quotes, case and spacing", () => {
    const text = "It’s  a\nlong “road”, she said.";
    const span = findQuote(text, "it's a long \"road\"");
    expect(span && text.slice(span.from, span.to)).toBe("It’s  a\nlong “road”");
    expect(findQuote(text, "a short road")).toBeNull();
    expect(findQuote(text, "")).toBeNull();
  });

  it.each([
    'You could write: "Remote teams collapse in silence."',
    "Try saying that managers owe their teams a record.",
    "Rephrase this as a question about trust.",
    'Change "fail" to "stall".',
    "Suggested wording: teams stall without a record.",
    "Say instead that teams stall.",
    "Perhaps: teams stall without a record.",
    'What if the claim were that teams stall without one?',
  ])("catches offered wording: %s", (reply) => expect(offersWording(reply, "Remote teams fail.")).toBe(true));

  it.each([
    "Who decides that a team has failed, and by when?",
    "You say “They fail from silence”. Whose silence?",
    "The word “fail” covers both missed dates and people quitting. Which one?",
    'A manager will ask "how do you know it was silence and not pay?" What do you tell them?',
    "You could say this about any team: what is special about remote ones?",
    "You wrote “Remote teams don't fail from distance … They fail from silence”. Which silence?",
    "What would you say to a manager who writes everything down and still loses the team?",
  ])("lets a real question through: %s", (reply) =>
    expect(offersWording(reply, "Remote teams don't fail from distance. They fail from silence.")).toBe(false));
});

group("the partner", () => {
  const answering = (reply: unknown) => vi.fn(async () => reply);

  it("drops notes that rewrite or point at nothing, and keeps the draft's own spelling", async () => {
    const p = paper();
    const ask = answering({
      notes: [
        { quote: 'section 0 says "something plain"', kind: "unsupported", note: "Who says so?" },
        { quote: "words that are not there", kind: "leap", note: "Why?" },
        { quote: "about teams", kind: "unclear", note: 'You could write: "about remote teams".' },
      ],
    });
    const notes = await partner.readNotes(ask, p, p.sections[0]);
    expect(notes.map((n) => n.quote)).toEqual(["Section 0 says “something plain”"]);
    await expect(partner.readNotes(answering({ notes: [{ quote: "nope nope", note: "x?" }] }), p, p.sections[0])).rejects.toMatchObject({ code: "unmatched" });
    await expect(partner.readNotes(answering({}), p, p.sections[0])).rejects.toMatchObject({ code: "shape" });
    await expect(partner.readNotes(answering({ notes: [] }), p, p.sections[0])).resolves.toEqual([]);
  });

  it("refuses a question that hands over a sentence", async () => {
    const ask = answering({ question: "Why not say “distance was never the real problem here”?" });
    await expect(partner.interview(ask, paper())).rejects.toMatchObject({ code: "wording" });
  });

  it("gives the model 1 second chance, and says why the first reply was dropped", async () => {
    const p = paper();
    const replies = [{ question: "Try saying it was trust." }, { question: "Whose silence?" }];
    const ask = vi.fn(async (_prompt: string) => replies.shift());
    await expect(partner.insist(ask, (a) => partner.interview(a, p))).resolves.toMatchObject({ question: "Whose silence?" });
    expect(ask.mock.calls[1][0]).toContain("thrown out");
    const stubborn = answering({ question: "Try saying it was trust." });
    await expect(partner.insist(stubborn, (a) => partner.interview(a, p))).rejects.toMatchObject({ code: "wording" });
    expect(stubborn).toHaveBeenCalledTimes(2);
  });

  it("only points back to things the writer said", async () => {
    const p = paper();
    const nudge = await partner.unstick(answering({ question: "Whose silence?", said: ["they fail from silence", "Leaders must write more"] }), p, p.sections[0]);
    expect(nudge.said).toEqual(["They fail from silence"]);
    const talk = await partner.interview(answering({ question: "Whose?", ready: true, closest: "invented line here" }), p);
    expect(talk.closest).toBe("");
  });

  const found = (over: object) => ({ understood: "Teams are plain.", lost: null, moved: "No.", case: "Distance is real.", met: [], ready: false, attacks: [], ...over });

  it("gives the reader the draft and nothing about the plan", async () => {
    const p = paper();
    const ask = answering(found({ ready: true }));
    const { reading } = await partner.readPaper(ask, p);
    const prompt = (ask.mock.calls as unknown as string[][])[0][0];
    expect(prompt).not.toContain(p.claim.text);
    expect(prompt).not.toContain(p.reasons[0].claim);
    expect(prompt).toContain("Section 0 says");
    expect(reading).toMatchObject({ of: m.fingerprint(m.draftText(p)), ready: true, round: 1 });
  });

  it("asks for less with every read, and stops when it is ready", async () => {
    const p = paper();
    const attack = (n: number) => ({ quote: `Section ${n} says`, attack: "Who says so?" });
    const first = await partner.readPaper(answering(found({ attacks: [attack(2), attack(0), attack(1), attack(3)] })), p);
    expect(first.found.map((n) => n.sectionId)).toEqual([p.sections[2].id, p.sections[0].id, p.sections[1].id]);
    p.reading = { ...first.reading, round: 2 };
    p.notes = first.found;
    const ask = answering(found({ met: [1, 3, 9], attacks: [attack(0), attack(1)] }));
    const third = await partner.readPaper(ask, p);
    expect((ask.mock.calls as unknown as string[][])[0][0]).toContain('1. "Section 2 says"');
    expect([third.found.length, third.reading.round]).toEqual([1, 3]);
    expect((await partner.readPaper(answering(found({ ready: true, attacks: [attack(0)] })), p)).found).toEqual([]);
    await expect(partner.readPaper(answering(found({})), p)).rejects.toMatchObject({ code: "shape" });
    await expect(partner.readPaper(answering(found({ ready: undefined })), p)).rejects.toMatchObject({ code: "shape" });
  });

  it("keeps the writer's own dashes when it quotes them", async () => {
    let p = paper();
    p = m.editSection(p, p.sections[0].id, { text: "Written down — nobody has to be in the room." });
    const ask = answering({ notes: [{ quote: "Written down — nobody", kind: "leap", note: "You say “Written down — nobody has to be”. Says who — you?" }] });
    const [note] = await partner.readNotes(ask, p, p.sections[0]);
    expect(note.quote).toBe("Written down — nobody");
    expect(note.text).toBe("You say “Written down — nobody has to be”. Says who, you?");
  });

  it("keeps the tests that came back when one explanation offers wording", async () => {
    const good = { holds: false, why: "Says who?" };
    const reply = { about: "Written decisions survive", link: good, proof: good, separate: good, objection: { holds: true, why: "Try saying it was trust." }, question: "Who?" };
    let p = paper();
    const v = await partner.testReason(answering(reply), p, p.reasons[0].id);
    expect(v.tests.map((t) => t.why)).toEqual(["Says who?", "Says who?", "Says who?", ""]);
    expect(v.of).toBe(m.reasonPrint(p.reasons[0]));
    await expect(partner.testReason(answering({ ...reply, about: "Silence gets read" }), p, p.reasons[0].id)).rejects.toMatchObject({ code: "unmatched" });
    p = m.editReason(p, p.reasons[0].id, { objection: "", answer: "" });
    expect((await partner.testReason(answering(reply), p, p.reasons[0].id)).tests.map((t) => t.id)).toEqual(["link", "proof", "separate"]);
    p = paper();
    await expect(partner.testReason(answering({ ...reply, link: reply.objection }), p, p.reasons[0].id)).rejects.toMatchObject({ code: "wording" });
  });

  it("keeps what came back when part of a whole case test fails", async () => {
    const p = paper();
    const ask = vi.fn(async (prompt: string) => {
      if (prompt.includes("Judge reason")) throw new Error("busy");
      return { reason: 2, against: "a", question: "q?" };
    });
    const result = await partner.testCase(ask, p, true);
    expect(result.opposition?.keystone).toBe(p.reasons[1].id);
    expect(result.verdicts).toEqual({});
    await expect(partner.testCase(vi.fn(async () => Promise.reject(new Error("busy"))), p, true)).rejects.toThrow("busy");
  });

  it("finds an argument in a draft using only the writer's sentences", async () => {
    const p = { ...m.newPiece(), sections: [m.newSection("whole", null, "Meetings cost us. We lost 9 hours in May. Cut them.")] };
    const ask = answering({ claims: ["cut them.", "Stop all meetings"], reasons: [{ reason: "Meetings cost us.", proof: "We lost 9 hours in May." }, { reason: "Invented" }] });
    expect(await partner.findLeads(ask, p)).toMatchObject({ claims: ["Cut them."], reasons: [{ claim: "Meetings cost us.", proof: "We lost 9 hours in May." }] });
  });

  it("finds reasons in what the writer said, and takes no for an answer", async () => {
    const p = paper();
    const ask = answering({ claims: [], reasons: [{ reason: "They fail from silence.", proof: "" }] });
    expect((await partner.findLeads(ask, p)).reasons).toEqual([{ claim: "They fail from silence.", proof: "" }]);
    expect((await partner.findLeads(answering({ claims: [], reasons: [] }), p)).reasons).toEqual([]);
  });

  it("lets a settled case rest when there is nothing stronger", async () => {
    const p = paper();
    p.opposition = opposed(p, "Yes");
    expect((await partner.oppose(answering({ reason: 1, against: "", question: "" }), p)).reply).toBe("Yes");
    const ask = answering({ objection: "" });
    expect(await partner.objectTo(ask, p, p.reasons[0].id)).toBe("");
    expect((ask.mock.calls as unknown as string[][])[0][0]).toContain("- No (the writer answered: Yes)");
  });

  it("keeps only https sources", async () => {
    const p = paper();
    const ask = answering({ sources: [{ title: "A", url: "https://a.org/x", finding: "f", bearing: "supports" }, { title: "C", url: "https://c.org", finding: "f", bearing: "unclear" }, { title: "B", url: "javascript:alert(1)" }] });
    expect(await partner.findSources(ask, p, p.reasons[0])).toHaveLength(1);
  });

  it("lets a new claim rest on the last answer when there is nothing stronger to say", async () => {
    let p = paper();
    p.opposition = { ...opposed(p, "Yes"), judged: { of: "Yes", met: false, why: "Too wide." } };
    p = m.lockClaim(m.setClaim(m.reopenClaim(p), "Something else."));
    const o = await partner.oppose(answering({ reason: 1, against: "", question: "" }), p);
    expect(oppositionState({ ...p, opposition: o })).toBe("answered");
    expect(m.answers({ ...p, opposition: o })).toHaveLength(1);
  });

  it("asks nothing about what holds", async () => {
    const p = paper();
    const yes = { holds: true, why: "Fine." };
    expect(await partner.testClaim(answering({ arguable: yes, specific: yes, reader: yes, question: "" }), p)).toMatchObject({ question: "" });
    await expect(partner.testClaim(answering({ arguable: yes, specific: { ...yes, holds: false }, reader: yes, question: "" }), p)).rejects.toMatchObject({ code: "empty" });
  });

  it("rejects replies with the wrong shape", async () => {
    await expect(partner.testClaim(answering({ question: "x" }), paper())).rejects.toMatchObject({ code: "shape" });
    await expect(partner.oppose(answering({ reason: 9, question: "y" }), paper())).rejects.toMatchObject({ code: "empty" });
  });
});

group("saving", () => {
  it("writes one at a time and always ends on the latest text", async () => {
    vi.useFakeTimers();
    const saved: string[] = [];
    const states: string[] = [];
    const saver = createSaver(
      (p) => new Promise((done) => setTimeout(() => (saved.push(p.title), done()), 100)),
      (s) => states.push(s),
      50,
    );
    const p = m.newPiece();
    saver.queue({ ...p, title: "a" });
    saver.queue({ ...p, title: "b" });
    await vi.advanceTimersByTimeAsync(60);
    saver.queue({ ...p, title: "c" });
    expect(saver.dirty()).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(saved).toEqual(["b", "c"]);
    expect(saver.dirty()).toBe(false);
    expect(states.at(-1)).toBe("saved");
    vi.useRealTimers();
  });

  it("stays dirty after a failure so the next flush tries again", async () => {
    let fail = true;
    const states: string[] = [];
    const saver = createSaver(async () => { if (fail) throw new Error(); }, (s) => states.push(s), 1);
    saver.queue(m.newPiece());
    await saver.flush();
    expect([states.at(-1), saver.dirty()]).toEqual(["failed", true]);
    fail = false;
    await saver.flush();
    expect([states.at(-1), saver.dirty()]).toEqual(["saved", false]);
    saver.queue({ ...m.newPiece(), title: "x".repeat(MAX_BYTES) });
    await saver.flush();
    expect(states.at(-1)).toBe("too-big");
  });

  it("tries again by itself after a failure, and hands over what is waiting", async () => {
    vi.useFakeTimers();
    let fail = true;
    const save = vi.fn(async () => { if (fail) throw new Error(); });
    const saver = createSaver(save, () => {}, 10, 1000);
    const p = m.newPiece();
    saver.queue(p);
    await vi.advanceTimersByTimeAsync(20);
    expect(saver.dirty()).toBe(true);
    fail = false;
    await vi.advanceTimersByTimeAsync(1100);
    expect([save.mock.calls.length, saver.dirty()]).toEqual([2, false]);
    saver.queue(p);
    expect(saver.stop()).toBe(p);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

group("taking it with you", () => {
  it("exports clean Markdown with sources once", () => {
    const p = { ...paper(), title: "Silence & Distance: Ünder" };
    const source: m.Source = { title: "A [study]", url: "https://a.org/x_(y)", finding: "", bearing: "supports" };
    p.reasons = p.reasons.map((r) => ({ ...r, sources: [source] }));
    p.sections[1].heading = "Records";
    const md = toMarkdown(p);
    expect(md).toMatch(/^# Silence & Distance: Ünder\n\nSection 0/);
    expect(md).toContain("## Records\n\nSection 1");
    expect(md.match(/A study/g)).toHaveLength(1);
    expect(md).toContain("(https://a.org/x_%28y%29)");
    expect(fileName(p)).toBe("silence-distance-under.md");
    expect(toMarkdown(m.newPiece())).toBe("");
  });

  it("keeps paragraphs apart, lists together, and leaves out sources the paper hides", () => {
    const p = paper();
    p.sections = [{ ...p.sections[0], text: "One.\nTwo.\n\n- a\n- b" }, { ...p.sections[3], heading: "Empty", text: "" }];
    p.reasons[0].sources = [{ title: "Contrary study", url: "https://b.org/1", finding: "", bearing: "against" }];
    expect(toMarkdown(p)).toBe("One.\n\nTwo.\n\n- a\n- b\n");
    expect(blocks(p).map((b) => b.kind)).toEqual(["text", "text", "text"]);
    p.sections[0].text = "The contrary study says no.";
    expect(toMarkdown(p)).toContain("https://b.org/1");
  });
});
