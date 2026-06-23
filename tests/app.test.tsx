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
    expect(screen.getByRole("complementary", { name: "Block workspace" })).toBeInTheDocument();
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
    expect(screen.getByText(/AI Optimist\/capture\.md · scaffold/)).toBeInTheDocument();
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

    expect(await screen.findByText("Cicero blocked")).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Cicero chat composer" })).toBeInTheDocument();
    expect(screen.getByText(/Catch raw material/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Proof No artifact yet/i }));

    await waitFor(() => expect(screen.getAllByText(/Map the research burden/).length).toBeGreaterThan(0));
    expect(screen.getByText("Missing inputs")).toBeInTheDocument();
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
    expect(within(panel).getByText(/strongest sourced objection/)).toBeInTheDocument();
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

  it("surfaces corpus few-shot examples in the stage workspace", async () => {
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "active",
        lastStage: "spine"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(corpusInventory())
    });

    render(<App commands={fakeCommands} />);

    const panel = await screen.findByRole("region", { name: "Corpus examples" });
    expect(within(panel).getByText("2 few-shot examples")).toBeInTheDocument();
    expect(within(panel).getByText(/really very important -> important/)).toBeInTheDocument();
    expect(within(panel).getByText(/compound trust/)).toBeInTheDocument();
  });

  it("uses a top pipeline, chat composer, and lock ledger for spine work", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Absorption Gap/);

    expect(await screen.findByRole("navigation", { name: "Absorption Gap pipeline" })).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Cicero chat composer" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Spine absorption-gap\/spine\.md/i }));

    expect(await screen.findByRole("complementary", { name: "Locked context" })).toBeInTheDocument();
    expect(screen.getByText("Spine locks")).toBeInTheDocument();
    expect(screen.getByText("Thesis sentence")).toBeInTheDocument();
  });

  it("shows missing Cicero inputs without crashing sparse workspaces", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Absorption Gap/);

    fireEvent.click(screen.getByRole("button", { name: /Beats No artifact yet/i }));

    await waitFor(() => expect(screen.getByText("Missing inputs")).toBeInTheDocument());
    expect(screen.getByText(/Create or load Beats/)).toBeInTheDocument();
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

    expect(await screen.findByRole("article", { name: "Beats workspace" })).toBeInTheDocument();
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

  it("surfaces voice rule violations in the draft canvas", async () => {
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

    const panel = await screen.findByRole("region", { name: "Voice & rules" });
    await waitFor(() => expect(within(panel).getByText("2 violations")).toBeInTheDocument());
    expect(within(panel).getByText("unlock value")).toBeInTheDocument();
    expect(within(panel).getAllByText(/00_Context\/ai-tells\.md/).length).toBeGreaterThan(0);
  });

  it("applies learned voice suggestions to thesis-local voice rules", async () => {
    const initial = inventoryWithFiles([
      file("workspace-thesis/draft.md", "# Draft\n\nThis is important for operators.", 42),
      file(
        "workspace-thesis/DECISIONS.md",
        "# Decisions\n\n## 2026-06-23T10:00:00Z - Draft\n\n- Decision: Accepted draft edit.\n- Why: Local draft proposal accepted in Topos.\n- Original: This is really very important for operators.\n- Replacement: This is important for operators.\n",
        43
      )
    ]);
    const saved = inventoryWithFiles([
      ...initial.files,
      file("workspace-thesis/voice-rules.md", '# Voice Rules\n\n## Learned from accepted edits\n\n- Avoid "really very"; prefer "important".', 44)
    ]);
    const fakeCommands = commands({
      loadAppState: vi.fn().mockResolvedValue({
        workspacePath: "/tmp/topos",
        lastThesisId: "workspace-thesis",
        lastStage: "draft"
      }),
      scanWorkspace: vi.fn().mockResolvedValue(initial),
      saveStageArtifact: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    const panel = await screen.findByRole("region", { name: "Voice & rules" });
    expect(await within(panel).findByText("Learned voice")).toBeInTheDocument();
    expect(within(panel).getByText(/Avoid "really very"/)).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: "Apply voice learning" }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith(
        "workspace-thesis",
        "workspace-thesis/voice-rules.md",
        undefined,
        expect.stringContaining('- Avoid "really very"; prefer "important".')
      )
    );
  });

  it("surfaces the voice rule signal on the eval stage", async () => {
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

    const panel = await screen.findByRole("region", { name: "Eval voice signal" });
    expect(within(panel).getByText("1 violation")).toBeInTheDocument();
    expect(within(panel).getByText("seamless")).toBeInTheDocument();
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

  it("renders a read-only block workspace summary for the selected thesis", async () => {
    render(<App commands={commands()} />);
    await openSampleThesis(/Operator's Moment/);

    const panel = await screen.findByRole("complementary", { name: "Block workspace" });
    expect(within(panel).getByText("Block workspace")).toBeInTheDocument();
    expect(within(panel).getByText("Spine coverage")).toBeInTheDocument();
    expect(within(panel).getAllByText("thesis").length).toBeGreaterThan(0);
    expect(within(panel).getAllByText("evidence").length).toBeGreaterThan(0);
  });

  it("creates and saves stage blocks through the command boundary", async () => {
    const initial = inventoryWithFiles([file("workspace-thesis/capture.md", "# Capture\n\nExisting note.", 42)]);
    const saved = inventoryWithFiles([
      file("workspace-thesis/capture.md", "# Capture\n\nExisting note.\n\n## Context\n\nNew block.", 43),
      file("workspace-thesis/DECISIONS.md", "# Decisions\n\n- Decision: Updated block workspace.")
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

    const panel = await screen.findByRole("complementary", { name: "Block workspace" });
    const composer = screen.getByRole("form", { name: "Cicero chat composer" });
    fireEvent.change(within(composer).getByLabelText("Message Cicero"), {
      target: { value: "New block that starts inside Topos." }
    });
    fireEvent.click(within(composer).getByRole("button", { name: "Add block" }));

    expect(within(panel).getByText("Unsaved blocks")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Save blocks" }));

    await waitFor(() =>
      expect(fakeCommands.saveStageArtifact).toHaveBeenCalledWith(
        "workspace-thesis",
        "workspace-thesis/capture.md",
        42,
        expect.stringContaining("New block that starts inside Topos.")
      )
    );
    expect(fakeCommands.appendDecision).toHaveBeenCalledWith(
      "workspace-thesis",
      "blocks",
      "Updated block workspace.",
      "Stage-native block changes were approved inside Topos."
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
        lastStage: "capture",
        ciceroProvider: "openai",
        ciceroModel: "gpt-4.1-mini",
        ciceroApiKey: "sk-local-test"
      }),
      saveStageArtifact: vi.fn().mockResolvedValue(saved),
      appendDecision: vi.fn().mockResolvedValue(saved)
    });

    render(<App commands={fakeCommands} />);

    fireEvent.click(await screen.findByRole("button", { name: "Setup" }));
    expect(await screen.findByText("Provider missing")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Provider"), { target: { value: "openai" } });
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-local-test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save provider" }));

    await waitFor(() => expect(fakeCommands.saveAgentSettings).toHaveBeenCalledWith("openai", "gpt-4.1-mini", "sk-local-test"));
    await openSampleThesis(/workspace-thesis/i);
    fireEvent.change(screen.getByLabelText("Message Cicero"), { target: { value: "Promote this into proof." } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText(/Cicero is working the .* stage/)).toBeInTheDocument();
    const proposalPanel = await screen.findByRole("region", { name: "Review proposals" });
    const acceptButton = within(proposalPanel).getAllByRole("button", { name: "Accept proposal" })[0];
    await waitFor(() => expect(acceptButton).not.toBeDisabled());
    fireEvent.click(acceptButton);

    await waitFor(() => expect(fakeCommands.saveStageArtifact).toHaveBeenCalled());
    expect(fakeCommands.appendDecision).toHaveBeenCalledWith(
      "workspace-thesis",
      "blocks",
      expect.stringContaining("Accepted Cicero proposal"),
      expect.any(String)
    );
  });

  it("surfaces low-confidence block diagnostics without replacing the stage workbench", async () => {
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
    const panel = await screen.findByRole("complementary", { name: "Block workspace" });
    expect(within(panel).getByText("Diagnostics")).toBeInTheDocument();
    expect(within(panel).getByText(/Low-confidence block/)).toBeInTheDocument();
  });

  it("keeps the eval runner primary while the block workspace stays auxiliary", async () => {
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
    expect(await screen.findByRole("complementary", { name: "Block workspace" })).toBeInTheDocument();
  });
});

function commands(overrides: Partial<ToposCommands> = {}): ToposCommands {
  return {
    chooseWorkspace: vi.fn().mockRejectedValue(new Error("not configured")),
    scanWorkspace: vi.fn().mockRejectedValue(new Error("not configured")),
    createPaper: vi.fn().mockRejectedValue(new Error("not configured")),
    saveDraft: vi.fn().mockRejectedValue(new Error("not configured")),
    saveStageArtifact: vi.fn().mockRejectedValue(new Error("not configured")),
    appendDecision: vi.fn().mockRejectedValue(new Error("not configured")),
    loadAppState: vi.fn().mockResolvedValue({}),
    saveSelection: vi.fn().mockResolvedValue({}),
    saveAgentSettings: vi.fn().mockResolvedValue({}),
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
