import type { ScanDiagnostic, WorkspaceFile, WorkspaceInventory } from "./scan";

export const STAGES = [
  "capture",
  "premise",
  "beats",
  "proof",
  "draft",
  "eval",
  "signed-off"
] as const;

export type StageKey = (typeof STAGES)[number];

export const STAGE_LABELS: Record<StageKey, string> = {
  capture: "Capture",
  premise: "Premise / Spine",
  beats: "Beats",
  proof: "Proof",
  draft: "Draft",
  eval: "Eval",
  "signed-off": "Signed-off"
};

export interface Heading {
  level: number;
  text: string;
  line: number;
}

export interface StageArtifact {
  stage: StageKey;
  label: string;
  exists: boolean;
  fileId?: string;
  relativePath?: string;
  modifiedAt?: number;
  title?: string;
  content?: string;
  headings: Heading[];
}

export interface ResumeContext {
  thesisSentence?: string;
  argumentSpine?: string;
  lockedBeats: string[];
  proofDossier?: string;
  recentDecisions: string[];
  contextSignal: string;
}

export interface Thesis {
  id: string;
  title: string;
  folder: string;
  currentStage: StageKey;
  completedStages: StageKey[];
  stageArtifacts: StageArtifact[];
  intakeArtifacts: StageArtifact[];
  resumeContext: ResumeContext;
}

export interface ParsedWorkspace {
  workspaceName: string;
  workspacePath?: string;
  theses: Thesis[];
  diagnostics: ScanDiagnostic[];
  scannedAt: string;
  summary: WorkspaceInventory["summary"];
}

const STAGE_KEYWORDS: Record<StageKey, string[]> = {
  capture: ["capture", "inbox", "notes", "readme"],
  premise: ["premise", "spine", "thesis", "argument"],
  beats: ["beats", "beat-lock", "beat_lock", "outline"],
  proof: ["proof", "dossier", "research", "sources"],
  draft: ["draft", "paper", "prose"],
  eval: ["eval", "rubric", "review"],
  "signed-off": ["signed", "final", "complete"]
};

const IGNORED_FOLDER_NAMES = new Set([
  ".git",
  ".next",
  "node_modules",
  "dist",
  "build",
  "target",
  "00_context",
  "_factory",
  "factory",
  "_corpus",
  "paper_template",
  "templates"
]);

const FACTORY_RUBRIC_NAMES = new Set(["rubric.md", "rubric-argument.md"]);
const WRAPPER_FOLDER_NAMES = new Set([
  "articles",
  "content",
  "drafts",
  "essays",
  "factory",
  "_factory",
  "markdown",
  "notes",
  "papers",
  "paper",
  "projects",
  "theses",
  "thesis",
  "workspace",
  "workspaces",
  "writing"
]);

export function parseWorkspaceInventory(inventory: WorkspaceInventory): ParsedWorkspace {
  const files = inventory.files.filter((file) => !isIgnoredPath(file.relativePath) && !isWorkspaceRubricFile(file));
  const grouped = groupFilesByThesis(files);
  const theses = Array.from(grouped.entries())
    .map(([folder, thesisFiles]) => buildThesis(folder, thesisFiles))
    .sort((a, b) => a.title.localeCompare(b.title));

  return {
    workspaceName:
      inventory.summary.workspaceName ??
      deriveWorkspaceName(inventory.workspacePath ?? inventory.summary.workspacePath) ??
      "Sample Workspace",
    workspacePath: inventory.workspacePath ?? inventory.summary.workspacePath,
    theses,
    diagnostics: inventory.diagnostics,
    scannedAt: inventory.summary.scannedAt,
    summary: inventory.summary
  };
}

function groupFilesByThesis(files: WorkspaceFile[]): Map<string, WorkspaceFile[]> {
  const grouped = new Map<string, WorkspaceFile[]>();
  const workspaceThesisRoots = inferWorkspaceThesisRoots(files);
  const hasFolderTheses = workspaceThesisRoots.size > 0;

  for (const file of files) {
    const folder = inferThesisFolder(file, workspaceThesisRoots, hasFolderTheses);
    if (!folder) continue;

    const key = folder || "loose-notes";
    grouped.set(key, [...(grouped.get(key) ?? []), file]);
  }

  return grouped;
}

function inferWorkspaceThesisRoots(files: WorkspaceFile[]): Set<string> {
  const roots = new Set<string>();

  for (const file of files) {
    const root = inferShallowThesisFolder(file);
    if (root) roots.add(root);
  }

  return roots;
}

function inferThesisFolder(file: WorkspaceFile, workspaceThesisRoots: Set<string>, hasFolderTheses: boolean): string | undefined {
  const shallowFolder = inferShallowThesisFolder(file);
  if (shallowFolder && workspaceThesisRoots.has(shallowFolder)) return shallowFolder;
  if (hasFolderTheses) return undefined;

  return stripExtension(file.name);
}

function inferShallowThesisFolder(file: WorkspaceFile): string | undefined {
  const parts = splitPath(file.relativePath);
  const directories = parts.slice(0, -1);
  if (!directories.length) return undefined;

  for (let index = 0; index < directories.length; index += 1) {
    const name = directories[index];
    if (isWrapperFolderName(name) || isStageFolderName(name)) continue;
    return directories.slice(0, index + 1).join("/");
  }

  return directories[0];
}

function buildThesis(folder: string, files: WorkspaceFile[]): Thesis {
  const stageFiles = new Map<StageKey, WorkspaceFile>();
  const decisionContent = files.filter(isDecisionFile).map((file) => file.content).join("\n\n");
  const matchedStageFileIds = new Set<string>();

  for (const file of files) {
    const stage = matchStage(file);
    if (!stage) continue;

    const existing = stageFiles.get(stage);
    if (!existing || scoreStageFile(file, stage) > scoreStageFile(existing, stage)) {
      stageFiles.set(stage, file);
    }
  }

  for (const file of stageFiles.values()) {
    matchedStageFileIds.add(file.id);
  }

  const stageArtifacts = STAGES.map((stage): StageArtifact => {
    const file = stageFiles.get(stage);
    return {
      stage,
      label: STAGE_LABELS[stage],
      exists: Boolean(file),
      fileId: file?.id,
      relativePath: file?.relativePath,
      modifiedAt: file?.modifiedAt,
      title: file ? extractTitle(file.content) ?? readableName(stripExtension(file.name)) : undefined,
      content: file?.content,
      headings: file ? extractHeadings(file.content) : []
    };
  });

  const completedStages = stageArtifacts.filter((artifact) => artifact.exists).map((artifact) => artifact.stage);
  const currentStage = deriveCurrentStage(completedStages);
  const title = deriveThesisTitle(folder, files);
  const intakeArtifacts = files
    .filter((file) => !matchedStageFileIds.has(file.id) && !isDecisionFile(file))
    .map((file): StageArtifact => {
      const title = extractTitle(file.content) ?? readableName(stripExtension(file.name));
      return {
        stage: "capture",
        label: "Unsorted intake",
        exists: true,
        fileId: file.id,
        relativePath: file.relativePath,
        modifiedAt: file.modifiedAt,
        title,
        content: file.content,
        headings: extractHeadings(file.content)
      };
    });

  return {
    id: slugify(folder || title),
    title,
    folder,
    currentStage,
    completedStages,
    stageArtifacts,
    intakeArtifacts,
    resumeContext: extractResumeContext(stageArtifacts, decisionContent)
  };
}

function isDecisionFile(file: WorkspaceFile): boolean {
  return file.name.toLowerCase() === "decisions.md";
}

function matchStage(file: WorkspaceFile): StageKey | undefined {
  const name = file.name.toLowerCase();

  for (const stage of STAGES) {
    if (STAGE_KEYWORDS[stage].some((keyword) => name.includes(keyword))) {
      return stage;
    }
  }

  const target = file.relativePath.toLowerCase();
  for (const stage of STAGES) {
    if (STAGE_KEYWORDS[stage].some((keyword) => target.includes(keyword))) {
      return stage;
    }
  }

  return undefined;
}

function scoreStageFile(file: WorkspaceFile, stage: StageKey): number {
  const name = file.name.toLowerCase();
  const exactKeyword = STAGE_KEYWORDS[stage].some((keyword) => stripExtension(name) === keyword);
  const headingMatch = extractTitle(file.content)?.toLowerCase().includes(STAGE_LABELS[stage].split(" ")[0].toLowerCase());

  return (exactKeyword ? 4 : 0) + (headingMatch ? 2 : 0) + Math.min(file.content.length / 5000, 1);
}

function deriveCurrentStage(completedStages: StageKey[]): StageKey {
  if (completedStages.length === STAGES.length) {
    return "signed-off";
  }

  const firstIncomplete = STAGES.find((stage) => !completedStages.includes(stage));
  return firstIncomplete ?? "capture";
}

function extractResumeContext(artifacts: StageArtifact[], decisionContent = ""): ResumeContext {
  const byStage = new Map(artifacts.map((artifact) => [artifact.stage, artifact]));
  const premise = byStage.get("premise")?.content ?? "";
  const beats = byStage.get("beats")?.content ?? "";
  const proof = byStage.get("proof")?.content ?? "";
  const capture = byStage.get("capture")?.content ?? "";
  const draft = byStage.get("draft")?.content ?? "";
  const allContent = [premise, beats, proof, capture, draft].filter(Boolean).join("\n\n");

  const thesisSentence =
    extractSectionSnippet(premise, ["thesis", "premise", "sentence"]) ??
    firstMeaningfulLine(premise) ??
    firstMeaningfulLine(capture);

  const argumentSpine =
    extractSectionSnippet(premise, ["spine", "argument"]) ??
    firstMeaningfulLine(premise, (line) => /because|therefore|but|so/i.test(line));

  const lockedBeats = extractBullets(beats).slice(0, 6);
  const proofDossier = extractSectionSnippet(proof, ["proof", "dossier", "evidence", "sources"]) ?? firstMeaningfulLine(proof);
  const recentDecisions = extractDecisions([allContent, decisionContent].filter(Boolean).join("\n\n")).slice(0, 6);
  const present = [
    thesisSentence && "thesis",
    argumentSpine && "spine",
    lockedBeats.length > 0 && "beats",
    proofDossier && "proof",
    recentDecisions.length > 0 && "decisions"
  ].filter(Boolean);

  return {
    thesisSentence,
    argumentSpine,
    lockedBeats,
    proofDossier,
    recentDecisions,
    contextSignal: present.length ? present.join(" + ") : "context pending"
  };
}

export function extractHeadings(content: string): Heading[] {
  return content
    .split(/\r?\n/)
    .map((line, index) => {
      const match = /^(#{1,6})\s+(.+)$/.exec(line.trim());
      if (!match) return undefined;
      return { level: match[1].length, text: match[2].trim(), line: index + 1 };
    })
    .filter((heading): heading is Heading => Boolean(heading));
}

function extractTitle(content: string): string | undefined {
  return extractHeadings(content).find((heading) => heading.level === 1)?.text;
}

function extractSectionSnippet(content: string, keywords: string[]): string | undefined {
  if (!content.trim()) return undefined;

  const lines = content.split(/\r?\n/);
  let capture = false;
  const collected: string[] = [];

  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (heading) {
      const headingText = heading[2].toLowerCase();
      if (capture && collected.length) break;
      capture = keywords.some((keyword) => headingText.includes(keyword));
      continue;
    }

    if (capture && line.trim()) {
      collected.push(stripMarkdown(line.trim()));
      if (collected.join(" ").length > 220) break;
    }
  }

  return compactSnippet(collected.join(" "));
}

function extractBullets(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line))
    .map((line) => stripMarkdown(line.replace(/^([-*]|\d+\.)\s+/, "")))
    .filter(Boolean);
}

function extractDecisions(content: string): string[] {
  const lines = content.split(/\r?\n/);
  const decisions: string[] = [];
  let inDecisionSection = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading) {
      inDecisionSection = /decision|decided|choice/i.test(heading[2]);
      continue;
    }

    if (!trimmed) continue;
    if (inDecisionSection || /decision|decided|locked|chose/i.test(trimmed)) {
      decisions.push(stripMarkdown(trimmed.replace(/^([-*]|\d+\.)\s+/, "")));
    }
  }

  return Array.from(new Set(decisions));
}

function firstMeaningfulLine(content: string, predicate?: (line: string) => boolean): string | undefined {
  const line = content
    .split(/\r?\n/)
    .map((candidate) => stripMarkdown(candidate.trim()))
    .find((candidate) => candidate.length > 20 && !candidate.startsWith("#") && (!predicate || predicate(candidate)));

  return compactSnippet(line);
}

function deriveThesisTitle(folder: string, files: WorkspaceFile[]): string {
  const folderLeaf = splitPath(folder).at(-1) ?? folder;
  const folderTitle = readableName(folderLeaf);
  const explicit = files.map((file) => extractTitle(file.content)).find(Boolean);
  const isFolderBackedThesis = files.some((file) => splitPath(file.relativePath).length > 1);

  if (isFolderBackedThesis) {
    return explicit && shouldPreferExplicitTitle(folderLeaf, explicit) ? explicit : folderTitle;
  }

  return explicit ?? folderTitle;
}

function shouldPreferExplicitTitle(folderLeaf: string, explicitTitle: string): boolean {
  if (!/[_-]/.test(folderLeaf)) return false;
  if (isStructuralTitle(explicitTitle)) return false;
  return true;
}

function isStructuralTitle(title: string): boolean {
  const normalized = title.toLowerCase().replace(/[_\s]+/g, "-").trim();
  return /^\d+[-.\s_]/.test(title.trim()) || normalized.includes("premise-map") || normalized.includes("spine-map");
}

function isIgnoredPath(relativePath: string): boolean {
  return splitPath(relativePath).some((part) => {
    const normalized = part.toLowerCase();
    return normalized.startsWith(".") || IGNORED_FOLDER_NAMES.has(normalized);
  });
}

function isWorkspaceRubricFile(file: WorkspaceFile): boolean {
  if (!FACTORY_RUBRIC_NAMES.has(file.name.toLowerCase())) return false;

  const parts = splitPath(file.relativePath);
  const parent = parts.at(-2)?.toLowerCase();
  return parts.length === 1 || parent === "_factory" || parent === "factory";
}

function isWrapperFolderName(name: string): boolean {
  return WRAPPER_FOLDER_NAMES.has(name.toLowerCase());
}

function isStageFolderName(name: string): boolean {
  const normalized = name.toLowerCase().replace(/[_\s]+/g, "-");
  return Object.entries(STAGE_KEYWORDS).some(([stage, keywords]) => {
    if (normalized === stage) return true;
    return keywords.some((keyword) => normalized === keyword || normalized === keyword.replace(/_/g, "-"));
  });
}

function deriveWorkspaceName(path?: string): string | undefined {
  if (!path) return undefined;
  return splitPath(path).at(-1);
}

function splitPath(path: string): string[] {
  return path.split(/[\\/]/).filter(Boolean);
}

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, "");
}

function readableName(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "thesis"
  );
}

function stripMarkdown(value: string): string {
  return value
    .replace(/^#{1,6}\s+/, "")
    .replace(/[*_`>#]/g, "")
    .replace(/\[(.+?)\]\(.+?\)/g, "$1")
    .trim();
}

function compactSnippet(value?: string): string | undefined {
  if (!value) return undefined;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > 260 ? `${clean.slice(0, 257).trim()}...` : clean;
}
