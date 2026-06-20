import { invoke } from "@tauri-apps/api/core";

import type { AppState, WorkspaceInventory } from "./domain/scan";

export interface ToposCommands {
  chooseWorkspace(): Promise<WorkspaceInventory>;
  scanWorkspace(): Promise<WorkspaceInventory>;
  createPaper(workingTitle: string): Promise<WorkspaceInventory>;
  saveDraft(
    thesisFolder: string,
    relativePath: string | undefined,
    expectedModifiedAt: number | undefined,
    content: string
  ): Promise<WorkspaceInventory>;
  saveStageArtifact(
    thesisFolder: string,
    relativePath: string,
    expectedModifiedAt: number | undefined,
    content: string
  ): Promise<WorkspaceInventory>;
  appendDecision(
    thesisFolder: string,
    stage: string,
    decision: string,
    why: string,
    original?: string,
    replacement?: string
  ): Promise<WorkspaceInventory>;
  loadAppState(): Promise<AppState>;
  saveSelection(thesisId?: string, stage?: string): Promise<AppState>;
  saveAgentSettings(provider: string, model: string, apiKey: string): Promise<AppState>;
  clearWorkspace(): Promise<AppState>;
}

export const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);

async function invokeOrThrow<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauriRuntime()) {
    throw new Error("Topos desktop commands are only available inside Tauri.");
  }

  return invoke<T>(command, args);
}

export const tauriCommands: ToposCommands = {
  chooseWorkspace: () => invokeOrThrow<WorkspaceInventory>("choose_workspace"),
  scanWorkspace: () => invokeOrThrow<WorkspaceInventory>("scan_workspace"),
  createPaper: (workingTitle) =>
    invokeOrThrow<WorkspaceInventory>("create_paper", {
      workingTitle
    }),
  saveDraft: (thesisFolder, relativePath, expectedModifiedAt, content) =>
    invokeOrThrow<WorkspaceInventory>("save_draft", {
      thesisFolder,
      relativePath,
      expectedModifiedAt,
      content
    }),
  saveStageArtifact: (thesisFolder, relativePath, expectedModifiedAt, content) =>
    invokeOrThrow<WorkspaceInventory>("save_stage_artifact", {
      thesisFolder,
      relativePath,
      expectedModifiedAt,
      content
    }),
  appendDecision: (thesisFolder, stage, decision, why, original, replacement) =>
    invokeOrThrow<WorkspaceInventory>("append_decision", {
      thesisFolder,
      stage,
      decision,
      why,
      original,
      replacement
    }),
  loadAppState: async () => {
    if (!isTauriRuntime()) return {};
    return invoke<AppState>("load_app_state");
  },
  saveSelection: async (thesisId?: string, stage?: string) => {
    if (!isTauriRuntime()) return { lastThesisId: thesisId, lastStage: stage };
    return invoke<AppState>("save_selection", { thesisId, stage });
  },
  saveAgentSettings: async (provider: string, model: string, apiKey: string) => {
    if (!isTauriRuntime()) {
      return {
        ciceroProvider: provider,
        ciceroModel: model,
        ciceroApiKey: apiKey
      };
    }
    return invoke<AppState>("save_agent_settings", { provider, model, apiKey });
  },
  clearWorkspace: async () => {
    if (!isTauriRuntime()) return {};
    return invoke<AppState>("clear_workspace");
  }
};
