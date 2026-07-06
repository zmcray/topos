import { invoke } from "@tauri-apps/api/core";

import type { AppState, WorkspaceInventory } from "./domain/scan";

export interface CiceroProviderOutput {
  text: string;
}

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
  saveStageArtifacts(
    thesisFolder: string,
    writes: Array<{ relativePath: string; expectedModifiedAt?: number; content: string }>,
    stage: string,
    decision: string,
    why: string,
    original?: string,
    replacement?: string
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
  loadReviewState(): Promise<string>;
  saveReviewState(raw: string): Promise<void>;
  loadSessionState(): Promise<string>;
  saveSessionState(raw: string): Promise<void>;
  saveSelection(thesisId?: string, stage?: string): Promise<AppState>;
  saveAgentSettings(provider: string, model: string, apiKey: string): Promise<AppState>;
  runCiceroProvider(provider: string, model: string, prompt: string): Promise<CiceroProviderOutput>;
  importDocuments(thesisFolder: string): Promise<WorkspaceInventory>;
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
  saveStageArtifacts: (thesisFolder, writes, stage, decision, why, original, replacement) =>
    invokeOrThrow<WorkspaceInventory>("save_stage_artifacts", {
      thesisFolder,
      writes,
      stage,
      decision,
      why,
      original,
      replacement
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
  loadReviewState: async () => {
    if (!isTauriRuntime()) return "{}";
    return invoke<string>("load_review_state");
  },
  saveReviewState: async (raw: string) => {
    if (!isTauriRuntime()) return;
    await invoke("save_review_state", { raw });
  },
  loadSessionState: async () => {
    if (!isTauriRuntime()) return "{}";
    return invoke<string>("load_session_state");
  },
  saveSessionState: async (raw: string) => {
    if (!isTauriRuntime()) return;
    await invoke("save_session_state", { raw });
  },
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
  runCiceroProvider: async (provider: string, model: string, prompt: string) => {
    if (!isTauriRuntime()) {
      return {
        text: `Claude Code preview is only available in the desktop app.\n\n${prompt.slice(0, 1200)}`
      };
    }
    return invoke<CiceroProviderOutput>("run_cicero_provider", { provider, model, prompt });
  },
  importDocuments: (thesisFolder: string) =>
    invokeOrThrow<WorkspaceInventory>("import_documents", {
      thesisFolder
    }),
  clearWorkspace: async () => {
    if (!isTauriRuntime()) return {};
    return invoke<AppState>("clear_workspace");
  }
};
