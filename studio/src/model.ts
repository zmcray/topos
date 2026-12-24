import { findQuote } from "./guard";

export type Step = "claim" | "case" | "draft" | "read";
export const STEPS: Step[] = ["claim", "case", "draft", "read"];

export interface Turn {
  id: string;
  question: string;
  answer: string;
}

/** The question on the table, kept with the paper so it is still there tomorrow. */
export interface Interview {
  question: string;
  /** True once the writer has said something a reasonable person could dispute, with something behind it. */
  ready: boolean;
  /** A line of the writer's own that sounds closest to a claim. */
  closest: string;
}

export interface Test<Id extends string> {
  id: Id;
  holds: boolean;
  why: string;
}

export const CLAIM_TESTS = ["arguable", "specific", "reader"] as const;
export type ClaimTestId = (typeof CLAIM_TESTS)[number];
export interface ClaimCheck {
  /** The claim these results are about, so an edit makes them stale. */
  of: string;
  /** Who it was tested for. */
  reader: string;
  tests: Test<ClaimTestId>[];
  question: string;
}

export const REASON_TESTS = ["link", "proof", "separate", "objection"] as const;
export type ReasonTestId = (typeof REASON_TESTS)[number];
/** The model answers 4 yes or no questions about a reason. Code decides what that adds up to. */
export interface Verdict {
  /** Fingerprint of the reason when it was tested. */
  of: string;
  tests: Test<ReasonTestId>[];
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
  /** Why the proof shows the reason. Asked for only when that link is in doubt. */
  link: string;
  sources: Source[];
  /** Search results the writer hasn't decided on. */
  found: Source[] | null;
  objection: string;
  objectionBy: "writer" | "topos";
  answer: string;
  verdict: Verdict | null;
  /** Fingerprint at which the writer chose to stand on it, whatever the tests say. */
  stoodOn: string;
}

/** The best case against the whole claim, faced before the draft. */
export interface Opposition {
  /** The claim it was made against. */
  of: string;
  against: string;
  question: string;
  /** The reason the claim falls without. */
  keystone: string | null;
  reply: string;
  /** Whether the reply met it, when the writer asked. */
  judged: { of: string; met: boolean; why: string } | null;
  /** The reply the writer chose to stand on. */
  stoodOn: string;
}

/** A case against the claim that the writer has answered. Kept, because the answer belongs in the paper. */
export interface Answered {
  id: string;
  against: string;
  reply: string;
}

/** The writer's own lines that look like reasons, copied exactly, for them to take or leave. */
export interface Lead {
  claim: string;
  proof: string;
}
export interface Leads {
  /** Fingerprint of the words that were searched. */
  of: string;
  claims: string[];
  reasons: Lead[];
}

export interface Section {
  id: string;
  /** "against" is where the case against the claim gets met. */
  kind: "opening" | "reason" | "against" | "loose" | "whole" | "closing";
  reasonId: string | null;
  heading: string;
  text: string;
  /** The claim this was written for. */
  forClaim: string;
}

/** What a note on a section can be about. */
export const EDITOR_KINDS = ["buried", "missing", "leap", "unsupported", "contradicts", "sums", "unclear", "cut"] as const;
/** "lost" and "attack" come from the reader. The last 3 are only in older papers. */
export const NOTE_KINDS = [...EDITOR_KINDS, "lost", "attack", "asked", "repeats", "borrowed"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export interface Note {
  id: string;
  sectionId: string;
  /** The sentence it is about. Empty when it is about the paper. */
  quote: string;
  kind: NoteKind;
  text: string;
  state: "open" | "settled" | "kept";
}

export interface Reading {
  /** Fingerprint of the draft that was read. */
  of: string;
  understood: string;
  /** Yes or no, and what decided it. */
  moved: string;
  /** Good enough to send, in this reader's judgment. */
  ready: boolean;
  /** What a fair opponent will still say. */
  against: string;
  /** How many times the paper has been read, this one included. */
  round: number;
}

/** Something the writer doesn't know yet. Topos stops asking for it. */
export interface Unknown {
  id: string;
  question: string;
  found: string;
}

export interface Piece {
  id: string;
  title: string;
  reader: string;
  createdAt: number;
  updatedAt: number;
  /** The tab that wrote this version. With `updatedAt`, it names the version. */
  device: string;
  /** The newest version of each other tab that this one was built on. */
  has: Record<string, number>;
  step: Step;
  talk: Turn[];
  asking: Interview | null;
  /** An answer being typed. */
  answering: string;
  claim: { text: string; locked: boolean; past: string[]; /** Locked once, then opened again. */ reopened: boolean };
  claimCheck: ClaimCheck | null;
  leads: Leads | null;
  reasons: Reason[];
  opposition: Opposition | null;
  /** Earlier cases against the claim, and what the writer said to them. */
  answered: Answered[];
  sections: Section[];
  notes: Note[];
  reading: Reading | null;
  unknowns: Unknown[];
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
    has: {},
    step: "claim",
    talk: [],
    asking: null,
    answering: "",
    claim: { text: "", locked: false, past: [], reopened: false },
    claimCheck: null,
    leads: null,
    reasons: [],
    opposition: null,
    answered: [],
    sections: [],
    notes: [],
    reading: null,
    unknowns: [],
  };
}

export const newReason = (claim = "", proof = ""): Reason => ({
  id: newId(),
  claim,
  proof,
  link: "",
  sources: [],
  found: null,
  objection: "",
  objectionBy: "writer",
  answer: "",
  verdict: null,
  stoodOn: "",
});

export const newSection = (kind: Section["kind"], reasonId: string | null = null, text = ""): Section => ({
  id: newId(),
  kind,
  reasonId,
  heading: "",
  text,
  forClaim: "",
});

/* Reading stored data: never trust its shape. */

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const list = <T>(v: unknown, read: (item: Loose) => T): T[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object").map((x) => read(x as Loose)) : [];
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;
const tests = <Id extends string>(v: unknown, ids: readonly Id[]): Test<Id>[] =>
  list(v, (t) => ({ id: t.id as Id, holds: t.holds === true, why: str(t.why) })).filter((t) => ids.includes(t.id));
const sources = (v: unknown): Source[] =>
  list(v, (s) => ({
    title: str(s.title),
    url: str(s.url),
    finding: str(s.finding),
    bearing: oneOf(s.bearing, ["supports", "against"] as const, "supports"),
  })).filter((s) => s.url.startsWith("https://"));

/** Papers from the first version had 6 steps. */
const OLD_STEPS: Record<string, Step> = { think: "claim", argue: "case", defend: "read", finish: "read" };

export function readPiece(value: unknown): Piece | null {
  const v = obj(value);
  if (!str(v.id)) return null;
  const claim = obj(v.claim);
  const check = obj(v.claimCheck);
  const asking = obj(v.asking);
  const opposition = obj(v.opposition);
  const reading = obj(v.reading);
  const leads = obj(v.leads);
  const judged = obj(opposition.judged);
  const claimTests = tests(check.tests, CLAIM_TESTS);
  const oldAttacks = list(v.attacks, (a): Note => ({
    id: str(a.id) || newId(),
    sectionId: str(a.sectionId),
    quote: str(a.quote),
    kind: "attack",
    text: str(a.text),
    state: a.state === "answered" ? "settled" : a.state === "conceded" ? "kept" : "open",
  }));
  return {
    id: str(v.id),
    title: str(v.title),
    reader: str(v.reader),
    createdAt: num(v.createdAt),
    updatedAt: num(v.updatedAt),
    device: str(v.device),
    has: Object.fromEntries(Object.entries(obj(v.has)).filter((e): e is [string, number] => num(e[1]) > 0)),
    step: OLD_STEPS[str(v.step)] ?? oneOf(v.step, STEPS, "claim"),
    talk: [
      ...list(v.talk, (t) => ({ id: str(t.id) || newId(), question: str(t.question), answer: str(t.answer) })),
      /* The first version kept replies to attacks beside the attack. The writer's words move to the talk. */
      ...list(v.attacks, (a) => ({ id: `${str(a.id)}-reply`, question: str(a.text), answer: str(a.reply) })).filter((t) => t.answer.trim()),
    ],
    asking: asking.question
      ? { question: str(asking.question), ready: asking.ready === true, closest: str(asking.closest) }
      : null,
    answering: str(v.answering),
    claim: { text: str(claim.text), locked: claim.locked === true, past: strings(claim.past), reopened: claim.reopened === true },
    claimCheck:
      check.of && claimTests.length === CLAIM_TESTS.length
        ? { of: str(check.of), reader: str(check.reader), tests: claimTests, question: str(check.question) }
        : null,
    leads: leads.reasons
      ? { of: str(leads.of), claims: strings(leads.claims), reasons: list(leads.reasons, (l) => ({ claim: str(l.claim), proof: str(l.proof) })) }
      : null,
    reasons: list(v.reasons, (r) => {
      const verdict = obj(r.verdict);
      return {
        id: str(r.id) || newId(),
        claim: str(r.claim),
        proof: str(r.proof),
        link: str(r.link),
        sources: sources(r.sources),
        found: Array.isArray(r.found) ? sources(r.found) : null,
        /* Papers from the second version could hold a second objection, from Topos. */
        objection: str(r.objection).trim() ? str(r.objection) : str(r.rival),
        objectionBy: str(r.objection).trim() ? oneOf(r.objectionBy, ["writer", "topos"] as const, "writer") : str(r.rival) ? "topos" : "writer",
        answer: str(r.answer),
        verdict: verdict.of
          ? { of: str(verdict.of), tests: tests(verdict.tests, REASON_TESTS), question: str(verdict.question) }
          : null,
        stoodOn: str(r.stoodOn),
      };
    }),
    opposition: opposition.against
      ? {
          of: str(opposition.of),
          against: str(opposition.against),
          question: str(opposition.question),
          keystone: str(opposition.keystone) || null,
          reply: str(opposition.reply),
          judged: judged.of ? { of: str(judged.of), met: judged.met === true, why: str(judged.why) } : null,
          stoodOn: str(opposition.stoodOn),
        }
      : null,
    answered: list(v.answered, (a) => ({ id: str(a.id) || newId(), against: str(a.against), reply: str(a.reply) })).filter((a) => a.reply),
    sections: list(v.sections, (s) => ({
      id: str(s.id) || newId(),
      kind: oneOf(s.kind, ["opening", "reason", "against", "loose", "whole", "closing"] as const, "loose"),
      reasonId: str(s.reasonId) || null,
      heading: str(s.heading),
      text: str(s.text),
      forClaim: str(s.forClaim),
    })),
    notes: [
      ...list(v.notes, (n) => ({
        id: str(n.id) || newId(),
        sectionId: str(n.sectionId),
        quote: str(n.quote),
        kind: oneOf(n.kind, NOTE_KINDS, "unclear"),
        text: str(n.text),
        state: oneOf(n.state, ["open", "settled", "kept"] as const, "open"),
      })),
      ...oldAttacks,
    ],
    reading: reading.of
      ? {
          /* An older reader who said no never said why in a way that still counts, so the paper is due another read. */
          of: typeof reading.ready === "boolean" || reading.verdict === "yes" ? str(reading.of) : "older",
          understood: str(reading.understood),
          moved: str(reading.moved),
          ready: reading.ready === true || reading.verdict === "yes",
          against: str(reading.against) || str(v.opponent),
          round: num(reading.round) || 1,
        }
      : null,
    unknowns: list(v.unknowns, (u) => ({ id: str(u.id) || newId(), question: str(u.question), found: str(u.found) })).filter((u) => u.question),
  };
}

/* Edits. Each returns a new piece. */

const remember = (past: string[], text: string): string[] =>
  !text || past[past.length - 1] === text ? past : [...past.filter((p) => p !== text), text];

export function setClaim(piece: Piece, text: string): Piece {
  return { ...piece, claim: { ...piece.claim, text } };
}

export function lockClaim(piece: Piece): Piece {
  const text = piece.claim.text.trim();
  if (!text) return piece;
  const next = { ...piece, claim: { ...piece.claim, text, locked: true, past: remember(piece.claim.past, text) } };
  if (!piece.opposition || piece.opposition.of === text) return next;
  /* The case against another claim is over. What the writer said to it is kept, and each reason is due another test. */
  const reasons = next.reasons.map((r) => (r.verdict ? { ...r, verdict: { ...r.verdict, of: "another claim" } } : r));
  return { ...setAsideCase(next), reasons, opposition: null };
}

export const DONT_KNOW = "I don't know yet.";

/** Keep the writer's answer to the case on the table, before another case takes its place. */
export function setAsideCase(piece: Piece): Piece {
  const o = piece.opposition;
  const reply = o?.reply.trim();
  if (!o || !reply || reply === DONT_KNOW || piece.answered.some((a) => a.against === o.against)) return piece;
  return { ...piece, answered: [...piece.answered, { id: newId(), against: o.against, reply }] };
}

/** Every case against the claim that has an answer, in the order they were made. */
export const answers = (piece: Piece): Answered[] => setAsideCase(piece).answered;

/** Every wording that was tested or locked is kept, so the writer can see how the claim moved. */
export const rememberClaim = (piece: Piece): Piece => ({
  ...piece,
  claim: { ...piece.claim, past: remember(piece.claim.past, piece.claim.text.trim()) },
});

export const reopenClaim = (piece: Piece): Piece => {
  const next = rememberClaim(piece);
  return { ...next, claim: { ...next.claim, locked: false, reopened: next.claim.locked || next.claim.reopened } };
};

export function editReason(piece: Piece, id: string, change: Partial<Reason>): Piece {
  const reasons = piece.reasons.map((r) => (r.id === id ? { ...r, ...change } : r));
  /* One that failed for repeating this one is tested again, now that this one says something else. */
  return { ...piece, reasons: change.claim === undefined ? reasons : reasons.map((r) => (r.id === id ? r : unrepeat(r))) };
}
const unrepeat = (r: Reason): Reason => (r.verdict?.tests.some((t) => t.id === "separate" && !t.holds) ? { ...r, verdict: null } : r);

export function moveReason(piece: Piece, id: string, by: -1 | 1): Piece {
  const from = piece.reasons.findIndex((r) => r.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= piece.reasons.length) return piece;
  const reasons = [...piece.reasons];
  [reasons[from], reasons[to]] = [reasons[to], reasons[from]];
  return relay({ ...piece, reasons });
}

/** A reason that failed for repeating another one is tested again, since that one may be gone. */
export const removeReason = (piece: Piece, id: string): Piece =>
  relay({
    ...piece,
    reasons: piece.reasons.filter((r) => r.id !== id).map(unrepeat),
  });

/** Put a removed reason back where it was, and give its section back to it. */
export function restoreReason(piece: Piece, reason: Reason, index: number, section: Section | undefined): Piece {
  if (piece.reasons.some((r) => r.id === reason.id)) return piece;
  const reasons = [...piece.reasons];
  reasons.splice(index, 0, reason);
  const sections = section
    ? piece.sections.map((s): Section => (s.id === section.id ? { ...s, kind: "reason", reasonId: reason.id } : s))
    : piece.sections;
  return relay({ ...piece, reasons, sections });
}

export function removeSection(piece: Piece, id: string): Piece {
  return {
    ...piece,
    sections: piece.sections.filter((s) => s.id !== id),
    notes: piece.notes.filter((n) => n.sectionId !== id),
  };
}

const relay = (piece: Piece): Piece => (piece.sections.length ? layOut(piece) : piece);

export const isWhole = (piece: Piece): boolean => piece.sections.some((s) => s.kind === "whole");

/**
 * Match the page to the argument: an opening, one section per reason in order, the case against it, a closing.
 * Written text is never dropped. A section whose reason is gone stays on the page as "loose".
 * A draft the writer brought with them stays in one piece.
 */
export function layOut(piece: Piece): Piece {
  if (isWhole(piece)) return piece;
  const old = piece.sections;
  const written = (s: Section) => Boolean(s.text.trim() || s.heading.trim());
  const opening = old.find((s) => s.kind === "opening") ?? newSection("opening");
  const closing = old.find((s) => s.kind === "closing") ?? newSection("closing");
  const reasons = piece.reasons.flatMap((r) => {
    const mine = old.find((s) => s.reasonId === r.id);
    if (mine) return [mine];
    return r.claim.trim() ? [newSection("reason", r.id)] : [];
  });
  /* Meeting the other side is often the best part of a paper, so it has a place from the start. A draft already under way is left alone. */
  const met = old.find((s) => s.kind === "against") ?? (answers(piece).length && !old.some(written) ? newSection("against") : null);
  const kept = new Set([opening.id, closing.id, met?.id, ...reasons.map((s) => s.id)]);
  const loose = old
    .filter((s) => !kept.has(s.id) && written(s))
    .map((s): Section => ({ ...s, kind: "loose", reasonId: null }));
  const sections = [opening, ...reasons, ...loose, ...(met ? [met] : []), closing];
  const ids = new Set(sections.map((s) => s.id));
  return { ...piece, sections, notes: piece.notes.filter((n) => ids.has(n.sectionId)) };
}

export function editSection(piece: Piece, id: string, change: Partial<Section>): Piece {
  const claim = piece.claim.text.trim();
  /* A section belongs to the claim it was started under, until the writer says it still fits a new one. */
  const forClaim = (s: Section) => (change.text === undefined || s.kind === "whole" || (s.text.trim() && s.forClaim) ? s.forClaim : claim);
  return { ...piece, sections: piece.sections.map((s) => (s.id === id ? { ...s, forClaim: forClaim(s), ...change } : s)) };
}

/** The writer has checked the draft against a claim they changed. */
export const stillFits = (piece: Piece): Piece => ({
  ...piece,
  sections: piece.sections.map((s) => (s.forClaim ? { ...s, forClaim: piece.claim.text.trim() } : s)),
});

/** Swap a part of a draft the writer brought with the one before or after it. */
export function moveSection(piece: Piece, id: string, by: -1 | 1): Piece {
  const from = piece.sections.findIndex((s) => s.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= piece.sections.length) return piece;
  const sections = [...piece.sections];
  [sections[from], sections[to]] = [sections[to], sections[from]];
  return { ...piece, sections };
}

/** Put a question aside until the writer has found out. It counts as answered. */
export const park = (piece: Piece, question: string): Piece =>
  !question.trim() || piece.unknowns.some((u) => u.question === question) ? piece : { ...piece, unknowns: [...piece.unknowns, { id: newId(), question, found: "" }] };

/** Add the writer's own earlier words to the end of a section. */
export function placeWords(piece: Piece, sectionId: string, words: string, joint = "\n\n"): Piece {
  const section = piece.sections.find((s) => s.id === sectionId);
  const clean = words.trim();
  if (!section || !clean) return piece;
  const text = section.text.trim() ? `${section.text.trimEnd()}${joint}${clean}` : clean;
  return editSection(piece, sectionId, { text });
}

/** Move a half-written answer into what the writer has said, before the question it answers goes away. */
export function keepAnswer(piece: Piece, question: string): Piece {
  const answer = piece.answering.trim();
  return answer ? { ...piece, answering: "", talk: [...piece.talk, { id: newId(), question, answer }] } : piece;
}

/** A pasted draft often opens with its title on a line of its own. */
export function splitTitle(text: string): { title: string; text: string } {
  const [first, ...rest] = text.trim().split("\n");
  const title = first.replace(/^#+\s*/, "").trim().replace(/^\*\*(.+)\*\*$/, "$1");
  /* A line break alone may only be where the pasted text was wrapped. */
  const apart = first.startsWith("#") || !rest[0]?.trim();
  const looksIt = apart && rest.join("").trim() && title.split(/\s+/).length <= 12 && !/[.!:;,]$/.test(title);
  return looksIt ? { title, text: rest.join("\n").trim() } : { title: "", text: text.trim() };
}

const HEADING = /^#{1,6}\s+(.*\S)/;
/** A short line in bold, standing alone, is how many people make a heading. */
const boldHeading = (row: string): string | undefined => {
  const words = /^\*\*([^*]+)\*\*$/.exec(row.trim())?.[1].trim();
  return words && words.split(/\s+/).length <= 12 && !/[.!?,;]$/.test(words) ? words : undefined;
};

/** Cut a draft the writer brought at their own headings. Without any it stays in one piece. */
export function splitDraft(text: string): Section[] {
  const parts: Section[] = [];
  const rows = text.trim().split("\n");
  const marked = rows.some((row) => HEADING.test(row));
  for (const row of rows) {
    const heading = marked ? HEADING.exec(row)?.[1].replace(/\s+#+$/, "").replace(/^\*\*(.+)\*\*$/, "$1") : boldHeading(row);
    if (heading) parts.push({ ...newSection("whole"), heading });
    else if (parts.length) parts[parts.length - 1].text += `${row}\n`;
    else parts.push(newSection("whole", null, `${row}\n`));
  }
  const kept = parts.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text || s.heading);
  return kept.length ? kept : [newSection("whole", null, text.trim())];
}

/** Headings typed or pasted inside a part of a brought draft start parts of their own. */
export function splitPart(piece: Piece, id: string): Piece {
  const at = piece.sections.findIndex((s) => s.id === id);
  const part = piece.sections[at];
  if (part?.kind !== "whole" || !part.text.split("\n").some((row) => HEADING.test(row))) return piece;
  const [first, ...rest] = splitDraft(part.text);
  const own = first.heading ? { ...part, text: "" } : { ...part, text: first.text };
  const parts = [...(own.text || own.heading ? [own] : []), ...(first.heading ? [first] : []), ...rest];
  const sections = [...piece.sections.slice(0, at), ...parts, ...piece.sections.slice(at + 1)];
  const home = (n: Note) => (n.sectionId === id ? (parts.find((s) => findQuote(s.text, n.quote))?.id ?? parts[0].id) : n.sectionId);
  return { ...piece, sections, notes: piece.notes.map((n) => ({ ...n, sectionId: home(n) })) };
}

export const settleNote = (piece: Piece, id: string, state: Note["state"]): Piece => ({
  ...piece,
  notes: piece.notes.map((n) => (n.id === id ? { ...n, state } : n)),
});

/* Reading the piece. */

/** Fewer words than this and a reader has nothing to go on. */
export const ENOUGH_TO_READ = 60;

export const wordCount = (text: string): number => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu)?.length ?? 0;

/** A heading with nothing under it yet counts only in a draft the writer brought, where it may lead the next one. */
export const onPage = (s: Section): boolean => Boolean(s.text.trim() || (s.kind === "whole" && s.heading.trim()));

export const draftText = (piece: Piece): string =>
  piece.sections
    .filter(onPage)
    .map((s) => [s.heading.trim(), s.text.trim()].filter(Boolean).join("\n\n"))
    .join("\n\n");

/** Everything the writer has written, wherever they wrote it. Never includes Topos's words. */
export const ownWords = (piece: Piece): string =>
  [
    piece.title,
    piece.reader,
    ...piece.talk.map((t) => t.answer),
    piece.claim.text,
    ...piece.claim.past,
    ...piece.reasons.flatMap((r) => [r.claim, r.proof, r.link, r.objectionBy === "writer" ? r.objection : "", r.answer]),
    ...piece.unknowns.map((u) => u.found),
    ...answers(piece).map((a) => a.reply),
    draftText(piece),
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
  shorten(piece.talk.find((t) => t.answer.trim())?.answer || draftText(piece), 90) ||
  "Untitled paper";

export function fingerprint(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `${text.length}.${(hash >>> 0).toString(36)}`;
}

/** Changes whenever the reason does. A changed claim leaves the result standing: the case against it is what gets made again. */
export const reasonPrint = (r: Reason): string =>
  fingerprint([r.claim, r.proof, r.link, r.objection, r.answer, ...r.sources.map((s) => s.url)].map((t) => t.trim()).join("\u0000"));
