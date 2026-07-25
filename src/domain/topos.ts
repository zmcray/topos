import { parseDecisionLog, type ParsedDecision } from "./decisions";
import type { ScanDiagnostic, WorkspaceFile, WorkspaceInventory } from "./scan";

export const STAGES = [
  "capture",
  "premise",
  "spine",
  "proof",
  "beats",
  "research",
  "draft",
  "eval",
  "signed-off"
] as const;

export type StageKey = (typeof STAGES)[number];

export const STAGE_LABELS: Record<StageKey, string> = {
  capture: "Capture",
  premise: "Premise",
  spine: "Spine",
  proof: "Proof",
  beats: "Beats",
  research: "Research",
  draft: "Draft",
  eval: "Eval",
  "signed-off": "Sign-off"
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
  review: StageReviewState;
  fileId?: string;
  relativePath?: string;
  modifiedAt?: number;
  title?: string;
  content?: string;
  scaffold?: boolean;
  headings: Heading[];
}

export type StageReviewStatus = "missing" | "current" | "needs-review";

export interface StageReviewReason {
  upstreamStage: StageKey;
  upstreamLabel: string;
  upstreamPath?: string;
  upstreamModifiedAt: number;
  downstreamPath?: string;
  downstreamModifiedAt: number;
  impacts: StageReviewImpact[];
}

export interface StageReviewImpact {
  id: string;
  targetLabel: string;
  line?: number;
  lineEnd?: number;
  snippet: string;
  matchedTerms: string[];
}

export interface StageReviewState {
  status: StageReviewStatus;
  reasons: StageReviewReason[];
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
  decisions: ParsedDecision[];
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
  capture: ["capture", "inbox", "notes"],
  premise: ["premise", "thesis"],
  spine: ["spine", "argument", "argument-spine"],
  proof: ["proof", "dossier", "evidence-map"],
  beats: ["beats", "beat-lock", "beat_lock", "outline"],
  research: ["research", "sources", "red-team", "red_team"],
  draft: ["draft", "paper", "prose"],
  eval: ["eval", "rubric", "review"],
  "signed-off": ["sign-off", "signed-off", "signed", "final", "complete"]
};

const STAGE_REVIEW_DEPENDENCIES: Partial<Record<StageKey, StageKey[]>> = {
  beats: ["premise", "spine"],
  proof: ["premise", "spine", "beats", "research"],
  research: ["premise", "spine", "beats"],
  draft: ["premise", "spine", "beats", "proof", "research"],
  eval: ["premise", "spine", "beats", "proof", "research", "draft"],
  "signed-off": ["premise", "spine", "beats", "proof", "research", "draft", "eval"]
};

export function upstreamStagesFor(stage: StageKey): StageKey[] {
  return STAGE_REVIEW_DEPENDENCIES[stage] ?? [];
}

const MISSING_REVIEW_STATE: StageReviewState = { status: "missing", reasons: [] };
const CURRENT_REVIEW_STATE: StageReviewState = { status: "current", reasons: [] };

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
    const thesisFiles = grouped.get(key);
    if (thesisFiles) thesisFiles.push(file);
    else grouped.set(key, [file]);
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
    if (isDecisionFile(file) || isCiceroChatFile(file)) continue;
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
    const scaffold = file ? isScaffoldFile(file) : false;
    return {
      stage,
      label: STAGE_LABELS[stage],
      exists: Boolean(file && !scaffold),
      fileId: file?.id,
      relativePath: file?.relativePath,
      modifiedAt: file?.modifiedAt,
      title: file ? extractTitle(file.content) ?? readableName(stripExtension(file.name)) : undefined,
      content: file?.content,
      scaffold,
      review: MISSING_REVIEW_STATE,
      headings: file ? extractHeadings(file.content) : []
    };
  });
  applyStageReviewState(stageArtifacts);

  const completedStages = stageArtifacts.filter((artifact) => artifact.exists).map((artifact) => artifact.stage);
  const currentStage = deriveCurrentStage(completedStages);
  const title = deriveThesisTitle(folder, files);
  const intakeArtifacts = files
    .filter((file) => !matchedStageFileIds.has(file.id) && !isDecisionFile(file) && !isCiceroChatFile(file))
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
        review: CURRENT_REVIEW_STATE,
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
    resumeContext: extractResumeContext(stageArtifacts, decisionContent),
    decisions: parseDecisionLog(decisionContent)
  };
}

function applyStageReviewState(stageArtifacts: StageArtifact[]) {
  const byStage = new Map(stageArtifacts.map((artifact) => [artifact.stage, artifact]));
  // A stage like premise is upstream of up to seven others; tokenize each
  // artifact's content once per pass instead of once per dependency pair.
  const termsCache = new Map<StageKey, Set<string>>();
  const targetsCache = new Map<StageKey, ReviewTarget[]>();
  const upstreamTermsFor = (artifact: StageArtifact): Set<string> => {
    let terms = termsCache.get(artifact.stage);
    if (!terms) {
      terms = extractSemanticTerms([artifact.title, artifact.content].filter(Boolean).join(" "));
      termsCache.set(artifact.stage, terms);
    }
    return terms;
  };
  const targetsFor = (artifact: StageArtifact): ReviewTarget[] => {
    let targets = targetsCache.get(artifact.stage);
    if (!targets) {
      targets = extractReviewTargets(artifact);
      targetsCache.set(artifact.stage, targets);
    }
    return targets;
  };

  for (const artifact of stageArtifacts) {
    if (!artifact.exists) {
      artifact.review = MISSING_REVIEW_STATE;
      continue;
    }

    const downstreamModifiedAt = artifact.modifiedAt;
    if (downstreamModifiedAt === undefined) {
      artifact.review = CURRENT_REVIEW_STATE;
      continue;
    }

    const reasons = (STAGE_REVIEW_DEPENDENCIES[artifact.stage] ?? []).flatMap((upstreamStage): StageReviewReason[] => {
      const upstream = byStage.get(upstreamStage);
      if (!upstream?.exists || upstream.modifiedAt === undefined) return [];
      if (upstream.modifiedAt <= downstreamModifiedAt) return [];
      return [
        {
          upstreamStage,
          upstreamLabel: upstream.label,
          upstreamModifiedAt: upstream.modifiedAt,
          downstreamModifiedAt,
          impacts: deriveSemanticImpacts(upstreamTermsFor(upstream), targetsFor(artifact)),
          ...(upstream.relativePath ? { upstreamPath: upstream.relativePath } : {}),
          ...(artifact.relativePath ? { downstreamPath: artifact.relativePath } : {})
        }
      ];
    });

    artifact.review = reasons.length ? { status: "needs-review", reasons } : CURRENT_REVIEW_STATE;
  }
}

interface ReviewTarget {
  id: string;
  targetLabel: string;
  line?: number;
  lineEnd?: number;
  content: string;
}

function deriveSemanticImpacts(upstreamTerms: Set<string>, targets: ReviewTarget[]): StageReviewImpact[] {
  if (upstreamTerms.size < 3) return [];

  const scored = targets
    .map((target) => {
      const targetTerms = extractSemanticTerms([target.targetLabel, target.content].join(" "));
      const matchedTerms = [...targetTerms].filter((term) => upstreamTerms.has(term));
      return { target, matchedTerms, score: matchedTerms.length };
    })
    .filter(({ score }) => score >= 2)
    .sort((a, b) => b.score - a.score || (a.target.line ?? 0) - (b.target.line ?? 0))
    .slice(0, 4);

  return scored.map(({ target, matchedTerms }) => ({
    id: target.id,
    targetLabel: target.targetLabel,
    ...(target.line ? { line: target.line } : {}),
    ...(target.lineEnd ? { lineEnd: target.lineEnd } : {}),
    snippet: compactSnippet(stripMarkdown(target.content)) ?? target.targetLabel,
    matchedTerms: matchedTerms.slice(0, 8)
  }));
}

function extractReviewTargets(artifact: StageArtifact): ReviewTarget[] {
  const content = artifact.content ?? "";
  if (!content.trim()) return [];

  if (artifact.stage === "beats") {
    const beatTargets = extractBulletTargets(content);
    if (beatTargets.length) return beatTargets;
  }

  const sectionTargets = extractSectionTargets(content);
  if (sectionTargets.length) return sectionTargets;

  return extractParagraphTargets(content);
}

function extractBulletTargets(content: string): ReviewTarget[] {
  const targets: ReviewTarget[] = [];
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    const trimmed = line.trim();
    if (!/^[-*]\s+/.test(trimmed) && !/^\d+\.\s+/.test(trimmed)) continue;
    const beatNumber = targets.length + 1;
    targets.push({
      id: `beat-${beatNumber}`,
      targetLabel: `Beat ${beatNumber}`,
      line: index + 1,
      lineEnd: index + 1,
      content: trimmed.replace(/^([-*]|\d+\.)\s+/, "")
    });
  }
  return targets;
}

function extractSectionTargets(content: string): ReviewTarget[] {
  const targets: ReviewTarget[] = [];
  let current: { heading: string; line: number; body: string[] } | undefined;
  const lines = content.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (heading) {
      pushReviewSectionTarget(targets, current, index);
      current = { heading: heading[2].trim(), line: index + 1, body: [] };
      continue;
    }
    current?.body.push(line);
  }
  pushReviewSectionTarget(targets, current, lines.length);

  return targets.filter((target) => !isStructuralTitle(target.targetLabel) || extractSemanticTerms(target.content).size >= 3);
}

function pushReviewSectionTarget(
  targets: ReviewTarget[],
  section: { heading: string; line: number; body: string[] } | undefined,
  endLineIndex: number
) {
  if (!section) return;
  const content = section.body.join("\n").trim();
  if (!content) return;
  targets.push({
    id: `section-${slugify(section.heading)}-${section.line}`,
    targetLabel: section.heading,
    line: section.line,
    lineEnd: Math.max(section.line, endLineIndex),
    content
  });
}

function extractParagraphTargets(content: string): ReviewTarget[] {
  return content
    .split(/\n{2,}/)
    .map((paragraph, index) => ({ paragraph: paragraph.trim(), index }))
    .filter(({ paragraph }) => paragraph && !/^#{1,6}\s+/.test(paragraph))
    .map(({ paragraph, index }) => ({
      id: `paragraph-${index + 1}`,
      targetLabel: `Paragraph ${index + 1}`,
      content: paragraph
    }));
}

const SEMANTIC_STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "against",
  "because",
  "before",
  "being",
  "between",
  "could",
  "draft",
  "evidence",
  "from",
  "have",
  "into",
  "more",
  "needs",
  "operator",
  "operators",
  "paper",
  "proof",
  "should",
  "stage",
  "that",
  "their",
  "there",
  "these",
  "they",
  "this",
  "through",
  "with",
  "would"
]);

function extractSemanticTerms(value: string): Set<string> {
  return new Set(
    stripMarkdown(value)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((term) => term.trim())
      .filter((term) => term.length >= 4)
      .filter((term) => !SEMANTIC_STOP_WORDS.has(term))
  );
}

function isDecisionFile(file: WorkspaceFile): boolean {
  return file.name.toLowerCase() === "decisions.md";
}

function isCiceroChatFile(file: WorkspaceFile): boolean {
  return file.name.toLowerCase() === "cicero-chat.md";
}

// An explicit `stage:` in YAML frontmatter beats any filename inference, so a
// writer can name files freely without silent misclassification.
function frontmatterStage(content: string): StageKey | undefined {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!frontmatter) return undefined;
  const declared = /^stage:\s*["']?([a-z-]+)["']?\s*$/im.exec(frontmatter[1])?.[1];
  return STAGES.includes(declared as StageKey) ? (declared as StageKey) : undefined;
}

function matchStage(file: WorkspaceFile): StageKey | undefined {
  const declared = frontmatterStage(file.content);
  if (declared) return declared;

  const scored = STAGES.map((stage) => ({
    stage,
    score: stageMatchScore(file, stage)
  })).filter((candidate) => candidate.score > 0);

  scored.sort((a, b) => b.score - a.score || STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
  return scored[0]?.stage;
}

function scoreStageFile(file: WorkspaceFile, stage: StageKey): number {
  const name = file.name.toLowerCase();
  const declaredMatch = frontmatterStage(file.content) === stage;
  const exactKeyword = STAGE_KEYWORDS[stage].some((keyword) => stripExtension(name) === keyword);
  const headingMatch = extractTitle(file.content)?.toLowerCase().includes(STAGE_LABELS[stage].split(" ")[0].toLowerCase());

  return (declaredMatch ? 10 : 0) + (exactKeyword ? 4 : 0) + (headingMatch ? 2 : 0) + Math.min(file.content.length / 5000, 1);
}

function stageMatchScore(file: WorkspaceFile, stage: StageKey): number {
  const name = file.name.toLowerCase();
  const basename = stripExtension(name);
  const target = file.relativePath.toLowerCase();
  const pathParts = splitPath(target).map((part) => stripExtension(part));
  const keywords = [stage, ...STAGE_KEYWORDS[stage]].map((keyword) => keyword.toLowerCase());

  if (keywords.some((keyword) => basename === keyword)) return 100;
  if (keywords.some((keyword) => basename.startsWith(`${keyword}-`) || basename.startsWith(`${keyword}_`))) return 84;
  if (keywords.some((keyword) => pathParts.some((part) => part === keyword))) return 72;
  if (keywords.some((keyword) => name.includes(keyword))) return 54;
  if (keywords.some((keyword) => target.includes(keyword))) return 22;
  return 0;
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
  const stageContent = (stage: StageKey) => {
    const artifact = byStage.get(stage);
    return artifact?.exists ? (artifact.content ?? "") : "";
  };
  const premise = stageContent("premise");
  const spine = stageContent("spine");
  const beats = stageContent("beats");
  const proof = stageContent("proof");
  const research = stageContent("research");
  const capture = stageContent("capture");
  const draft = stageContent("draft");
  const allContent = [premise, spine, beats, proof, research, capture, draft].filter(Boolean).join("\n\n");

  const thesisSentence =
    extractSectionSnippet(premise, ["thesis", "premise", "sentence"]) ??
    firstMeaningfulLine(premise) ??
    firstMeaningfulLine(capture);

  const argumentSpine =
    extractSectionSnippet(spine, ["spine", "argument", "because"]) ??
    firstMeaningfulLine(spine, (line) => /because|therefore|but|so/i.test(line)) ??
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
    research && "research",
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

function extractHeadings(content: string): Heading[] {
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
  // Early exit on the first H1 — this runs per stage-match comparison, so
  // mapping every line of a large file is measurable at scan scale.
  for (const line of content.split(/\r?\n/)) {
    const match = /^#\s+(.+)$/.exec(line.trim());
    if (match) return match[1].trim();
  }
  return undefined;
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

function isScaffoldFile(file: WorkspaceFile): boolean {
  if (!/<!--\s*topos:\s*scaffold\s*-->/i.test(file.content)) return false;
  return !hasAuthoredContent(file.content);
}

export function hasAuthoredContent(content: string): boolean {
  const withoutInstructionBlocks = content.replace(
    /<!--\s*topos:\s*instructions:start\s*-->[\s\S]*?<!--\s*topos:\s*instructions:end\s*-->/gi,
    ""
  );
  const authoredContent = withoutInstructionBlocks
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^#{1,6}\s+/.test(line))
    .filter((line) => !/^<!--.*-->$/.test(line))
    .filter((line) => !/^_{1,2}[^_]+_{1,2}$/.test(line))
    .join(" ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  return authoredContent.length > 0;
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
