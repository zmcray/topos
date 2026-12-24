import { describe as group, expect, it, vi } from "vitest";
import { fileName, toMarkdown } from "../../studio/src/export";
import { findQuote, offersWording } from "../../studio/src/guard";
import * as m from "../../studio/src/model";
import * as partner from "../../studio/src/partner";
import { isSettled, nextMove, stepState } from "../../studio/src/path";
import { createSaver, deviceStore, heldPieces, hold, MAX_BYTES, reconcile, release } from "../../studio/src/store";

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

group("the path", () => {
  it("walks a paper from nothing to finished, one move at a time", () => {
    let p = m.newPiece();
    const at = () => nextMove(p).step;
    expect(at()).toBe("think");
    p.talk = ["a", "b", "c"].map((answer, i) => ({ id: String(i), question: "q", answer }));
    expect(at()).toBe("claim");
    p = m.setClaim(p, "  A claim. ");
    expect(isSettled(p, "claim")).toBe(false);
    p = m.lockClaim(p);
    expect(p.claim.text).toBe("A claim.");
    expect(nextMove(p).say).toBe("Give your first reason");
    p.reasons = [m.newReason("Because")];
    for (const [field, word] of [["proof", "Show"], ["objection", "Face"], ["answer", "Answer"]] as const) {
      expect(nextMove(p).say).toMatch(new RegExp(`^${word}`));
      p = m.editReason(p, p.reasons[0].id, { [field]: "x" });
    }
    expect(nextMove(p).say).toBe("Set out the page");
    p = m.layOut(p);
    for (const s of p.sections) {
      expect(nextMove(p).target).toBe(s.id);
      p = m.editSection(p, s.id, { text: "Words." });
    }
    expect(at()).toBe("defend");
    p.attacks = [{ id: "a", sectionId: p.sections[0].id, quote: "Words", text: "No", reply: "", state: "open" }];
    expect(nextMove(p).say).toBe("Answer 1 attack");
    p.attacks[0].state = "answered";
    expect(at()).toBe("finish");
    p.reading = { of: m.fingerprint(m.draftText(p)), understood: "u", reasons: [], lost: null, stillAsking: "", verdict: "yes" };
    expect(nextMove(p).done).toBe(true);
    p = m.editSection(p, p.sections[0].id, { text: "Other words." });
    expect(nextMove(p).done).toBeUndefined();
    expect(stepState(p, "finish")).toBe("reopened");
  });

  it("shows a reopened claim as reopened and remembers the old wording once", () => {
    let p = m.reopenClaim(m.lockClaim(m.setClaim(m.newPiece(), "One.")));
    p = m.reopenClaim(m.lockClaim(p));
    expect(p.claim.past).toEqual(["One."]);
    expect(stepState(p, "claim")).toBe("reopened");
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
    "Does this mean “every remote team needs a written log”?",
  ])("catches offered wording: %s", (reply) => expect(offersWording(reply, "Remote teams fail.")).toBe(true));

  it.each([
    "Who decides that a team has failed, and by when?",
    "You say “They fail from silence”. Whose silence?",
    "The word “fail” covers both missed dates and people quitting. Which one?",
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
    await expect(partner.readNotes(answering({ notes: [{ quote: "nope nope", note: "x" }] }), p, p.sections[0])).rejects.toMatchObject({ code: "wording" });
    await expect(partner.readNotes(answering({ notes: [] }), p, p.sections[0])).resolves.toEqual([]);
  });

  it("refuses a question that hands over a sentence", async () => {
    const ask = answering({ question: "Why not say “distance was never the real problem here”?" });
    await expect(partner.pressReason(ask, paper(), paper().reasons[0].id)).rejects.toMatchObject({ code: "wording" });
  });

  it("gives the model 1 second chance, and says why the first reply was dropped", async () => {
    const p = paper();
    const replies = [{ question: "Try saying it was trust." }, { question: "Whose silence?" }];
    const ask = vi.fn(async (_prompt: string) => replies.shift());
    await expect(partner.insist(ask, (a) => partner.pressReason(a, p, p.reasons[0].id))).resolves.toBe("Whose silence?");
    expect(ask.mock.calls[1][0]).toContain("thrown out");
    const stubborn = answering({ question: "Try saying it was trust." });
    await expect(partner.insist(stubborn, (a) => partner.pressReason(a, p, p.reasons[0].id))).rejects.toMatchObject({ code: "wording" });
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
    expect(reading.of).toBe(m.fingerprint(m.draftText(p)));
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
    await expect(partner.findFooting(answering({ reason: 9, unstated: "x", question: "y" }), paper())).rejects.toMatchObject({ code: "shape" });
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
    expect(reconcile(mine, false, 5, theirs).keep).toBe("theirs");
    const both = reconcile(mine, true, 5, theirs);
    expect(both.keep === "both" && both.copy.title).toBe("T (from your other device)");
    expect(both.keep === "both" && both.copy.id).not.toBe(mine.id);
    expect(reconcile(mine, true, 9, theirs).keep).toBe("mine");
    expect(reconcile(mine, true, 5, { ...theirs, device: "here" }).keep).toBe("mine");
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
});
