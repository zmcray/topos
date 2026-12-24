import { findQuote } from "./guard";
import { draftText, ENOUGH_TO_READ, fingerprint, isWhole, reasonPrint, shorten, wordCount, type Note, type Piece, type Reason, type ReasonTestId, type Section, type Step } from "./model";

export const STEP_NAMES: Record<Step, string> = { claim: "Claim", case: "Case", draft: "Draft", read: "Read" };

/** Locked, reopened, active and open are the four states in DESIGN.md. */
export type StepState = "locked" | "reopened" | "active" | "open";

/* Reasons */

export type ReasonState =
  | { is: "blank" }
  | { is: "untested" }
  | { is: "weak"; test: ReasonTestId }
  | { is: "holds" }
  | { is: "kept" };

/** Filled boxes are never enough. A reason holds only while its last test is about the words now on screen. */
export function reasonState(r: Reason): ReasonState {
  if (!r.claim.trim()) return { is: "blank" };
  const now = reasonPrint(r);
  if (r.stoodOn === now) return { is: "kept" };
  if (r.verdict?.of !== now) return { is: "untested" };
  const { tests } = r.verdict;
  const test = WORST_FIRST.find((id) => tests.some((t) => t.id === id && !t.holds));
  return test ? { is: "weak", test } : { is: "holds" };
}

export const WORST_FIRST: ReasonTestId[] = ["separate", "link", "proof", "objection"];

export const WEAKNESS: Record<ReasonTestId, string> = {
  link: "The proof doesn't show the reason",
  proof: "The proof is thin",
  separate: "It repeats another reason",
  objection: "The objection still stands",
};

/** What a card says about its reason. Without a model there is no test, so it claims nothing. */
export function stateWords(r: Reason, model: boolean): string {
  const s = reasonState(r);
  if (s.is === "blank") return "No reason yet";
  if (s.is === "weak") return WEAKNESS[s.test];
  if (s.is === "holds") return "Holds";
  if (s.is === "kept") return "Kept as is";
  if (!model) return "Written";
  return r.verdict ? "Changed since its test" : "Not tested";
}

/** Whether the case against the whole claim has been met. */
export type OppositionState = "none" | "stale" | "unanswered" | "untested" | "failing" | "answered" | "kept";
export function oppositionState(piece: Piece): OppositionState {
  const o = piece.opposition;
  if (!o) return "none";
  /* It was made against another claim, or it leaned on a reason that is gone. */
  if (o.of !== piece.claim.text.trim() || (o.keystone && !piece.reasons.some((r) => r.id === o.keystone))) return "stale";
  const reply = o.reply.trim();
  if (!reply) return "unanswered";
  if (o.stoodOn === reply) return "kept";
  if (o.judged?.of !== reply) return "untested";
  return o.judged.met ? "answered" : "failing";
}

export const OPPOSITION_WORDS: Record<OppositionState, string> = {
  none: "Not heard yet",
  stale: "Due another test",
  unanswered: "No answer yet",
  untested: "Your answer isn't tested",
  failing: "Not answered fully",
  answered: "Answered",
  kept: "Kept as is",
};

/* Notes */

export const sectionById = (piece: Piece, id: string): Section | undefined => piece.sections.find((s) => s.id === id);

/** Whether the sentence a note is about is still on the page as it was. */
export const noteHolds = (piece: Piece, n: Note): boolean =>
  n.quote === "" || findQuote(sectionById(piece, n.sectionId)?.text ?? "", n.quote) !== null;

/** Open notes in the order of the page. */
export function openNotes(piece: Piece, sectionId?: string): Note[] {
  const at = (n: Note) => {
    const i = piece.sections.findIndex((s) => s.id === n.sectionId);
    return [i, findQuote(piece.sections[i]?.text ?? "", n.quote)?.from ?? Infinity];
  };
  return piece.notes
    .filter((n) => n.state === "open" && (!sectionId || n.sectionId === sectionId))
    .map((n) => ({ n, at: at(n) }))
    .sort((a, b) => a.at[0] - b.at[0] || (a.at[1] === b.at[1] ? 0 : a.at[1] - b.at[1]))
    .map(({ n }) => n);
}

/** Notes that still count. Once its sentence is rewritten a note stays in view, but nothing waits on it. */
export const liveNotes = (piece: Piece, sectionId?: string): Note[] => openNotes(piece, sectionId).filter((n) => noteHolds(piece, n));

const READER_KINDS: Note["kind"][] = ["attack", "lost", "asked"];
export const fromReader = (n: Note): boolean => READER_KINDS.includes(n.kind);
/** What the last reader found, worst first, and still on the page. */
export const readerNotes = (piece: Piece): Note[] => piece.notes.filter((n) => n.state === "open" && fromReader(n) && noteHolds(piece, n));

/** Written under an earlier claim. The page may still be right, so this is said once and nothing waits on it. */
export const claimMoved = (piece: Piece): boolean =>
  piece.claim.locked && piece.sections.some((s) => s.kind !== "whole" && s.text.trim() && s.forClaim && s.forClaim !== piece.claim.text.trim());

/* Steps */

export const readingIsCurrent = (piece: Piece): boolean => piece.reading !== null && piece.reading.of === fingerprint(draftText(piece));

/** Where an answer to the reader's last objection would go. */
export const answerPlace = (piece: Piece): Section | undefined =>
  piece.sections.find((s) => s.kind === "against") ?? piece.sections.find((s) => s.kind === "closing") ?? piece.sections[piece.sections.length - 1];

/** A reason with no section yet. */
export const unplaced = (piece: Piece): boolean =>
  !isWhole(piece) && piece.reasons.some((r) => r.claim.trim() && !piece.sections.some((s) => s.reasonId === r.id));

const started = (piece: Piece): boolean => piece.sections.some((s) => s.text.trim());

/** Opened again after it was locked, and not settled since. */
const claimOpen = (piece: Piece): boolean => piece.claim.reopened && !piece.claim.locked;

/** The reader passed the page as it stands, or the writer chose to leave what the reader found. Never while the claim is in doubt. */
export const finished = (piece: Piece): boolean =>
  readingIsCurrent(piece) && !claimOpen(piece) && !claimMoved(piece) && (piece.reading!.ready || readerNotes(piece).length === 0);

export function isSettled(piece: Piece, step: Step): boolean {
  switch (step) {
    case "claim":
      return piece.claim.locked;
    case "case":
      return (
        piece.reasons.length > 0 &&
        piece.reasons.every((r) => ["holds", "kept"].includes(reasonState(r).is)) &&
        ["answered", "kept"].includes(oppositionState(piece))
      );
    case "draft":
      return started(piece) && !unplaced(piece) && piece.sections.every((s) => ["loose", "whole", "against"].includes(s.kind) || s.text.trim()) && finished(piece) && liveNotes(piece).length === 0;
    case "read":
      return finished(piece);
  }
}

export function stepState(piece: Piece, step: Step): StepState {
  if (isSettled(piece, step)) return "locked";
  if (step === "claim" && piece.claim.reopened) return "reopened";
  return piece.step === step ? "active" : "open";
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function sectionName(piece: Piece, section: Section): string {
  if (section.kind === "opening") return "The opening";
  if (section.kind === "closing") return "The closing";
  if (section.kind === "against") return "The case against you";
  if (section.kind === "whole") return shorten(section.heading, 70) || "Your draft";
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

/** The one thing to do next. The writer is free to ignore it. It never points back past a draft that has begun, unless the claim is open. */
export function nextMove(piece: Piece, model = true): Move {
  if (claimOpen(piece)) return claiming(piece, model) ?? reading(piece, model);
  if (isWhole(piece)) {
    /* A draft long enough to read is read first. The rest is there for whoever goes looking for it. */
    const short = !piece.reading && wordCount(draftText(piece)) < ENOUGH_TO_READ;
    const arguingIt = Boolean(piece.claim.text.trim()) && (piece.step === "claim" || piece.step === "case");
    const work = short || arguingIt ? (claiming(piece, model) ?? arguing(piece, model)) : null;
    return work ?? (short ? { step: "draft", say: "Write it out in full", target: piece.sections[0].id } : reading(piece, model));
  }
  if (started(piece)) return drafting(piece) ?? reading(piece, model);
  return claiming(piece, model) ?? arguing(piece, model) ?? drafting(piece) ?? { step: "draft", say: "Start the draft" };
}

function claiming(piece: Piece, model: boolean): Move | null {
  if (!piece.claim.text.trim()) {
    if (piece.asking?.ready) return { step: "claim", say: "Put your claim in one sentence", target: "claim" };
    if (isWhole(piece)) return { step: "claim", say: "Say what your draft is arguing", target: "claim" };
    return { step: "claim", say: piece.asking ? shorten(piece.asking.question, 110) : "Say what you want to argue", target: "question" };
  }
  if (piece.claim.locked) return null;
  const tested = !model || piece.claimCheck?.of === piece.claim.text.trim();
  return tested ? { step: "claim", say: "Settle your claim, or change it", target: "claim" } : { step: "claim", say: "Test your claim", target: "claim", act: "claim" };
}

function arguing(piece: Piece, model: boolean): Move | null {
  if (!piece.reasons.length) return { step: "case", say: "Give your first reason" };
  const states = piece.reasons.map((r) => ({ r, s: reasonState(r) }));
  for (const { r, s } of states) {
    if (s.is === "blank") return { step: "case", say: "Say the reason in one sentence", target: r.id };
  }
  if (!model) return null;
  const weak = states.find(({ s }) => s.is === "weak");
  if (weak) return { step: "case", say: "Fix the weak reason, or keep it", target: weak.r.id };
  const against = oppositionState(piece);
  if (states.some(({ s }) => s.is === "untested") || against === "none" || against === "stale") return { step: "case", say: "Test your case", target: "opposition", act: "case" };
  if (against === "untested") return { step: "case", say: "Test your answer", target: "opposition", act: "judge" };
  if (against === "unanswered" || against === "failing") return { step: "case", say: "Answer the case against you", target: "opposition" };
  return null;
}

function drafting(piece: Piece): Move | null {
  if (!piece.sections.length) return null;
  if (unplaced(piece)) return { step: "draft", say: "Give your new reason a place in the draft" };
  const empty = piece.sections.find((s) => s.kind !== "loose" && !s.text.trim() && !(s.kind === "against" && piece.reading));
  if (!empty) return claimMoved(piece) ? { step: "draft", say: "Check the draft against your new claim" } : null;
  const say = empty.kind === "opening" ? "Write the opening" : empty.kind === "closing" ? "Write the closing" : empty.kind === "against" ? "Meet the case against you" : "Write the next section";
  return { step: "draft", say, target: empty.id };
}

function reading(piece: Piece, model: boolean): Move {
  if (!model) return { step: "read", say: "Read it through, then download it", done: piece.step === "read" };
  if (!piece.reading) return { step: "read", say: "Get it read", act: "read" };
  if (finished(piece)) return { step: "read", say: "Finished. Copy or download it", done: true };
  const left = readerNotes(piece);
  if (left.length) return { step: "draft", say: left.length === 1 ? "Deal with what stopped the reader" : `Deal with the ${count(left.length, "thing")} that stopped the reader`, target: left[0].id };
  return { step: "read", say: "Your paper changed. Get it read again", act: "read" };
}
