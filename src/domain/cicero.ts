import { STAGE_LABELS, hasAuthoredContent, type StageArtifact, type StageKey, type Thesis } from "./topos";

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
    mission: "Turn raw capture into a one-paragraph premise and a one-sentence thesis line.",
    requiredStages: ["capture", "premise"],
    promptFocus: ["State the premise plainly", "Distill one thesis line", "Name what the paper is not arguing"],
    wrapperHook: "Topos premise helper"
  },
  spine: {
    stage: "spine",
    stageLabel: STAGE_LABELS.spine,
    mission: "Create the spine of the argument before beats, proof, or prose harden around it.",
    requiredStages: ["premise", "spine"],
    promptFocus: ["Pressure-test the because chain", "Separate necessary moves from examples", "Name the weakest transition"],
    wrapperHook: "Caspian spine helper"
  },
  proof: {
    stage: "proof",
    stageLabel: STAGE_LABELS.proof,
    mission: "Map the research burden, external research folder, and source template before beat-level expansion.",
    requiredStages: ["premise", "spine", "proof"],
    promptFocus: ["Tie evidence to spine points", "Mark unsupported claims", "Preserve source metadata"],
    wrapperHook: "Topos proof-dossier helper"
  },
  beats: {
    stage: "beats",
    stageLabel: STAGE_LABELS.beats,
    mission: "Convert the spine into necessary beats that later drafting must preserve.",
    requiredStages: ["premise", "spine", "proof", "beats"],
    promptFocus: ["Sequence the argument", "Keep each beat necessary", "Expose missing transitions"],
    wrapperHook: "Luce beat wrapper"
  },
  research: {
    stage: "research",
    stageLabel: STAGE_LABELS.research,
    mission: "Use the drafted beats to request additional research and red-team the argument with sourced outputs.",
    requiredStages: ["premise", "spine", "proof", "beats", "research"],
    promptFocus: ["Research against each beat", "Red-team the strongest objections", "Ensure sourcing survives into drafting"],
    wrapperHook: "Topos research prompt helper"
  },
  draft: {
    stage: "draft",
    stageLabel: STAGE_LABELS.draft,
    mission: "Draft in Zack's voice from the beats and proof without inventing missing context.",
    requiredStages: ["premise", "spine", "proof", "beats", "research", "draft"],
    promptFocus: ["Preserve the spine", "Use proof only where it earns its place", "Avoid generic AI cadence"],
    wrapperHook: "Luce drafting wrapper"
  },
  eval: {
    stage: "eval",
    stageLabel: STAGE_LABELS.eval,
    mission: "Grade the draft against the rubric and name the next repair.",
    requiredStages: ["premise", "spine", "proof", "beats", "research", "draft", "eval"],
    promptFocus: ["Judge mechanism", "Find unsupported jumps", "Return concrete repair work"],
    wrapperHook: "thesis-eval wrapper"
  },
  "signed-off": {
    stage: "signed-off",
    stageLabel: STAGE_LABELS["signed-off"],
    mission: "Protect the final argument and summarize what future work must preserve.",
    requiredStages: ["draft", "eval", "signed-off"],
    promptFocus: ["Record what has landed", "Name remaining caveats", "Protect the final voice"],
    wrapperHook: "Topos sign-off helper"
  }
};

const INPUT_REASONS: Record<StageKey, string> = {
  capture: "Raw source material for the argument.",
  premise: "The premise paragraph and thesis line Cicero must preserve.",
  spine: "The argument spine that later stages should not drift from.",
  proof: "The proof plan and evidence Cicero can cite without inventing support.",
  beats: "The beat sequence that later stages should not drift from.",
  research: "The sourced research and red-team material that pressure-tests the beats.",
  draft: "The prose under active revision or evaluation.",
  eval: "The rubric result and repair list.",
  "signed-off": "The final signed-off artifact."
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
  // A file that exists but holds no authored prose (empty scaffold, heading-only
  // stub) must not count as context, or Cicero counsels against a phantom input.
  const present = Boolean(artifact?.exists) && (artifact?.content === undefined || hasAuthoredContent(artifact.content));
  return {
    stage,
    label: STAGE_LABELS[stage],
    required: flags.required,
    active: flags.active,
    present,
    reason: INPUT_REASONS[stage],
    relativePath: artifact?.relativePath,
    title: artifact?.title,
    excerpt: present && artifact?.content ? compactExcerpt(artifact.content) : undefined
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
      return ["Distill the premise into one paragraph and one thesis line."];
    case "spine":
      return ["Pressure-test the thesis line and tighten the because chain."];
    case "proof":
      return ["Attach evidence needs to each spine point and write the external research prompt."];
    case "beats":
      return ["Turn the spine into necessary beats and mark any weak transition."];
    case "research":
      return ["Red-team the beats and capture sourced additions or objections."];
    case "draft":
      return ["Draft the next passage from the spine, beats, proof, and research without changing the argument."];
    case "eval":
      return ["Run the rubric against the draft and return the highest-leverage repair list."];
    case "signed-off":
      return ["Record what has landed and what future edits must not disturb."];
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
