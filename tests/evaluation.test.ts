import { describe, expect, it } from "vitest";

import { buildEvalRun } from "../src/domain/evaluation";
import { buildVoiceRulesHarness } from "../src/domain/rules";
import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

describe("eval runner", () => {
  it("runs a deterministic ship gate with rubric sources, depth score, and repairs", () => {
    const workspace = inventory([
      file("RUBRIC.md", "# Binary Rubric\n\n- Preserve the thesis."),
      file("_Factory/RUBRIC-ARGUMENT.md", "# Argument Rubric\n\n- Mechanism and necessity."),
      file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because cadence compounds judgment."),
      file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
      file("operator/proof-dossier.md", "# Proof\n\nEvidence shows operators improve handoffs with repeated decision cadence."),
      file("operator/beats.md", "# Beats\n\n- Cadence compounds judgment\n- AI changes operating leverage"),
      file("operator/research.md", "# Research\n\nRepeated decision cadence improves handoffs."),
      file(
        "operator/draft.md",
        "# Draft\n\nOperators win because cadence compounds judgment. AI changes operating leverage when repeated decisions improve handoffs."
      )
    ]);
    const thesis = parseWorkspaceInventory(workspace).theses[0];
    const harness = buildVoiceRulesHarness(workspace, draftText(thesis));

    const run = buildEvalRun({ thesis, voiceRulesHarness: harness, workspaceFiles: workspace.files });

    expect(run.status).toBe("ready");
    expect(run.totalScore).toBeGreaterThanOrEqual(85);
    expect(run.rubricSources.map((source) => source.relativePath)).toEqual(["RUBRIC.md", "_Factory/RUBRIC-ARGUMENT.md"]);
    expect(run.assertions.every((assertion) => assertion.status === "pass")).toBe(true);
    expect(run.repairs).toEqual([]);
  });

  it("blocks sparse theses instead of throwing", () => {
    const workspace = inventory([file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.")]);
    const thesis = parseWorkspaceInventory(workspace).theses[0];
    const harness = buildVoiceRulesHarness(workspace, "");

    const run = buildEvalRun({ thesis, voiceRulesHarness: harness, workspaceFiles: workspace.files });

    expect(run.status).toBe("blocked");
    expect(run.blockers).toContain("Draft is missing.");
    expect(run.assertions.find((assertion) => assertion.id === "required-inputs")?.status).toBe("fail");
    expect(run.rubricSources).toEqual([
      expect.objectContaining({
        kind: "built-in",
        label: "Built-in MVP rubric"
      })
    ]);
  });

  it("names missing locked beats as repair work", () => {
    const workspace = inventory([
      file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because cadence compounds judgment."),
      file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
      file("operator/beats.md", "# Beats\n\n- Cadence compounds judgment\n- AI changes operating leverage"),
      file("operator/proof-dossier.md", "# Proof\n\nEvidence shows the receipts."),
      file("operator/research.md", "# Research\n\nThe missing beat still needs a draft connection."),
      file("operator/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.")
    ]);
    const thesis = parseWorkspaceInventory(workspace).theses[0];
    const harness = buildVoiceRulesHarness(workspace, draftText(thesis));

    const run = buildEvalRun({ thesis, voiceRulesHarness: harness, workspaceFiles: workspace.files });

    expect(run.status).toBe("needs-repair");
    expect(run.assertions.find((assertion) => assertion.id === "locked-beats")?.status).toBe("fail");
    expect(run.repairs.join(" ")).toContain("AI changes operating leverage");
  });

  it("uses the existing voice harness as a scored eval signal", () => {
    const workspace = inventory([
      file("00_Context/ai-tells.md", "# AI tells\n\n- Avoid \"seamless\"."),
      file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because cadence compounds judgment."),
      file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
      file("operator/proof-dossier.md", "# Proof\n\nEvidence shows operators improve handoffs."),
      file("operator/beats.md", "# Beats\n\n- Cadence compounds judgment"),
      file("operator/research.md", "# Research\n\nRepeated handoffs are the source pattern."),
      file("operator/draft.md", "# Draft\n\nOperators win because cadence compounds judgment through a seamless workflow.")
    ]);
    const thesis = parseWorkspaceInventory(workspace).theses[0];
    const harness = buildVoiceRulesHarness(workspace, draftText(thesis));

    const run = buildEvalRun({ thesis, voiceRulesHarness: harness, workspaceFiles: workspace.files });

    expect(run.status).toBe("needs-repair");
    expect(run.assertions.find((assertion) => assertion.id === "voice-gate")?.status).toBe("fail");
    expect(run.categories.find((category) => category.id === "voice")?.score).toBeLessThan(15);
    expect(run.repairs.join(" ")).toContain("seamless");
  });

  it("treats missing voice rule files as neutral, not blocking", () => {
    const workspace = inventory([
      file("operator/premise.md", "# Operator\n\n## Thesis Line\n\nOperators win because cadence compounds judgment."),
      file("operator/spine.md", "# Spine\n\n## Argument Spine\n\nCadence compounds judgment."),
      file("operator/proof-dossier.md", "# Proof\n\nEvidence shows operators improve handoffs."),
      file("operator/beats.md", "# Beats\n\n- Cadence compounds judgment"),
      file("operator/research.md", "# Research\n\nRepeated handoffs are the source pattern."),
      file("operator/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.")
    ]);
    const thesis = parseWorkspaceInventory(workspace).theses[0];
    const harness = buildVoiceRulesHarness(workspace, draftText(thesis));

    const run = buildEvalRun({ thesis, voiceRulesHarness: harness, workspaceFiles: workspace.files });

    expect(run.assertions.find((assertion) => assertion.id === "voice-gate")?.status).toBe("pass");
    expect(run.categories.find((category) => category.id === "voice")?.summary).toContain("No voice rule files");
  });
});

function draftText(thesis: ReturnType<typeof parseWorkspaceInventory>["theses"][number]): string {
  return thesis.stageArtifacts.find((artifact) => artifact.stage === "draft")?.content ?? "";
}

function inventory(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Eval Test",
      workspacePath: "/tmp/topos",
      filesRead: files.length,
      skippedFiles: 0,
      totalBytes: files.reduce((sum, candidate) => sum + candidate.sizeBytes, 0),
      scannedAt: "2026-06-18T12:00:00.000Z"
    }
  };
}

function file(relativePath: string, content: string): WorkspaceInventory["files"][number] {
  const parts = relativePath.split("/");
  return {
    id: relativePath,
    relativePath,
    name: parts.at(-1) ?? relativePath,
    directory: parts.slice(0, -1).join("/"),
    sizeBytes: content.length,
    content
  };
}
