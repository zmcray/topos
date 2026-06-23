import type { WorkspaceFile, WorkspaceInventory } from "./scan";
import type { Thesis } from "./topos";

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

export interface VoiceLearningSuggestion {
  id: string;
  sourcePath: string;
  original: string;
  replacement: string;
  pattern: string;
  ruleText: string;
}

export interface VoiceLearningLoop {
  suggestions: VoiceLearningSuggestion[];
  targetPath: string;
}

export interface VoiceLearningWrite {
  relativePath: string;
  expectedModifiedAt?: number;
  content: string;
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

export function buildVoiceLearningLoop(inventory: WorkspaceInventory, thesis: Thesis): VoiceLearningLoop {
  const targetPath = `${thesis.folder}/voice-rules.md`;
  const existingRules = existingVoiceRuleTexts(inventory, targetPath);
  const suggestions = dedupeSuggestions(
    inventory.files
      .filter((file) => file.relativePath === `${thesis.folder}/DECISIONS.md`)
      .flatMap((file) => parseAcceptedEditSuggestions(file))
      .filter((suggestion) => !existingRules.has(normalizeRuleText(suggestion.ruleText)))
  );

  return { suggestions, targetPath };
}

export function buildVoiceLearningWrite(
  inventory: WorkspaceInventory,
  thesis: Thesis,
  suggestions: VoiceLearningSuggestion[]
): VoiceLearningWrite | undefined {
  if (!suggestions.length) return undefined;

  const relativePath = `${thesis.folder}/voice-rules.md`;
  const existing = inventory.files.find((file) => file.relativePath === relativePath);
  const base = existing?.content.trim() || "# Voice Rules";
  const hasLearnedSection = /^##\s+Learned from accepted edits\b/im.test(base);
  const lines = [base, ""];

  if (!hasLearnedSection) {
    lines.push("## Learned from accepted edits", "");
  }

  for (const suggestion of suggestions) {
    lines.push(`- ${suggestion.ruleText}`);
  }

  return {
    relativePath,
    expectedModifiedAt: existing?.modifiedAt,
    content: `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`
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

function parseAcceptedEditSuggestions(file: WorkspaceFile): VoiceLearningSuggestion[] {
  const suggestions: VoiceLearningSuggestion[] = [];
  let original: string | undefined;
  let replacement: string | undefined;

  for (const line of file.content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^- Original:\s*/i.test(trimmed)) {
      original = trimmed.replace(/^- Original:\s*/i, "").trim();
      continue;
    }
    if (/^- Replacement:\s*/i.test(trimmed)) {
      replacement = trimmed.replace(/^- Replacement:\s*/i, "").trim();
    }

    if (original && replacement) {
      const suggestion = buildSuggestion(file.relativePath, original, replacement);
      if (suggestion) suggestions.push(suggestion);
      original = undefined;
      replacement = undefined;
    }
  }

  return suggestions;
}

function buildSuggestion(sourcePath: string, original: string, replacement: string): VoiceLearningSuggestion | undefined {
  const cleanOriginal = compactLine(original);
  const cleanReplacement = compactLine(replacement);
  if (!cleanOriginal || !cleanReplacement || cleanOriginal === cleanReplacement) return undefined;

  const diff = changedPhrase(cleanOriginal, cleanReplacement);
  const pattern = diff.removed.length >= 3 && diff.removed.length <= 80 ? diff.removed : cleanOriginal.slice(0, 80).trim();
  const preferred = diff.added.length >= 3 && diff.added.length <= 80 ? diff.added : cleanReplacement.slice(0, 80).trim();
  if (pattern.length < 3 || preferred.length < 3) return undefined;

  const ruleText = `Avoid "${escapeRuleText(pattern)}"; prefer "${escapeRuleText(preferred)}".`;
  return {
    id: `voice-learning:${hashText(`${sourcePath}:${cleanOriginal}:${cleanReplacement}`)}`,
    sourcePath,
    original: cleanOriginal,
    replacement: cleanReplacement,
    pattern,
    ruleText
  };
}

function changedPhrase(original: string, replacement: string): { removed: string; added: string } {
  const originalWords = original.split(/\s+/);
  const replacementWords = replacement.split(/\s+/);
  let prefix = 0;
  while (
    prefix < originalWords.length &&
    prefix < replacementWords.length &&
    normalizeComparable(originalWords[prefix]) === normalizeComparable(replacementWords[prefix])
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix + prefix < originalWords.length &&
    suffix + prefix < replacementWords.length &&
    normalizeComparable(originalWords[originalWords.length - 1 - suffix]) ===
      normalizeComparable(replacementWords[replacementWords.length - 1 - suffix])
  ) {
    suffix += 1;
  }

  return {
    removed: stripTrailingPunctuation(originalWords.slice(prefix, originalWords.length - suffix).join(" ")),
    added: stripTrailingPunctuation(
      replacementWords.slice(prefix, replacementWords.length - suffix).join(" ") || replacementWords[prefix] || replacementWords.at(-1) || ""
    )
  };
}

function existingVoiceRuleTexts(inventory: WorkspaceInventory, targetPath: string): Set<string> {
  const sourceFiles = inventory.files.filter((file) => sourceFor(file) || file.relativePath === targetPath);
  return new Set(
    sourceFiles
      .flatMap((file) => file.content.split(/\r?\n/))
      .map((line) => line.trim().replace(/^([-*+]|\d+[.)])\s+/, ""))
      .filter(Boolean)
      .map(normalizeRuleText)
  );
}

function dedupeSuggestions(suggestions: VoiceLearningSuggestion[]): VoiceLearningSuggestion[] {
  const seen = new Set<string>();
  return suggestions.filter((suggestion) => {
    const key = normalizeRuleText(suggestion.ruleText);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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

function normalizeRuleText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").replace(/[.;:!?]+$/g, "").trim();
}

function normalizeComparable(value: string): string {
  return value.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
}

function escapeRuleText(value: string): string {
  return value.replace(/"/g, "'");
}

function hashText(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}
