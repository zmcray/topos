import { describe as group, expect, it, vi } from "vitest";
import { blocks, fileName, toMarkdown } from "../../studio/src/export";
import { findQuote, offersWording } from "../../studio/src/guard";
import * as m from "../../studio/src/model";
import * as partner from "../../studio/src/partner";
import { holeCount, isSettled, lineOf, liveNotes, nextMove, openNotes, reasonState, stateWords, stepState, writtenForOldClaim } from "../../studio/src/path";
import { createSaver, deviceStore, heldPieces, hold, MAX_BYTES, newestCopy, reconcile, release, stamp } from "../../studio/src/store";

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
  of: m.reasonPrint(p, r),
  claim: p.claim.text,
  tests: m.REASON_TESTS.map((id) => ({ id, holds: !fails.includes(id), why: "w" })),
  question: "q",
});
const opposed = (p: m.Piece, reply = ""): m.Opposition => ({
  of: p.claim.text, against: "No", unstated: "u", question: "q", keystone: null, reply, judged: reply ? { of: reply, met: true, why: "w" } : null, stoodOn: "",
});
const reading = (p: m.Piece, verdict: m.Reading["verdict"] = null): m.Reading => ({
  of: m.fingerprint(m.draftText(p)), understood: "u", moved: "m", before: "", reasons: [], lost: null, stillAsking: "", verdict,
});

group("the path", () => {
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
    for (const [field, word] of [["proof", "Show"], ["objection", "Face"], ["answer", "Answer"]] as const) {
      expect(say()).toMatch(new RegExp(`^${word}`));
      p = m.editReason(p, p.reasons[0].id, { [field]: "x" });
    }
    expect(say()).toBe("Test the whole case");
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
    expect(say()).toBe("Have it read by a stranger");
    p.reading = reading(p);
    p.notes = [{ id: "a", sectionId: p.sections[0].id, quote: "Words", text: "No", kind: "attack", state: "open" }];
    expect(say()).toBe("Decide if that is what you meant");
    p.reading.verdict = "yes";
    expect(nextMove(p)).toMatchObject({ say: "Deal with 1 note", target: "a" });
    expect(isSettled(p, "read")).toBe(false);
    p = m.settleNote(p, "a", "kept");
    expect(nextMove(p).done).toBe(true);
    p = m.editSection(p, p.sections[0].id, { text: "Other words." });
    expect(nextMove(p).done).toBeUndefined();
    expect(stepState(p, "read")).toBe("reopened");
  });

  it("never waits on a test when Claude can't be reached", () => {
    let p = paper();
    p.sections = [];
    expect(nextMove(p).say).toBe("Test the whole case");
    expect(nextMove(p, false).say).toBe("Start the draft");
    p = paper();
    expect(nextMove(p, false).step).toBe("read");
  });

  it("shows a reopened claim as reopened and remembers the old wording once", () => {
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
    expect(reasonState(p, r).is).toBe("untested");
    p = m.editReason(p, r.id, { verdict: verdict(p, r, ["proof", "objection"]) });
    expect(reasonState(p, p.reasons[0])).toEqual({ is: "weak", test: "proof" });
    p = m.editReason(p, r.id, { stoodOn: m.reasonPrint(p, r) });
    expect(reasonState(p, p.reasons[0]).is).toBe("stood-on");
    p = m.editReason(p, r.id, { proof: "better" });
    expect(reasonState(p, p.reasons[0]).is).toBe("untested");
  });

  it("carries a changed claim through to the reasons, the opponent and the page", () => {
    let p = paper();
    p.sections = p.sections.map((s) => ({ ...s, text: "" }));
    for (const s of p.sections) p = m.editSection(p, s.id, { text: "Written." });
    for (const r of p.reasons) p = m.editReason(p, r.id, { verdict: verdict(p, r) });
    p.opposition = opposed(p, "Yes");
    expect([isSettled(p, "case"), isSettled(p, "draft"), holeCount(p)]).toEqual([true, true, 0]);
    p = m.lockClaim(m.setClaim(m.reopenClaim(p), "Something else."));
    expect([isSettled(p, "case"), isSettled(p, "draft")]).toEqual([false, false]);
    expect(stateWords(p, p.reasons[0], true)).toBe("Tested on your old claim");
    expect(p.claim.past).toContain("Remote teams fail when managers stop writing things down.");
    expect(nextMove(p).say).toBe("Test the whole case");
    /* A stray edit doesn't make a section fit the new claim. Only the writer can say so. */
    const { id } = p.sections[1];
    p = m.editSection(p, id, { text: "Written. " });
    expect(writtenForOldClaim(p, p.sections[1])).toBe(true);
    p = m.editSection(p, id, { forClaim: p.claim.text });
    expect(writtenForOldClaim(p, p.sections[1])).toBe(false);
  });

  it("asks a draft the writer brought to say the claim they locked", () => {
    let p: m.Piece = { ...m.newPiece(), sections: [m.newSection("whole", null, "Open late. It costs nothing.")] };
    p = m.lockClaim(m.setClaim(p, "Open late 2 nights a week."));
    expect(isSettled(p, "draft")).toBe(false);
    p = m.editSection(p, p.sections[0].id, { text: "Open late 2 nights a week. It costs little." });
    expect(isSettled(p, "draft")).toBe(true);
  });

  it("takes Topos's objection when the writer clears their own", () => {
    let p = paper();
    p = m.editReason(p, p.reasons[0].id, { objection: "", rival: "A harder one" });
    expect(reasonState(p, p.reasons[0]).is).toBe("untested");
  });

  it("keeps a half-written answer when its question goes away", () => {
    const p = m.keepAnswer({ ...m.newPiece(), answering: " Because of June. " }, "Why?");
    expect([p.answering, p.talk[0].question, p.talk[0].answer]).toEqual(["", "Why?", "Because of June."]);
    expect(m.keepAnswer(p, "Why?")).toBe(p);
  });

  it("draws the first hole where the writer can fix it", () => {
    let p = paper();
    const line = () => lineOf(p, p.reasons[0]);
    expect(line()).toMatchObject({ proof: "filled", answer: "filled", page: "solid", says: "Not tested", step: "case" });
    p = m.editReason(p, p.reasons[0].id, { verdict: verdict(p, p.reasons[0], ["objection"]) });
    expect(line()).toMatchObject({ proof: "solid", answer: "hole", says: "Objection still stands" });
    p = m.editReason(p, p.reasons[0].id, { verdict: verdict(p, p.reasons[0]) });
    p.notes = [{ id: "n", sectionId: p.sections[1].id, quote: "Section 1", text: "t", kind: "leap", state: "open" }];
    expect(line()).toMatchObject({ page: "hole", says: "1 note open", step: "draft", target: p.sections[1].id });
    p = m.editReason(p, p.reasons[0].id, { proof: " " });
    expect(line()).toMatchObject({ proof: "hole", says: "No proof yet" });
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

  it("opens a paper saved by the first version without losing a word", () => {
    const old = {
      ...JSON.parse(JSON.stringify(paper())),
      step: "defend",
      claimCheck: { of: "x", question: "q", tests: [{ id: "single", holds: true, why: "" }] },
      footing: { reasonId: "r", unstated: "u", question: "q" },
      opposition: "I run a firm.",
      attacks: [{ id: "a", sectionId: "s", quote: "q", text: "You are wrong", reply: "I am not, because of June.", state: "open" }],
      leads: undefined,
    };
    const p = m.readPiece(old);
    expect(p).toMatchObject({ step: "read", claimCheck: null, opposition: null, opponent: "I run a firm." });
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
    await expect(partner.readNotes(answering({ notes: [{ quote: "nope nope", note: "x" }] }), p, p.sections[0])).rejects.toMatchObject({ code: "unmatched" });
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

  it("gives the cold reader the draft and nothing about the intended claim", async () => {
    const p = paper();
    const ask = answering({ understood: "Teams are plain.", reasons: [], lost: null, stillAsking: "Why?" });
    const reading = await partner.coldRead(ask, p);
    const prompt = (ask.mock.calls as unknown as string[][])[0][0];
    expect(prompt).not.toContain(p.claim.text);
    expect(prompt).toContain("Section 0 says");
    const other = answering({ case: "No.", attacks: [] });
    await partner.takeOtherSide(other, p);
    expect((other.mock.calls as unknown as string[][])[0][0]).not.toContain(p.reasons[0].claim);
    expect(reading.of).toBe(m.fingerprint(m.draftText(p)));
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
    const reply = { link: good, proof: good, separate: good, objection: { holds: true, why: "Try saying it was trust." }, question: "Who?" };
    const p = paper();
    const v = await partner.testReason(answering(reply), p, p.reasons[0].id);
    expect(v.tests.map((t) => t.why)).toEqual(["Says who?", "Says who?", "Says who?", ""]);
    expect(v.of).toBe(m.reasonPrint(p, p.reasons[0]));
    await expect(partner.testReason(answering({ ...reply, link: reply.objection }), p, p.reasons[0].id)).rejects.toMatchObject({ code: "wording" });
  });

  it("keeps what came back when part of a whole case test fails", async () => {
    const p = paper();
    const ask = vi.fn(async (prompt: string) => {
      if (prompt.includes("Test reason")) throw new Error("busy");
      return { reason: 2, unstated: "u", against: "a", question: "q" };
    });
    const result = await partner.testCase(ask, p, true);
    expect(result.opposition?.keystone).toBe(p.reasons[1].id);
    expect(result.verdicts).toEqual({});
    await expect(partner.testCase(vi.fn(async () => Promise.reject(new Error("busy"))), p, true)).rejects.toThrow("busy");
  });

  it("finds an argument in a draft using only the writer's sentences", async () => {
    const p = { ...m.newPiece(), sections: [m.newSection("whole", null, "Meetings cost us. We lost 9 hours in May. Cut them.")] };
    const ask = answering({ claims: ["cut them.", "Stop all meetings"], reasons: [{ reason: "Meetings cost us.", proof: "We lost 9 hours in May." }, { reason: "Invented" }] });
    expect(await partner.findLeads(ask, p)).toEqual({ claims: ["Cut them."], reasons: [{ claim: "Meetings cost us.", proof: "We lost 9 hours in May." }] });
  });

  it("ties attacks to the section they hit", async () => {
    const p = paper();
    const { attacks } = await partner.takeOtherSide(answering({ case: "I run a remote firm. This is wrong.", attacks: [{ quote: "Section 2 says", attack: "It doesn't." }] }), p);
    expect(attacks[0].sectionId).toBe(p.sections[2].id);
  });

  it("keeps only https sources and searches with nothing but the reason", async () => {
    const p = paper();
    const ask = answering({ sources: [{ title: "A", url: "https://a.org/x", finding: "f" }, { title: "B", url: "javascript:alert(1)" }] });
    expect(await partner.findSources(ask, p.reasons[0])).toHaveLength(1);
    const prompt = (ask.mock.calls as unknown as string[][])[0][0];
    expect(prompt).not.toContain(p.claim.text);
  });

  it("rejects replies with the wrong shape", async () => {
    await expect(partner.testClaim(answering({ question: "x" }), paper())).rejects.toMatchObject({ code: "shape" });
    await expect(partner.oppose(answering({ reason: 9, unstated: "x", question: "y" }), paper())).rejects.toMatchObject({ code: "empty" });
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

  it("never overwrites typed words from another device", () => {
    const mine = { ...m.newPiece(5), device: "here" };
    const theirs = { ...mine, device: "there", updatedAt: 9, title: "T" };
    const seen = new Set([stamp(mine)]);
    expect(reconcile("here", false, seen, theirs).keep).toBe("theirs");
    const both = reconcile("here", true, seen, theirs);
    expect(both.keep === "both" && both.copy.title).toBe("T (from your other window)");
    expect(both.keep === "both" && both.copy.id).not.toBe(mine.id);
    expect(reconcile("here", true, new Set([stamp(theirs)]), theirs).keep).toBe("mine");
    expect(reconcile("here", true, seen, { ...theirs, device: "here" }).keep).toBe("mine");
    /* A device with a slow clock still counts. */
    expect(reconcile("here", false, seen, { ...theirs, updatedAt: 2 }).keep).toBe("theirs");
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

  it("opens the newest words, saved or not, and keeps 2 windows apart", () => {
    localStorage.clear();
    const stored = { ...m.newPiece(10), device: "a" };
    expect(newestCopy(stored)).toEqual({ piece: stored, unsaved: false });
    hold({ ...stored, updatedAt: 20, title: "typed in a" });
    hold({ ...stored, updatedAt: 30, title: "typed in b", device: "b" });
    expect(newestCopy(stored)).toMatchObject({ piece: { title: "typed in b" }, unsaved: true });
    release(stored.id, 99, "b");
    expect(newestCopy(stored).piece.title).toBe("typed in a");
    localStorage.clear();
  });

  it("holds unsaved edits in the browser until they are confirmed", async () => {
    localStorage.clear();
    const p = m.newPiece(10);
    hold({ ...p, updatedAt: 20 });
    release(p.id, 15);
    expect(heldPieces()).toHaveLength(1);
    release(p.id, 20);
    expect(heldPieces()).toHaveLength(0);
    await deviceStore().save(p);
    const seen: m.Piece[][] = [];
    deviceStore().watch((pieces) => seen.push(pieces), () => {});
    expect(seen[0]).toEqual([p]);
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
