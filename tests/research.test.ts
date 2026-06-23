import { describe, expect, it } from "vitest";

import { buildResearchAutomation } from "../src/domain/research";
import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

describe("research automation", () => {
  it("builds a local research brief from thesis context", () => {
    const workspace = parseWorkspaceInventory(
      inventory([
        file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win when AI compresses handoff latency."),
        file("operator/spine.md", "# Spine\n\n- AI compresses handoff latency\n- Faster handoffs improve acquisition judgment"),
        file("operator/beats.md", "# Beats\n\n- AI compresses handoff latency\n- Acquisition judgment improves when handoffs tighten"),
        file(
          "operator/proof-dossier.md",
          "# Proof\n\n## Evidence\n\nSource: https://example.com/handoffs\n\nEvidence shows repeated handoffs improve decision quality."
        ),
        file("operator/research.md", "# Research\n\nPrior note about operator workflows.", 42)
      ])
    );
    const thesis = workspace.theses[0];

    const automation = buildResearchAutomation(thesis);

    expect(automation.available).toBe(true);
    expect(automation.targetRelativePath).toBe("operator/research.md");
    expect(automation.expectedModifiedAt).toBe(42);
    expect(automation.tasks.map((task) => task.kind)).toEqual(
      expect.arrayContaining(["support", "counterargument", "verification", "source-intake"])
    );
    expect(automation.sourceCandidates[0]).toEqual(
      expect.objectContaining({
        url: "https://example.com/handoffs",
        needsVerification: true
      })
    );
    expect(automation.briefMarkdown).toContain("## Research for");
    expect(automation.briefMarkdown).toContain("## Research against");
    expect(automation.briefMarkdown).toContain("## Verification queue");
    expect(automation.briefMarkdown).toContain("Prior note about operator workflows.");
  });

  it("stays quiet when there is not enough argument context", () => {
    const workspace = parseWorkspaceInventory(inventory([file("operator/capture.md", "# Capture\n\nRaw note.")]));
    const thesis = workspace.theses[0];

    const automation = buildResearchAutomation(thesis);

    expect(automation.available).toBe(false);
    expect(automation.tasks).toEqual([]);
    expect(automation.missingInputs).toEqual(expect.arrayContaining(["Premise", "Spine or beats", "Proof"]));
  });
});

function inventory(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Research Test",
      workspacePath: "/tmp/topos",
      filesRead: files.length,
      skippedFiles: 0,
      totalBytes: files.reduce((sum, candidate) => sum + candidate.sizeBytes, 0),
      scannedAt: "2026-06-23T10:00:00.000Z"
    }
  };
}

function file(relativePath: string, content: string, modifiedAt?: number): WorkspaceInventory["files"][number] {
  const parts = relativePath.split("/");
  return {
    id: relativePath,
    relativePath,
    name: parts.at(-1) ?? relativePath,
    directory: parts.slice(0, -1).join("/"),
    sizeBytes: content.length,
    modifiedAt,
    content
  };
}
