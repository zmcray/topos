import type { WorkspaceFile, WorkspaceInventory } from "./scan";
import type { Thesis } from "./topos";

export type CorpusFewShotKind = "accepted-edit" | "signed-off";

export interface CorpusFewShotExample {
  id: string;
  kind: CorpusFewShotKind;
  label: string;
  sourcePath: string;
  before?: string;
  after: string;
}

export interface CorpusFewShotContext {
  available: boolean;
  emptyReason?: string;
  examples: CorpusFewShotExample[];
  promptBullets: string[];
}

const MAX_EXAMPLES = 4;

export function buildCorpusFewShotContext(inventory: WorkspaceInventory, activeThesis?: Thesis): CorpusFewShotContext {
  const activeFolder = activeThesis?.folder.toLowerCase();
  const candidates = inventory.files
    .filter((file) => !activeFolder || !file.relativePath.toLowerCase().startsWith(`${activeFolder}/`))
    .flatMap((file) => examplesForFile(file));

  const examples = dedupeBy(candidates, (example) => `${example.kind}:${example.sourcePath}:${example.before ?? ""}:${example.after}`)
    .slice(0, MAX_EXAMPLES);

  if (!examples.length) {
    return {
      available: false,
      emptyReason: "No accepted edits or signed-off examples found.",
      examples: [],
      promptBullets: []
    };
  }

  return {
    available: true,
    examples,
    promptBullets: examples.map(exampleToPromptBullet)
  };
}

function examplesForFile(file: WorkspaceFile): CorpusFewShotExample[] {
  if (!file.content?.trim()) return [];
  if (/decisions\.md$/i.test(file.relativePath)) return acceptedEditExamples(file);
  if (isSignedOffFile(file)) return [signedOffExample(file)];
  return [];
}

function acceptedEditExamples(file: WorkspaceFile): CorpusFewShotExample[] {
  const examples: CorpusFewShotExample[] = [];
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
      examples.push({
        id: exampleId(file.relativePath, original, replacement),
        kind: "accepted-edit",
        label: "Accepted draft edit",
        sourcePath: file.relativePath,
        before: original,
        after: replacement
      });
      original = undefined;
      replacement = undefined;
    }
  }

  return examples;
}

function signedOffExample(file: WorkspaceFile): CorpusFewShotExample {
  return {
    id: exampleId(file.relativePath, file.content, "signed-off"),
    kind: "signed-off",
    label: "Signed-off prose",
    sourcePath: file.relativePath,
    after: compactExcerpt(file.content)
  };
}

function exampleToPromptBullet(example: CorpusFewShotExample): string {
  if (example.kind === "accepted-edit") {
    return `Few-shot accepted edit (${example.sourcePath}): replace "${example.before}" with "${example.after}".`;
  }
  return `Few-shot signed-off prose (${example.sourcePath}): ${example.after}`;
}

function isSignedOffFile(file: WorkspaceFile): boolean {
  return /(^|\/)(signed-off|sign-off|final|complete)\.md$/i.test(file.relativePath);
}

function compactExcerpt(content: string): string {
  const clean = content
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/^#+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > 260 ? `${clean.slice(0, 257).trim()}...` : clean;
}

function exampleId(...parts: string[]): string {
  return `few-shot-${slugify(parts.join("-"))}`;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function dedupeBy<T>(items: T[], keyFor: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const key = keyFor(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}
