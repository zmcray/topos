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
  kind: "stage-artifact";
  artifactId?: string;
  relativePath?: string;
  heading?: string;
  line?: number;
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

interface Section {
  heading?: string;
  line?: number;
  content: string;
}

const STAGE_HEADING_TEXT = new Set<string>([
  ...Object.values(STAGE_LABELS).map((label) => label.toLowerCase()),
  ...Object.values(STAGE_LABELS).map((label) => label.replace(" / Spine", "").toLowerCase()),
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

  for (const artifact of thesis.stageArtifacts) {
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
    spine: buildSpine(thesis.id, blocks),
    diagnostics
  };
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
    const role = roleFromHeading(section.heading, artifact.stage);
    if (!role) continue;

    const block = createBlock(thesis, artifact, {
      role,
      content: section.content,
      order,
      confidence: "high",
      heading: section.heading,
      line: section.line,
      spineSlot: slotForRole(role, artifact.stage, "high", section.heading)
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
    spineSlot: slotForRole(role, artifact.stage, confidence, artifact.title)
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
    role: ArgumentRole;
    content: string;
    order: number;
    confidence: BlockConfidence;
    heading?: string;
    line?: number;
    spineSlot?: SpineSlotKey;
    beatId?: string;
  }
): StageBlock {
  const sourceKey = [artifact.relativePath ?? artifact.stage, input.heading, input.beatId, input.order].filter(Boolean).join(":");

  return {
    id: `block-${slugify(thesis.id)}-${artifact.stage}-${input.role}-${slugify(sourceKey)}`,
    thesisId: thesis.id,
    stage: artifact.stage,
    argumentRole: input.role,
    content: compactText(input.content),
    order: input.order,
    status: input.confidence === "low" ? "needs-review" : artifact.exists ? "locked" : "working",
    confidence: input.confidence,
    source: {
      kind: "stage-artifact",
      artifactId: artifact.fileId,
      relativePath: artifact.relativePath,
      heading: input.heading,
      line: input.line
    },
    spineSlot: input.spineSlot,
    beatId: input.beatId,
    updatedAt: artifact.modifiedAt ? new Date(artifact.modifiedAt).toISOString() : undefined
  };
}

function buildSpine(thesisId: string, blocks: StageBlock[]): ArgumentSpine {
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
    case "beats":
      return "reason";
    case "proof":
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

function parseSections(content: string): Section[] {
  const sections: Section[] = [];
  let current: { heading?: string; line?: number; body: string[] } = { body: [] };

  for (const [index, line] of content.split(/\r?\n/).entries()) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (heading) {
      pushSection(sections, current);
      current = { heading: heading[2].trim(), line: index + 1, body: [] };
      continue;
    }

    current.body.push(line);
  }
  pushSection(sections, current);

  return sections;
}

function pushSection(sections: Section[], section: { heading?: string; line?: number; body: string[] }) {
  const content = compactText(stripMarkdown(section.body.join("\n")));
  if (!content) return;
  sections.push({
    heading: section.heading,
    line: section.line,
    content
  });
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
  const clean = (value ?? "").replace(/\s+/g, " ").trim();
  return clean.length > 360 ? `${clean.slice(0, 357).trim()}...` : clean;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "item"
  );
}
