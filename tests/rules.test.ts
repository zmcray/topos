import { describe, expect, it } from "vitest";

import type { WorkspaceInventory } from "../src/domain/scan";
import { buildVoiceRulesHarness } from "../src/domain/rules";

describe("voice rules harness", () => {
  it("loads canonical and user-added rule files from scanned markdown", () => {
    const harness = buildVoiceRulesHarness(
      inventory([
        file("00_Context/ai-tells.md", "# AI tells\n\n- Avoid \"unlock value\" unless evidence names it."),
        file("00_Context/voice-and-style.md", "# Voice\n\n- Never use `as an AI`."),
        file("operator/voice-rules.md", "# Operator rules\n\n1. Watch for \"operator-native\"."),
        file("operator/draft.md", "# Draft\n\nNo violation here.")
      ]),
      "This draft says we can unlock value with an operator-native wedge, as an AI would."
    );

    expect(harness.sources.map((source) => source.relativePath)).toEqual([
      "00_Context/ai-tells.md",
      "00_Context/voice-and-style.md",
      "operator/voice-rules.md"
    ]);
    expect(harness.rules.map((rule) => rule.pattern)).toEqual(["unlock value", "as an AI", "operator-native"]);
    expect(harness.summary).toMatchObject({
      sourceCount: 3,
      ruleCount: 3,
      violationCount: 3,
      status: "violations"
    });
  });

  it("reports source, line, excerpt, and matched text for violations", () => {
    const harness = buildVoiceRulesHarness(
      inventory([file("00_Context/ai-tells.md", "# AI tells\n\n- Avoid \"seamless\".")]),
      "# Draft\n\nThis claims a seamless workflow without proof.\n\nA clean line."
    );

    expect(harness.violations).toEqual([
      expect.objectContaining({
        sourcePath: "00_Context/ai-tells.md",
        line: 3,
        match: "seamless",
        excerpt: "This claims a seamless workflow without proof."
      })
    ]);
  });

  it("stays non-blocking when no rule sources are present", () => {
    const harness = buildVoiceRulesHarness(inventory([file("operator/draft.md", "# Draft")]), "Anything goes.");

    expect(harness.sources).toEqual([]);
    expect(harness.rules).toEqual([]);
    expect(harness.violations).toEqual([]);
    expect(harness.summary.status).toBe("no-rules");
  });
});

function inventory(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Rules Test",
      workspacePath: "/tmp/topos",
      filesRead: files.length,
      skippedFiles: 0,
      totalBytes: files.reduce((sum, candidate) => sum + candidate.sizeBytes, 0),
      scannedAt: "2026-06-17T12:00:00.000Z"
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
