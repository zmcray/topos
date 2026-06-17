import type { Thesis } from "./topos";

export interface DraftCanvasState {
  artifactId?: string;
  relativePath?: string;
  modifiedAt?: number;
  title: string;
  content: string;
  persisted: boolean;
  writable: boolean;
}

export interface DraftSelection {
  from: number;
  to: number;
  text: string;
}

export interface DraftProposal {
  id: string;
  label: string;
  from: number;
  to: number;
  original: string;
  replacement: string;
}

export type DraftProposalDecision = "accept" | "reject";

const WEAKENERS = /\b(really|very|just|actually|basically|simply)\b\s*/gi;

export function buildDraftCanvasState(thesis: Thesis, workspacePath?: string): DraftCanvasState {
  const draft = thesis.stageArtifacts.find((artifact) => artifact.stage === "draft");
  const content = draft?.content ?? starterDraftFor(thesis);

  return {
    artifactId: draft?.fileId,
    relativePath: draft?.relativePath,
    modifiedAt: draft?.modifiedAt,
    title: draft?.title ?? "Draft",
    content,
    persisted: Boolean(draft?.exists),
    writable: isWritableWorkspace(workspacePath)
  };
}

export function insertDraftNote(content: string, selection: DraftSelection, note: string): string {
  const clean = note.trim();
  if (!clean) return content;

  const range = normalizeSelection(content, selection);
  const marker = `<!-- note: ${clean} -->`;
  return insertAfter(content, range.to, marker);
}

export function createTighteningProposal(content: string, selection: DraftSelection): DraftProposal {
  const range = normalizeSelection(content, selection);
  const original = range.text || content.slice(range.from, range.to);
  if (!original.trim()) {
    throw new Error("Cannot create a proposal from an empty selection.");
  }

  const replacement = tightenText(original);
  return {
    id: `proposal-${range.from}-${range.to}-${hashText(original)}`,
    label: "Proposed edit",
    from: range.from,
    to: range.to,
    original,
    replacement
  };
}

export function applyDraftProposal(
  content: string,
  proposal: DraftProposal,
  decision: DraftProposalDecision
): string {
  if (decision === "reject") return content;
  if (!isValidProposal(content, proposal)) {
    throw new Error("Invalid draft proposal range.");
  }

  return `${content.slice(0, proposal.from)}${proposal.replacement}${content.slice(proposal.to)}`;
}

export function draftWordCount(content: string): number {
  return content
    .replace(/<!--[\s\S]*?-->/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function starterDraftFor(thesis: Thesis): string {
  return `# ${thesis.title}\n\n`;
}

function isWritableWorkspace(workspacePath?: string): boolean {
  return Boolean(workspacePath && !workspacePath.startsWith("sample://"));
}

function normalizeSelection(content: string, selection: DraftSelection): DraftSelection {
  const from = clamp(Math.min(selection.from, selection.to), 0, content.length);
  const to = clamp(Math.max(selection.from, selection.to), 0, content.length);
  return {
    from,
    to,
    text: content.slice(from, to)
  };
}

function insertAfter(content: string, offset: number, marker: string): string {
  const prefix = content.slice(0, offset);
  const suffix = content.slice(offset);
  const before = prefix.endsWith("\n") ? "" : "\n";
  const after = suffix.startsWith("\n") ? "" : "\n";
  return `${prefix}${before}${marker}${after}${suffix}`;
}

function tightenText(value: string): string {
  return value.replace(WEAKENERS, "").replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
}

function isValidProposal(content: string, proposal: DraftProposal): boolean {
  return (
    Number.isInteger(proposal.from) &&
    Number.isInteger(proposal.to) &&
    proposal.from >= 0 &&
    proposal.to >= proposal.from &&
    proposal.to <= content.length &&
    content.slice(proposal.from, proposal.to) === proposal.original
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function hashText(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}
