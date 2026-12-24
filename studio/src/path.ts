import { findQuote } from "./guard";
import {
  draftText,
  fingerprint,
  isWhole,
  reasonPrint,
  shorten,
  type Note,
  type Piece,
  type Reason,
  type ReasonTestId,
  type Section,
  type Step,
} from "./model";

export const STEP_NAMES: Record<Step, string> = { claim: "Claim", case: "Case", draft: "Draft", read: "Read" };

/** Locked, reopened, active and open are the four states in DESIGN.md. */
export type StepState = "locked" | "reopened" | "active" | "open";

/* Reasons */

export type ReasonState =
  | { is: "blank"; gap: "claim" | "proof" | "objection" | "answer" }
  | { is: "untested" }
  | { is: "weak"; test: ReasonTestId }
  | { is: "holds" }
  | { is: "stood-on" };

/** Filled boxes are never enough. A reason holds only while its last test is about the words now on screen. */
export function reasonState(piece: Piece, r: Reason): ReasonState {
  for (const gap of ["claim", "proof", "objection", "answer"] as const) {
    if (!r[gap].trim() && !(gap === "objection" && r.rival.trim())) return { is: "blank", gap };
  }
  const now = reasonPrint(piece, r);
  if (r.stoodOn === now) return { is: "stood-on" };
  if (r.verdict?.of !== now) return { is: "untested" };
  const { tests } = r.verdict;
  const test = WORST_FIRST.find((id) => tests.some((t) => t.id === id && !t.holds));
  return test ? { is: "weak", test } : { is: "holds" };
}

const WORST_FIRST: ReasonTestId[] = ["separate", "link", "proof", "objection"];

export const WEAKNESS: Record<ReasonTestId, string> = {
  link: "Proof doesn't show it",
  proof: "Proof is thin",
  separate: "Repeats another reason",
  objection: "Objection still stands",
};

/** What a card says about its reason. Without a model there is no test, so it claims nothing. */
export function stateWords(piece: Piece, r: Reason, model: boolean): string {
  const s = reasonState(piece, r);
  if (s.is === "blank") return GAPS[s.gap];
  if (s.is === "weak") return WEAKNESS[s.test];
  if (s.is === "holds") return "Holds";
  if (s.is === "stood-on") return "Your call";
  if (!model) return "Filled in";
  if (!r.verdict) return "Not tested";
  return r.verdict.claim && r.verdict.claim !== piece.claim.text.trim() ? "Tested on your old claim" : "Changed since its test";
}

const GAPS = { claim: "No reason yet", proof: "No proof yet", objection: "No objection faced", answer: "No answer yet" };

/* Notes */

export const sectionById = (piece: Piece, id: string): Section | undefined => piece.sections.find((s) => s.id === id);

/** Whether the sentence a note is about is still on the page as it was. */
export const noteHolds = (piece: Piece, n: Note): boolean =>
  n.quote === "" || findQuote(sectionById(piece, n.sectionId)?.text ?? "", n.quote) !== null;

export const openNotes = (piece: Piece, sectionId?: string): Note[] =>
  piece.notes.filter((n) => n.state === "open" && (!sectionId || n.sectionId === sectionId));

/** Notes that still count. Once its sentence is rewritten a note stays in view, but nothing waits on it. */
export const liveNotes = (piece: Piece, sectionId?: string): Note[] => openNotes(piece, sectionId).filter((n) => noteHolds(piece, n));

export const writtenForOldClaim = (piece: Piece, s: Section): boolean =>
  Boolean(piece.claim.locked && s.text.trim()) &&
  (s.kind === "whole" && !s.forClaim ? findQuote(s.text, piece.claim.text) === null : Boolean(s.forClaim) && s.forClaim !== piece.claim.text.trim());

/* The line: each reason drawn as three pieces, so a hole in the argument is a hole in the drawing. */

/** solid: dealt with. filled: words are there, untested. hole: missing or weak. */
export type Part = "solid" | "filled" | "hole";
export interface Line {
  reason: Reason;
  proof: Part;
  answer: Part;
  page: Part;
  /** The first hole, or what the last test came to. */
  says: string;
  good: boolean;
  step: Step;
  target: string;
  keystone: boolean;
}

export function lineOf(piece: Piece, reason: Reason, model = true): Line {
  const state = reasonState(piece, reason);
  const settled = state.is === "holds" || state.is === "stood-on";
  const current = reason.verdict?.of === reasonPrint(piece, reason) ? reason.verdict : null;
  const failed = (ids: ReasonTestId[]) => current?.tests.some((t) => ids.includes(t.id) && !t.holds) ?? false;
  const part = (has: boolean, ids: ReasonTestId[]): Part =>
    !has ? "hole" : settled ? "solid" : failed(ids) ? "hole" : current ? "solid" : "filled";
  const section = piece.sections.find((s) => (isWhole(piece) ? s.kind === "whole" : s.reasonId === reason.id));
  /* Nothing is missing from the page until there is a page. */
  const started = piece.sections.some((s) => s.text.trim());
  const notes = section && !isWhole(piece) ? liveNotes(piece, section.id).length : 0;
  const old = section ? writtenForOldClaim(piece, section) : false;
  const page: Part = isWhole(piece)
    ? section && findQuote(section.text, reason.claim) ? "solid" : "filled"
    : !started ? "filled" : !section?.text.trim() || notes || old ? "hole" : "solid";

  let says = stateWords(piece, reason, model);
  let step: Step = "case";
  let target = reason.id;
  const done = settled || (state.is === "untested" && !model);
  if (done && page === "hole") {
    says = !section?.text.trim() ? "Not on the page" : old ? "Written for the old claim" : count(notes, "note") + " open";
    step = "draft";
    target = section?.id ?? "";
  }
  return {
    reason,
    proof: part(Boolean(reason.proof.trim()), ["link", "proof", "separate"]),
    answer: part(Boolean((reason.objection.trim() || reason.rival.trim()) && reason.answer.trim()), ["objection"]),
    page,
    says,
    good: done && page !== "hole",
    step,
    target,
    keystone: piece.reasons.length > 1 && piece.opposition?.keystone === reason.id && piece.opposition.of === piece.claim.text.trim(),
  };
}

/** Whether the case against the whole claim has been met. */
export function oppositionState(piece: Piece): "none" | "stale" | "unanswered" | "untested" | "failing" | "answered" {
  const o = piece.opposition;
  if (!o) return "none";
  if (o.of !== piece.claim.text.trim()) return "stale";
  const reply = o.reply.trim();
  if (!reply) return "unanswered";
  if (o.stoodOn === reply) return "answered";
  if (o.judged?.of !== reply) return "untested";
  return o.judged.met ? "answered" : "failing";
}

export const holeCount = (piece: Piece): number =>
  piece.reasons.reduce((n, r) => {
    const line = lineOf(piece, r);
    return n + [line.proof, line.answer, line.page].filter((p) => p === "hole").length;
  }, 0) + (["answered", "none", "untested"].includes(oppositionState(piece)) ? 0 : 1);

/* Steps */

export const readingIsCurrent = (piece: Piece): boolean =>
  piece.reading !== null && piece.reading.of === fingerprint(draftText(piece));

export function isSettled(piece: Piece, step: Step): boolean {
  switch (step) {
    case "claim":
      return piece.claim.locked;
    case "case":
      return (
        piece.reasons.length > 0 &&
        piece.reasons.every((r) => ["holds", "stood-on"].includes(reasonState(piece, r).is)) &&
        oppositionState(piece) === "answered"
      );
    case "draft":
      return (
        piece.sections.length > 0 &&
        (piece.claim.locked || !isWhole(piece)) &&
        piece.sections.every((s) => (s.kind === "loose" || s.text.trim()) && !writtenForOldClaim(piece, s)) &&
        liveNotes(piece).length === 0
      );
    case "read":
      return readingIsCurrent(piece) && piece.reading?.verdict === "yes" && liveNotes(piece).length === 0;
  }
}

export function stepState(piece: Piece, step: Step): StepState {
  if (isSettled(piece, step)) return "locked";
  if (step === "claim" && piece.claim.past.length > 0) return "reopened";
  if (step === "read" && piece.reading?.verdict === "yes") return "reopened";
  return piece.step === step ? "active" : "open";
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function sectionName(piece: Piece, section: Section): string {
  if (section.kind === "opening") return "The opening";
  if (section.kind === "closing") return "The closing";
  if (section.kind === "whole") return "Your draft";
  if (section.kind === "loose") return "A loose passage";
  const reason = piece.reasons.find((r) => r.id === section.reasonId);
  return shorten(reason?.claim ?? "", 70) || "A reason";
}

/* The next move */

export interface Move {
  step: Step;
  say: string;
  /** The reason, section or note this move is about. */
  target?: string;
  done?: boolean;
  /** The button that does it, so 1 press is enough. */
  act?: Act;
}
export type Act = "claim" | "case" | "judge" | "read";

/** The one thing to do next. The writer is free to ignore it. Without a model, nothing waits on a test. */
export function nextMove(piece: Piece, model = true): Move {
  if (!piece.claim.text.trim()) {
    if (piece.asking?.ready) return { step: "claim", say: "Put your claim in one sentence", target: "claim" };
    return { step: "claim", say: piece.asking ? shorten(piece.asking.question, 110) : "Say what you want to argue", target: "question" };
  }
  if (!piece.claim.locked) {
    const tested = !model || piece.claimCheck?.of === piece.claim.text.trim();
    return tested ? { step: "claim", say: "Lock your claim, or mend it", target: "claim" } : { step: "claim", say: "Test your claim", target: "claim", act: "claim" };
  }

  if (piece.reasons.length === 0) return { step: "case", say: "Give your first reason" };
  const states = piece.reasons.map((r) => ({ r, s: reasonState(piece, r) }));
  for (const { r, s } of states) {
    if (s.is !== "blank") continue;
    const say = {
      claim: "Say the reason in one sentence",
      proof: "Show how you know",
      objection: "Face the best objection",
      answer: "Answer the objection",
    }[s.gap];
    return { step: "case", say, target: r.id };
  }
  if (model) {
    const weak = states.find(({ s }) => s.is === "weak");
    if (weak) return { step: "case", say: "Mend the weak reason, or stand on it", target: weak.r.id };
    const opposition = oppositionState(piece);
    if (states.some(({ s }) => s.is === "untested") || opposition === "none" || opposition === "stale") {
      return { step: "case", say: "Test the whole case", target: "opposition", act: "case" };
    }
    if (opposition === "untested") return { step: "case", say: "See if your answer settles it", target: "opposition", act: "judge" };
    if (opposition === "unanswered" || opposition === "failing") return { step: "case", say: "Answer the case against you", target: "opposition" };
  }

  if (piece.sections.length === 0) return { step: "draft", say: "Start the draft" };
  const missing = !isWhole(piece) && piece.reasons.find((r) => r.claim.trim() && !piece.sections.some((s) => s.reasonId === r.id));
  if (missing) return { step: "draft", say: "Give your new reason a place on the page" };
  const empty = piece.sections.find((s) => s.kind !== "loose" && !s.text.trim());
  if (empty) {
    const say = empty.kind === "opening" ? "Write the opening" : empty.kind === "closing" ? "Write the closing" : "Write the next section";
    return { step: "draft", say, target: empty.id };
  }
  const old = piece.sections.find((s) => writtenForOldClaim(piece, s));
  if (old) return { step: "draft", say: isWhole(piece) ? "Bring your draft up to your claim" : "Check what you wrote for the old claim", target: old.id };
  const read = model && readingIsCurrent(piece);
  if (read && piece.reading?.verdict !== "yes") return { step: "read", say: "Decide if that is what you meant" };
  const notes = liveNotes(piece);
  if (notes.length) return { step: "draft", say: `Deal with ${count(notes.length, "note")}`, target: notes[0].id };

  if (!model) return { step: "read", say: "Read it through and take it with you", done: piece.step === "read" };
  if (!piece.reading) return { step: "read", say: "Have it read by a stranger", act: "read" };
  if (!read) return { step: "read", say: "Your paper changed. Have it read again", act: "read" };
  return { step: "read", say: "Finished. Take it with you", done: true };
}
