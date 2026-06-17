import { STAGE_LABELS, type StageArtifact, type StageKey, type Thesis } from "./topos";

export interface CiceroStageDefinition {
  stage: StageKey;
  stageLabel: string;
  mission: string;
  requiredStages: StageKey[];
  promptFocus: string[];
  wrapperHook: string;
}

export interface CiceroContextInput {
  stage: StageKey;
  label: string;
  required: boolean;
  active: boolean;
  present: boolean;
  reason: string;
  relativePath?: string;
  title?: string;
  excerpt?: string;
}

export interface CiceroMissingInput {
  stage: StageKey;
  label: string;
  reason: string;
  action: string;
}

export interface CiceroStageContext {
  stage: StageKey;
  stageLabel: string;
  mission: string;
  wrapperHook: string;
  contextSignal: string;
  contextInputs: CiceroContextInput[];
  missingInputs: CiceroMissingInput[];
  nextMoves: string[];
  promptBullets: string[];
}

const STAGE_DEFINITIONS: Record<StageKey, CiceroStageDefinition> = {
  capture: {
    stage: "capture",
    stageLabel: STAGE_LABELS.capture,
    mission: "Catch raw material without polishing it before the argument has a shape.",
    requiredStages: ["capture"],
    promptFocus: ["Preserve raw observations", "Separate signal from polish", "Name the open question"],
    wrapperHook: "Topos capture helper"
  },
  premise: {
    stage: "premise",
    stageLabel: STAGE_LABELS.premise,
    mission: "Turn raw capture into a thesis sentence and argument spine that can carry the paper.",
    requiredStages: ["capture", "premise"],
    promptFocus: ["State the thesis plainly", "Pressure-test the because chain", "Name what the paper is not arguing"],
    wrapperHook: "Caspian spine helper"
  },
  beats: {
    stage: "beats",
    stageLabel: STAGE_LABELS.beats,
    mission: "Convert the spine into locked beats that later drafting must preserve.",
    requiredStages: ["premise", "beats"],
    promptFocus: ["Sequence the argument", "Keep each beat necessary", "Expose missing transitions"],
    wrapperHook: "Luce beat-lock wrapper"
  },
  proof: {
    stage: "proof",
    stageLabel: STAGE_LABELS.proof,
    mission: "Build the proof dossier around the spine and locked beats.",
    requiredStages: ["premise", "beats", "proof"],
    promptFocus: ["Tie evidence to beats", "Mark unsupported claims", "Separate proof from color"],
    wrapperHook: "Topos proof-dossier helper"
  },
  draft: {
    stage: "draft",
    stageLabel: STAGE_LABELS.draft,
    mission: "Draft in Zack's voice from the locked beats and proof without inventing missing context.",
    requiredStages: ["premise", "beats", "proof", "draft"],
    promptFocus: ["Preserve the spine", "Use proof only where it earns its place", "Avoid generic AI cadence"],
    wrapperHook: "Luce drafting wrapper"
  },
  eval: {
    stage: "eval",
    stageLabel: STAGE_LABELS.eval,
    mission: "Grade the draft against the rubric and name the next repair.",
    requiredStages: ["premise", "beats", "proof", "draft", "eval"],
    promptFocus: ["Judge mechanism", "Find unsupported jumps", "Return concrete repair work"],
    wrapperHook: "thesis-eval wrapper"
  },
  "signed-off": {
    stage: "signed-off",
    stageLabel: STAGE_LABELS["signed-off"],
    mission: "Protect the final argument and summarize what future work must preserve.",
    requiredStages: ["draft", "eval", "signed-off"],
    promptFocus: ["Record what is locked", "Name remaining caveats", "Protect the final voice"],
    wrapperHook: "Topos sign-off helper"
  }
};

const INPUT_REASONS: Record<StageKey, string> = {
  capture: "Raw source material for the argument.",
  premise: "The thesis sentence and spine Cicero must preserve.",
  beats: "The locked sequence that later stages should not drift from.",
  proof: "The evidence Cicero can cite without inventing support.",
  draft: "The prose under active revision or evaluation.",
  eval: "The rubric result and repair list.",
  "signed-off": "The final locked artifact."
};

export function getCiceroStageDefinition(stage: StageKey): CiceroStageDefinition {
  return STAGE_DEFINITIONS[stage];
}

export function buildCiceroStageContext(thesis: Thesis, stage: StageKey): CiceroStageContext {
  const definition = getCiceroStageDefinition(stage);
  const artifactByStage = new Map(thesis.stageArtifacts.map((artifact) => [artifact.stage, artifact]));
  const required = new Set(definition.requiredStages);

  const contextInputs = definition.requiredStages.map((inputStage) => {
    const artifact = artifactByStage.get(inputStage);
    return buildContextInput(artifact, inputStage, {
      required: required.has(inputStage),
      active: inputStage === stage
    });
  });

  const missingInputs = contextInputs
    .filter((input) => input.required && !input.present)
    .map((input) => ({
      stage: input.stage,
      label: input.label,
      reason: input.reason,
      action: `Create or load ${input.label} before relying on Cicero for ${definition.stageLabel}.`
    }));

  return {
    stage,
    stageLabel: definition.stageLabel,
    mission: definition.mission,
    wrapperHook: definition.wrapperHook,
    contextSignal: summarizeContextSignal(contextInputs),
    contextInputs,
    missingInputs,
    nextMoves: buildNextMoves(definition, missingInputs),
    promptBullets: buildPromptBullets(definition, thesis, contextInputs, missingInputs)
  };
}

function buildContextInput(
  artifact: StageArtifact | undefined,
  stage: StageKey,
  flags: { required: boolean; active: boolean }
): CiceroContextInput {
  const present = Boolean(artifact?.exists);
  return {
    stage,
    label: STAGE_LABELS[stage],
    required: flags.required,
    active: flags.active,
    present,
    reason: INPUT_REASONS[stage],
    relativePath: artifact?.relativePath,
    title: artifact?.title,
    excerpt: artifact?.content ? compactExcerpt(artifact.content) : undefined
  };
}

function buildNextMoves(definition: CiceroStageDefinition, missingInputs: CiceroMissingInput[]): string[] {
  if (missingInputs.length) {
    const labels = missingInputs.map((input) => input.label).join(" and ");
    return [
      `Load or create ${labels} before asking Cicero to work the ${definition.stageLabel} stage.`,
      `Use the available context only to name the next artifact Zack needs, not to draft around the gap.`
    ];
  }

  switch (definition.stage) {
    case "capture":
      return ["Sort the raw notes into live claims, evidence, and unresolved questions."];
    case "premise":
      return ["Pressure-test the thesis sentence and tighten the because chain."];
    case "beats":
      return ["Turn the spine into necessary beats and mark any weak transition."];
    case "proof":
      return ["Attach evidence to each beat and mark claims that still need receipts."];
    case "draft":
      return ["Draft the next passage from the locked beats and proof without changing the spine."];
    case "eval":
      return ["Run the rubric against the draft and return the highest-leverage repair list."];
    case "signed-off":
      return ["Record what is locked and what future edits must not disturb."];
  }
}

function buildPromptBullets(
  definition: CiceroStageDefinition,
  thesis: Thesis,
  contextInputs: CiceroContextInput[],
  missingInputs: CiceroMissingInput[]
): string[] {
  const bullets = [
    `Thesis: ${thesis.title}`,
    `Stage: ${definition.stageLabel}`,
    `Mission: ${definition.mission}`,
    `Context signal: ${summarizeContextSignal(contextInputs)}`
  ];

  for (const input of contextInputs) {
    const source = input.relativePath ?? "missing";
    const excerpt = input.excerpt ? ` — ${input.excerpt}` : "";
    bullets.push(`${input.label}: ${source}${excerpt}`);
  }

  if (missingInputs.length) {
    bullets.push(`Missing required inputs: ${missingInputs.map((input) => input.label).join(", ")}`);
  }

  bullets.push(...definition.promptFocus.map((focus) => `Focus: ${focus}`));
  return bullets;
}

function summarizeContextSignal(inputs: CiceroContextInput[]): string {
  const present = inputs.filter((input) => input.present).map((input) => input.label.toLowerCase());
  const missing = inputs.filter((input) => !input.present).map((input) => input.label.toLowerCase());

  if (!present.length) return `missing ${missing.join(" + ")}`;
  if (!missing.length) return `${present.join(" + ")} loaded`;
  return `${present.join(" + ")} loaded; missing ${missing.join(" + ")}`;
}

function compactExcerpt(content: string): string | undefined {
  const clean = stripMarkdown(content).replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > 280 ? `${clean.slice(0, 277).trim()}...` : clean;
}

function stripMarkdown(value: string): string {
  return value
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/^([-*]|\d+\.)\s+/, "")
        .replace(/[*_`>#]/g, "")
        .replace(/\[(.+?)\]\(.+?\)/g, "$1")
        .trim()
    )
    .filter(Boolean)
    .join(" ");
}
