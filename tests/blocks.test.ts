import { describe, expect, it } from "vitest";

import {
  ARGUMENT_ROLES,
  SPINE_SLOT_KEYS,
  buildCanonicalStageWrites,
  buildBlockWorkspace,
  createStageBlock,
  updateStageBlockAssignment,
  type ArgumentRole
} from "../src/domain/blocks";
import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

describe("block workspace", () => {
  it("derives stage-native blocks with every supported argument role", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file("operator/capture.md", "# Capture\n\n## Context\n\nThe market is mispricing operator cadence."),
        file(
          "operator/spine.md",
          [
            "# Operator",
            "",
            "## Live Question",
            "",
            "Why do operators win now?",
            "",
            "## Stakes",
            "",
            "Capital allocation gets worse without a better operating cadence.",
            "",
            "## Thesis Sentence",
            "",
            "Operators win because cadence compounds judgment.",
            "",
            "## Warrant",
            "",
            "Repeated decision quality turns speed into a durable edge.",
            "",
            "## Boundaries",
            "",
            "This is not a claim about generic software multiples.",
            "",
            "## So What",
            "",
            "The buyer should underwrite execution cadence, not tool novelty."
          ].join("\n")
        ),
        file("operator/beats.md", "# Beats\n\n- Acquisition discipline compounds judgment\n- AI-speed execution changes leverage"),
        file(
          "operator/proof-dossier.md",
          "# Proof\n\n## Evidence\n\nRepeated handoffs improve decision quality.\n\n## Counterargument\n\nSoftware tourists can copy the tools.\n\n## Rebuttal\n\nThey cannot copy the operating cadence."
        ),
        file("operator/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.")
      ])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);
    const roles = new Set(workspace.blocks.map((block) => block.argumentRole));

    for (const role of ARGUMENT_ROLES) {
      expect(roles.has(role)).toBe(true);
    }
    expect(workspace.blocks.every((block) => block.stage && block.argumentRole)).toBe(true);
    expect(workspace.blocks.find((block) => block.argumentRole === "thesis")?.spineSlot).toBe("thesis");
    expect(workspace.blocks.find((block) => block.argumentRole === "reason")?.beatId).toBe("beat-1");
    expect(workspace.spine.slots.find((slot) => slot.key === "so-what")?.status).toBe("filled");
  });

  it("reports spine completeness across filled, missing, and weak slots", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file("operator/capture.md", "# Capture\n\nA loose imported fragment with no role heading."),
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment."),
        file("operator/beats.md", "# Beats\n\n- Acquisition discipline compounds judgment"),
        file("operator/proof-dossier.md", "# Proof\n\n## Evidence\n\nRepeated handoffs improve decision quality.")
      ])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);

    expect(workspace.spine.slots.map((slot) => slot.key)).toEqual([...SPINE_SLOT_KEYS]);
    expect(workspace.spine.completeness.filled).toBeGreaterThan(0);
    expect(workspace.spine.completeness.missing).toBeGreaterThan(0);
    expect(workspace.spine.completeness.weak).toBeGreaterThan(0);
    expect(
      workspace.spine.completeness.filled + workspace.spine.completeness.missing + workspace.spine.completeness.weak
    ).toBe(workspace.spine.completeness.total);
    expect(workspace.spine.completeness.nextMissingSlot).toBe("live-question");
  });

  it("keeps ambiguous and empty material explicit through diagnostics", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file("operator/capture.md", "# Capture\n\nA loose imported fragment with no role heading."),
        file("operator/proof-dossier.md", "# Proof\n\n")
      ])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);

    expect(workspace.blocks).toEqual([
      expect.objectContaining({
        stage: "capture",
        argumentRole: "context" satisfies ArgumentRole,
        confidence: "low"
      })
    ]);
    expect(workspace.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ severity: "warning", sourcePath: "operator/capture.md" }),
        expect.objectContaining({ severity: "info", sourcePath: "operator/proof-dossier.md" })
      ])
    );
  });

  it("keeps block IDs stable across repeated runs", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment."),
        file("operator/beats.md", "# Beats\n\n- Acquisition discipline compounds judgment")
      ])
    ).theses[0];

    expect(buildBlockWorkspace(thesis).blocks.map((block) => block.id)).toEqual(
      buildBlockWorkspace(thesis).blocks.map((block) => block.id)
    );
  });

  it("marks blocks from stale downstream artifacts as needs-review", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 50),
        file("operator/beats.md", "# Beats\n\n- Acquisition discipline compounds judgment", 40)
      ])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);

    expect(workspace.blocks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stage: "beats",
          status: "needs-review"
        })
      ])
    );
    expect(workspace.blocks.find((block) => block.stage === "spine")?.status).toBe("locked");
  });

  it("marks only impacted downstream blocks as needs-review when semantic impacts are available", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file(
          "operator/spine.md",
          "# Operator\n\n## Thesis Sentence\n\nOperators win because acquisition discipline compounds judgment.",
          60
        ),
        file(
          "operator/beats.md",
          "# Beats\n\n- Acquisition discipline compounds judgment\n- Brand awareness changes top-of-funnel recall",
          40
        )
      ])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);
    const acquisitionBeat = workspace.blocks.find((block) => block.beatId === "beat-1");
    const brandBeat = workspace.blocks.find((block) => block.beatId === "beat-2");

    expect(acquisitionBeat?.status).toBe("needs-review");
    expect(brandBeat?.status).toBe("locked");
  });

  it("lets stale artifact review state override canonical locked block metadata", () => {
    const thesis = parseWorkspaceInventory(
      inventory([
        file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 50),
        file(
          "operator/beats.md",
          [
            "# Beats",
            "",
            "## Necessary beats",
            '<!-- topos:block id="beat-lock" role="reason" stage="beats" status="locked" confidence="high" spine-slot="necessary-beats" -->',
            "",
            "Acquisition discipline compounds judgment."
          ].join("\n"),
          40
        )
      ])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);

    expect(workspace.blocks.find((block) => block.id === "beat-lock")?.status).toBe("needs-review");
  });

  it("creates, reassigns, and round-trips canonical stage blocks through readable markdown", () => {
    const thesis = parseWorkspaceInventory(
      inventory([file("operator/spine.md", "# Operator\n\n## Thesis Sentence\n\nOperators win by compounding judgment.")])
    ).theses[0];

    const created = createStageBlock(thesis, {
      stage: "beats",
      argumentRole: "reason",
      content: "AI-speed execution changes the operating leverage.",
      now: "2026-06-19T12:00:00.000Z"
    });
    const moved = updateStageBlockAssignment(created, {
      stage: "proof",
      argumentRole: "evidence",
      spineSlot: "proof-burden"
    });
    const [write] = buildCanonicalStageWrites(thesis, [moved]);

    expect(moved.stage).toBe("proof");
    expect(moved.source.kind).toBe("manual");
    expect(write.relativePath).toBe("operator/proof.md");
    expect(write.content).toContain("<!-- topos:block");
    expect(write.content).toContain('role="evidence"');
    expect(write.content).toContain('spine-slot="proof-burden"');

    const roundTrippedThesis = parseWorkspaceInventory(inventory([file(write.relativePath, write.content)])).theses[0];
    const workspace = buildBlockWorkspace(roundTrippedThesis);

    expect(workspace.blocks).toEqual([
      expect.objectContaining({
        id: moved.id,
        stage: "proof",
        argumentRole: "evidence",
        spineSlot: "proof-burden",
        content: "AI-speed execution changes the operating leverage."
      })
    ]);
  });

  it("imports unmatched markdown as low-confidence capture intake with provenance", () => {
    const thesis = parseWorkspaceInventory(
      inventory([file("operator/source-note.md", "# Raw memo\n\nA fragment with no obvious stage or role.")])
    ).theses[0];

    const workspace = buildBlockWorkspace(thesis);

    expect(thesis.intakeArtifacts).toHaveLength(1);
    expect(workspace.blocks).toEqual([
      expect.objectContaining({
        stage: "capture",
        argumentRole: "context",
        confidence: "low",
        source: expect.objectContaining({
          relativePath: "operator/source-note.md",
          headingPath: ["Raw memo"],
          line: 1
        })
      })
    ]);
    expect(workspace.diagnostics[0]).toEqual(
      expect.objectContaining({
        severity: "warning",
        sourcePath: "operator/source-note.md"
      })
    );
  });
});

function inventory(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Blocks Test",
      workspacePath: "/tmp/topos",
      filesRead: files.length,
      skippedFiles: 0,
      totalBytes: files.reduce((sum, candidate) => sum + candidate.sizeBytes, 0),
      scannedAt: "2026-06-19T12:00:00.000Z"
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
