import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { App } from "../src/App";
import type { ToposCommands } from "../src/tauri";
import type { WorkspaceInventory } from "../src/domain/scan";

describe("App", () => {
  it("renders sample theses before a workspace is selected", async () => {
    render(<App commands={commands()} />);

    expect(await screen.findByText("Thesis Portfolio")).toBeInTheDocument();
    expect(screen.getAllByText("Operator's Moment").length).toBeGreaterThan(0);
    expect(screen.getByText("sample://topos")).toBeInTheDocument();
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

    expect(await screen.findByText("Cicero")).toBeInTheDocument();
    expect(screen.getByText("Stage counsel")).toBeInTheDocument();
    expect(screen.getByText("Future wrapper")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Proof No artifact yet/i }));

    await waitFor(() => expect(screen.getByText("Build the proof dossier around the spine and locked beats.")).toBeInTheDocument());
    expect(screen.getByText("Inputs in use")).toBeInTheDocument();
  });

  it("shows missing Cicero inputs without crashing sparse workspaces", async () => {
    render(<App commands={commands()} />);

    fireEvent.click(screen.getByRole("button", { name: /Beats No artifact yet/i }));

    await waitFor(() => expect(screen.getByText("Missing inputs")).toBeInTheDocument());
    expect(screen.getByText(/Create or load Beats/)).toBeInTheDocument();
  });
});

function commands(overrides: Partial<ToposCommands> = {}): ToposCommands {
  return {
    chooseWorkspace: vi.fn().mockRejectedValue(new Error("not configured")),
    scanWorkspace: vi.fn().mockRejectedValue(new Error("not configured")),
    loadAppState: vi.fn().mockResolvedValue({}),
    saveSelection: vi.fn().mockResolvedValue({}),
    clearWorkspace: vi.fn().mockResolvedValue({}),
    ...overrides
  };
}

function inventoryFor(folder: string, content: string): WorkspaceInventory {
  return {
    workspacePath: "/tmp/topos",
    diagnostics: [],
    files: [
      {
        id: `${folder}/premise.md`,
        relativePath: `${folder}/premise.md`,
        name: "premise.md",
        directory: folder,
        sizeBytes: content.length,
        content
      }
    ],
    summary: {
      workspaceName: "Loaded Workspace",
      workspacePath: "/tmp/topos",
      filesRead: 1,
      skippedFiles: 0,
      totalBytes: content.length,
      scannedAt: "2026-06-17T12:00:00.000Z"
    }
  };
}
