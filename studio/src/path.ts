import { draftText, fingerprint, shorten, STEPS, type Piece, type Reason, type Section, type Step } from "./model";

export const STEP_NAMES: Record<Step, string> = {
  think: "Think",
  claim: "Claim",
  argue: "Argue",
  draft: "Draft",
  defend: "Defend",
  finish: "Finish",
};

/** Locked, reopened, active and open are the four states in DESIGN.md. */
export type StepState = "locked" | "reopened" | "active" | "open";

export type ReasonGap = "claim" | "proof" | "objection" | "answer" | null;

export function reasonGap(reason: Reason): ReasonGap {
  if (!reason.claim.trim()) return "claim";
  if (!reason.proof.trim()) return "proof";
  if (!reason.objection.trim()) return "objection";
  if (!reason.answer.trim()) return "answer";
  return null;
}

export const readingIsCurrent = (piece: Piece): boolean =>
  piece.reading !== null && piece.reading.of === fingerprint(draftText(piece));

export function isSettled(piece: Piece, step: Step): boolean {
  switch (step) {
    case "think":
      return Boolean(piece.claim.text.trim());
    case "claim":
      return piece.claim.locked;
    case "argue":
      return piece.reasons.length > 0 && piece.reasons.every((r) => reasonGap(r) === null);
    case "draft":
      return (
        piece.sections.length > 0 &&
        piece.sections.every((s) => s.text.trim()) &&
        piece.notes.every((n) => n.state !== "open")
      );
    case "defend":
      return piece.attacks.length > 0 && piece.attacks.every((a) => a.state !== "open");
    case "finish":
      return readingIsCurrent(piece) && piece.reading?.verdict === "yes";
  }
}

export function stepState(piece: Piece, step: Step): StepState {
  if (isSettled(piece, step)) return "locked";
  if (step === "claim" && piece.claim.past.length > 0) return "reopened";
  if (step === "finish" && piece.reading?.verdict === "yes") return "reopened";
  return piece.step === step ? "active" : "open";
}

export interface Move {
  step: Step;
  say: string;
  /** The reason, section, note or attack this move is about. */
  target?: string;
  done?: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function sectionName(piece: Piece, section: Section): string {
  if (section.kind === "opening") return "The opening";
  if (section.kind === "closing") return "The closing";
  if (section.kind === "loose") return "A loose passage";
  const reason = piece.reasons.find((r) => r.id === section.reasonId);
  return reason ? shorten(reason.claim, 70) : "A reason";
}

/** The one thing to do next. The writer is free to ignore it. */
export function nextMove(piece: Piece): Move {
  if (!piece.claim.text.trim()) {
    const said = piece.talk.filter((t) => t.answer.trim()).length;
    if (said === 0) return { step: "think", say: "Say what you want to argue" };
    if (said < 3) return { step: "think", say: piece.asking ? shorten(piece.asking.question, 110) : "Answer one more question" };
    return { step: "claim", say: "Put your claim in one sentence" };
  }
  if (!piece.claim.locked) return { step: "claim", say: "Test your claim, then lock it" };

  if (piece.reasons.length === 0) return { step: "argue", say: "Give your first reason" };
  for (const reason of piece.reasons) {
    const gap = reasonGap(reason);
    const name = shorten(reason.claim, 46);
    if (gap === "claim") return { step: "argue", say: "Say the reason in one sentence", target: reason.id };
    if (gap === "proof") return { step: "argue", say: `Show how you know: ${name}`, target: reason.id };
    if (gap === "objection") return { step: "argue", say: `Face the best objection to: ${name}`, target: reason.id };
    if (gap === "answer") return { step: "argue", say: `Answer the objection to: ${name}`, target: reason.id };
  }

  if (piece.sections.length === 0) return { step: "draft", say: "Set out the page" };
  const empty = piece.sections.find((s) => !s.text.trim());
  if (empty) {
    const name = sectionName(piece, empty);
    const say =
      empty.kind === "opening" ? "Write the opening" : empty.kind === "closing" ? "Write the closing" : `Write: ${shorten(name, 50)}`;
    return { step: "draft", say, target: empty.id };
  }
  const notes = piece.notes.filter((n) => n.state === "open");
  if (notes.length) return { step: "draft", say: `Settle ${plural(notes.length, "note")}`, target: notes[0].sectionId };

  if (piece.attacks.length === 0) return { step: "defend", say: "Hear the case against you" };
  const attacks = piece.attacks.filter((a) => a.state === "open");
  if (attacks.length) return { step: "defend", say: `Answer ${plural(attacks.length, "attack")}`, target: attacks[0].id };

  if (!piece.reading) return { step: "finish", say: "See what a cold reader takes away" };
  if (!readingIsCurrent(piece)) return { step: "finish", say: "Your paper changed. Have it read again" };
  if (piece.reading.verdict !== "yes") return { step: "finish", say: "Decide if that is what you meant" };
  return { step: "finish", say: "Finished. Take it with you", done: true };
}

export const settledCount = (piece: Piece): number => STEPS.filter((s) => isSettled(piece, s)).length;
