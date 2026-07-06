import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { App } from "../src/App";
import type { ToposCommands } from "../src/tauri";
import type { WorkspaceInventory } from "../src/domain/scan";

describe("App", () => {
  it("renders sample theses before a workspace is selected", async () => {
    render(<App commands={commands()} />);

    expect(await screen.findByText("Thesis Portfolio")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Portfolio board" })).toBeInTheDocument();
    expect(screen.getAllByText("Operator's Moment").length).toBeGreaterThan(0);
    expect(screen.getByText("sample://topos")).toBeInTheDocument();
  });

  it("hides the portfolio board after selecting a thesis", async () => {
    render(<App commands={commands()} />);

    expect(await screen.findByRole("region", { name: "Portfolio board" })).toBeInTheDocument();
    await openSampleThesis();

    await waitFor(() => expect(screen.queryByRole("region", { name: "Portfolio board" })).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Operator's Moment" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Draft canvas" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
  });

  it("collapses and expands the left rail", async () => {
    render(<App commands={commands()} />);

    expect(await screen.findByRole("navigation", { name: "Thesis index" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Collapse left rail" }));

    expect(screen.queryByRole("navigation", { name: "Thesis index" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Expand left rail" }));

    expect(await screen.findByRole("navigation", { name: "Thesis index" })).toBeInTheDocument();
  });

  it("loads a chosen workspace through the command boundary", async () => {
    const chosen = inventoryFor("workspace-thesis", "# Workspace Thesis\n\n## Thesis Sentence\n\nA real folder should become a thesis.");
    const fakeCommands = commands({
      chooseWorkspace: vi.fn().mockResolvedValue(chosen)
    });

    render(<App commands={fakeCommands} />);
    fireEvent.click(screen.getByTitle("Choose workspace folder"));

    expect((await screen.findAllByText("Workspace Thesis")).length).toBeGreaterThan(0);
    expect(fakeCommands.chooseWorkspace).toHaveBeenCalledOnce();
  });

  it("surfaces conceptual overlap on thesis cards", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({ workspacePath: "/tmp/topos" }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("operator/spine.md", "# Operator\n\nAI-speed execution compounds acquisition judgment.", 42),
          file("operator/beats.md", "# Beats\n\n- Acquisition discipline improves repeated decisions", 42),
          file("engine/spine.md", "# Engine\n\nThe thesis engine improves repeated acquisition decisions.", 42),
          file("engine/proof.md", "# Proof\n\nRepeated decision cadence compounds judgment.", 42)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const overlapSignal = await screen.findByText(/Overlaps Engine:/i);
    expect(overlapSignal).toHaveTextContent("acquisition");
    expect(overlapSignal).toHaveTextContent("decisions");
  });

  it("creates a new paper from a working title", async () => {
    const created = inventoryWithFiles([file("AI Optimist/capture.md", scaffold("AI Optimist", "Capture"), 42)]);
    const fakeCommands = commands({
      createPaper: vi.fn().mockResolvedValue(created),
      saveSelection: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "ai-optimist",
        lastStage: "capture"
      })
    });
    vi.spyOn(window, "prompt").mockReturnValue("AI Optimist");

    render(<App commands={fakeCommands} />);
    fireEvent.click(screen.getByTitle("Create new paper"));

    expect(await screen.findByRole("heading", { name: "AI Optimist" })).toBeInTheDocument();
    expect(fakeCommands.createPaper).toHaveBeenCalledWith("AI Optimist");
    expect(screen.getByRole("region", { name: "Capture workspace" })).toBeInTheDocument();
    expect(screen.getAllByText(/AI Optimist\/capture\.md/).length).toBeGreaterThan(0);
  });

  it("keeps scaffolded eval open on a new paper", async () => {
    const created = inventoryWithFiles([
      file("AI Optimist/capture.md", scaffold("AI Optimist", "Capture"), 42),
      file("AI Optimist/premise.md", scaffold("AI Optimist", "Premise"), 42),
      file("AI Optimist/spine.md", scaffold("AI Optimist", "Spine"), 42),
      file("AI Optimist/proof.md", scaffold("AI Optimist", "Proof"), 42),
      file("AI Optimist/beats.md", scaffold("AI Optimist", "Beats"), 42),
      file("AI Optimist/research.md", scaffold("AI Optimist", "Research"), 42),
      file("AI Optimist/draft.md", scaffold("AI Optimist", "Draft"), 42),
      file("AI Optimist/eval.md", scaffold("AI Optimist", "Eval"), 42),
      file("AI Optimist/sign-off.md", scaffold("AI Optimist", "Sign-off"), 42)
    ]);
    const fakeCommands = commands({
      createPaper: vi.fn().mockResolvedValue(created),
      saveSelection: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "ai-optimist",
        lastStage: "capture"
      })
    });
    vi.spyOn(window, "prompt").mockReturnValue("AI Optimist");

    render(<App commands={fakeCommands} />);
    fireEvent.click(screen.getByTitle("Create new paper"));

    const pipeline = await screen.findByRole("navigation", { name: "AI Optimist pipeline" });
    fireEvent.click(within(pipeline).getByRole("button", { name: /Eval/i }));

    expect(await screen.findByText("Not started")).toBeInTheDocument();
    expect(screen.getByText("Scaffold")).toBeInTheDocument();
    expect(screen.getByText("0/9 landed")).toBeInTheDocument();
    expect(screen.queryByText(/0\/9 locked/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Blocked$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Blockers$/i)).not.toBeInTheDocument();
    expect(within(pipeline).getByLabelText("Active scaffold")).toBeInTheDocument();
    expect(within(pipeline).queryByLabelText("Landed")).not.toBeInTheDocument();
  });

  it("refreshes the current workspace and updates diagnostics", async () => {
    const fakeCommands = commands({
      scanWorkspace: vi.fn().mockResolvedValue({
        ...inventoryFor("refreshed", "# Refreshed"),
        diagnostics: [
          {
            code: "ScanBudgetExceeded",
            severity: "warning",
            message: "Budget reached"
          }
        ]
      })
    });

    render(<App commands={fakeCommands} />);
    fireEvent.click(screen.getByTitle("Refresh workspace scan"));

    expect((await screen.findAllByText("Refreshed")).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText("ScanBudgetExceeded")).toBeInTheDocument());
  });

  it("renders Cicero context for the selected stage and updates it on stage changes", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Absorption Gap/);

    expect(await screen.findByRole("region", { name: "Capture workspace" })).toBeInTheDocument();
    expect(screen.getByLabelText("Capture thought")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add documents" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Block stage")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Open Proof/i }));

    const proof = await screen.findByRole("region", { name: "Proof workspace" });
    expect(within(proof).getByLabelText("Proof note")).toBeInTheDocument();
    expect(within(proof).getByPlaceholderText("What would prove this to a skeptical reader?")).toBeInTheDocument();
    expect(screen.queryByText("Missing inputs")).not.toBeInTheDocument();
  });

  it("surfaces proof-dossier research automation on proof stages", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "proof"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(researchInventory())
    });

    render(<App commands={fakeCommands} />);

    const panel = await screen.findByRole("region", { name: "Research automation" });
    expect(within(panel).getByText("Proof-dossier brief ready")).toBeInTheDocument();
    expect(within(panel).getByText(/2 for/)).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Write research brief" })).toBeEnabled();
  });

  it("writes generated research briefs through the artifact command boundary", async () => {
    const saved = researchInventory([
      file("operator/research.md", "# Research\n\n<!-- topos: research-automation -->\n\nGenerated.", 43)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "proof"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(researchInventory()),
      saveStageArtifact: vi.fn().mockResolvedValue(saved),
      appendDecision: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    const panel = await screen.findByRole("region", { name: "Research automation" });
    fireEvent.click(within(panel).getByRole("button", { name: "Write research brief" }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith(
        "operator",
        "operator/research.md",
        42,
        expect.stringContaining("## Research for")
      )
    );
    expect(fakeCommands.appendDecision).toHaveBeenCalledWith(
      "operator",
      "research",
      "Generated proof-dossier research brief.",
      expect.stringContaining("Topos derived local research-for")
    );
  });

  it("surfaces block write conflicts with a reload path when files changed on disk", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "spine"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 40),
          file("operator/spine.md", "# Spine\n\nBecause chain.", 41)
        ])
      ),
      saveStageArtifacts: vi
        .fn()
        .mockRejectedValue({ code: "DraftWriteConflict", message: "The file changed on disk." })
    });

    render(<App commands={fakeCommands} />);

    const spine = await screen.findByRole("region", { name: "Spine workspace" });
    fireEvent.change(within(spine).getByLabelText("Spine note"), { target: { value: "New spine point." } });
    fireEvent.click(within(spine).getByRole("button", { name: "Save spine" }));

    expect(await screen.findByText(/changed on disk since it was loaded/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload workspace" })).toBeInTheDocument();
  });

  it("applies learned voice suggestions to voice-rules.md from the draft stage", async () => {
    const decisionsLog =
      "# Decisions\n\n## 2026-06-23T10:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Why: Weakener removed.\n- Original: really very important\n- Replacement: important\n";
    const draftInventory = inventoryWithFiles([
      file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 40),
      file("operator/draft.md", "# Draft\n\nOperators win when handoffs tighten.", 41),
      file("operator/DECISIONS.md", decisionsLog, 42)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(draftInventory),
      saveStageArtifact: vi.fn().mockResolvedValue(draftInventory),
      appendDecision: vi.fn().mockResolvedValue(draftInventory)
    });

    render(<App commands={fakeCommands} />);

    const panel = await screen.findByRole("region", { name: "Learned voice rules" });
    fireEvent.click(within(panel).getByRole("button", { name: /Add to voice rules/ }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith(
        "operator",
        "operator/voice-rules.md",
        undefined,
        expect.stringContaining("## Learned from accepted edits")
      )
    );
    expect(fakeCommands.appendDecision).toHaveBeenCalledWith(
      "operator",
      "draft",
      "Applied learned voice rules.",
      expect.any(String)
    );
  });

  it("shows the decision trail parsed back from DECISIONS.md", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 40),
          file("operator/draft.md", "# Draft\n\nOperators win when handoffs tighten.", 41),
          file(
            "operator/DECISIONS.md",
            "# Decisions\n\n## 2026-06-23T10:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Why: Weakener removed.\n- Original: really very important\n- Replacement: important\n",
            42
          )
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const trail = await screen.findByRole("region", { name: "Decision trail" });
    expect(within(trail).getByText("Accepted draft edit.")).toBeInTheDocument();
    expect(within(trail).getByText("Weakener removed.")).toBeInTheDocument();
    expect(within(trail).getByText(/really very important/)).toBeInTheDocument();
  });

  it("shows what changed upstream when a snapshot exists for a stale stage", async () => {
    const staleInventory = inventoryWithFiles([
      file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 10),
      file("operator/spine.md", "# Spine\n\n## Because Chain\n\nCadence compounds judgment now.", 50),
      file("operator/beats.md", "# Beats\n\n- Beat one", 20)
    ]);
    // Snapshot of spine as it looked when beats was last reviewed — the
    // Because Chain body differs from the current spine content above.
    const oldSpineSections = JSON.stringify({
      operator: {
        beats: {
          spine: [
            { heading: "Introduction", hash: "x", snippet: "" },
            { heading: "Because Chain", hash: "stale-hash", snippet: "Cadence compounds." }
          ]
        }
      }
    });
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "beats"
      }),
      loadReviewState: vi.fn().mockResolvedValue(oldSpineSections),
      scanWorkspace: vi.fn().mockResolvedValue(staleInventory)
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByText("What changed")).toBeInTheDocument();
    expect(screen.getByText(/Spine: .*"Because Chain" changed/)).toBeInTheDocument();
  });

  it("snapshots upstream sections when a stage is marked reviewed", async () => {
    const beatsContent = "# Beats\n\n- Beat one";
    const staleInventory = inventoryWithFiles([
      file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 10),
      file("operator/spine.md", "# Spine\n\n## Because Chain\n\nCadence compounds.", 50),
      file("operator/beats.md", beatsContent, 20)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "beats"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(staleInventory),
      saveStageArtifact: vi.fn().mockResolvedValue(staleInventory)
    });

    render(<App commands={fakeCommands} />);

    fireEvent.click(await screen.findByRole("button", { name: "Mark reviewed" }));

    await waitFor(() => expect(fakeCommands.saveReviewState).toHaveBeenCalled());
    const persisted = JSON.parse(vi.mocked(fakeCommands.saveReviewState).mock.calls[0][0]);
    expect(persisted.operator.beats.spine.map((section: { heading: string }) => section.heading)).toContain("Because Chain");
    expect(persisted.operator.beats.premise).toBeDefined();
  });

  it("resolves a needs-review stage by re-saving it unchanged through Mark reviewed", async () => {
    const beatsContent = "# Beats\n\n- AI compresses handoff latency";
    const staleInventory = inventoryWithFiles([
      file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win when AI compresses handoff latency.", 10),
      file("operator/spine.md", "# Spine\n\n- AI compresses handoff latency", 50),
      file("operator/beats.md", beatsContent, 20)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "beats"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(staleInventory),
      saveStageArtifact: vi.fn().mockResolvedValue(staleInventory)
    });

    render(<App commands={fakeCommands} />);

    const markReviewed = await screen.findByRole("button", { name: "Mark reviewed" });
    fireEvent.click(markReviewed);

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith("operator", "operator/beats.md", 20, beatsContent)
    );
  });

  it("keeps focused stage workspaces free of corpus side panels", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "active",
        lastStage: "spine"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(corpusInventory())
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByRole("region", { name: "Spine workspace" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Corpus examples" })).not.toBeInTheDocument();
  });

  it("uses a top pipeline and focused spine workspace", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Absorption Gap/);

    const absorptionPipeline = await screen.findByRole("navigation", { name: "Absorption Gap pipeline" });
    expect(absorptionPipeline).toBeInTheDocument();
    fireEvent.click(within(absorptionPipeline).getByRole("button", { name: /Spine/i }));

    const spine = await screen.findByRole("region", { name: "Spine workspace" });
    expect(within(spine).getByLabelText("Spine note")).toBeInTheDocument();
    expect(
      within(spine).getByPlaceholderText("What are the few claims, turns, and dependencies that make the argument hold?")
    ).toBeInTheDocument();
    const outline = within(spine).getByRole("region", { name: "Spine outline" });
    expect(within(outline).getByText("Because chain")).toBeInTheDocument();
    expect(within(outline).getByText(/Model output only matters/)).toBeInTheDocument();
    expect(within(outline).getByText("What question is the argument answering?")).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Landed context" })).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
  });

  it("shows drafted and landed spine details in the spine outline", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "spine"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/premise.md", "# Premise\n\n## Thesis Line\n\nOperators win because cadence compounds judgment.", 40),
          file(
            "RUBRIC.md",
            "# Rubric\n\n## Live question\n\nThis unrelated rubric text should never be shown inside the Spine outline even though it looks like a spine slot.",
            41
          ),
          file(
            "workspace-thesis/spine.md",
            '# Spine\n\n## Thesis\n<!-- topos:block id="locked-thesis" role="thesis" stage="spine" status="locked" confidence="high" spine-slot="thesis" source="workspace-thesis/spine.md" -->\n\nOperators win because cadence compounds judgment.\n\n## Proof burden\n<!-- topos:block id="draft-proof" role="evidence" stage="spine" status="working" confidence="high" spine-slot="proof-burden" source="workspace-thesis/spine.md" -->\n\nShow repeated handoffs improve operating quality.',
            42
          )
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const outline = await screen.findByRole("region", { name: "Spine outline" });
    expect(within(outline).getByText("Thesis")).toBeInTheDocument();
    await waitFor(() => expect(within(outline).getByText("Operators win because cadence compounds judgment.")).toBeInTheDocument());
    expect(within(outline).getAllByText("landed").length).toBeGreaterThan(0);
    expect(within(outline).getByText("Proof burden")).toBeInTheDocument();
    expect(within(outline).getByText("Show repeated handoffs improve operating quality.")).toBeInTheDocument();
    expect(within(outline).getAllByText("drafting").length).toBeGreaterThan(0);
    expect(within(outline).getByText("What is the best objection?")).toBeInTheDocument();
    expect(within(outline).queryByText(/unrelated rubric text/i)).not.toBeInTheDocument();
  });

  it("keeps sparse workspaces on the focused beats surface", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Absorption Gap/);

    fireEvent.click(screen.getByRole("button", { name: /Open Beats/i }));

    const beats = await screen.findByRole("region", { name: "Beats workspace" });
    expect(within(beats).getByLabelText("Beats note")).toBeInTheDocument();
    expect(within(beats).getByPlaceholderText("What sequence does the reader need to follow?")).toBeInTheDocument();
    expect(screen.queryByText("Missing inputs")).not.toBeInTheDocument();
  });

  it("surfaces stale downstream stages without blocking workspace access", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/beats.md", "# Beats\n\n- Cadence compounds judgment", 60),
          file("workspace-thesis/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.", 40)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByRole("article", { name: "Draft canvas" })).toBeInTheDocument();
    expect(screen.getAllByText(/Needs review/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Beats changed after Draft/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Draft markdown")).toBeEnabled();
  });

  it("names the likely impacted downstream target in review summaries", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "beats"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file(
            "workspace-thesis/spine.md",
            "# Spine\n\n## Thesis Sentence\n\nOperators win because acquisition discipline compounds judgment.",
            60
          ),
          file(
            "workspace-thesis/beats.md",
            "# Beats\n\n- Acquisition discipline compounds judgment\n- Brand awareness changes top-of-funnel recall",
            40
          )
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByRole("region", { name: "Beats workspace" })).toBeInTheDocument();
    expect(screen.getAllByText(/Spine changed after Beats; review Beat 1/).length).toBeGreaterThan(0);
  });

  it("renders the draft canvas and saves draft changes through the command boundary", async () => {
    const initial = inventoryFor("workspace-thesis", "# Draft\n\nOpening line.", "draft.md", 42);
    const saved = inventoryFor("workspace-thesis", "# Draft\n\nOpening line.\n\nNext line.", "draft.md", 43);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      saveDraft: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    const editor = await screen.findByLabelText("Draft markdown");
    await waitFor(() => expect(editor).toHaveValue("# Draft\n\nOpening line."));
    fireEvent.change(editor, { target: { value: "# Draft\n\nOpening line.\n\nNext line." } });

    expect(screen.getByText("Unsaved")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(fakeCommands.saveDraft).toHaveBeenCalledWith(
        "workspace-thesis",
        "workspace-thesis/draft.md",
        42,
        "# Draft\n\nOpening line.\n\nNext line."
      )
    );
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });

  it("inserts inline notes and accepts or rejects local draft proposals", async () => {
    const draft = "# Draft\n\nThis is really very important for operators.";
    const captured = inventoryWithFiles([
      file("workspace-thesis/draft.md", draft, 42),
      file("workspace-thesis/DECISIONS.md", "# Decisions\n\n- Decision: Accepted draft edit.")
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(inventoryFor("workspace-thesis", draft, "draft.md", 42)),
      appendDecision: vi.fn().mockResolvedValue(captured)
    });

    render(<App commands={fakeCommands} />);

    const editor = (await screen.findByLabelText("Draft markdown")) as HTMLTextAreaElement;
    await waitFor(() => expect(screen.getByText("Ready")).toBeInTheDocument());
    const important = editor.value.indexOf("This is really very important");
    editor.setSelectionRange(important, important + "This is really very important for operators.".length);
    fireEvent.select(editor, {
      target: {
        selectionStart: important,
        selectionEnd: important + "This is really very important for operators.".length
      }
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Propose edit" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Propose edit" }));

    expect(await screen.findByText("Proposed edit")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));

    await waitFor(() => expect(editor.value).toContain("This is important for operators."));
    await waitFor(() =>
      expect(fakeCommands.appendDecision).toHaveBeenCalledWith(
        "workspace-thesis",
        "draft",
        "Accepted draft edit.",
        "Local draft proposal accepted in Topos.",
        "This is really very important for operators.",
        "This is important for operators."
      )
    );
    expect(await screen.findByText("Decision captured")).toBeInTheDocument();

    editor.setSelectionRange(editor.value.length, editor.value.length);
    fireEvent.select(editor, {
      target: {
        selectionStart: editor.value.length,
        selectionEnd: editor.value.length
      }
    });
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "tighten this" } });
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));

    await waitFor(() => expect(editor.value).toContain("<!-- note: tighten this -->"));
  });

  it("keeps accepted edits visible when decision capture fails", async () => {
    const draft = "# Draft\n\nThis is really very important for operators.";
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(inventoryFor("workspace-thesis", draft, "draft.md", 42)),
      appendDecision: vi.fn().mockRejectedValue({
        code: "DecisionAppendFailed",
        message: "Could not append decision."
      })
    });

    render(<App commands={fakeCommands} />);

    const editor = (await screen.findByLabelText("Draft markdown")) as HTMLTextAreaElement;
    await waitFor(() => expect(screen.getByText("Ready")).toBeInTheDocument());
    const important = editor.value.indexOf("This is really very important");
    editor.setSelectionRange(important, important + "This is really very important for operators.".length);
    fireEvent.select(editor, {
      target: {
        selectionStart: important,
        selectionEnd: important + "This is really very important for operators.".length
      }
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Propose edit" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Propose edit" }));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));

    await waitFor(() => expect(editor.value).toContain("This is important for operators."));
    expect(await screen.findByText("DecisionAppendFailed")).toBeInTheDocument();
  });

  it("keeps dirty draft text visible when save reports a conflict", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(inventoryFor("workspace-thesis", "# Draft\n\nOriginal.", "draft.md", 42)),
      saveDraft: vi.fn().mockRejectedValue({
        code: "DraftWriteConflict",
        message: "Draft changed on disk. Refresh before saving."
      })
    });

    render(<App commands={fakeCommands} />);

    const editor = (await screen.findByLabelText("Draft markdown")) as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: "# Draft\n\nLocal edit." } });
    const saveButton = screen.getByRole("button", { name: "Save" });
    await waitFor(() => expect(saveButton).toBeEnabled());
    fireEvent.click(saveButton);

    expect(await screen.findByText("DraftWriteConflict")).toBeInTheDocument();
    expect(editor.value).toContain("Local edit.");
    expect(screen.getByText("Unsaved")).toBeInTheDocument();
  });

  it("keeps voice rule diagnostics out of the draft canvas", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/draft.md", "# Draft\n\nWe can unlock value with a seamless workflow.", 42),
          file("00_Context/ai-tells.md", "# AI tells\n\n- Avoid \"unlock value\".\n- Avoid \"seamless\".")
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByLabelText("Draft markdown")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Voice & rules" })).not.toBeInTheDocument();
    expect(screen.queryByText("unlock value")).not.toBeInTheDocument();
  });

  it("keeps learned voice actions out of the draft canvas", async () => {
    const initial = inventoryWithFiles([
      file("workspace-thesis/draft.md", "# Draft\n\nThis is important for operators.", 42),
      file(
        "workspace-thesis/DECISIONS.md",
        "# Decisions\n\n## 2026-06-23T10:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Why: Local draft proposal accepted in Topos.\n- Original: This is really very important for operators.\n- Replacement: This is important for operators.\n",
        43
      )
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial)
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByLabelText("Draft markdown")).toBeInTheDocument();
    expect(screen.queryByText("Learned voice")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply voice learning" })).not.toBeInTheDocument();
    expect(fakeCommands.saveStageArtifact).not.toHaveBeenCalled();
    expect(fakeCommands.saveStageArtifacts).not.toHaveBeenCalled();
  });

  it("jumps from an eval repair into the draft canvas with the repair loaded", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "eval"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/draft.md", "# Draft\n\nThis is a seamless draft.", 42),
          file("workspace-thesis/eval.md", "# Eval\n\nPending."),
          file("00_Context/voice-and-style.md", "# Voice\n\n- Never use \"seamless\".")
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const evalRunner = await screen.findByRole("region", { name: "Eval runner" });
    const workButtons = within(evalRunner).getAllByRole("button", { name: "Work in Draft" });
    expect(workButtons.length).toBeGreaterThan(0);
    fireEvent.click(workButtons[0]);

    expect(await screen.findByLabelText("Draft markdown")).toBeInTheDocument();
    expect(screen.getByText(/Working repair:/)).toBeInTheDocument();
    const noteInput = screen.getByLabelText("Note") as HTMLInputElement;
    expect(noteInput.value.length).toBeGreaterThan(10);
    expect(noteInput.value).not.toBe("tighten this");
  });

  it("keeps eval focused on the runner without a side rail", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "eval"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/draft.md", "# Draft\n\nThis is a seamless draft.", 42),
          file("workspace-thesis/eval.md", "# Eval\n\nPending."),
          file("00_Context/voice-and-style.md", "# Voice\n\n- Never use \"seamless\".")
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByRole("region", { name: "Eval runner" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Eval voice signal" })).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
  });

  it("renders the eval runner with rubric source, depth score, and repairs", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "eval"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("RUBRIC.md", "# Binary Rubric\n\n- Preserve the thesis."),
          file("workspace-thesis/premise.md", "# Thesis\n\n## Thesis Line\n\nOperators win because cadence compounds judgment.", 39),
          file("workspace-thesis/spine.md", "# Thesis\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 40),
          file("workspace-thesis/proof-dossier.md", "# Proof\n\nEvidence shows operators improve handoffs.", 42),
          file("workspace-thesis/beats.md", "# Beats\n\n- Cadence compounds judgment\n- AI changes operating leverage", 41),
          file("workspace-thesis/research.md", "# Research\n\nAI changes operating leverage when handoffs improve.", 42),
          file("workspace-thesis/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.", 43),
          file("workspace-thesis/eval.md", "# Eval\n\nPending.", 44)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const panel = await screen.findByRole("region", { name: "Eval runner" });
    expect(within(panel).getByText("Ship gate")).toBeInTheDocument();
    expect(within(panel).getByText("Depth lens")).toBeInTheDocument();
    expect(within(panel).getAllByText("RUBRIC.md").length).toBeGreaterThan(0);
    expect(within(panel).getAllByText(/AI changes operating leverage/).length).toBeGreaterThan(0);
  });

  it("keeps the block workspace rail out of focused stage pages", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Operator's Moment/);
    const pipeline = await screen.findByRole("navigation", { name: "Operator's Moment pipeline" });
    fireEvent.click(within(pipeline).getByRole("button", { name: /Spine/i }));

    expect(await screen.findByRole("region", { name: "Spine workspace" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
  });

  it("captures thoughts immediately through the command boundary", async () => {
    const initial = inventoryWithFiles([file("workspace-thesis/capture.md", "# Capture\n\nExisting note.", 42)]);
    const saved = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\nExisting note.\n\n## 2026-06-23 09:04\n\nNew block that starts inside Topos.", 43)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "capture"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      saveStageArtifact: vi.fn().mockResolvedValue(saved),
      appendDecision: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    const capture = await screen.findByRole("region", { name: "Capture workspace" });
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
    fireEvent.change(within(capture).getByLabelText("Capture thought"), {
      target: { value: "New block that starts inside Topos." }
    });
    fireEvent.click(within(capture).getByRole("button", { name: "Capture thought" }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith(
        "workspace-thesis",
        "workspace-thesis/capture.md",
        42,
        expect.stringContaining("New block that starts inside Topos.")
      )
    );
    const savedContent = vi.mocked(fakeCommands.saveStageArtifact).mock.calls[0]?.[3] ?? "";
    expect(savedContent).toMatch(/## \d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
    expect(fakeCommands.appendDecision).not.toHaveBeenCalled();
    expect(fakeCommands.runCiceroProvider).not.toHaveBeenCalled();
  });

  it("imports capture documents from the focused capture surface", async () => {
    const initial = inventoryWithFiles([file("workspace-thesis/capture.md", "# Capture\n\nExisting note.", 42)]);
    const imported = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\nExisting note.", 42),
      file("workspace-thesis/capture_sources/source-note.md", "# Source note\n\nImported material.", 43)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "capture"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      importDocuments: vi.fn().mockResolvedValue(imported)
    });

    render(<App commands={fakeCommands} />);

    const capture = await screen.findByRole("region", { name: "Capture workspace" });
    fireEvent.click(within(capture).getByRole("button", { name: "Add documents" }));

    await waitFor(() => expect(fakeCommands.importDocuments).toHaveBeenCalledWith("workspace-thesis"));
    expect(await screen.findByText("Documents added")).toBeInTheDocument();
  });

  it("saves a one-to-two sentence premise from the focused premise surface", async () => {
    const initial = inventoryWithFiles([file("workspace-thesis/capture.md", "# Capture\n\nRaw thought.", 40)]);
    const saved = inventoryWithFiles([
      file("workspace-thesis/premise.md", "# Workspace Thesis\n\n## Thesis\n\nAI-native operators win because they compress judgment loops.", 43),
      file("workspace-thesis/DECISIONS.md", "# Decisions\n\n- Decision: Landed premise.")
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "premise"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      saveStageArtifacts: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    const premise = await screen.findByRole("region", { name: "Premise workspace" });
    expect(within(premise).getByPlaceholderText("What is the one to two sentence argument you want to make?")).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
    fireEvent.change(within(premise).getByLabelText("Premise argument"), {
      target: { value: "AI-native operators win because they compress judgment loops." }
    });
    fireEvent.click(within(premise).getByRole("button", { name: "Save premise" }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifacts).toHaveBeenCalledWith(
        "workspace-thesis",
        expect.arrayContaining([
          expect.objectContaining({
            relativePath: "workspace-thesis/premise.md",
            expectedModifiedAt: undefined,
            content: expect.stringContaining("AI-native operators win because they compress judgment loops.")
          })
        ]),
        "blocks",
        "Landed premise.",
        "The one-to-two sentence argument was saved in Topos.",
        undefined,
        "AI-native operators win because they compress judgment loops."
      )
    );
  });

  it("configures Cicero locally, streams stage context, and persists accepted proposals", async () => {
    const initial = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\nA loose thought about operating cadence.", 42),
      file("workspace-thesis/premise.md", "# Thesis\n\n## Thesis Line\n\nOperators win because cadence compounds judgment.", 43),
      file("workspace-thesis/spine.md", "# Thesis\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 43)
    ]);
    const saved = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\n## Reason\n\nA loose thought about operating cadence.", 44),
      file("workspace-thesis/DECISIONS.md", "# Decisions\n\n- Decision: Accepted Cicero proposal.")
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "capture"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      saveAgentSettings: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "spine",
        ciceroProvider: "claude-code",
        ciceroModel: "sonnet"
      }),
      runCiceroProvider: vi.fn().mockResolvedValue({
        text: "Claude Code says: promote the strongest mechanism."
      }),
      saveStageArtifacts: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    fireEvent.click(await screen.findByRole("button", { name: "Setup" }));
    expect(await screen.findByText("Provider configured")).toBeInTheDocument();
    expect(screen.queryByLabelText("API key")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save provider" }));

    await waitFor(() => expect(fakeCommands.saveAgentSettings).toHaveBeenCalledWith("claude-code", "sonnet", ""));
    await openSampleThesis(/workspace-thesis/i);
    const pipeline = (await screen.findAllByRole("navigation")).find((node) => node.getAttribute("aria-label")?.includes("pipeline"));
    if (!pipeline) throw new Error("Expected a thesis pipeline.");
    fireEvent.click(within(pipeline).getByRole("button", { name: /Spine/i }));
    const spine = await screen.findByRole("region", { name: "Spine workspace" });
    fireEvent.change(within(spine).getByLabelText("Spine note"), { target: { value: "Promote this into proof." } });
    fireEvent.click(within(spine).getByRole("button", { name: "Ask Cicero" }));

    expect(await screen.findByText(/Claude Code says/)).toBeInTheDocument();
    const proposalPanel = await screen.findByRole("region", { name: "Review proposals" });
    const acceptButton = within(proposalPanel).getAllByRole("button", { name: "Accept proposal" })[0];
    await waitFor(() => expect(acceptButton).not.toBeDisabled());
    fireEvent.click(acceptButton);

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifacts).toHaveBeenCalledWith(
        "workspace-thesis",
        expect.any(Array),
        "blocks",
        expect.stringContaining("Accepted Cicero proposal"),
        expect.any(String),
        expect.stringContaining("[Capture / context"),
        expect.stringContaining("[Capture / evidence")
      )
    );

    const undoButton = await screen.findByRole("button", { name: "Undo" });
    fireEvent.click(undoButton);

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifacts).toHaveBeenCalledWith(
        "workspace-thesis",
        expect.any(Array),
        "blocks",
        expect.stringContaining("Undid Cicero proposal"),
        expect.any(String),
        undefined,
        undefined
      )
    );
    await waitFor(() => expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument());
  });

  it("restores unsaved draft edits from the previous session when the disk draft is unchanged", async () => {
    const diskDraft = "# Draft\n\nOperators win.";
    const unsaved = "# Draft\n\nOperators win because cadence compounds mid-sentence";
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "draft"
      }),
      loadSessionState: vi.fn().mockResolvedValue(
        JSON.stringify({
          operator: {
            draft: { text: unsaved, selection: { from: 5, to: 5 }, scrollTop: 120, baseModifiedAt: 42 }
          }
        })
      ),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 40),
          file("operator/draft.md", diskDraft, 42)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const editor = (await screen.findByLabelText("Draft markdown")) as HTMLTextAreaElement;
    await waitFor(() => expect(editor.value).toBe(unsaved));
    expect(screen.getByText("Unsaved")).toBeInTheDocument();
  });

  it("discards a stale draft session when the file changed on disk since", async () => {
    const diskDraft = "# Draft\n\nOperators win, revised externally.";
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "operator",
        lastStage: "draft"
      }),
      loadSessionState: vi.fn().mockResolvedValue(
        JSON.stringify({
          operator: {
            draft: { text: "old unsaved text", selection: { from: 0, to: 0 }, scrollTop: 0, baseModifiedAt: 10 }
          }
        })
      ),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win.", 40),
          file("operator/draft.md", diskDraft, 42)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    const editor = (await screen.findByLabelText("Draft markdown")) as HTMLTextAreaElement;
    await waitFor(() => expect(editor.value).toBe(diskDraft));
    expect(screen.queryByText("Unsaved")).not.toBeInTheDocument();
  });

  it("persists Cicero exchanges to the thesis-local chat log", async () => {
    const initial = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\nA loose thought about operating cadence.", 42),
      file("workspace-thesis/spine.md", "# Spine\n\n## Because Chain\n\nCadence compounds judgment.", 43)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "spine",
        ciceroProvider: "claude-code",
        ciceroModel: "sonnet"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      runCiceroProvider: vi.fn().mockResolvedValue({ text: "Name the mechanism plainly." }),
      saveStageArtifact: vi.fn().mockResolvedValue(initial)
    });

    render(<App commands={fakeCommands} />);

    const spine = await screen.findByRole("region", { name: "Spine workspace" });
    fireEvent.change(within(spine).getByLabelText("Spine note"), { target: { value: "Pressure-test the because chain." } });
    fireEvent.click(within(spine).getByRole("button", { name: "Ask Cicero" }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith(
        "workspace-thesis",
        "workspace-thesis/cicero-chat.md",
        undefined,
        expect.stringContaining("You: Pressure-test the because chain.")
      )
    );
    const logged = vi.mocked(fakeCommands.saveStageArtifact).mock.calls[0][3];
    expect(logged).toContain("Cicero: Name the mechanism plainly.");
    expect(logged).toContain("- Spine");
  });

  it("uses Claude Code provider without requiring an API key", async () => {
    const initial = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\nA loose thought about operating cadence.", 42),
      file("workspace-thesis/premise.md", "# Thesis\n\n## Thesis Line\n\nOperators win because cadence compounds judgment.", 43),
      file("workspace-thesis/spine.md", "# Thesis\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 43)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "capture",
        ciceroProvider: "claude-code",
        ciceroModel: "sonnet"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      runCiceroProvider: vi.fn().mockResolvedValue({
        text: "Claude Code says: keep the capture raw, then promote the strongest mechanism."
      })
    });

    render(<App commands={fakeCommands} />);

    const capture = await screen.findByRole("region", { name: "Capture workspace" });
    fireEvent.change(within(capture).getByLabelText("Capture thought"), { target: { value: "What should I do next?" } });
    fireEvent.click(within(capture).getByRole("button", { name: "Ask Cicero" }));

    await waitFor(() =>
      expect(fakeCommands.runCiceroProvider).toHaveBeenCalledWith(
        "claude-code",
        "sonnet",
        expect.stringContaining("What should I do next?")
      )
    );
    expect(await screen.findByText(/Claude Code says/)).toBeInTheDocument();
  });

  it("keeps low-confidence block diagnostics out of non-spine stage rails", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/capture.md", "# Capture\n\nA loose imported fragment with no role heading.", 41),
          file("workspace-thesis/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.", 42)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByLabelText("Draft markdown")).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
  });

  it("keeps the eval runner primary without the block workspace rail", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "eval"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(
        inventoryWithFiles([
          file("workspace-thesis/spine.md", "# Thesis\n\n## Thesis Sentence\n\nOperators win because cadence compounds judgment.", 40),
          file("workspace-thesis/premise.md", "# Thesis\n\n## Thesis Line\n\nOperators win because cadence compounds judgment.", 39),
          file("workspace-thesis/proof-dossier.md", "# Proof\n\n## Evidence\n\nEvidence shows operators improve handoffs.", 42),
          file("workspace-thesis/beats.md", "# Beats\n\n- Cadence compounds judgment", 41),
          file("workspace-thesis/research.md", "# Research\n\nRepeated handoffs are the red-team focus.", 42),
          file("workspace-thesis/draft.md", "# Draft\n\nOperators win because cadence compounds judgment.", 43),
          file("workspace-thesis/eval.md", "# Eval\n\nPending.", 44)
        ])
      )
    });

    render(<App commands={fakeCommands} />);

    expect(await screen.findByRole("region", { name: "Eval runner" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Block workspace" })).not.toBeInTheDocument();
  });
});

function commands(overrides: Partial<ToposCommands> = {}): ToposCommands {
  return {
    chooseWorkspace: vi.fn().mockRejectedValue(new Error("not configured")),
    scanWorkspace: vi.fn().mockRejectedValue(new Error("not configured")),
    createPaper: vi.fn().mockRejectedValue(new Error("not configured")),
    saveDraft: vi.fn().mockRejectedValue(new Error("not configured")),
    saveStageArtifact: vi.fn().mockRejectedValue(new Error("not configured")),
    saveStageArtifacts: vi.fn().mockRejectedValue(new Error("not configured")),
    appendDecision: vi.fn().mockRejectedValue(new Error("not configured")),
    loadAppState: vi.fn().mockResolvedValue({}),
    loadReviewState: vi.fn().mockResolvedValue("{}"),
    saveReviewState: vi.fn().mockResolvedValue(undefined),
    loadSessionState: vi.fn().mockResolvedValue("{}"),
    saveSessionState: vi.fn().mockResolvedValue(undefined),
    saveSelection: vi.fn().mockResolvedValue({}),
    saveAgentSettings: vi.fn().mockResolvedValue({}),
    runCiceroProvider: vi.fn().mockResolvedValue({ text: "Local Cicero preview." }),
    importDocuments: vi.fn().mockResolvedValue(inventoryWithFiles([])),
    clearWorkspace: vi.fn().mockResolvedValue({}),
    ...overrides
  };
}

async function openSampleThesis(name: RegExp = /Operator's Moment/) {
  const thesisIndex = await screen.findByRole("navigation", { name: "Thesis index" });
  await act(async () => {
    fireEvent.click(within(thesisIndex).getByRole("button", { name }));
  });
}

function inventoryFor(folder: string, content: string, name = "premise.md", modifiedAt?: number): WorkspaceInventory {
  return inventoryWithFiles([file(`${folder}/${name}`, content, modifiedAt)]);
}

function researchInventory(extraFiles: WorkspaceInventory["files"] = []): WorkspaceInventory {
  return inventoryWithFiles([
    file("operator/premise.md", "# Premise\n\n## Thesis Sentence\n\nOperators win when AI compresses handoff latency.", 40),
    file("operator/spine.md", "# Spine\n\n- AI compresses handoff latency\n- Faster handoffs improve acquisition judgment", 40),
    file("operator/beats.md", "# Beats\n\n- AI compresses handoff latency\n- Acquisition judgment improves when handoffs tighten", 40),
    file("operator/proof-dossier.md", "# Proof\n\nSource: https://example.com/handoffs\n\nEvidence shows repeated handoffs.", 40),
    file("operator/research.md", "# Research\n\nPrior note about operator workflows.", 42),
    ...extraFiles
  ]);
}

function corpusInventory(): WorkspaceInventory {
  return inventoryWithFiles([
    file("active/premise.md", "# Active\n\n## Thesis Sentence\n\nCurrent thesis.", 40),
    file("active/spine.md", "# Spine\n\nCurrent because chain.", 40),
    file(
      "operator/DECISIONS.md",
      "# Decisions\n\n## 2026-06-23T10:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Original: really very important\n- Replacement: important\n",
      40
    ),
    file("finished/signed-off.md", "# Signed\n\nOperators compound trust when the memo names the mechanism plainly.", 40)
  ]);
}

function inventoryWithFiles(files: WorkspaceInventory["files"]): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files,
    summary: {
      workspaceName: "Loaded Workspace",
      workspacePath: "/tmp/topos",
      filesRead: files.length,
      skippedFiles: 0,
      totalBytes: files.reduce((sum, candidate) => sum + candidate.sizeBytes, 0),
      scannedAt: "2026-06-17T12:00:00.000Z"
    }
  };
}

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

function scaffold(title: string, stage: string): string {
  return [
    `# ${title}`,
    "",
    "<!-- topos: scaffold -->",
    "<!-- topos: instructions:start -->",
    `## ${stage} Instructions`,
    "",
    "Use this scaffold.",
    "<!-- topos: instructions:end -->",
    "",
    "## Working Area",
    "",
    "<!-- Add working content here. -->"
  ].join("\n");
}
