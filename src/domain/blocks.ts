import { STAGE_LABELS, type StageArtifact, type StageKey, type Thesis } from "./topos";

export const ARGUMENT_ROLES = [
  "question",
  "context",
  "thesis",
  "reason",
  "warrant",
  "evidence",
  "counterargument",
  "rebuttal",
  "caveat",
  "stakes",
  "draft-prose"
] as const;

export type ArgumentRole = (typeof ARGUMENT_ROLES)[number];

export const SPINE_SLOT_KEYS = [
  "live-question",
  "stakes",
  "thesis",
  "because-chain",
  "necessary-beats",
  "proof-burden",
  "strongest-objection",
  "answer-refutation",
  "boundaries",
  "so-what"
] as const;

export type SpineSlotKey = (typeof SPINE_SLOT_KEYS)[number];
export type BlockStatus = "working" | "locked" | "needs-review";
export type BlockConfidence = "high" | "medium" | "low";
export type BlockDiagnosticSeverity = "info" | "warning";
export type SpineSlotStatus = "filled" | "missing" | "weak";

export const BLOCK_EDIT_STAGES = ["capture", "premise", "spine", "proof", "beats", "research", "draft"] as const;
export type BlockEditStage = (typeof BLOCK_EDIT_STAGES)[number];

export const STAGE_CANONICAL_FILES: Record<BlockEditStage, string> = {
  capture: "capture.md",
  premise: "premise.md",
  spine: "spine.md",
  proof: "proof.md",
  beats: "beats.md",
  research: "research.md",
  draft: "draft.md"
};

export const ARGUMENT_ROLE_LABELS: Record<ArgumentRole, string> = {
  question: "question",
  context: "context",
  thesis: "thesis",
  reason: "reason",
  warrant: "warrant",
  evidence: "evidence",
  counterargument: "counterargument",
  rebuttal: "rebuttal",
  caveat: "caveat",
  stakes: "stakes",
  "draft-prose": "draft prose"
};

export const SPINE_SLOT_LABELS: Record<SpineSlotKey, string> = {
  "live-question": "Live question",
  stakes: "Stakes",
  thesis: "Thesis",
  "because-chain": "Because chain",
  "necessary-beats": "Necessary beats",
  "proof-burden": "Proof burden",
  "strongest-objection": "Strongest objection",
  "answer-refutation": "Answer / refutation",
  boundaries: "Boundaries",
  "so-what": "So what"
};

export interface BlockSource {
  kind: "stage-artifact" | "manual" | "import";
  artifactId?: string;
  relativePath?: string;
  heading?: string;
  headingPath?: string[];
  line?: number;
  lineEnd?: number;
}

export interface StageBlock {
  id: string;
  thesisId: string;
  stage: StageKey;
  argumentRole: ArgumentRole;
  content: string;
  order: number;
  status: BlockStatus;
  confidence: BlockConfidence;
  source: BlockSource;
  createdAt?: string;
  updatedAt?: string;
  spineSlot?: SpineSlotKey;
  beatId?: string;
}

export interface SpineSlot {
  key: SpineSlotKey;
  label: string;
  status: SpineSlotStatus;
  blockIds: string[];
}

export interface SpineCompleteness {
  total: number;
  filled: number;
  missing: number;
  weak: number;
  nextMissingSlot?: SpineSlotKey;
}

export interface ArgumentSpine {
  thesisId: string;
  slots: SpineSlot[];
  completeness: SpineCompleteness;
}

export interface BlockDiagnostic {
  id: string;
  severity: BlockDiagnosticSeverity;
  message: string;
  stage?: StageKey;
  sourcePath?: string;
  blockId?: string;
}

export interface BlockWorkspace {
  thesisId: string;
  blocks: StageBlock[];
  spine: ArgumentSpine;
  diagnostics: BlockDiagnostic[];
}

export interface CreateStageBlockInput {
  stage: BlockEditStage;
  argumentRole?: ArgumentRole;
  content: string;
  spineSlot?: SpineSlotKey;
  order?: number;
  now?: string;
}

export interface UpdateStageBlockAssignmentInput {
  stage?: BlockEditStage;
  argumentRole?: ArgumentRole;
  spineSlot?: SpineSlotKey;
  content?: string;
}

export interface CanonicalStageWrite {
  stage: BlockEditStage;
  relativePath: string;
  expectedModifiedAt?: number;
  content: string;
}

interface Section {
  heading?: string;
  headingPath?: string[];
  line?: number;
  lineEnd?: number;
  content: string;
  metadata?: CanonicalBlockMetadata;
}

interface CanonicalBlockMetadata {
  id?: string;
  role?: ArgumentRole;
  stage?: BlockEditStage;
  status?: BlockStatus;
  confidence?: BlockConfidence;
  spineSlot?: SpineSlotKey;
  beatId?: string;
  source?: string;
}

const STAGE_HEADING_TEXT = new Set<string>([
  ...Object.values(STAGE_LABELS).map((label) => label.toLowerCase()),
  "capture",
  "premise",
  "spine",
  "beats",
  "proof",
  "draft",
  "eval",
  "signed-off"
]);

export function buildBlockWorkspace(thesis: Thesis): BlockWorkspace {
  const blocks: StageBlock[] = [];
  const diagnostics: BlockDiagnostic[] = [];
  let order = 1;

  for (const artifact of [...thesis.stageArtifacts, ...(thesis.intakeArtifacts ?? [])]) {
    if (!artifact.exists) continue;
    if (!hasMeaningfulContent(artifact.content ?? "")) {
      diagnostics.push(emptyArtifactDiagnostic(thesis, artifact));
      continue;
    }

    const next = buildBlocksForArtifact(thesis, artifact, order);
    blocks.push(...next.blocks);
    diagnostics.push(...next.diagnostics);
    order += next.blocks.length;
  }

  return {
    thesisId: thesis.id,
    blocks,
    spine: buildArgumentSpine(thesis.id, blocks),
    diagnostics
  };
}

export function buildBlockWorkspaceFromBlocks(
  thesisId: string,
  blocks: StageBlock[],
  diagnostics: BlockDiagnostic[] = []
): BlockWorkspace {
  return {
    thesisId,
    blocks,
    spine: buildArgumentSpine(thesisId, blocks),
    diagnostics
  };
}

export function createStageBlock(thesis: Thesis, input: CreateStageBlockInput): StageBlock {
  const now = input.now ?? new Date().toISOString();
  const role = input.argumentRole ?? defaultRoleForStage(input.stage);
  const content = compactText(input.content);
  if (!content) {
    throw new Error("Block content is required.");
  }

  return {
    id: `block-${slugify(thesis.id)}-${input.stage}-${role}-${slugify(`${content}-${now}`)}`,
    thesisId: thesis.id,
    stage: input.stage,
    argumentRole: role,
    content,
    order: input.order ?? nextBlockOrder(thesis),
    status: "working",
    confidence: "high",
    source: {
      kind: "manual",
      relativePath: canonicalRelativePath(thesis, input.stage)
    },
    createdAt: now,
    updatedAt: now,
    spineSlot: input.spineSlot ?? slotForRole(role, input.stage, "high")
  };
}

export function updateStageBlockAssignment(
  block: StageBlock,
  input: UpdateStageBlockAssignmentInput
): StageBlock {
  const stage = input.stage ?? block.stage;
  if (!isBlockEditStage(stage)) {
    throw new Error(`Blocks cannot be assigned to ${stage}.`);
  }

  const argumentRole = input.argumentRole ?? block.argumentRole;
  const content = compactText(input.content ?? block.content);
  if (!content) {
    throw new Error("Block content is required.");
  }

  return {
    ...block,
    stage,
    argumentRole,
    content,
    status: "working",
    source:
      block.source.kind === "manual"
        ? { ...block.source, relativePath: canonicalRelativePathForFolder(block.source.relativePath, stage) }
        : block.source,
    spineSlot: input.spineSlot ?? slotForRole(argumentRole, stage, block.confidence),
    updatedAt: new Date().toISOString()
  };
}

export function buildCanonicalStageWrites(thesis: Thesis, blocks: StageBlock[]): CanonicalStageWrite[] {
  const byStage = new Map<BlockEditStage, StageBlock[]>();
  for (const block of blocks) {
    if (!isBlockEditStage(block.stage)) continue;
    const stageBlocks = byStage.get(block.stage);
    if (stageBlocks) stageBlocks.push(block);
    else byStage.set(block.stage, [block]);
  }

  return Array.from(byStage.entries())
    .sort(([a], [b]) => BLOCK_EDIT_STAGES.indexOf(a) - BLOCK_EDIT_STAGES.indexOf(b))
    .map(([stage, stageBlocks]) => {
      const artifact = thesis.stageArtifacts.find((candidate) => candidate.stage === stage);
      return {
        stage,
        relativePath: artifact?.relativePath ?? canonicalRelativePath(thesis, stage),
        expectedModifiedAt: artifact?.modifiedAt,
        content: serializeStageBlocks(thesis, stage, stageBlocks)
      };
    });
}

export function defaultRoleForStage(stage: BlockEditStage): ArgumentRole {
  switch (stage) {
    case "premise":
      return "thesis";
    case "spine":
      return "reason";
    case "beats":
      return "reason";
    case "proof":
    case "research":
      return "evidence";
    case "draft":
      return "draft-prose";
    case "capture":
      return "context";
  }
}

function buildBlocksForArtifact(
  thesis: Thesis,
  artifact: StageArtifact,
  startOrder: number
): { blocks: StageBlock[]; diagnostics: BlockDiagnostic[] } {
  const blocks: StageBlock[] = [];
  const diagnostics: BlockDiagnostic[] = [];
  let order = startOrder;

  if (artifact.stage === "beats") {
    const bullets = extractBullets(artifact.content ?? "");
    if (bullets.length) {
      for (const [index, beat] of bullets.entries()) {
        blocks.push(
          createBlock(thesis, artifact, {
            role: "reason",
            content: beat,
            order,
            confidence: "high",
            heading: "Beat",
            spineSlot: "necessary-beats",
            beatId: `beat-${index + 1}`
          })
        );
        order += 1;
      }
      return { blocks, diagnostics };
    }
  }

  if (artifact.stage === "draft") {
    blocks.push(
      createBlock(thesis, artifact, {
        role: "draft-prose",
        content: stripMarkdownTitle(artifact.content ?? ""),
        order,
        confidence: "high",
        heading: artifact.title ?? "Draft",
        spineSlot: undefined
      })
    );
    return { blocks, diagnostics };
  }

  for (const section of parseSections(artifact.content ?? "")) {
    const role = section.metadata?.role ?? roleFromHeading(section.heading, artifact.stage);
    if (!role) continue;
    const confidence = section.metadata?.confidence ?? (isIntakeArtifact(artifact) ? "low" : "high");

    const block = createBlock(thesis, artifact, {
      id: section.metadata?.id,
      role,
      content: section.content,
      order,
      confidence,
      status: section.metadata?.status,
      heading: section.heading,
      headingPath: section.headingPath,
      line: section.line,
      lineEnd: section.lineEnd,
      spineSlot: section.metadata?.spineSlot ?? slotForRole(role, artifact.stage, confidence, section.heading),
      beatId: section.metadata?.beatId,
      sourceKind: isIntakeArtifact(artifact) ? "import" : "stage-artifact",
      sourcePath: section.metadata?.source
    });
    blocks.push(block);
    order += 1;
  }

  if (blocks.length) return { blocks, diagnostics };

  const fallback = fallbackBlock(thesis, artifact, order);
  if (fallback) {
    blocks.push(fallback.block);
    diagnostics.push(fallback.diagnostic);
  }

  return { blocks, diagnostics };
}

function fallbackBlock(
  thesis: Thesis,
  artifact: StageArtifact,
  order: number
): { block: StageBlock; diagnostic: BlockDiagnostic } | undefined {
  const content = firstUsefulContent(artifact.content ?? "");
  if (!content) return undefined;

  const role = fallbackRoleForStage(artifact.stage);
  const confidence: BlockConfidence = role === "context" ? "low" : "medium";
  const block = createBlock(thesis, artifact, {
    role,
    content,
    order,
    confidence,
    heading: artifact.title,
    headingPath: artifact.title ? [artifact.title] : undefined,
    line: artifact.headings[0]?.line,
    spineSlot: slotForRole(role, artifact.stage, confidence, artifact.title),
    sourceKind: isIntakeArtifact(artifact) ? "import" : "stage-artifact"
  });

  return {
    block,
    diagnostic: {
      id: diagnosticId(thesis.id, artifact, "low-confidence", order),
      severity: "warning",
      message: `Low-confidence block derived from ambiguous ${artifact.label} material.`,
      stage: artifact.stage,
      sourcePath: artifact.relativePath,
      blockId: block.id
    }
  };
}

function createBlock(
  thesis: Thesis,
  artifact: StageArtifact,
  input: {
    id?: string;
    role: ArgumentRole;
    content: string;
    order: number;
    confidence: BlockConfidence;
    status?: BlockStatus;
    heading?: string;
    headingPath?: string[];
    line?: number;
    lineEnd?: number;
    spineSlot?: SpineSlotKey;
    beatId?: string;
    sourceKind?: BlockSource["kind"];
    sourcePath?: string;
  }
): StageBlock {
  const sourceKey = [artifact.relativePath ?? artifact.stage, input.heading, input.beatId, input.order].filter(Boolean).join(":");
  const status = deriveBlockStatus(artifact, input);

  return {
    id: input.id ?? `block-${slugify(thesis.id)}-${artifact.stage}-${input.role}-${slugify(sourceKey)}`,
    thesisId: thesis.id,
    stage: artifact.stage,
    argumentRole: input.role,
    content: compactText(input.content),
    order: input.order,
    status,
    confidence: input.confidence,
    source: {
      kind: input.sourceKind ?? "stage-artifact",
      artifactId: artifact.fileId,
      relativePath: input.sourcePath ?? artifact.relativePath,
      heading: input.heading,
      headingPath: input.headingPath ?? (input.heading ? [input.heading] : undefined),
      line: input.line,
      lineEnd: input.lineEnd
    },
    spineSlot: input.spineSlot,
    beatId: input.beatId,
    updatedAt: artifact.modifiedAt ? new Date(artifact.modifiedAt).toISOString() : undefined
  };
}

function deriveBlockStatus(
  artifact: StageArtifact,
  input: {
    status?: BlockStatus;
    confidence: BlockConfidence;
    heading?: string;
    headingPath?: string[];
    line?: number;
    lineEnd?: number;
    beatId?: string;
    content: string;
  }
): BlockStatus {
  const defaultStatus = input.status ?? (input.confidence === "low" ? "needs-review" : artifact.exists ? "locked" : "working");
  if (artifact.review.status !== "needs-review") return defaultStatus;

  const impacts = artifact.review.reasons.flatMap((reason) => reason.impacts);
  if (!impacts.length) return "needs-review";

  return impacts.some((impact) => blockMatchesImpact(input, impact)) ? "needs-review" : defaultStatus;
}

function blockMatchesImpact(
  block: {
    heading?: string;
    headingPath?: string[];
    line?: number;
    lineEnd?: number;
    beatId?: string;
    content: string;
  },
  impact: StageArtifact["review"]["reasons"][number]["impacts"][number]
): boolean {
  if (block.beatId && block.beatId === impact.id) return true;

  const blockStart = block.line;
  const blockEnd = block.lineEnd ?? block.line;
  if (blockStart && impact.line) {
    const impactEnd = impact.lineEnd ?? impact.line;
    if (blockStart <= impactEnd && (blockEnd ?? blockStart) >= impact.line) return true;
  }

  const headingPath = [block.heading, ...(block.headingPath ?? [])].filter(Boolean).map((value) => normalize(value ?? ""));
  if (headingPath.includes(normalize(impact.targetLabel))) return true;

  const blockText = normalize(block.content);
  const impactText = normalize(impact.snippet);
  if (impactText && (blockText.includes(impactText) || impactText.includes(blockText))) return true;

  const matchedTerms = impact.matchedTerms.filter((term) => blockText.includes(term));
  return matchedTerms.length >= 2;
}

function buildArgumentSpine(thesisId: string, blocks: StageBlock[]): ArgumentSpine {
  const slots = SPINE_SLOT_KEYS.map((key): SpineSlot => {
    const linked = blocks.filter((block) => block.spineSlot === key);
    const status: SpineSlotStatus = !linked.length
      ? "missing"
      : linked.some((block) => block.confidence !== "low")
        ? "filled"
        : "weak";
    return {
      key,
      label: SPINE_SLOT_LABELS[key],
      status,
      blockIds: linked.map((block) => block.id)
    };
  });
  const filled = slots.filter((slot) => slot.status === "filled").length;
  const weak = slots.filter((slot) => slot.status === "weak").length;
  const missing = slots.filter((slot) => slot.status === "missing").length;
  const nextMissingSlot = slots.find((slot) => slot.status !== "filled")?.key;

  return {
    thesisId,
    slots,
    completeness: {
      total: slots.length,
      filled,
      weak,
      missing,
      nextMissingSlot
    }
  };
}

function roleFromHeading(heading: string | undefined, stage: StageKey): ArgumentRole | undefined {
  if (!heading) return undefined;
  const normalized = normalize(heading);
  if (STAGE_HEADING_TEXT.has(normalized)) return undefined;

  if (/live question|question|problem/.test(normalized)) return "question";
  if (/context|background|capture|source note/.test(normalized)) return "context";
  if (/thesis|premise/.test(normalized)) return "thesis";
  if (/because|reason|beat/.test(normalized)) return "reason";
  if (/warrant|assumption|backing/.test(normalized)) return "warrant";
  if (/evidence|proof|receipt|source/.test(normalized)) return "evidence";
  if (/counter|objection|opposition|against/.test(normalized)) return "counterargument";
  if (/rebuttal|answer|refutation|reply/.test(normalized)) return "rebuttal";
  if (/caveat|boundary|boundaries|limitation|scope/.test(normalized)) return "caveat";
  if (/stakes|so what|so-what|why it matters/.test(normalized)) return "stakes";
  if (stage === "draft" && /draft|prose/.test(normalized)) return "draft-prose";

  return undefined;
}

function fallbackRoleForStage(stage: StageKey): ArgumentRole {
  switch (stage) {
    case "premise":
      return "thesis";
    case "spine":
    case "beats":
      return "reason";
    case "proof":
    case "research":
      return "evidence";
    case "draft":
      return "draft-prose";
    default:
      return "context";
  }
}

function slotForRole(
  role: ArgumentRole,
  stage: StageKey,
  confidence: BlockConfidence,
  heading?: string
): SpineSlotKey | undefined {
  switch (role) {
    case "question":
      return "live-question";
    case "stakes":
      if (heading && /\bso[\s-]?what\b|why it matters/.test(normalize(heading))) return "so-what";
      return "stakes";
    case "thesis":
      return "thesis";
    case "reason":
      return stage === "beats" ? "necessary-beats" : "because-chain";
    case "warrant":
      return "because-chain";
    case "evidence":
      return "proof-burden";
    case "counterargument":
      return "strongest-objection";
    case "rebuttal":
      return "answer-refutation";
    case "caveat":
      return "boundaries";
    case "context":
      return confidence === "low" ? "live-question" : undefined;
    case "draft-prose":
      return undefined;
  }
}

function serializeStageBlocks(thesis: Thesis, stage: BlockEditStage, blocks: StageBlock[]): string {
  const title = stage === "premise" ? thesis.title : STAGE_LABELS[stage];
  const lines = [`# ${title}`, "", `<!-- topos:stage="${stage}" -->`, ""];
  const ordered = [...blocks].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  if (!ordered.length) {
    lines.push(`## ${STAGE_LABELS[stage]}`, "", "_No blocks yet._");
    return `${lines.join("\n")}\n`;
  }

  for (const block of ordered) {
    const heading = block.spineSlot ? SPINE_SLOT_LABELS[block.spineSlot] : ARGUMENT_ROLE_LABELS[block.argumentRole];
    lines.push(`## ${capitalizeHeading(heading)}`);
    lines.push(serializeBlockMetadata(block));
    lines.push("");
    lines.push(block.content);
    lines.push("");
  }

  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

function serializeBlockMetadata(block: StageBlock): string {
  const attrs = [
    ["id", block.id],
    ["role", block.argumentRole],
    ["stage", block.stage],
    ["status", block.status],
    ["confidence", block.confidence],
    ["spine-slot", block.spineSlot],
    ["beat-id", block.beatId],
    ["source", block.source.relativePath]
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  return `<!-- topos:block ${attrs.map(([key, value]) => `${key}="${escapeAttribute(value)}"`).join(" ")} -->`;
}

function nextBlockOrder(thesis: Thesis): number {
  return buildBlockWorkspace(thesis).blocks.reduce((max, block) => Math.max(max, block.order), 0) + 1;
}

function canonicalRelativePath(thesis: Thesis, stage: BlockEditStage): string {
  return `${thesis.folder}/${STAGE_CANONICAL_FILES[stage]}`;
}

function canonicalRelativePathForFolder(relativePath: string | undefined, stage: BlockEditStage): string | undefined {
  if (!relativePath) return undefined;
  const parts = relativePath.split("/");
  if (parts.length <= 1) return STAGE_CANONICAL_FILES[stage];
  return `${parts.slice(0, -1).join("/")}/${STAGE_CANONICAL_FILES[stage]}`;
}

function isIntakeArtifact(artifact: StageArtifact): boolean {
  return artifact.label === "Unsorted intake";
}

export function isBlockEditStage(value: string): value is BlockEditStage {
  return (BLOCK_EDIT_STAGES as readonly string[]).includes(value);
}

function isArgumentRole(value: string): value is ArgumentRole {
  return (ARGUMENT_ROLES as readonly string[]).includes(value);
}

function isSpineSlotKey(value: string): value is SpineSlotKey {
  return (SPINE_SLOT_KEYS as readonly string[]).includes(value);
}

function isBlockStatus(value: string): value is BlockStatus {
  return value === "working" || value === "locked" || value === "needs-review";
}

function isBlockConfidence(value: string): value is BlockConfidence {
  return value === "high" || value === "medium" || value === "low";
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function unescapeAttribute(value: string): string {
  return value.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

function capitalizeHeading(value: string): string {
  return value
    .split(" ")
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : part))
    .join(" ");
}

function parseSections(content: string): Section[] {
  const sections: Section[] = [];
  let current: { heading?: string; headingPath?: string[]; line?: number; body: string[] } = { body: [] };
  const headingStack: { level: number; text: string }[] = [];

  for (const [index, line] of content.split(/\r?\n/).entries()) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (heading) {
      pushSection(sections, current);
      const level = heading[1].length;
      while (headingStack.length && headingStack[headingStack.length - 1].level >= level) {
        headingStack.pop();
      }
      headingStack.push({ level, text: heading[2].trim() });
      current = {
        heading: heading[2].trim(),
        headingPath: headingStack.map((item) => item.text),
        line: index + 1,
        body: []
      };
      continue;
    }

    current.body.push(line);
  }
  pushSection(sections, current);

  return sections;
}

function pushSection(
  sections: Section[],
  section: { heading?: string; headingPath?: string[]; line?: number; body: string[] }
) {
  const parsed = extractCanonicalBlockMetadata(section.body);
  const content = compactText(stripMarkdown(parsed.body.join("\n")));
  if (!content) return;
  sections.push({
    heading: section.heading,
    headingPath: section.headingPath,
    line: section.line,
    lineEnd: section.line ? section.line + section.body.length : undefined,
    content,
    metadata: parsed.metadata
  });
}

function extractCanonicalBlockMetadata(body: string[]): { body: string[]; metadata?: CanonicalBlockMetadata } {
  const nextBody: string[] = [];
  let metadata: CanonicalBlockMetadata | undefined;

  for (const line of body) {
    const match = /<!--\s*topos:block\s+(.+?)\s*-->/.exec(line.trim());
    if (match && !metadata) {
      metadata = parseCanonicalBlockAttributes(match[1]);
      continue;
    }
    nextBody.push(line);
  }

  return { body: nextBody, metadata };
}

function parseCanonicalBlockAttributes(raw: string): CanonicalBlockMetadata {
  const metadata: CanonicalBlockMetadata = {};
  for (const match of raw.matchAll(/([a-z-]+)="([^"]*)"/g)) {
    const key = match[1];
    const value = unescapeAttribute(match[2]);
    switch (key) {
      case "id":
        metadata.id = value;
        break;
      case "role":
        if (isArgumentRole(value)) metadata.role = value;
        break;
      case "stage":
        if (isBlockEditStage(value)) metadata.stage = value;
        break;
      case "status":
        if (isBlockStatus(value)) metadata.status = value;
        break;
      case "confidence":
        if (isBlockConfidence(value)) metadata.confidence = value;
        break;
      case "spine-slot":
        if (isSpineSlotKey(value)) metadata.spineSlot = value;
        break;
      case "beat-id":
        metadata.beatId = value;
        break;
      case "source":
        metadata.source = value;
        break;
    }
  }
  return metadata;
}

function extractBullets(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line))
    .map((line) => stripMarkdown(line.replace(/^([-*]|\d+\.)\s+/, "")))
    .filter(Boolean);
}

function hasMeaningfulContent(content: string): boolean {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .some((line) => line && !/^#{1,6}\s+/.test(line));
}

function firstUsefulContent(content: string): string | undefined {
  return compactText(
    stripMarkdown(
      content
        .split(/\r?\n/)
        .filter((line) => line.trim() && !/^#{1,6}\s+/.test(line.trim()))
        .join("\n")
    )
  );
}

function stripMarkdownTitle(content: string): string {
  return stripMarkdown(
    content
      .split(/\r?\n/)
      .filter((line, index) => !(index === 0 && /^#\s+/.test(line.trim())))
      .join("\n")
  );
}

function emptyArtifactDiagnostic(thesis: Thesis, artifact: StageArtifact): BlockDiagnostic {
  return {
    id: diagnosticId(thesis.id, artifact, "empty", 0),
    severity: "info",
    message: `${artifact.label} artifact has no blockable content.`,
    stage: artifact.stage,
    sourcePath: artifact.relativePath
  };
}

function diagnosticId(thesisId: string, artifact: StageArtifact, kind: string, order: number): string {
  return `diagnostic-${slugify(thesisId)}-${artifact.stage}-${kind}-${slugify(artifact.relativePath ?? artifact.stage)}-${order}`;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function stripMarkdown(value: string): string {
  return value
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^([-*]|\d+\.)\s+/gm, "")
    .replace(/[*_`>#]/g, "")
    .replace(/\[(.+?)\]\(.+?\)/g, "$1")
    .trim();
}

function compactText(value?: string): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "item"
  );
}
