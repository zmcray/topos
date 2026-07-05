export interface ParsedDecision {
  timestamp: string;
  stageLabel: string;
  decision: string;
  why?: string;
  original?: string;
  replacement?: string;
}

export function parseDecisionLog(content: string): ParsedDecision[] {
  const entries: ParsedDecision[] = [];
  let current: ParsedDecision | undefined;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    const header = /^##\s+(\S+)\s+-\s+(.+)$/.exec(line);
    if (header) {
      current = { timestamp: header[1], stageLabel: header[2].trim(), decision: "" };
      entries.push(current);
      continue;
    }
    if (!current) continue;

    const field = /^-\s+(Decision|Why|Original|Replacement):\s*(.+)$/.exec(line);
    if (!field) continue;
    const value = field[2].trim();
    if (field[1] === "Decision") current.decision = value;
    else if (field[1] === "Why") current.why = value;
    else if (field[1] === "Original") current.original = value;
    else current.replacement = value;
  }

  return entries.filter((entry) => entry.decision).reverse();
}

export interface AcceptedEditDecision {
  stage: string;
  decision: string;
  why: string;
  original: string;
  replacement: string;
}

export function buildAcceptedEditDecision(
  stage: string,
  edit: { original: string; replacement: string }
): AcceptedEditDecision | undefined {
  const original = edit.original.trim();
  const replacement = edit.replacement.trim();

  if (!stage.trim() || !original || !replacement || original === replacement) {
    return undefined;
  }

  return {
    stage,
    decision: `Accepted ${stage} edit.`,
    why: "Local draft proposal accepted in Topos.",
    original,
    replacement
  };
}
