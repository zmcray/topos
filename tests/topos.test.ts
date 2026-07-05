import { describe, expect, it } from "vitest";

import type { WorkspaceInventory } from "../src/domain/scan";
import { parseWorkspaceInventory } from "../src/domain/topos";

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

describe("parseWorkspaceInventory", () => {
  it("groups markdown files into thesis records and matches canonical stages", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("alpha/capture.md", "# Alpha\n\nRaw notes."),
        file("alpha/premise.md", "# Alpha\n\n## Thesis Line\n\nAlpha wins because the operating system is better."),
        file("alpha/spine.md", "# Spine\n\n## Argument Spine\n\nAlpha wins because it sequences the argument."),
        file("alpha/beat-lock.md", "# Beats\n\n- First beat\n- Second beat"),
        file("beta/proof-dossier.md", "# Proof\n\n## Evidence\n\nBeta has receipts.")
      ])
    );

    expect(parsed.theses).toHaveLength(2);
    const alpha = parsed.theses.find((thesis) => thesis.id === "alpha");
    expect(alpha?.title).toBe("Alpha");
    expect(alpha?.completedStages).toEqual(["capture", "premise", "spine", "beats"]);
    expect(alpha?.currentStage).toBe("proof");
    expect(alpha?.resumeContext.thesisSentence).toContain("Alpha wins");
    expect(alpha?.resumeContext.lockedBeats).toEqual(["First beat", "Second beat"]);
  });

  it("groups nested workspace files by the actual thesis folder instead of the wrapper folder", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("Papers/Operator Moment/01_premise-map/draft.md", "# 01_premise-map\n\nDraft body."),
        file("Papers/Operator Moment/proof/evidence.md", "# Evidence\n\nReceipts."),
        file("Papers/Absorption Gap/draft.md", "# Absorption Gap\n\nDraft body."),
        file("Papers/Absorption Gap/spine/premise.md", "# Absorption Gap\n\n## Thesis Sentence\n\nAbsorption is the bottleneck.")
      ])
    );

    expect(parsed.theses.map((thesis) => thesis.title)).toEqual(["Absorption Gap", "Operator Moment"]);
    expect(parsed.theses.map((thesis) => thesis.folder)).toEqual(["Papers/Absorption Gap", "Papers/Operator Moment"]);
    expect(parsed.theses.find((thesis) => thesis.title === "Operator Moment")?.completedStages).toEqual(["proof", "draft"]);
    expect(parsed.theses.find((thesis) => thesis.title === "Absorption Gap")?.completedStages).toEqual(["premise", "draft"]);
  });

  it("uses direct child folders as theses when a papers folder is selected", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("_Factory/learnings.md", "# Factory Learnings\n\nInternal notes."),
        file("Buying Into Gap/01_premise-map/premise.md", "# 01_premise-map\n\n## Thesis Sentence\n\nBuying into the gap matters."),
        file("Buying Into Gap/02_beats/beats.md", "# Beats\n\n- One\n- Two"),
        file("Operator Moment/01_premise-map/premise.md", "# 01_premise-map\n\n## Thesis Sentence\n\nOperators need the moment."),
        file("Operator Moment/proof/receipts.md", "# Receipts\n\nProof material."),
        file("Vehicle Engine/draft.md", "# Draft\n\nVehicle draft."),
        file("HANDOFF migration tracker.md", "# HANDOFF\n\nLoose root file should not become a thesis row.")
      ])
    );

    expect(parsed.theses.map((thesis) => thesis.folder)).toEqual(["Buying Into Gap", "Operator Moment", "Vehicle Engine"]);
    expect(parsed.theses.map((thesis) => thesis.title)).toEqual(["Buying Into Gap", "Operator Moment", "Vehicle Engine"]);
    expect(parsed.theses.find((thesis) => thesis.folder === "Buying Into Gap")?.completedStages).toEqual(["premise", "beats"]);
    expect(parsed.theses.find((thesis) => thesis.folder === "Operator Moment")?.completedStages).toEqual(["premise", "proof"]);
  });

  it("derives signed-off when every stage has an artifact", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("done/capture.md", "# Done"),
        file("done/premise.md", "# Done"),
        file("done/spine.md", "# Done"),
        file("done/beats.md", "# Done"),
        file("done/proof.md", "# Done"),
        file("done/research.md", "# Done"),
        file("done/draft.md", "# Done"),
        file("done/eval.md", "# Done"),
        file("done/sign-off.md", "# Done")
      ])
    );

    expect(parsed.theses[0].currentStage).toBe("signed-off");
    expect(parsed.theses[0].completedStages).toHaveLength(9);
  });

  it("keeps scaffolded stage files open until user content is added", () => {
    const scaffold = [
      "# AI Optimist",
      "",
      "<!-- topos: scaffold -->",
      "<!-- topos: instructions:start -->",
      "## Capture Instructions",
      "",
      "Drop raw notes here.",
      "<!-- topos: instructions:end -->",
      "",
      "## Working Area",
      "",
      "<!-- Add raw notes here. -->"
    ].join("\n");
    const parsed = parseWorkspaceInventory(baseInventory([file("AI Optimist/capture.md", scaffold)]));

    const thesis = parsed.theses[0];
    const capture = thesis.stageArtifacts.find((artifact) => artifact.stage === "capture");
    expect(thesis.title).toBe("AI Optimist");
    expect(capture?.relativePath).toBe("AI Optimist/capture.md");
    expect(capture?.exists).toBe(false);
    expect(capture?.scaffold).toBe(true);
    expect(thesis.completedStages).toEqual([]);
    expect(thesis.currentStage).toBe("capture");
  });

  it("does not treat copied factory guide files as completed paper stages", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("AI Optimist/README.md", "# The Thesis Factory\n\nCopy PAPER_TEMPLATE/ to make a paper."),
        file("AI Optimist/FACTORY-LEARNINGS.md", "# Factory Learnings\n\nOld process notes.")
      ])
    );

    const thesis = parsed.theses[0];
    expect(thesis.title).toBe("AI Optimist");
    expect(thesis.completedStages).toEqual([]);
    expect(thesis.currentStage).toBe("capture");
    expect(thesis.intakeArtifacts).toHaveLength(2);
  });

  it("handles empty workspaces without crashing", () => {
    const parsed = parseWorkspaceInventory(baseInventory([]));

    expect(parsed.theses).toEqual([]);
    expect(parsed.workspaceName).toBe("Topos Test");
  });

  it("extracts recent decisions from decision sections and inline decision lines", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file(
          "choice/draft.md",
          "# Choice\n\n## Decisions\n\n- Chose the operator audience.\n- Locked the proof order.\n\nA later decision: cut the generic AI framing."
        )
      ])
    );

    expect(parsed.theses[0].resumeContext.recentDecisions).toEqual([
      "Chose the operator audience.",
      "Locked the proof order.",
      "A later decision: cut the generic AI framing."
    ]);
  });

  it("passes scan diagnostics through to the parsed workspace", () => {
    const inventory = baseInventory([]);
    inventory.diagnostics = [
      {
        code: "ScanBudgetExceeded",
        severity: "warning",
        message: "Stopped at scan budget.",
        path: "big-folder"
      }
    ];

    expect(parseWorkspaceInventory(inventory).diagnostics[0].code).toBe("ScanBudgetExceeded");
  });

  it("prefers the markdown filename over thesis folder keywords when matching stages", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([file("workspace-thesis/draft.md", "# Draft\n\nThe draft body.")])
    );

    const artifact = parsed.theses[0].stageArtifacts.find((candidate) => candidate.stage === "draft");
    expect(artifact?.exists).toBe(true);
    expect(artifact?.relativePath).toBe("workspace-thesis/draft.md");
  });

  it("honors an explicit stage frontmatter declaration over filename inference", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("operator/notes-on-structure.md", "---\nstage: spine\n---\n\n# Structure\n\nBecause chain lives here."),
        file("operator/spine.md", "---\nstage: draft\n---\n\n# Prose\n\nThis file is actually draft prose.")
      ])
    );

    const spine = parsed.theses[0].stageArtifacts.find((candidate) => candidate.stage === "spine");
    const draft = parsed.theses[0].stageArtifacts.find((candidate) => candidate.stage === "draft");
    expect(spine?.relativePath).toBe("operator/notes-on-structure.md");
    expect(draft?.relativePath).toBe("operator/spine.md");
  });

  it("ignores invalid stage frontmatter values", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([file("operator/draft.md", "---\nstage: not-a-stage\n---\n\n# Draft\n\nBody.")])
    );

    const draft = parsed.theses[0].stageArtifacts.find((candidate) => candidate.stage === "draft");
    expect(draft?.relativePath).toBe("operator/draft.md");
  });

  it("keeps workspace context rule files out of the thesis board", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("00_Context/ai-tells.md", "# AI tells\n\n- Avoid \"unlock value\"."),
        file("alpha/draft.md", "# Alpha\n\nDraft body.")
      ])
    );

    expect(parsed.theses.map((thesis) => thesis.folder)).toEqual(["alpha"]);
  });

  it("keeps factory rubric files available to the scan but out of thesis parsing", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("RUBRIC.md", "# Binary rubric"),
        file("_Factory/RUBRIC-ARGUMENT.md", "# Argument rubric"),
        file("alpha/draft.md", "# Alpha\n\nDraft body.")
      ])
    );

    expect(parsed.theses.map((thesis) => thesis.folder)).toEqual(["alpha"]);
  });

  it("includes DECISIONS.md entries in resume context", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("alpha/draft.md", "# Alpha\n\nDraft body."),
        file(
          "alpha/DECISIONS.md",
          "# Decisions\n\n## 2026-06-17T20:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Why: Local draft proposal accepted in Topos."
        )
      ])
    );

    expect(parsed.theses[0].resumeContext.recentDecisions).toContain("Decision: Accepted draft edit.");
    expect(parsed.theses[0].resumeContext.contextSignal).toContain("decisions");
  });

  it("marks downstream artifacts needs-review when upstream artifacts are newer", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("alpha/spine.md", "# Spine\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 50),
        file("alpha/beats.md", "# Beats\n\n- Cadence compounds judgment", 40),
        file("alpha/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.", 30)
      ])
    );

    const thesis = parsed.theses[0];
    const beats = thesis.stageArtifacts.find((artifact) => artifact.stage === "beats");
    const draft = thesis.stageArtifacts.find((artifact) => artifact.stage === "draft");

    expect(beats?.review.status).toBe("needs-review");
    expect(beats?.review.reasons).toEqual([
      expect.objectContaining({ upstreamStage: "spine", upstreamPath: "alpha/spine.md", downstreamPath: "alpha/beats.md" })
    ]);
    expect(draft?.review.status).toBe("needs-review");
    expect(draft?.review.reasons.map((reason) => reason.upstreamStage)).toEqual(["spine", "beats"]);
  });

  it("identifies the specific stale beat likely affected by a newer upstream artifact", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file(
          "alpha/spine.md",
          "# Spine\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment and acquisition discipline.",
          60
        ),
        file(
          "alpha/beats.md",
          "# Beats\n\n- Acquisition discipline compounds judgment\n- Brand awareness changes the top of funnel",
          40
        )
      ])
    );

    const beats = parsed.theses[0].stageArtifacts.find((artifact) => artifact.stage === "beats");
    const reason = beats?.review.reasons[0];

    expect(beats?.review.status).toBe("needs-review");
    expect(reason?.impacts).toEqual([
      expect.objectContaining({
        id: "beat-1",
        targetLabel: "Beat 1",
        line: 3,
        snippet: "Acquisition discipline compounds judgment"
      })
    ]);
    expect(reason?.impacts[0]?.matchedTerms).toEqual(expect.arrayContaining(["acquisition", "discipline", "judgment"]));
  });

  it("identifies stale downstream sections when a newer upstream artifact overlaps semantically", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file(
          "alpha/beats.md",
          "# Beats\n\n- Acquisition discipline compounds judgment through repeated handoffs",
          60
        ),
        file(
          "alpha/proof.md",
          "# Proof\n\n## Acquisition Evidence\n\nRepeated handoffs improve acquisition discipline.\n\n## Brand Evidence\n\nAwareness improves top-of-funnel recall.",
          40
        )
      ])
    );

    const proof = parsed.theses[0].stageArtifacts.find((artifact) => artifact.stage === "proof");
    const reason = proof?.review.reasons.find((candidate) => candidate.upstreamStage === "beats");

    expect(proof?.review.status).toBe("needs-review");
    expect(reason?.impacts).toEqual([
      expect.objectContaining({
        targetLabel: "Acquisition Evidence",
        line: 3,
        snippet: "Repeated handoffs improve acquisition discipline."
      })
    ]);
  });

  it("keeps downstream artifacts current when they are newer than upstream artifacts", () => {
    const parsed = parseWorkspaceInventory(
      baseInventory([
        file("alpha/spine.md", "# Spine\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 40),
        file("alpha/beats.md", "# Beats\n\n- Cadence compounds judgment", 50),
        file("alpha/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.", 60)
      ])
    );

    const thesis = parsed.theses[0];
    const beats = thesis.stageArtifacts.find((artifact) => artifact.stage === "beats");
    const draft = thesis.stageArtifacts.find((artifact) => artifact.stage === "draft");
    const evalStage = thesis.stageArtifacts.find((artifact) => artifact.stage === "eval");

    expect(beats?.review.status).toBe("current");
    expect(draft?.review.status).toBe("current");
    expect(evalStage?.review.status).toBe("missing");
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
