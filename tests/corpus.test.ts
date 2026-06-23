import { describe, expect, it } from "vitest";

import { buildCorpusFewShotContext } from "../src/domain/corpus";
import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

describe("corpus few-shot context", () => {
  it("extracts accepted draft edits and signed-off examples from other theses", () => {
    const inventory = workspaceInventory([
      file("operator/premise.md", "# Operator\n\n## Thesis Sentence\n\nOperators win with tighter handoffs."),
      file(
        "operator/DECISIONS.md",
        "# Decisions\n\n## 2026-06-23T10:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Original: This is really very important for operators.\n- Replacement: This is important for operators.\n"
      ),
      file("finished/signed-off.md", "# Finished\n\nOperators compound trust when the memo names the mechanism plainly."),
      file("active/premise.md", "# Active\n\nCurrent thesis.")
    ]);
    const active = parseWorkspaceInventory(inventory).theses.find((thesis) => thesis.id === "active");

    const context = buildCorpusFewShotContext(inventory, active);

    expect(context.available).toBe(true);
    expect(context.examples).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "accepted-edit",
          before: "This is really very important for operators.",
          after: "This is important for operators.",
          sourcePath: "operator/DECISIONS.md"
        }),
        expect.objectContaining({
          kind: "signed-off",
          after: expect.stringContaining("compound trust"),
          sourcePath: "finished/signed-off.md"
        })
      ])
    );
    expect(context.promptBullets.join("\n")).toContain("Few-shot accepted edit");
  });

  it("stays quiet when no corpus signal exists", () => {
    const inventory = workspaceInventory([file("active/premise.md", "# Active\n\nCurrent thesis.")]);
    const active = parseWorkspaceInventory(inventory).theses[0];

    const context = buildCorpusFewShotContext(inventory, active);

    expect(context.available).toBe(false);
    expect(context.examples).toEqual([]);
    expect(context.emptyReason).toBe("No accepted edits or signed-off examples found.");
  });
});

function workspaceInventory(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Corpus Test",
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
