import { describe, expect, it } from "vitest";

import { buildBlockWorkspace } from "../src/domain/blocks";
import { buildCiceroStageContext, getCiceroStageDefinition } from "../src/domain/cicero";
import {
  CICERO_CLAUDE_CODE_DEFAULT_MODEL,
  CICERO_CLAUDE_CODE_PROVIDER,
  applyCiceroActionProposal,
  buildCiceroChatTurn,
  buildCiceroProviderPrompt,
  buildCiceroProviderState,
  buildStructuredActionProposals
} from "../src/domain/cicero-live";
import type { WorkspaceInventory } from "../src/domain/scan";
import { STAGES, parseWorkspaceInventory } from "../src/domain/topos";

const baseInventory = (files: WorkspaceInventory["files"]): WorkspaceInventory => ({
  workspacePath: "/tmp/topos",
  diagnostics: [],
  files,
  summary: {
    workspaceName: "Topos Test",
    workspacePath: "/tmp/topos",
    filesRead: files.length,
    skippedFiles: 0,
    totalBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
    scannedAt: "2026-06-17T12:00:00.000Z"
  }
});

describe("Cicero stage context", () => {
  it("defines a mission, prompt bullets, required inputs, and wrapper hook for every stage", () => {
    for (const stage of STAGES) {
      const definition = getCiceroStageDefinition(stage);

      expect(definition.mission.length).toBeGreaterThan(20);
      expect(definition.requiredStages.length).toBeGreaterThan(0);
      expect(definition.promptFocus.length).toBeGreaterThan(0);
      expect(definition.wrapperHook.length).toBeGreaterThan(0);
    }
  });

  it("loads draft context from the upstream premise, spine, proof, beats, research, and active draft artifacts", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
        file("operator/proof-dossier.md", "# Proof\n\n## Evidence\n\nThe receipts are here."),
        file("operator/beats.md", "# Beats\n\n- First beat\n- Second beat"),
        file("operator/research.md", "# Research\n\n## Red Team\n\nThe receipts need stronger sourcing."),
        file("operator/draft.md", "# Draft\n\nThe paper starts from operating cadence.")
      ])
    ).theses[0];

    const context = buildCiceroStageContext(thesis, "draft");

    expect(context.stageLabel).toBe("Draft");
    expect(context.contextInputs.map((input) => input.stage)).toEqual(["premise", "spine", "proof", "beats", "research", "draft"]);
    expect(context.missingInputs).toEqual([]);
    expect(context.contextInputs.find((input) => input.stage === "proof")?.excerpt).toContain("receipts");
  });

  it("marks missing required upstream artifacts and changes next moves", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
        file("operator/draft.md", "# Draft\n\nThe paper starts from operating cadence.")
      ])
    ).theses[0];

    const context = buildCiceroStageContext(thesis, "draft");

    expect(context.missingInputs.map((input) => input.stage)).toEqual(["proof", "beats", "research"]);
    expect(context.nextMoves[0]).toContain("Proof");
    expect(context.nextMoves[0]).toContain("Beats");
    expect(context.nextMoves[0]).toContain("Research");
  });

  it("treats heading-only stub files as missing inputs, not present context", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\n<!-- fill this in later -->")
      ])
    ).theses[0];

    const context = buildCiceroStageContext(thesis, "spine");

    const spineInput = context.contextInputs.find((input) => input.stage === "spine");
    expect(spineInput?.present).toBe(false);
    expect(spineInput?.excerpt).toBeUndefined();
    expect(context.missingInputs.map((input) => input.stage)).toContain("spine");
  });

  it("includes recent per-stage conversation history in the provider prompt", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment.")])
    ).theses[0];
    const workspace = buildBlockWorkspace(thesis);

    const prompt = buildCiceroProviderPrompt({
      thesis,
      workspace,
      context: buildCiceroStageContext(thesis, "premise"),
      history: [
        { role: "user", text: "Pressure-test my thesis line." },
        { role: "cicero", text: "The because chain hedges on mechanism." }
      ],
      message: "Okay — what if I narrow it to operators in AI-native firms?"
    });

    expect(prompt).toContain("Conversation so far (this stage):");
    expect(prompt).toContain("You: Pressure-test my thesis line.");
    expect(prompt).toContain("Cicero: The because chain hedges on mechanism.");
    const promptWithoutHistory = buildCiceroProviderPrompt({
      thesis,
      workspace,
      context: buildCiceroStageContext(thesis, "premise"),
      message: "First question."
    });
    expect(promptWithoutHistory).toContain("- No prior turns.");
  });

  it("keeps excerpts compact instead of dumping full markdown files", () => {
    const longContent = `# Draft\n\n${"A long sentence about operating cadence. ".repeat(80)}Tail marker.`;
    const thesis = parseWorkspaceInventory(baseInventory([file("operator/draft.md", longContent)])).theses[0];

    const context = buildCiceroStageContext(thesis, "draft");
    const excerpt = context.contextInputs.find((input) => input.stage === "draft")?.excerpt ?? "";

    expect(excerpt.length).toBeLessThanOrEqual(280);
    expect(excerpt).not.toContain("Tail marker");
  });

  it("produces stage-specific help for beats, draft, and eval", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
        file("operator/proof-dossier.md", "# Proof\n\n## Evidence\n\nThe receipts are here."),
        file("operator/beats.md", "# Beats\n\n- First beat\n- Second beat"),
        file("operator/research.md", "# Research\n\n## Red Team\n\nThe receipts need stronger sourcing."),
        file("operator/draft.md", "# Draft\n\nThe paper starts from operating cadence."),
        file("operator/eval.md", "# Eval\n\n## Rubric\n\nPasses with caveats.")
      ])
    ).theses[0];

    const beats = buildCiceroStageContext(thesis, "beats");
    const draft = buildCiceroStageContext(thesis, "draft");
    const evalStage = buildCiceroStageContext(thesis, "eval");

    expect(beats.nextMoves).not.toEqual(draft.nextMoves);
    expect(draft.nextMoves).not.toEqual(evalStage.nextMoves);
    expect(evalStage.wrapperHook).toContain("thesis-eval");
  });

  it("blocks live Cicero until a local provider and key are configured", () => {
    expect(buildCiceroProviderState({}).status).toBe("blocked");
    expect(
      buildCiceroProviderState({
        ciceroProvider: "openai",
        ciceroApiKey: "sk-local-test",
        ciceroModel: "gpt-4.1-mini"
      })
    ).toEqual({
      status: "configured",
      provider: "openai",
      model: "gpt-4.1-mini",
      message: "Openai ready for local Cicero."
    });
    expect(buildCiceroProviderState({ ciceroProvider: CICERO_CLAUDE_CODE_PROVIDER })).toEqual({
      status: "configured",
      provider: CICERO_CLAUDE_CODE_PROVIDER,
      model: CICERO_CLAUDE_CODE_DEFAULT_MODEL,
      message: "Claude Code ready for local Cicero. Uses your logged-in Claude Code plan, not a stored API key."
    });
  });

  it("builds structured proposals and only mutates blocks after approval", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/capture.md", "# Capture\n\nA loose thought about operating cadence."),
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
        file("operator/beats.md", "# Beats\n\n- First beat")
      ])
    ).theses[0];
    const workspace = buildBlockWorkspace(thesis);
    const context = buildCiceroStageContext(thesis, "capture");
    const [sourceBlock] = workspace.blocks;
    const proposals = buildStructuredActionProposals({
      thesis,
      workspace,
      context,
      selectedBlockId: sourceBlock.id,
      message: "Promote this into proof and spine work."
    });

    expect(proposals.map((proposal) => proposal.kind)).toEqual(["set-role", "move-stage", "link-spine"]);
    expect(proposals.every((proposal) => proposal.reviewRequired)).toBe(true);

    const rejected = workspace.blocks;
    expect(rejected.find((block) => block.id === sourceBlock.id)?.stage).toBe("capture");

    const accepted = applyCiceroActionProposal(workspace.blocks, proposals[1]);
    expect(accepted.find((block) => block.id === sourceBlock.id)).toEqual(
      expect.objectContaining({
        stage: "proof",
        argumentRole: "evidence",
        status: "working"
      })
    );
  });

  it("builds a stage-context chat turn that references roles and missing spine slots", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
        file("operator/beats.md", "# Beats\n\n- First beat")
      ])
    ).theses[0];
    const workspace = buildBlockWorkspace(thesis);
    const context = buildCiceroStageContext(thesis, "beats");
    const turn = buildCiceroChatTurn({
      thesis,
      workspace,
      context,
      selectedBlockId: workspace.blocks[0]?.id,
      message: "What should I fix next?"
    });

    expect(turn.text).toContain("Beats");
    expect(turn.text).toContain("roles");
    expect(turn.text).toContain("Next missing spine slot");
    expect(turn.proposals.length).toBeGreaterThanOrEqual(3);
  });

  it("includes corpus few-shot examples in stage-context chat turns", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because they compound judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment.")
      ])
    ).theses[0];
    const workspace = buildBlockWorkspace(thesis);
    const context = buildCiceroStageContext(thesis, "spine");
    const turn = buildCiceroChatTurn({
      thesis,
      workspace,
      context,
      corpusFewShots: {
        available: true,
        examples: [],
        promptBullets: ['Few-shot accepted edit (operator/DECISIONS.md): replace "really very important" with "important".']
      },
      message: "Use the corpus."
    });

    expect(turn.text).toContain("Few-shot corpus");
    expect(turn.text).toContain("replace \"really very important\" with \"important\"");
  });

  it("builds a Claude Code prompt from local Cicero context", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because cadence compounds judgment."),
        file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment.")
      ])
    ).theses[0];
    const workspace = buildBlockWorkspace(thesis);
    const prompt = buildCiceroProviderPrompt({
      thesis,
      workspace,
      context: buildCiceroStageContext(thesis, "spine"),
      message: "Pressure-test this."
    });

    expect(prompt).toContain("You are Cicero inside Topos");
    expect(prompt).toContain("Active stage: Spine");
    expect(prompt).toContain("Pressure-test this.");
    expect(prompt).toContain("Operators win because cadence compounds judgment");
  });
});

function file(relativePath: string, content: string): WorkspaceInventory["files"][number] {
  const parts = relativePath.split("/");
  const name = parts.at(-1) ?? relativePath;
  return {
    id: relativePath,
    relativePath,
    name,
    directory: parts.slice(0, -1).join("/"),
    sizeBytes: content.length,
    content
  };
}
