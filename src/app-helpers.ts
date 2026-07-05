import {
  BLOCK_EDIT_STAGES,
  type BlockEditStage,
  type SpineSlotKey,
  type StageBlock
} from "./domain/blocks";
import { STAGE_LABELS, type ParsedWorkspace, type StageKey, type Thesis } from "./domain/topos";

export interface AppError {
  code: string;
  message: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "cicero";
  text: string;
  streaming?: boolean;
}

export type BlockSaveStatus = "idle" | "dirty" | "saving" | "saved";

export function formatDecisionTimestamp(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return parsed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function compactDecisionText(value: string | undefined): string | undefined {
  const clean = (value ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > 160 ? `${clean.slice(0, 157).trim()}...` : clean;
}

export function describeBlockForDecision(block: StageBlock): string | undefined {
  const content = compactDecisionText(block.content);
  const assignment = `${STAGE_LABELS[block.stage]} / ${block.argumentRole}${block.spineSlot ? ` / ${block.spineSlot}` : ""}`;
  return content ? `[${assignment}] ${content}` : `[${assignment}]`;
}

export const RESEARCH_INPUT_STAGES: Record<string, StageKey> = {
  [STAGE_LABELS.premise]: "premise",
  "Spine or beats": "beats",
  [STAGE_LABELS.proof]: "proof"
};

export interface LockLedgerItem {
  id: string;
  label: string;
  body: string;
  locked: boolean;
}

export function isLockingStage(stage: StageKey): boolean {
  return stage === "spine" || stage === "beats";
}

export function isResearchAutomationStage(stage: StageKey): boolean {
  return stage === "proof" || stage === "research";
}

export function buildLockLedgerItems(
  thesis: Thesis,
  activeStage: Thesis["stageArtifacts"][number] | undefined,
  selectedStage: StageKey
): LockLedgerItem[] {
  const items: LockLedgerItem[] = [];

  if (selectedStage === "spine") {
    const completedActiveStage = activeStage?.exists ? activeStage : undefined;
    addLockLedgerItem(items, "Thesis sentence", thesis.resumeContext.thesisSentence, true);
    addLockLedgerItem(items, "Argument spine", thesis.resumeContext.argumentSpine, true);

    for (const section of extractArtifactSections(completedActiveStage)) {
      addLockLedgerItem(items, section.label, section.body, Boolean(activeStage?.exists));
    }

    for (const line of extractCandidateLines(completedActiveStage?.content)) {
      addLockLedgerItem(items, `Spine point ${items.length + 1}`, line, Boolean(activeStage?.exists));
    }

    if (!items.length) {
      addLockLedgerItem(items, "Thesis sentence", "No saved spine point yet. Use the chat to pressure-test this section before landing it.", false);
    }
  }

  if (selectedStage === "beats") {
    thesis.resumeContext.lockedBeats.forEach((beat, index) => {
      addLockLedgerItem(items, `Beat ${index + 1}`, beat, true);
    });

    for (const line of extractCandidateLines(activeStage?.content)) {
      addLockLedgerItem(items, `Beat ${items.length + 1}`, line, Boolean(activeStage?.exists));
    }

    if (!items.length) {
      addLockLedgerItem(items, "Beat 1", "No beat has landed yet. Use the chat to sequence the spine into necessary beats.", false);
    }
  }

  return items.slice(0, 5);
}

export function findCreatedThesis(workspace: ParsedWorkspace, workingTitle: string): Thesis | undefined {
  const normalizedTitle = normalizeTitleMatch(workingTitle);
  return workspace.theses.find((thesis) => {
    const folderLeaf = thesis.folder.split("/").at(-1) ?? thesis.folder;
    return normalizeTitleMatch(thesis.title) === normalizedTitle || normalizeTitleMatch(folderLeaf) === normalizedTitle;
  });
}

export function normalizeTitleMatch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function addLockLedgerItem(items: LockLedgerItem[], label: string, value: string | undefined, locked: boolean) {
  const body = compactLockText(value);
  if (!body) return;

  const duplicate = items.some((item) => item.label.toLowerCase() === label.toLowerCase() || item.body === body);
  if (duplicate) return;

  items.push({
    id: `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${items.length}`,
    label,
    body,
    locked
  });
}

export function extractArtifactSections(artifact: Thesis["stageArtifacts"][number] | undefined): Array<{ label: string; body: string }> {
  if (!artifact?.content) return [];

  const lines = artifact.content.split(/\r?\n/);
  const sections: Array<{ label: string; body: string }> = [];
  let currentLabel: string | undefined;
  let currentBody: string[] = [];

  function flushSection() {
    if (!currentLabel) return;
    const body = currentBody.map(cleanMarkdownLine).filter(Boolean).join(" ");
    if (body) sections.push({ label: currentLabel, body });
  }

  for (const line of lines) {
    const heading = line.match(/^#{2,3}\s+(.+)$/);
    if (heading) {
      flushSection();
      currentLabel = heading[1].trim();
      currentBody = [];
    } else if (currentLabel) {
      currentBody.push(line);
    }
  }

  flushSection();
  return sections;
}

export function extractCandidateLines(content: string | undefined): string[] {
  if (!content) return [];

  return content
    .split(/\r?\n/)
    .map(cleanMarkdownLine)
    .filter((line) => line.length > 32)
    .slice(0, 8);
}

export function cleanMarkdownLine(value: string): string {
  return value
    .replace(/^#{1,6}\s+/, "")
    .replace(/^[-*]\s+/, "")
    .replace(/^>\s+/, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .trim();
}

export function compactLockText(value: string | undefined): string | undefined {
  const clean = value?.replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > 180 ? `${clean.slice(0, 177).trim()}...` : clean;
}

export function isEditableStage(stage: StageKey): stage is BlockEditStage {
  return (BLOCK_EDIT_STAGES as readonly string[]).includes(stage);
}

export function chunkText(value: string, size: number): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < value.length; index += size) {
    chunks.push(value.slice(index, index + size));
  }
  return chunks.length ? chunks : [""];
}

export function extractLandedStageText(artifact?: Thesis["stageArtifacts"][number]): string | undefined {
  if (!artifact?.exists || artifact.scaffold) return undefined;
  const text = (artifact.content ?? "")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (trimmed.startsWith("#")) return false;
      if (trimmed.startsWith("<!--") && trimmed.endsWith("-->")) return false;
      if (trimmed === "_No blocks yet._") return false;
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || undefined;
}

export function focusedStagePrompt(stage: StageKey): string {
  switch (stage) {
    case "spine":
      return "What are the few claims, turns, and dependencies that make the argument hold?";
    case "proof":
      return "What would prove this to a skeptical reader?";
    case "beats":
      return "What sequence does the reader need to follow?";
    case "research":
      return "What needs to be found, checked, or ruled out?";
    case "signed-off":
      return "What is ready to sign off, and what still feels unresolved?";
    case "capture":
      return "Capture a thought, paste notes, or rough out what you are trying to say...";
    case "premise":
      return "What is the one to two sentence argument you want to make?";
    case "draft":
      return "Draft the argument...";
    case "eval":
      return "What should be evaluated?";
  }
}

export function focusedStageStatusLabel(stage: StageKey, status: "idle" | "saving" | "saved", hasLandedText: boolean): string {
  if (status === "saving") return `Saving ${STAGE_LABELS[stage].toLowerCase()}`;
  if (status === "saved") return `${STAGE_LABELS[stage]} saved`;
  if (hasLandedText) return `Landed ${STAGE_LABELS[stage].toLowerCase()}`;
  return `Open ${STAGE_LABELS[stage].toLowerCase()}`;
}

export function appendCaptureEntry(existingContent: string | undefined, entry: string, now = new Date()): string {
  const base = existingContent?.trimEnd() || "# Capture";
  return `${base}\n\n## ${formatCaptureTimestamp(now)}\n\n${entry.trim()}\n`;
}

export function formatCaptureTimestamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

export function spineSlotPrompt(slot: SpineSlotKey): string {
  switch (slot) {
    case "live-question":
      return "What question is the argument answering?";
    case "stakes":
      return "Why does this matter now?";
    case "thesis":
      return "What is the claim?";
    case "because-chain":
      return "What makes the claim true?";
    case "necessary-beats":
      return "What turns must the reader follow?";
    case "proof-burden":
      return "What would make this credible?";
    case "strongest-objection":
      return "What is the best objection?";
    case "answer-refutation":
      return "How does the argument answer it?";
    case "boundaries":
      return "Where does the claim stop?";
    case "so-what":
      return "What changes if the reader believes it?";
  }
}

export function formatSpineSlotStatus(blocks: StageBlock[]): string {
  if (blocks.some((block) => block.status === "locked")) return "landed";
  if (blocks.some((block) => block.status === "needs-review")) return "review";
  return "drafting";
}

export function uniqueSpineBlocks(blocks: StageBlock[]): StageBlock[] {
  const seen = new Set<string>();
  return blocks.filter((block) => {
    const key = block.content.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function formatSpineBlockContent(content: string): string {
  const clean = content.replace(/\s+/g, " ").trim();
  return clean.length > 220 ? `${clean.slice(0, 217).trim()}...` : clean;
}

export function formatBlockStatus(status: StageBlock["status"]): string {
  switch (status) {
    case "locked":
      return "landed";
    case "needs-review":
      return "needs review";
    case "working":
      return "drafting";
  }
}

export function normalizeError(caught: unknown): AppError {
  if (typeof caught === "object" && caught && "code" in caught && "message" in caught) {
    return caught as AppError;
  }

  if (caught instanceof Error) {
    return { code: "CommandFailed", message: caught.message };
  }

  return { code: "CommandFailed", message: String(caught) };
}

export function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric"
  }).format(date);
}

export function formatCount(count: number, noun: string): string {
  const plural = noun === "thesis" ? "theses" : `${noun}s`;
  return `${count} ${count === 1 ? noun : plural}`;
}

export function needsReviewCount(thesis: Thesis): number {
  return thesis.stageArtifacts.filter((artifact) => artifact.review.status === "needs-review").length;
}

export function formatStageReviewSummary(artifact: Thesis["stageArtifacts"][number]): string {
  if (artifact.review.status !== "needs-review") return "Current";
  const firstReason = artifact.review.reasons[0];
  if (!firstReason) return "Needs review";
  const suffix = artifact.review.reasons.length > 1 ? ` +${artifact.review.reasons.length - 1}` : "";
  const firstImpact = firstReason.impacts[0];
  const impactCopy = firstImpact ? `; review ${firstImpact.targetLabel}` : "";
  return `${firstReason.upstreamLabel} changed after ${artifact.label}${impactCopy}${suffix}`;
}

export function formatMastheadReview(artifact?: Thesis["stageArtifacts"][number]): string {
  if (!artifact || !artifact.exists) return "Not started";
  if (artifact.review.status === "needs-review") return `Needs review: ${formatStageReviewSummary(artifact)}`;
  return "Current";
}
