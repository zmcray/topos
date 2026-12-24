import { expect, it } from "vitest";
import * as exporting from "../../studio/src/export";
import * as m from "../../studio/src/model";
import { isSettled, nextMove, reasonState } from "../../studio/src/path";

const full = (claim: string): m.Reason => ({ ...m.newReason(claim), proof: "p", objection: "o", answer: "a" });

it("keeps the first line of a hard-wrapped draft in the text", () => {
  const wrapped = "We should keep the library open until nine on two nights\na week. It costs little.";
  expect(m.splitTitle(wrapped)).toEqual({ title: "", text: wrapped });
  expect(m.splitTitle("Open late\n\nThe library shuts at 6.").title).toBe("Open late");
  expect(m.splitTitle("# Open late\nThe library shuts at 6.").title).toBe("Open late");
});

it("tests a reason again once the one it repeated is gone", () => {
  let p = m.lockClaim(m.setClaim(m.newPiece(), "C"));
  p.reasons = [full("one"), full("the same as one")];
  const [a, b] = p.reasons;
  p = m.editReason(p, a.id, {
    verdict: { of: m.reasonPrint(a), question: "q", tests: m.REASON_TESTS.map((id) => ({ id, holds: id !== "separate", why: "w" })) },
  });
  expect(reasonState(p.reasons[0])).toEqual({ is: "weak", test: "separate" });
  expect(reasonState(m.removeReason(p, b.id).reasons[0]).is).toBe("untested");
  expect(m.removeReason(p, b.id).reasons[0].verdict).toBeNull();
});

it("doesn't call the draft done while a reason has no place on the page", () => {
  let p = m.lockClaim(m.setClaim(m.newPiece(), "C"));
  p.reasons = [full("one")];
  p = m.layOut(p);
  for (const s of p.sections) p = m.editSection(p, s.id, { text: "Words." });
  p.reading = { of: m.fingerprint(m.draftText(p)), understood: "u", moved: "", ready: true, against: "", round: 1 };
  expect(isSettled(p, "draft")).toBe(true);
  p.reasons = [...p.reasons, full("two")];
  expect(nextMove(p, false).say).toBe("Give your new reason a place in the draft");
  expect(isSettled(p, "draft")).toBe(false);
});

it("hands over every word when a paper with no draft can't be saved", () => {
  const p = { ...m.newPiece(), answering: "half an answer", talk: [{ id: "t", question: "q", answer: "It fails from silence." }] };
  const file = (exporting as { everything?: (p: m.Piece) => string }).everything ?? exporting.toMarkdown;
  expect(file(p)).toContain("It fails from silence.");
  expect(file(p)).toContain("half an answer");
});

it("lists a source against the writer only when the draft names it", () => {
  const p = m.newPiece();
  p.reasons = [{ ...full("one"), sources: [{ title: "Contrary", url: "https://a.org/1", finding: "", bearing: "against" }] }];
  p.sections = [m.newSection("whole", null, "See data.org for the counts.")];
  expect(exporting.sourcesOf(p)).toEqual([]);
  p.sections = [m.newSection("whole", null, "See a.org for the counts.")];
  expect(exporting.sourcesOf(p)).toHaveLength(1);
});
