import { STAGE_LABELS, type StageArtifact, type Thesis } from "./topos";

export type ResearchTaskKind = "support" | "counterargument" | "verification" | "source-intake";

export interface ResearchTask {
  id: string;
  kind: ResearchTaskKind;
  title: string;
  prompt: string;
  sourcePath?: string;
}

export interface ResearchSourceCandidate {
  id: string;
  label: string;
  excerpt: string;
  sourcePath?: string;
  url?: string;
  needsVerification: boolean;
}

export interface ResearchAutomation {
  available: boolean;
  missingInputs: string[];
  targetRelativePath: string;
  expectedModifiedAt?: number;
  tasks: ResearchTask[];
  sourceCandidates: ResearchSourceCandidate[];
  briefMarkdown: string;
}

const AUTOMATION_MARKER = "<!-- topos: research-automation -->";
const URL_PATTERN = /https?:\/\/[^\s)>\]]+/g;

export function buildResearchAutomation(thesis: Thesis): ResearchAutomation {
  const artifactByStage = new Map(thesis.stageArtifacts.map((artifact) => [artifact.stage, artifact]));
  const premise = artifactByStage.get("premise");
  const spine = artifactByStage.get("spine");
  const beats = artifactByStage.get("beats");
  const proof = artifactByStage.get("proof");
  const research = artifactByStage.get("research");

  const missingInputs = requiredInputGaps({ premise, spine, beats, proof });
  const targetRelativePath = research?.relativePath ?? `${thesis.folder}/research.md`;
  const existingResearch = stripAutomationBlock(research?.content ?? "");

  if (missingInputs.length) {
    return {
      available: false,
      missingInputs,
      targetRelativePath,
      expectedModifiedAt: research?.modifiedAt,
      tasks: [],
      sourceCandidates: [],
      briefMarkdown: ""
    };
  }

  const supportSeeds = firstMeaningfulLines(beats?.content || spine?.content || thesis.resumeContext.argumentSpine || "", 4);
  const proofSeeds = firstMeaningfulLines(proof?.content || thesis.resumeContext.proofDossier || "", 4);
  const sourceCandidates = sourceCandidatesFor([proof, research].filter(Boolean) as StageArtifact[]);
  const tasks: ResearchTask[] = [
    ...supportSeeds.map((seed, index): ResearchTask => ({
      id: taskId(thesis.id, "support", index, seed),
      kind: "support",
      title: `Support: ${seed}`,
      prompt: `Find primary evidence that supports: ${seed}`,
      sourcePath: beats?.relativePath ?? spine?.relativePath
    })),
    {
      id: taskId(thesis.id, "counterargument", 0, thesis.title),
      kind: "counterargument",
      title: `Research against: ${thesis.title}`,
      prompt: `Find the strongest sourced objection to this thesis: ${thesis.resumeContext.thesisSentence ?? thesis.title}`,
      sourcePath: premise?.relativePath ?? spine?.relativePath
    },
    ...proofSeeds.map((seed, index): ResearchTask => ({
      id: taskId(thesis.id, "verification", index, seed),
      kind: "verification",
      title: `Verify: ${seed}`,
      prompt: `Verify this proof claim and capture source quality, date, and caveats: ${seed}`,
      sourcePath: proof?.relativePath
    })),
    ...sourceCandidates.map((candidate, index): ResearchTask => ({
      id: taskId(thesis.id, "source-intake", index, candidate.excerpt),
      kind: "source-intake",
      title: `Check source: ${candidate.label}`,
      prompt: `Open and verify this candidate source before it supports draft prose: ${candidate.url ?? candidate.excerpt}`,
      sourcePath: candidate.sourcePath
    }))
  ];

  return {
    available: tasks.length > 0,
    missingInputs: [],
    targetRelativePath,
    expectedModifiedAt: research?.modifiedAt,
    tasks,
    sourceCandidates,
    briefMarkdown: buildBriefMarkdown(thesis, tasks, sourceCandidates, existingResearch)
  };
}

function requiredInputGaps(input: {
  premise?: StageArtifact;
  spine?: StageArtifact;
  beats?: StageArtifact;
  proof?: StageArtifact;
}): string[] {
  const gaps: string[] = [];
  if (!hasContent(input.premise)) gaps.push(STAGE_LABELS.premise);
  if (!hasContent(input.spine) && !hasContent(input.beats)) gaps.push("Spine or beats");
  if (!hasContent(input.proof)) gaps.push(STAGE_LABELS.proof);
  return gaps;
}

function sourceCandidatesFor(artifacts: StageArtifact[]): ResearchSourceCandidate[] {
  const candidates: ResearchSourceCandidate[] = [];

  for (const artifact of artifacts) {
    const lines = (artifact.content ?? "").split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index].trim();
      if (!line) continue;
      const urls = line.match(URL_PATTERN) ?? [];
      const looksLikeSource = /^[-*]?\s*(source|citation|url|link|receipt):/i.test(line);
      if (!urls.length && !looksLikeSource) continue;

      candidates.push({
        id: taskId(artifact.fileId ?? artifact.relativePath ?? artifact.stage, "source-intake", index, line),
        label: urls[0] ?? `Line ${index + 1}`,
        excerpt: line,
        sourcePath: artifact.relativePath,
        url: urls[0]?.replace(/[.,;:]+$/, ""),
        needsVerification: true
      });
    }
  }

  return dedupeBy(candidates, (candidate) => candidate.url ?? `${candidate.sourcePath}:${candidate.excerpt}`).slice(0, 8);
}

function buildBriefMarkdown(
  thesis: Thesis,
  tasks: ResearchTask[],
  sourceCandidates: ResearchSourceCandidate[],
  existingResearch: string
): string {
  const sections = [
    "# Research",
    "",
    AUTOMATION_MARKER,
    "",
    `Generated from Topos context for ${thesis.title}. Treat every item as a research task until a source is verified.`,
    "",
    taskSection("Research for", tasks.filter((task) => task.kind === "support")),
    taskSection("Research against", tasks.filter((task) => task.kind === "counterargument")),
    taskSection("Verification queue", tasks.filter((task) => task.kind === "verification")),
    sourceSection(sourceCandidates)
  ];

  const existing = existingResearch.trim();
  if (existing) {
    sections.push("## Existing research", "", existing);
  }

  return `${sections.filter(Boolean).join("\n")}\n`;
}

function taskSection(title: string, tasks: ResearchTask[]): string {
  const lines = [`## ${title}`, ""];
  if (!tasks.length) {
    lines.push("- [ ] No tasks generated yet.");
    return lines.join("\n");
  }

  for (const task of tasks) {
    const source = task.sourcePath ? ` (from ${task.sourcePath})` : "";
    lines.push(`- [ ] ${task.prompt}${source}`);
  }
  return lines.join("\n");
}

function sourceSection(candidates: ResearchSourceCandidate[]): string {
  const lines = ["## Source intake", ""];
  if (!candidates.length) {
    lines.push("- [ ] Add candidate URLs or citation lines, then rerun research automation.");
    return lines.join("\n");
  }

  for (const candidate of candidates) {
    const source = candidate.sourcePath ? ` (${candidate.sourcePath})` : "";
    lines.push(`- [ ] Verify ${candidate.url ?? candidate.excerpt}${source}`);
  }
  return lines.join("\n");
}

function firstMeaningfulLines(content: string, limit: number): string[] {
  return dedupeBy(
    content
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*#>\s]+/, "").trim())
      .filter((line) => line.length >= 12)
      .filter((line) => !/^topos:|^generated from/i.test(line)),
    (line) => line.toLowerCase()
  ).slice(0, limit);
}

function stripAutomationBlock(content: string): string {
  if (!content.includes(AUTOMATION_MARKER)) return content;
  const existingIndex = content.indexOf("## Existing research");
  if (existingIndex >= 0) return content.slice(existingIndex).replace(/^## Existing research\s*/i, "").trim();
  return "";
}

function hasContent(artifact: StageArtifact | undefined): boolean {
  return Boolean(artifact?.exists && firstMeaningfulLines(artifact.content ?? "", 1).length);
}

function taskId(seed: string, kind: string, index: number, text: string): string {
  return `research-${slugify(seed)}-${kind}-${index}-${slugify(text).slice(0, 36)}`;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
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
