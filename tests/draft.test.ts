import { describe, expect, it } from "vitest";

import {
  applyDraftProposal,
  buildDraftCanvasState,
  createTighteningProposal,
  insertDraftNote
} from "../src/domain/draft";
import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

const baseInventory = (files: WorkspaceInventory["files"], workspacePath = "/tmp/topos"): WorkspaceInventory => ({
  workspacePath,
  diagnostics: [],
  files,
  summary: {
    workspaceName: "Topos Test",
    workspacePath,
    filesRead: files.length,
    skippedFiles: 0,
    totalBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
    scannedAt: "2026-06-17T12:00:00.000Z"
  }
});

describe("draft canvas domain", () => {
  it("derives editable state from an existing draft artifact", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([file("operator/draft.md", "# Draft\n\nThe current draft.", 42)])
    ).theses[0];

    const state = buildDraftCanvasState(thesis, "/tmp/topos");

    expect(state).toMatchObject({
      artifactId: "operator/draft.md",
      relativePath: "operator/draft.md",
      modifiedAt: 42,
      persisted: true,
      writable: true
    });
    expect(state.content).toContain("current draft");
  });

  it("derives a starter draft for a missing draft artifact", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win.")])
    ).theses[0];

    const state = buildDraftCanvasState(thesis, "/tmp/topos");

    expect(state.persisted).toBe(false);
    expect(state.relativePath).toBeUndefined();
    expect(state.content).toContain("# Operator");
    expect(state.writable).toBe(true);
  });

  it("disables persistence for sample workspaces", () => {
    const thesis = parseWorkspaceInventory(
      baseInventory([file("operator/draft.md", "# Draft\n\nSample only.")], "sample://topos")
    ).theses[0];

    expect(buildDraftCanvasState(thesis, "sample://topos").writable).toBe(false);
  });

  it("inserts markdown notes at a cursor or after selected text", () => {
    expect(insertDraftNote("Alpha beta.", { from: 5, to: 5, text: "" }, "check cadence")).toBe(
      "Alpha\n<!-- note: check cadence -->\n beta."
    );

    expect(insertDraftNote("Alpha beta.", { from: 0, to: 5, text: "Alpha" }, "lead")).toBe(
      "Alpha\n<!-- note: lead -->\n beta."
    );
  });

  it("creates, accepts, and rejects deterministic tightening proposals", () => {
    const content = "This is really very important for operators.";
    const proposal = createTighteningProposal(content, {
      from: 0,
      to: content.length,
      text: content
    });

    expect(proposal.replacement).toBe("This is important for operators.");
    expect(applyDraftProposal(content, proposal, "reject")).toBe(content);
    expect(applyDraftProposal(content, proposal, "accept")).toBe("This is important for operators.");
  });

  it("refuses invalid proposal ranges", () => {
    const proposal = {
      id: "bad",
      label: "Bad proposal",
      from: 4,
      to: 50,
      original: "missing",
      replacement: "replacement"
    };

    expect(() => applyDraftProposal("tiny", proposal, "accept")).toThrow(/invalid/i);
  });
});

function file(relativePath: string, content: string, modifiedAt?: number): WorkspaceInventory["files"][number] {
  const parts = relativePath.split("/");
  const name = parts.at(-1) ?? relativePath;
  return {
    id: relativePath,
    relativePath,
    name,
    directory: parts.slice(0, -1).join("/"),
    sizeBytes: content.length,
    modifiedAt,
    content
  };
}
