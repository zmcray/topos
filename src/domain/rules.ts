import type { WorkspaceFile, WorkspaceInventory } from "./scan";

export type VoiceRuleSourceKind = "ai-tells" | "voice-and-style" | "custom";
export type VoiceRulesStatus = "no-rules" | "clean" | "violations";

export interface VoiceRuleSource {
  id: string;
  kind: VoiceRuleSourceKind;
  relativePath: string;
  label: string;
}

export interface VoiceRule {
  id: string;
  sourceId: string;
  sourcePath: string;
  sourceKind: VoiceRuleSourceKind;
  label: string;
  pattern: string;
}

export interface VoiceRuleViolation {
  id: string;
  ruleId: string;
  sourcePath: string;
  ruleLabel: string;
  line: number;
  match: string;
  excerpt: string;
}

export interface VoiceRulesHarness {
  sources: VoiceRuleSource[];
  rules: VoiceRule[];
  violations: VoiceRuleViolation[];
  summary: {
    sourceCount: number;
    ruleCount: number;
    violationCount: number;
    status: VoiceRulesStatus;
  };
}

const RULE_SOURCE_NAMES: Record<string, VoiceRuleSourceKind> = {
  "ai-tells.md": "ai-tells",
  "voice-and-style.md": "voice-and-style",
  "voice-rules.md": "custom",
  "house-rules.md": "custom",
  "topos-rules.md": "custom",
  "rules.md": "custom"
};

const ACTION_PATTERN = /\b(?:avoid|ban|never use|watch for|catch)\b\s*:?\s*(.+)$/i;
const QUOTED_PATTERN = /["'`](.+?)["'`]/;

export function buildVoiceRulesHarness(inventory: WorkspaceInventory, draftText: string): VoiceRulesHarness {
  const sources = inventory.files
    .map((file) => sourceFor(file))
    .filter((source): source is VoiceRuleSource & { file: WorkspaceFile } => Boolean(source));
  const rules = dedupeRules(sources.flatMap((source) => parseRules(source.file, source)));
  const violations = findViolations(draftText, rules);
  const status: VoiceRulesStatus = rules.length === 0 ? "no-rules" : violations.length > 0 ? "violations" : "clean";

  return {
    sources: sources.map(({ file: _file, ...source }) => source),
    rules,
    violations,
    summary: {
      sourceCount: sources.length,
      ruleCount: rules.length,
      violationCount: violations.length,
      status
    }
  };
}

function sourceFor(file: WorkspaceFile): (VoiceRuleSource & { file: WorkspaceFile }) | undefined {
  const kind = RULE_SOURCE_NAMES[file.name.toLowerCase()];
  if (!kind) return undefined;

  return {
    id: `source:${file.relativePath}`,
    kind,
    relativePath: file.relativePath,
    label: sourceLabel(kind),
    file
  };
}

function sourceLabel(kind: VoiceRuleSourceKind): string {
  switch (kind) {
    case "ai-tells":
      return "AI tells";
    case "voice-and-style":
      return "Voice and style";
    case "custom":
      return "Custom rules";
  }
}

function parseRules(file: WorkspaceFile, source: VoiceRuleSource): VoiceRule[] {
  return file.content
    .split(/\r?\n/)
    .map((line, index) => parseRuleLine(line, index + 1, source))
    .filter((rule): rule is VoiceRule => Boolean(rule));
}

function parseRuleLine(line: string, lineNumber: number, source: VoiceRuleSource): VoiceRule | undefined {
  const trimmed = line.trim();
  const listItem = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s*)?(.+)$/.exec(trimmed);
  if (!listItem) return undefined;

  const label = listItem[1].trim();
  const pattern = extractLiteralPattern(label);
  if (!pattern) return undefined;

  return {
    id: `rule:${source.relativePath}:${lineNumber}:${hashText(pattern)}`,
    sourceId: source.id,
    sourcePath: source.relativePath,
    sourceKind: source.kind,
    label,
    pattern
  };
}

function extractLiteralPattern(label: string): string | undefined {
  const quoted = QUOTED_PATTERN.exec(label)?.[1]?.trim();
  if (quoted && quoted.length >= 3) return stripTrailingPunctuation(quoted);

  const action = ACTION_PATTERN.exec(label)?.[1]?.trim();
  if (!action) return undefined;

  const candidate = stripTrailingPunctuation(action);
  return candidate.length >= 3 && candidate.length <= 80 ? candidate : undefined;
}

function dedupeRules(rules: VoiceRule[]): VoiceRule[] {
  const seen = new Set<string>();
  return rules.filter((rule) => {
    const key = `${rule.sourcePath}:${rule.pattern.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function findViolations(draftText: string, rules: VoiceRule[]): VoiceRuleViolation[] {
  const lines = draftText.split(/\r?\n/);
  const violations: VoiceRuleViolation[] = [];

  for (const rule of rules) {
    const pattern = rule.pattern.toLowerCase();
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const matchIndex = line.toLowerCase().indexOf(pattern);
      if (matchIndex === -1) continue;

      violations.push({
        id: `violation:${rule.id}:${index + 1}:${matchIndex}`,
        ruleId: rule.id,
        sourcePath: rule.sourcePath,
        ruleLabel: rule.label,
        line: index + 1,
        match: line.slice(matchIndex, matchIndex + rule.pattern.length),
        excerpt: compactLine(line)
      });
    }
  }

  return violations;
}

function stripTrailingPunctuation(value: string): string {
  return value.replace(/[.;:!?]+$/, "").trim();
}

function compactLine(value: string): string {
  const line = value.trim().replace(/\s+/g, " ");
  if (line.length <= 180) return line;
  return `${line.slice(0, 177)}...`;
}

function hashText(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}
