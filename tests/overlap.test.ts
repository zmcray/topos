import { describe, expect, it } from "vitest";

import { buildThesisOverlaps } from "../src/domain/overlap";
import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

describe("thesis overlap detection", () => {
  it("detects shared concepts across related theses", () => {
    const workspace = parseWorkspaceInventory(
      inventory([
        file("operator/spine.md", "# Operator\n\nAI-speed execution compounds acquisition judgment."),
        file("operator/beats.md", "# Beats\n\n- Acquisition discipline improves repeated decisions"),
        file("engine/spine.md", "# Engine\n\nThe thesis engine improves repeated acquisition decisions."),
        file("engine/proof.md", "# Proof\n\nRepeated decision cadence compounds judgment.")
      ])
    );

    const overlaps = buildThesisOverlaps(workspace.theses);
    const operator = overlaps.byThesisId.get("operator")?.[0];

    expect(operator).toEqual(
      expect.objectContaining({
        thesisId: "operator",
        otherThesisId: "engine",
        otherTitle: "Engine"
      })
    );
    expect(operator?.sharedConcepts).toEqual(expect.arrayContaining(["acquisition", "decisions", "judgment"]));
    expect(operator?.score).toBeGreaterThan(0);
  });

  it("stays quiet for sparse or unrelated thesis portfolios", () => {
    const workspace = parseWorkspaceInventory(
      inventory([
        file("alpha/draft.md", "# Alpha\n\nPricing memo."),
        file("beta/draft.md", "# Beta\n\nHiring plan.")
      ])
    );

    const overlaps = buildThesisOverlaps(workspace.theses);

    expect(overlaps.pairs).toEqual([]);
    expect(overlaps.byThesisId.get("alpha")).toBeUndefined();
  });
});

function inventory(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Overlap Test",
      workspacePath: "/tmp/topos",
      filesRead: files.length,
      skippedFiles: 0,
      totalBytes: files.reduce((sum, candidate) => sum + candidate.sizeBytes, 0),
      scannedAt: "2026-06-23T10:00:00.000Z"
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
