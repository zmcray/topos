import type { VoiceRulesHarness } from "./rules";
import type { WorkspaceFile } from "./scan";
import type { StageArtifact, StageKey, Thesis } from "./topos";

export type EvalRunStatus = "blocked" | "needs-repair" | "ready";
export type EvalAssertionStatus = "pass" | "fail";
export type EvalRubricSourceKind = "workspace" | "built-in";

export interface EvalRubricSource {
  id: string;
  kind: EvalRubricSourceKind;
  label: string;
  relativePath?: string;
}

export interface EvalAssertion {
  id: string;
  label: string;
  status: EvalAssertionStatus;
  evidence: string;
  repair?: string;
}

export interface EvalScoreCategory {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface EvalRun {
  status: EvalRunStatus;
  statusLabel: string;
  totalScore: number;
  maxScore: 100;
  rubricSources: EvalRubricSource[];
  assertions: EvalAssertion[];
  categories: EvalScoreCategory[];
  blockers: string[];
  repairs: string[];
}

export interface BuildEvalRunInput {
  thesis: Thesis;
  voiceRulesHarness: VoiceRulesHarness;
  workspaceFiles: WorkspaceFile[];
}

const REQUIRED_STAGES: Array<{ stage: StageKey; missing: string }> = [
  { stage: "premise", missing: "Premise is missing." },
  { stage: "spine", missing: "Spine is missing." },
  { stage: "proof", missing: "Proof dossier is missing." },
  { stage: "beats", missing: "Beats are missing." },
  { stage: "research", missing: "Research is missing." },
  { stage: "draft", missing: "Draft is missing." }
];

const RUBRIC_FILE_NAMES = new Set(["rubric.md", "rubric-argument.md"]);

export function buildEvalRun({ thesis, voiceRulesHarness, workspaceFiles }: BuildEvalRunInput): EvalRun {
  const artifacts = new Map(thesis.stageArtifacts.map((artifact) => [artifact.stage, artifact]));
  const draft = artifacts.get("draft");
  const draftText = draft?.content ?? "";
  const draftTokens = significantTokens(draftText);
  const blockers = buildBlockers(artifacts);
  const rubricSources = extractRubricSources(workspaceFiles);
  const beatCoverage = scoreBeatCoverage(thesis.resumeContext.lockedBeats, draftTokens);
  const thesisEvidence = scoreTextCoverage(thesis.resumeContext.thesisSentence ?? thesis.resumeContext.argumentSpine ?? "", draftTokens);
  const proof = artifacts.get("proof");
  const research = artifacts.get("research");
  const proofEvidence = scoreTextCoverage(
    [thesis.resumeContext.proofDossier ?? proof?.content ?? "", research?.content ?? ""].filter(Boolean).join("\n\n"),
    draftTokens
  );
  const assertions: EvalAssertion[] = [
    requiredInputsAssertion(blockers),
    thesisPreservedAssertion(thesisEvidence, thesis.resumeContext.thesisSentence),
    lockedBeatsAssertion(beatCoverage),
    proofAssertion(proof),
    voiceAssertion(voiceRulesHarness),
    rubricSourceAssertion(rubricSources)
  ];

  const repairs = assertions
    .filter((assertion) => assertion.status === "fail" && assertion.repair)
    .map((assertion) => assertion.repair as string);

  const categories = buildCategories({
    blockers,
    beatCoverage,
    proofEvidence,
    thesisEvidence,
    voiceRulesHarness
  });
  const totalScore = categories.reduce((sum, category) => sum + category.score, 0);
  const status = blockers.length ? "blocked" : assertions.some((assertion) => assertion.status === "fail") ? "needs-repair" : "ready";

  return {
    status,
    statusLabel: statusLabel(status),
    totalScore,
    maxScore: 100,
    rubricSources,
    assertions,
    categories,
    blockers,
    repairs
  };
}

export function extractRubricSources(files: WorkspaceFile[]): EvalRubricSource[] {
  const sources = files
    .filter((file) => RUBRIC_FILE_NAMES.has(file.name.toLowerCase()))
    .map((file) => ({
      id: `rubric:${file.relativePath}`,
      kind: "workspace" as const,
      label: readableRubricLabel(file.name),
      relativePath: file.relativePath
    }));

  if (sources.length) return sources;

  return [
    {
      id: "rubric:built-in-mvp",
      kind: "built-in",
      label: "Built-in MVP rubric"
    }
  ];
}

function buildBlockers(artifacts: Map<string, StageArtifact>): string[] {
  const blockers: string[] = [];

  for (const required of REQUIRED_STAGES) {
    const artifact = artifacts.get(required.stage);
    if (!artifact?.exists) {
      blockers.push(required.missing);
      continue;
    }

    if (required.stage === "draft" && !artifact.content?.trim()) {
      blockers.push("Draft is empty.");
    }
  }

  return blockers;
}

function requiredInputsAssertion(blockers: string[]): EvalAssertion {
  return {
    id: "required-inputs",
    label: "Required inputs loaded",
    status: blockers.length ? "fail" : "pass",
    evidence: blockers.length ? blockers.join(" ") : "Premise, spine, proof, beats, research, and draft are loaded.",
    repair: blockers.length ? "Return to the missing upstream stage before trusting the eval." : undefined
  };
}

function thesisPreservedAssertion(score: number, thesisSentence?: string): EvalAssertion {
  const passed = score >= 0.28;
  return {
    id: "thesis-preserved",
    label: "Thesis preserved",
    status: passed ? "pass" : "fail",
    evidence: thesisSentence ? `Draft shares ${Math.round(score * 100)}% of thesis signal terms.` : "No thesis sentence available.",
    repair: passed ? undefined : "Re-anchor the draft opening to the thesis sentence or argument spine."
  };
}

function lockedBeatsAssertion(coverage: BeatCoverage): EvalAssertion {
  const passed = coverage.total === 0 || coverage.missing.length === 0;
  return {
    id: "locked-beats",
    label: "Locked beats represented",
    status: passed ? "pass" : "fail",
    evidence: coverage.total ? `${coverage.covered}/${coverage.total} locked beats represented.` : "No locked beats available.",
    repair: passed ? undefined : `Reintroduce missing beat: ${coverage.missing[0]}`
  };
}

function proofAssertion(proof: StageArtifact | undefined): EvalAssertion {
  const passed = Boolean(proof?.exists && proof.content?.trim());
  return {
    id: "proof-available",
    label: "Proof available",
    status: passed ? "pass" : "fail",
    evidence: passed ? `${proof?.relativePath ?? "Proof dossier"} is loaded.` : "No proof dossier content is loaded.",
    repair: passed ? undefined : "Attach proof receipts before evaluating prose quality."
  };
}

function voiceAssertion(harness: VoiceRulesHarness): EvalAssertion {
  if (harness.summary.status === "no-rules") {
    return {
      id: "voice-gate",
      label: "Voice gate clean",
      status: "pass",
      evidence: "No voice rule files found; voice gate is neutral."
    };
  }

  const first = harness.violations[0];
  return {
    id: "voice-gate",
    label: "Voice gate clean",
    status: harness.summary.violationCount ? "fail" : "pass",
    evidence: harness.summary.violationCount
      ? `${harness.summary.violationCount} voice rule violation(s) found.`
      : `${harness.summary.ruleCount} voice rule(s) checked cleanly.`,
    repair: first ? `Fix voice violation "${first.match}" from ${first.sourcePath}.` : undefined
  };
}

function rubricSourceAssertion(sources: EvalRubricSource[]): EvalAssertion {
  return {
    id: "rubric-source",
    label: "Rubric source visible",
    status: "pass",
    evidence: sources.map((source) => source.relativePath ?? source.label).join(", ")
  };
}

function buildCategories({
  blockers,
  beatCoverage,
  proofEvidence,
  thesisEvidence,
  voiceRulesHarness
}: {
  blockers: string[];
  beatCoverage: BeatCoverage;
  proofEvidence: number;
  thesisEvidence: number;
  voiceRulesHarness: VoiceRulesHarness;
}): EvalScoreCategory[] {
  const mechanism = thesisEvidence >= 0.28 ? 25 : thesisEvidence > 0 ? 12 : 0;
  const necessity = beatCoverage.total ? Math.round((beatCoverage.covered / beatCoverage.total) * 20) : 8;
  const proof = proofEvidence >= 0.2 ? 20 : proofEvidence > 0 ? 12 : 0;
  const voice = voiceRulesHarness.summary.status === "no-rules" ? 15 : Math.max(0, 15 - voiceRulesHarness.summary.violationCount * 5);
  const continuity = blockers.length ? 6 : 20;

  return [
    {
      id: "mechanism",
      label: "Mechanism",
      score: mechanism,
      maxScore: 25,
      summary: mechanism === 25 ? "The draft carries the thesis mechanism." : "The thesis mechanism needs a clearer draft anchor."
    },
    {
      id: "necessity",
      label: "Necessity",
      score: necessity,
      maxScore: 20,
      summary: beatCoverage.total
        ? `${beatCoverage.covered}/${beatCoverage.total} locked beats represented.`
        : "No locked beats available to score."
    },
    {
      id: "proof",
      label: "Proof",
      score: proof,
      maxScore: 20,
      summary: proof === 20 ? "Proof language appears in the draft." : "Proof needs a stronger draft connection."
    },
    {
      id: "voice",
      label: "Voice",
      score: voice,
      maxScore: 15,
      summary:
        voiceRulesHarness.summary.status === "no-rules"
          ? "No voice rule files found; voice gate is neutral."
          : voiceRulesHarness.summary.violationCount
            ? `${voiceRulesHarness.summary.violationCount} voice violation(s) lowered the score.`
            : "Voice rules checked cleanly."
    },
    {
      id: "continuity",
      label: "Continuity",
      score: continuity,
      maxScore: 20,
      summary: blockers.length ? "Missing upstream context blocks continuity." : "Upstream context is loaded for repair work."
    }
  ];
}

interface BeatCoverage {
  total: number;
  covered: number;
  missing: string[];
}

function scoreBeatCoverage(beats: string[], draftTokens: Set<string>): BeatCoverage {
  const missing: string[] = [];

  for (const beat of beats) {
    const score = scoreTextCoverage(beat, draftTokens);
    if (score < 0.34) {
      missing.push(beat);
    }
  }

  return {
    total: beats.length,
    covered: beats.length - missing.length,
    missing
  };
}

function scoreTextCoverage(source: string, targetTokens: Set<string>): number {
  const sourceTokens = significantTokens(source);
  if (!sourceTokens.size) return 0;

  let matched = 0;
  for (const token of sourceTokens) {
    if (targetTokens.has(token)) matched += 1;
  }

  return matched / sourceTokens.size;
}

const STOP_WORDS = new Set([
  "about",
  "after",
  "because",
  "before",
  "being",
  "between",
  "from",
  "into",
  "only",
  "that",
  "the",
  "their",
  "then",
  "there",
  "this",
  "through",
  "when",
  "where",
  "with",
  "without"
]);

function significantTokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .map((token) => token.replace(/^-|-$/g, ""))
      .filter((token) => token.length >= 3 && !STOP_WORDS.has(token))
  );
}

function readableRubricLabel(name: string): string {
  return name
    .replace(/\.md$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusLabel(status: EvalRunStatus): string {
  switch (status) {
    case "blocked":
      return "Blocked";
    case "needs-repair":
      return "Needs repair";
    case "ready":
      return "Ready to sign off";
  }
}
