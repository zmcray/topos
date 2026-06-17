import { describe, expect, it } from "vitest";

import { buildCiceroStageContext, getCiceroStageDefinition } from "../src/domain/cicero";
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

  it("loads draft context from the upstream premise, beats, proof, and active draft artifacts", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because they compound judgment."),
        file("operator/beats.md", "# Beats\n\n- First beat\n- Second beat"),
        file("operator/proof-dossier.md", "# Proof\n\n## Evidence\n\nThe receipts are here."),
        file("operator/draft.md", "# Draft\n\nThe paper starts from operating cadence.")
      ])
    ).theses[0];

    const context = buildCiceroStageContext(thesis, "draft");

    expect(context.stageLabel).toBe("Draft");
    expect(context.contextInputs.map((input) => input.stage)).toEqual(["premise", "beats", "proof", "draft"]);
    expect(context.missingInputs).toEqual([]);
    expect(context.contextInputs.find((input) => input.stage === "proof")?.excerpt).toContain("receipts");
  });

  it("marks missing required upstream artifacts and changes next moves", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because they compound judgment."),
        file("operator/draft.md", "# Draft\n\nThe paper starts from operating cadence.")
      ])
    ).theses[0];

    const context = buildCiceroStageContext(thesis, "draft");

    expect(context.missingInputs.map((input) => input.stage)).toEqual(["beats", "proof"]);
    expect(context.nextMoves[0]).toContain("Beats");
    expect(context.nextMoves[0]).toContain("Proof");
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
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because they compound judgment."),
        file("operator/beats.md", "# Beats\n\n- First beat\n- Second beat"),
        file("operator/proof-dossier.md", "# Proof\n\n## Evidence\n\nThe receipts are here."),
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
