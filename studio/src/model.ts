export type Step = "think" | "claim" | "argue" | "draft" | "defend" | "finish";
export const STEPS: Step[] = ["think", "claim", "argue", "draft", "defend", "finish"];

export interface Turn {
  id: string;
  question: string;
  answer: string;
}

/** The question on the table, kept with the paper so it is still there tomorrow. */
export interface Interview {
  question: string;
  /** True once the writer has said something a reasonable person could dispute. */
  ready: boolean;
  /** A line of the writer's own that sounds closest to a claim. */
  closest: string;
}

export interface ClaimTest {
  id: "arguable" | "specific" | "single" | "reader";
  holds: boolean;
  why: string;
}

export interface ClaimCheck {
  /** The claim these results are about, so an edit makes them stale. */
  of: string;
  tests: ClaimTest[];
  question: string;
}

export interface Source {
  title: string;
  url: string;
  finding: string;
  bearing: "supports" | "against";
}

export interface Reason {
  id: string;
  claim: string;
  proof: string;
  sources: Source[];
  objection: string;
  objectionBy: "writer" | "topos";
  answer: string;
  /** The last thing Topos asked about this reason. */
  question: string;
}

export interface Footing {
  reasonId: string;
  unstated: string;
  question: string;
}

export interface Section {
  id: string;
  kind: "opening" | "reason" | "loose" | "closing";
  reasonId: string | null;
  heading: string;
  text: string;
}

export type NoteKind = "unclear" | "unsupported" | "leap" | "repeats" | "borrowed";

export interface Note {
  id: string;
  sectionId: string;
  quote: string;
  kind: NoteKind;
  text: string;
  state: "open" | "settled" | "kept";
}

export interface Attack {
  id: string;
  sectionId: string;
  quote: string;
  text: string;
  reply: string;
  state: "open" | "answered" | "conceded";
}

export interface Reading {
  /** Fingerprint of the draft that was read. */
  of: string;
  understood: string;
  reasons: string[];
  lost: { quote: string; why: string } | null;
  stillAsking: string;
  verdict: "yes" | "no" | null;
}

export interface Piece {
  id: string;
  title: string;
  reader: string;
  createdAt: number;
  updatedAt: number;
  device: string;
  step: Step;
  talk: Turn[];
  asking: Interview | null;
  claim: { text: string; locked: boolean; past: string[] };
  claimCheck: ClaimCheck | null;
  reasons: Reason[];
  footing: Footing | null;
  sections: Section[];
  notes: Note[];
  opposition: string;
  attacks: Attack[];
  reading: Reading | null;
}

export const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);

export function newPiece(now = Date.now()): Piece {
  return {
    id: newId(),
    title: "",
    reader: "",
    createdAt: now,
    updatedAt: now,
    device: "",
    step: "think",
    talk: [],
    asking: null,
    claim: { text: "", locked: false, past: [] },
    claimCheck: null,
    reasons: [],
    footing: null,
    sections: [],
    notes: [],
    opposition: "",
    attacks: [],
    reading: null,
  };
}

export const newReason = (claim = ""): Reason => ({
  id: newId(),
  claim,
  proof: "",
  sources: [],
  objection: "",
  objectionBy: "writer",
  answer: "",
  question: "",
});

/* Reading stored data: never trust its shape. */

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const list = <T>(v: unknown, read: (item: Loose) => T): T[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object").map((x) => read(x as Loose)) : [];
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;

export function readPiece(value: unknown): Piece | null {
  const v = obj(value);
  if (!str(v.id)) return null;
  const claim = obj(v.claim);
  const check = obj(v.claimCheck);
  const footing = obj(v.footing);
  const reading = obj(v.reading);
  const lost = obj(reading.lost);
  const asking = obj(v.asking);
  return {
    id: str(v.id),
    title: str(v.title),
    reader: str(v.reader),
    createdAt: num(v.createdAt),
    updatedAt: num(v.updatedAt),
    device: str(v.device),
    step: oneOf(v.step, STEPS, "think"),
    talk: list(v.talk, (t) => ({ id: str(t.id) || newId(), question: str(t.question), answer: str(t.answer) })),
    asking: asking.question
      ? { question: str(asking.question), ready: asking.ready === true, closest: str(asking.closest) }
      : null,
    claim: {
      text: str(claim.text),
      locked: claim.locked === true,
      past: Array.isArray(claim.past) ? claim.past.map(str).filter(Boolean) : [],
    },
    claimCheck: check.of
      ? {
          of: str(check.of),
          tests: list(check.tests, (t) => ({
            id: oneOf(t.id, ["arguable", "specific", "single", "reader"] as const, "arguable"),
            holds: t.holds === true,
            why: str(t.why),
          })),
          question: str(check.question),
        }
      : null,
    reasons: list(v.reasons, (r) => ({
      id: str(r.id) || newId(),
      claim: str(r.claim),
      proof: str(r.proof),
      sources: list(r.sources, (s) => ({
        title: str(s.title),
        url: str(s.url),
        finding: str(s.finding),
        bearing: oneOf(s.bearing, ["supports", "against"] as const, "supports"),
      })),
      objection: str(r.objection),
      objectionBy: oneOf(r.objectionBy, ["writer", "topos"] as const, "writer"),
      answer: str(r.answer),
      question: str(r.question),
    })),
    footing: footing.reasonId
      ? { reasonId: str(footing.reasonId), unstated: str(footing.unstated), question: str(footing.question) }
      : null,
    sections: list(v.sections, (s) => ({
      id: str(s.id) || newId(),
      kind: oneOf(s.kind, ["opening", "reason", "loose", "closing"] as const, "loose"),
      reasonId: str(s.reasonId) || null,
      heading: str(s.heading),
      text: str(s.text),
    })),
    notes: list(v.notes, (n) => ({
      id: str(n.id) || newId(),
      sectionId: str(n.sectionId),
      quote: str(n.quote),
      kind: oneOf(n.kind, NOTE_KINDS, "unclear"),
      text: str(n.text),
      state: oneOf(n.state, ["open", "settled", "kept"] as const, "open"),
    })),
    opposition: str(v.opposition),
    attacks: list(v.attacks, (a) => ({
      id: str(a.id) || newId(),
      sectionId: str(a.sectionId),
      quote: str(a.quote),
      text: str(a.text),
      reply: str(a.reply),
      state: oneOf(a.state, ["open", "answered", "conceded"] as const, "open"),
    })),
    reading: reading.of
      ? {
          of: str(reading.of),
          understood: str(reading.understood),
          reasons: Array.isArray(reading.reasons) ? reading.reasons.map(str).filter(Boolean) : [],
          lost: lost.quote ? { quote: str(lost.quote), why: str(lost.why) } : null,
          stillAsking: str(reading.stillAsking),
          verdict: oneOf(reading.verdict, ["yes", "no"] as const, "no") === "yes" ? "yes" : reading.verdict === "no" ? "no" : null,
        }
      : null,
  };
}

export const NOTE_KINDS = ["unclear", "unsupported", "leap", "repeats", "borrowed"] as const;

/* Edits. Each returns a new piece. */

export function setClaim(piece: Piece, text: string): Piece {
  return { ...piece, claim: { ...piece.claim, text } };
}

export function lockClaim(piece: Piece): Piece {
  const text = piece.claim.text.trim();
  if (!text) return piece;
  return { ...piece, claim: { ...piece.claim, text, locked: true } };
}

/** Reopening keeps the old wording, so the writer can see how the claim moved. */
export function reopenClaim(piece: Piece): Piece {
  const { text, past } = piece.claim;
  return {
    ...piece,
    claim: { text, locked: false, past: past[past.length - 1] === text ? past : [...past, text] },
  };
}

export function editReason(piece: Piece, id: string, change: Partial<Reason>): Piece {
  return { ...piece, reasons: piece.reasons.map((r) => (r.id === id ? { ...r, ...change } : r)) };
}

export function moveReason(piece: Piece, id: string, by: -1 | 1): Piece {
  const from = piece.reasons.findIndex((r) => r.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= piece.reasons.length) return piece;
  const reasons = [...piece.reasons];
  [reasons[from], reasons[to]] = [reasons[to], reasons[from]];
  const next = { ...piece, reasons };
  return piece.sections.length ? layOut(next) : next;
}

export function removeReason(piece: Piece, id: string): Piece {
  const next = {
    ...piece,
    reasons: piece.reasons.filter((r) => r.id !== id),
    footing: piece.footing?.reasonId === id ? null : piece.footing,
  };
  return piece.sections.length ? layOut(next) : next;
}

/**
 * Match the page to the argument: an opening, one section per reason in order, a closing.
 * Written text is never dropped. A section whose reason is gone stays on the page as "loose".
 */
export function layOut(piece: Piece): Piece {
  const blank = (kind: Section["kind"], reasonId: string | null = null): Section => ({
    id: newId(),
    kind,
    reasonId,
    heading: "",
    text: "",
  });
  const old = piece.sections;
  const written = (s: Section) => Boolean(s.text.trim() || s.heading.trim());
  const opening = old.find((s) => s.kind === "opening") ?? blank("opening");
  const closing = old.find((s) => s.kind === "closing") ?? blank("closing");
  const reasons = piece.reasons
    .filter((r) => r.claim.trim())
    .map((r) => old.find((s) => s.reasonId === r.id) ?? blank("reason", r.id));
  const kept = new Set([opening.id, closing.id, ...reasons.map((s) => s.id)]);
  const loose = old
    .filter((s) => !kept.has(s.id) && written(s))
    .map((s): Section => ({ ...s, kind: "loose", reasonId: null }));
  return { ...piece, sections: [opening, ...reasons, ...loose, closing] };
}

export function editSection(piece: Piece, id: string, change: Partial<Section>): Piece {
  return { ...piece, sections: piece.sections.map((s) => (s.id === id ? { ...s, ...change } : s)) };
}

/** Add the writer's own earlier words to the end of a section. */
export function placeWords(piece: Piece, sectionId: string, words: string): Piece {
  const section = piece.sections.find((s) => s.id === sectionId);
  const clean = words.trim();
  if (!section || !clean) return piece;
  const text = section.text.trim() ? `${section.text.trimEnd()}\n\n${clean}` : clean;
  return editSection(piece, sectionId, { text });
}

/* Reading the piece. */

export const wordCount = (text: string): number => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu)?.length ?? 0;

export const draftText = (piece: Piece): string =>
  piece.sections
    .map((s) => [s.heading.trim(), s.text.trim()].filter(Boolean).join("\n\n"))
    .filter(Boolean)
    .join("\n\n");

/** Everything the writer has written, wherever they wrote it. Never includes Topos's words. */
export const ownWords = (piece: Piece): string =>
  [
    piece.title,
    piece.reader,
    ...piece.talk.map((t) => t.answer),
    piece.claim.text,
    ...piece.claim.past,
    ...piece.reasons.flatMap((r) => [r.claim, r.proof, r.objectionBy === "writer" ? r.objection : "", r.answer]),
    draftText(piece),
    ...piece.attacks.map((a) => a.reply),
  ]
    .filter(Boolean)
    .join("\n");

export const shorten = (text: string, max = 60): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).trimEnd()}…`;
};

export const pieceName = (piece: Piece): string =>
  piece.title.trim() ||
  shorten(piece.claim.text, 90) ||
  shorten(piece.talk.find((t) => t.answer.trim())?.answer ?? "", 90) ||
  "Untitled paper";

export function fingerprint(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `${text.length}.${(hash >>> 0).toString(36)}`;
}
