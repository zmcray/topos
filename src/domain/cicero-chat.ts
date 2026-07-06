import { STAGE_LABELS, STAGES, type StageKey } from "./topos";

export interface CiceroChatEntry {
  stage: StageKey;
  role: "user" | "cicero";
  text: string;
}

export const CICERO_CHAT_FILE_NAME = "cicero-chat.md";

export function ciceroChatRelativePath(thesisFolder: string): string {
  return `${thesisFolder}/${CICERO_CHAT_FILE_NAME}`;
}

// Appends one completed exchange to the thesis-local chat log. The log is
// plain markdown so it stays legible in any editor:
//
//   ## <ISO timestamp> - <Stage label>
//
//   You: ...
//   Cicero: ...
export function appendChatExchange(
  existing: string | undefined,
  stage: StageKey,
  userText: string,
  ciceroText: string,
  timestamp: string
): string {
  const base = existing?.trim() ? `${existing.trimEnd()}\n\n` : "# Cicero Chat\n\n";
  const entry = [
    `## ${timestamp} - ${STAGE_LABELS[stage]}`,
    "",
    `You: ${singleParagraph(userText)}`,
    `Cicero: ${singleParagraph(ciceroText)}`
  ].join("\n");
  return `${base}${entry}\n`;
}

export function parseCiceroChatLog(content: string | undefined): CiceroChatEntry[] {
  if (!content) return [];

  const labelToStage = new Map(STAGES.map((stage) => [STAGE_LABELS[stage].toLowerCase(), stage]));
  const entries: CiceroChatEntry[] = [];
  let currentStage: StageKey | undefined;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    const header = /^##\s+\S+\s+-\s+(.+)$/.exec(line);
    if (header) {
      currentStage = labelToStage.get(header[1].trim().toLowerCase());
      continue;
    }
    if (!currentStage) continue;

    const turn = /^(You|Cicero):\s*(.+)$/.exec(line);
    if (!turn) continue;
    entries.push({
      stage: currentStage,
      role: turn[1] === "You" ? "user" : "cicero",
      text: turn[2].trim()
    });
  }

  return entries;
}

export function chatHistoryForStage(entries: CiceroChatEntry[], stage: StageKey, limit = 8): CiceroChatEntry[] {
  const forStage = entries.filter((entry) => entry.stage === stage);
  return forStage.slice(Math.max(0, forStage.length - limit));
}

function singleParagraph(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
