import {
  AlertTriangle,
  Check,
  ChevronRight,
  FolderOpen,
  Gauge,
  PanelLeft,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings,
  Sparkles,
  StickyNote,
  Upload,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import toposIconUrl from "./assets/brand/topos-icon.svg";
import { MarkdownEditor } from "./components/MarkdownEditor";
import { sampleInventory } from "./sample-data";
import {
  ARGUMENT_ROLES,
  ARGUMENT_ROLE_LABELS,
  BLOCK_EDIT_STAGES,
  SPINE_SLOT_LABELS,
  SPINE_SLOT_KEYS,
  buildBlockWorkspaceFromBlocks,
  buildBlockWorkspace,
  buildCanonicalStageWrites,
  createStageBlock,
  defaultRoleForStage,
  updateStageBlockAssignment,
  type ArgumentRole,
  type BlockEditStage,
  type BlockWorkspace,
  type SpineSlotKey,
  type StageBlock
} from "./domain/blocks";
import { buildCiceroStageContext, type CiceroStageContext } from "./domain/cicero";
import {
  CICERO_CLAUDE_CODE_DEFAULT_MODEL,
  CICERO_CLAUDE_CODE_PROVIDER,
  applyCiceroActionProposal,
  buildCiceroChatTurn,
  buildCiceroProviderPrompt,
  buildCiceroProviderState,
  isClaudeCodeProvider,
  type CiceroActionProposal,
  type CiceroProviderState
} from "./domain/cicero-live";
import { buildCorpusFewShotContext, type CorpusFewShotContext } from "./domain/corpus";
import { buildAcceptedEditDecision, type AcceptedEditDecision, type ParsedDecision } from "./domain/decisions";
import {
  applyDraftProposal,
  buildDraftCanvasState,
  createTighteningProposal,
  draftWordCount,
  insertDraftNote,
  type DraftCanvasState,
  type DraftProposal,
  type DraftSelection
} from "./domain/draft";
import { buildEvalRun, type EvalRun } from "./domain/evaluation";
import {
  buildVoiceLearningLoop,
  buildVoiceLearningWrite,
  buildVoiceRulesHarness,
  type VoiceLearningLoop,
  type VoiceRulesHarness
} from "./domain/rules";
import { buildResearchAutomation, type ResearchAutomation } from "./domain/research";
import { buildThesisOverlaps, type ThesisOverlap } from "./domain/overlap";
import { STAGE_LABELS, STAGES, type ParsedWorkspace, type StageKey, type Thesis, parseWorkspaceInventory } from "./domain/topos";
import type { AppState, ScanDiagnostic, WorkspaceInventory } from "./domain/scan";
import { type ToposCommands, tauriCommands } from "./tauri";

interface AppProps {
  commands?: ToposCommands;
}

interface AppError {
  code: string;
  message: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "cicero";
  text: string;
  streaming?: boolean;
}

type BlockSaveStatus = "idle" | "dirty" | "saving" | "saved";
type AppScreen = "workspace" | "cicero-setup";

export function App({ commands = tauriCommands }: AppProps) {
  const [inventory, setInventory] = useState<WorkspaceInventory>(sampleInventory);
  const [appState, setAppState] = useState<AppState>({});
  const [activeScreen, setActiveScreen] = useState<AppScreen>("workspace");
  const [selectedThesisId, setSelectedThesisId] = useState<string>();
  const [selectedStage, setSelectedStage] = useState<StageKey>("capture");
  const [railStageFilter, setRailStageFilter] = useState<StageKey | "all">("all");
  const [stageNotice, setStageNotice] = useState<{ requested: StageKey; fallback: StageKey }>();
  const [isRailCollapsed, setIsRailCollapsed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<AppError>();
  const [editableBlocks, setEditableBlocks] = useState<StageBlock[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string>();
  const [blockSaveStatus, setBlockSaveStatus] = useState<BlockSaveStatus>("idle");
  const [blockSaveError, setBlockSaveError] = useState<AppError>();
  const [ciceroProvider, setCiceroProvider] = useState(CICERO_CLAUDE_CODE_PROVIDER);
  const [ciceroModel, setCiceroModel] = useState(CICERO_CLAUDE_CODE_DEFAULT_MODEL);
  const [ciceroApiKey, setCiceroApiKey] = useState("");
  const [ciceroSettingsStatus, setCiceroSettingsStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [ciceroSettingsError, setCiceroSettingsError] = useState<AppError>();
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [ciceroProposals, setCiceroProposals] = useState<CiceroActionProposal[]>([]);
  const [ciceroError, setCiceroError] = useState<AppError>();
  const [isCiceroStreaming, setIsCiceroStreaming] = useState(false);
  const [researchSaveStatus, setResearchSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [researchSaveError, setResearchSaveError] = useState<AppError>();
  const [captureSaveStatus, setCaptureSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [captureImportStatus, setCaptureImportStatus] = useState<"idle" | "importing" | "imported">("idle");
  const [captureError, setCaptureError] = useState<AppError>();
  const [premiseSaveStatus, setPremiseSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [premiseError, setPremiseError] = useState<AppError>();
  const [focusedSaveStatus, setFocusedSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [focusedError, setFocusedError] = useState<AppError>();

  const workspace = useMemo(() => parseWorkspaceInventory(inventory), [inventory]);
  const railTheses = useMemo(
    () => (railStageFilter === "all" ? workspace.theses : workspace.theses.filter((thesis) => thesis.currentStage === railStageFilter)),
    [railStageFilter, workspace.theses]
  );
  const selectedThesis = workspace.theses.find((thesis) => thesis.id === selectedThesisId);
  const activeStage = selectedThesis?.stageArtifacts.find((artifact) => artifact.stage === selectedStage);
  const ciceroContext = selectedThesis ? buildCiceroStageContext(selectedThesis, selectedStage) : undefined;
  const derivedBlockWorkspace = useMemo(() => (selectedThesis ? buildBlockWorkspace(selectedThesis) : undefined), [selectedThesis]);
  const blockWorkspace = useMemo(
    () =>
      derivedBlockWorkspace
        ? buildBlockWorkspaceFromBlocks(derivedBlockWorkspace.thesisId, editableBlocks, derivedBlockWorkspace.diagnostics)
        : undefined,
    [derivedBlockWorkspace, editableBlocks]
  );
  const ciceroProviderState = useMemo(
    () =>
      buildCiceroProviderState({
        ciceroProvider,
        ciceroModel,
        ciceroApiKey
      }),
    [ciceroApiKey, ciceroModel, ciceroProvider]
  );
  const draftCanvasState = selectedThesis ? buildDraftCanvasState(selectedThesis, workspace.workspacePath) : undefined;
  const persistedDraftText = selectedThesis?.stageArtifacts.find((artifact) => artifact.stage === "draft")?.content ?? "";
  const [draftText, setDraftText] = useState("");
  const [draftSelection, setDraftSelection] = useState<DraftSelection>({ from: 0, to: 0, text: "" });
  const [draftNote, setDraftNote] = useState("tighten this");
  const [draftProposal, setDraftProposal] = useState<DraftProposal>();
  const [draftSaveStatus, setDraftSaveStatus] = useState<"idle" | "dirty" | "saving" | "saved">("idle");
  const [draftError, setDraftError] = useState<AppError>();
  const [decisionStatus, setDecisionStatus] = useState<"idle" | "capturing" | "captured" | "error">("idle");
  const [decisionError, setDecisionError] = useState<AppError>();
  const draftLoadKey = `${selectedThesis?.id ?? "none"}:${selectedStage}:${draftCanvasState?.relativePath ?? "new"}`;
  const voiceRulesHarness = useMemo(
    () => buildVoiceRulesHarness(inventory, selectedStage === "draft" ? draftText : persistedDraftText),
    [draftText, inventory, persistedDraftText, selectedStage]
  );
  const evalRun = useMemo(
    () =>
      selectedThesis
        ? buildEvalRun({
            thesis: selectedThesis,
            voiceRulesHarness,
            workspaceFiles: inventory.files
          })
        : undefined,
    [inventory.files, selectedThesis, voiceRulesHarness]
  );
  const researchAutomation = useMemo(
    () => (selectedThesis && isResearchAutomationStage(selectedStage) ? buildResearchAutomation(selectedThesis) : undefined),
    [selectedStage, selectedThesis]
  );
  const corpusFewShots = useMemo(
    () => (selectedThesis ? buildCorpusFewShotContext(inventory, selectedThesis) : undefined),
    [inventory, selectedThesis]
  );
  const voiceLearning = useMemo(
    () => (selectedThesis && selectedStage === "draft" ? buildVoiceLearningLoop(inventory, selectedThesis) : undefined),
    [inventory, selectedStage, selectedThesis]
  );
  const [voiceLearningStatus, setVoiceLearningStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [voiceLearningError, setVoiceLearningError] = useState<AppError>();
  const [proposalUndo, setProposalUndo] = useState<{ blocks: StageBlock[]; title: string }>();

  useEffect(() => {
    let cancelled = false;

    async function restore() {
      try {
        const restored = await commands.loadAppState();
        if (cancelled) return;
        setAppState(restored);

        if (restored.workspacePath) {
          const scanned = await commands.scanWorkspace();
          if (cancelled) return;
          setInventory(scanned);
        }

        if (restored.lastThesisId) {
          setSelectedThesisId(restored.lastThesisId);
        }

        if (restored.lastStage && STAGES.includes(restored.lastStage as StageKey)) {
          setSelectedStage(restored.lastStage as StageKey);
        }

        const restoredProvider = restored.ciceroProvider ?? CICERO_CLAUDE_CODE_PROVIDER;
        setCiceroProvider(restoredProvider);
        setCiceroModel(restored.ciceroModel ?? CICERO_CLAUDE_CODE_DEFAULT_MODEL);
        setCiceroApiKey(isClaudeCodeProvider(restoredProvider) ? "" : (restored.ciceroApiKey ?? ""));
      } catch (caught) {
        if (!cancelled) setError(normalizeError(caught));
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, [commands]);

  useEffect(() => {
    if (!workspace.theses.length) {
      setSelectedThesisId(undefined);
    }
  }, [workspace.theses.length]);

  useEffect(() => {
    if (!selectedThesis) return;
    if (!selectedThesis.stageArtifacts.some((artifact) => artifact.stage === selectedStage)) {
      setStageNotice({ requested: selectedStage, fallback: selectedThesis.currentStage });
      setSelectedStage(selectedThesis.currentStage);
    }
  }, [selectedStage, selectedThesis]);

  useEffect(() => {
    if (selectedStage !== "draft" || !draftCanvasState) return;

    setDraftText(draftCanvasState.content);
    setDraftSelection({ from: 0, to: 0, text: "" });
    setDraftProposal(undefined);
    setDraftSaveStatus("idle");
    setDraftError(undefined);
    setDecisionStatus("idle");
    setDecisionError(undefined);
  }, [draftLoadKey, selectedStage]);

  useEffect(() => {
    const nextBlocks = derivedBlockWorkspace?.blocks ?? [];
    setEditableBlocks(nextBlocks);
    setSelectedBlockId(nextBlocks[0]?.id);
    setBlockSaveStatus("idle");
    setBlockSaveError(undefined);
    setCiceroProposals([]);
  }, [derivedBlockWorkspace?.thesisId, inventory.summary.scannedAt, inventory.files.length]);

  useEffect(() => {
    setProposalUndo(undefined);
  }, [derivedBlockWorkspace?.thesisId]);

  useEffect(() => {
    setCaptureSaveStatus("idle");
    setCaptureImportStatus("idle");
    setCaptureError(undefined);
    setPremiseSaveStatus("idle");
    setPremiseError(undefined);
    setFocusedSaveStatus("idle");
    setFocusedError(undefined);
  }, [selectedStage, selectedThesis?.id]);

  async function chooseWorkspace() {
    setIsLoading(true);
    setError(undefined);
    try {
      const nextInventory = await commands.chooseWorkspace();
      setInventory(nextInventory);
      setActiveScreen("workspace");
      setSelectedThesisId(undefined);
      setSelectedStage("capture");
      setAppState({ workspacePath: nextInventory.workspacePath });
    } catch (caught) {
      const normalized = normalizeError(caught);
      if (normalized.code !== "WorkspaceSelectionCanceled") {
        setError(normalized);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshWorkspace() {
    setIsLoading(true);
    setError(undefined);
    try {
      setInventory(await commands.scanWorkspace());
    } catch (caught) {
      setError(normalizeError(caught));
    } finally {
      setIsLoading(false);
    }
  }

  async function createPaper() {
    const workingTitle = window.prompt("Working title");
    if (!workingTitle?.trim()) return;

    setIsLoading(true);
    setError(undefined);
    try {
      const nextInventory = await commands.createPaper(workingTitle.trim());
      const nextWorkspace = parseWorkspaceInventory(nextInventory);
      const createdThesis = findCreatedThesis(nextWorkspace, workingTitle);
      setInventory(nextInventory);
      setSelectedThesisId(createdThesis?.id);
      setSelectedStage("capture");
      if (createdThesis) {
        setAppState(await commands.saveSelection(createdThesis.id, "capture"));
      }
    } catch (caught) {
      setError(normalizeError(caught));
    } finally {
      setIsLoading(false);
    }
  }

  async function clearWorkspace() {
    setIsLoading(true);
    setError(undefined);
    try {
      const nextState = await commands.clearWorkspace();
      setAppState(nextState);
      setInventory(sampleInventory);
      setActiveScreen("workspace");
      setSelectedThesisId(undefined);
      setSelectedStage("capture");
    } catch (caught) {
      setError(normalizeError(caught));
    } finally {
      setIsLoading(false);
    }
  }

  async function selectThesis(thesis: Thesis) {
    setActiveScreen("workspace");
    setStageNotice(undefined);
    setSelectedThesisId(thesis.id);
    setSelectedStage(thesis.currentStage);
    setAppState(await commands.saveSelection(thesis.id, thesis.currentStage));
  }

  async function showHome() {
    setActiveScreen("workspace");
    setSelectedThesisId(undefined);
    setSelectedStage("capture");
    setAppState(await commands.saveSelection(undefined, undefined));
  }

  function showCiceroSetup() {
    setActiveScreen("cicero-setup");
  }

  async function selectStage(stage: StageKey) {
    setStageNotice(undefined);
    setSelectedStage(stage);
    if (selectedThesis) {
      setAppState(await commands.saveSelection(selectedThesis.id, stage));
    }
  }

  function updateDraftText(value: string) {
    setDraftText(value);
    setDraftSaveStatus("dirty");
    setDraftError(undefined);
    setDecisionStatus("idle");
    setDecisionError(undefined);
  }

  function addDraftNote() {
    const nextText = insertDraftNote(draftText, draftSelection, draftNote);
    if (nextText === draftText) return;
    updateDraftText(nextText);
    setDraftProposal(undefined);
  }

  function proposeDraftEdit() {
    try {
      setDraftProposal(createTighteningProposal(draftText, draftSelection));
      setDraftError(undefined);
      setDecisionStatus("idle");
      setDecisionError(undefined);
    } catch (caught) {
      setDraftError(normalizeError(caught));
    }
  }

  function acceptDraftProposal() {
    if (!draftProposal) return;
    try {
      const nextText = applyDraftProposal(draftText, draftProposal, "accept");
      const decision = buildAcceptedEditDecision("draft", {
        original: draftProposal.original,
        replacement: draftProposal.replacement
      });
      updateDraftText(nextText);
      setDraftProposal(undefined);
      if (decision && selectedThesis && draftCanvasState?.writable) {
        void captureDecision(selectedThesis.folder, decision);
      }
    } catch (caught) {
      setDraftError(normalizeError(caught));
    }
  }

  function rejectDraftProposal() {
    if (!draftProposal) return;
    setDraftText(applyDraftProposal(draftText, draftProposal, "reject"));
    setDraftProposal(undefined);
    setDecisionStatus("idle");
    setDecisionError(undefined);
  }

  async function captureDecision(thesisFolder: string, decision: AcceptedEditDecision) {
    setDecisionStatus("capturing");
    setDecisionError(undefined);
    try {
      const nextInventory = await commands.appendDecision(
        thesisFolder,
        decision.stage,
        decision.decision,
        decision.why,
        decision.original,
        decision.replacement
      );
      setInventory(nextInventory);
      setDecisionStatus("captured");
    } catch (caught) {
      setDecisionError(normalizeError(caught));
      setDecisionStatus("error");
    }
  }

  async function applyVoiceLearning() {
    if (!selectedThesis || !voiceLearning?.suggestions.length || voiceLearningStatus === "saving") return;

    setVoiceLearningStatus("saving");
    setVoiceLearningError(undefined);
    try {
      const write = buildVoiceLearningWrite(inventory, selectedThesis, voiceLearning.suggestions);
      if (!write) {
        setVoiceLearningStatus("idle");
        return;
      }
      await commands.saveStageArtifact(selectedThesis.folder, write.relativePath, write.expectedModifiedAt, write.content);
      setInventory(
        await commands.appendDecision(
          selectedThesis.folder,
          "draft",
          "Applied learned voice rules.",
          "Accepted-edit patterns were promoted into voice-rules.md."
        )
      );
      setVoiceLearningStatus("saved");
    } catch (caught) {
      setVoiceLearningError(normalizeError(caught));
      setVoiceLearningStatus("idle");
    }
  }

  async function markStageReviewed(stage: StageKey) {
    if (!selectedThesis) return;
    const artifact = selectedThesis.stageArtifacts.find((candidate) => candidate.stage === stage);
    if (!artifact?.exists || !artifact.relativePath || artifact.content === undefined) return;
    try {
      // Re-saving unchanged content bumps the file's mtime past its upstream
      // stages, which is exactly what "reviewed after the upstream change" means
      // in the timestamp-derived review model.
      setInventory(await commands.saveStageArtifact(selectedThesis.folder, artifact.relativePath, artifact.modifiedAt, artifact.content));
    } catch (caught) {
      setError(normalizeError(caught));
    }
  }

  async function saveDraft() {
    if (!selectedThesis || !draftCanvasState?.writable || draftSaveStatus === "saving") return;

    setDraftSaveStatus("saving");
    setDraftError(undefined);
    try {
      const nextInventory = await commands.saveDraft(
        selectedThesis.folder,
        draftCanvasState.relativePath,
        draftCanvasState.modifiedAt,
        draftText
      );
      setInventory(nextInventory);
      setDraftSaveStatus("saved");
    } catch (caught) {
      setDraftError(normalizeError(caught));
      setDraftSaveStatus("dirty");
    }
  }

  function createBlock(input: { stage: BlockEditStage; argumentRole: ArgumentRole; spineSlot?: SpineSlotKey; content: string }) {
    if (!selectedThesis) return;
    try {
      const block = createStageBlock(selectedThesis, input);
      setEditableBlocks((blocks) => [...blocks, { ...block, order: blocks.length + 1 }]);
      setSelectedBlockId(block.id);
      setBlockSaveStatus("dirty");
      setBlockSaveError(undefined);
    } catch (caught) {
      setBlockSaveError(normalizeError(caught));
    }
  }

  function updateBlock(blockId: string, input: { stage?: BlockEditStage; argumentRole?: ArgumentRole; spineSlot?: SpineSlotKey; content?: string }) {
    try {
      setEditableBlocks((blocks) => blocks.map((block) => (block.id === blockId ? updateStageBlockAssignment(block, input) : block)));
      setBlockSaveStatus("dirty");
      setBlockSaveError(undefined);
    } catch (caught) {
      setBlockSaveError(normalizeError(caught));
    }
  }

  async function saveBlocks(
    blocks = editableBlocks,
    decision = "Updated block workspace.",
    why = "Stage-native block changes were approved inside Topos.",
    edit?: { original?: string; replacement?: string }
  ) {
    if (!selectedThesis || blockSaveStatus === "saving") return false;

    setBlockSaveStatus("saving");
    setBlockSaveError(undefined);
    try {
      const writes = buildCanonicalStageWrites(selectedThesis, blocks);
      let nextInventory = inventory;
      for (const write of writes) {
        nextInventory = await commands.saveStageArtifact(selectedThesis.folder, write.relativePath, write.expectedModifiedAt, write.content);
      }
      nextInventory = await commands.appendDecision(selectedThesis.folder, "blocks", decision, why, edit?.original, edit?.replacement);
      setInventory(nextInventory);
      setEditableBlocks(blocks);
      setBlockSaveStatus("saved");
      return true;
    } catch (caught) {
      setBlockSaveError(normalizeError(caught));
      setBlockSaveStatus("dirty");
      return false;
    }
  }

  async function captureThought(content: string) {
    if (!selectedThesis || captureSaveStatus === "saving") return;

    setCaptureSaveStatus("saving");
    setCaptureError(undefined);
    try {
      const captureArtifact = selectedThesis.stageArtifacts.find((artifact) => artifact.stage === "capture");
      const relativePath = captureArtifact?.relativePath ?? `${selectedThesis.folder}/capture.md`;
      const nextContent = appendCaptureEntry(captureArtifact?.content, content);
      setInventory(await commands.saveStageArtifact(selectedThesis.folder, relativePath, captureArtifact?.modifiedAt, nextContent));
      setCaptureSaveStatus("saved");
    } catch (caught) {
      setCaptureError(normalizeError(caught));
      setCaptureSaveStatus("idle");
    }
  }

  async function savePremise(content: string) {
    if (!selectedThesis || premiseSaveStatus === "saving") return;

    setPremiseSaveStatus("saving");
    setPremiseError(undefined);
    try {
      const block = createStageBlock(selectedThesis, {
        stage: "premise",
        argumentRole: "thesis",
        content
      });
      const retainedBlocks = editableBlocks.filter((candidate) => candidate.stage !== "premise");
      const nextBlocks = [...retainedBlocks, { ...block, order: retainedBlocks.length + 1 }];
      setEditableBlocks(nextBlocks);
      setSelectedBlockId(block.id);
      const previous = selectedThesis.stageArtifacts.find((artifact) => artifact.stage === "premise");
      const saved = await saveBlocks(nextBlocks, "Landed premise.", "The one-to-two sentence argument was saved in Topos.", {
        original: previous?.exists ? compactDecisionText(previous.content) : undefined,
        replacement: compactDecisionText(content)
      });
      setPremiseSaveStatus(saved ? "saved" : "idle");
    } catch (caught) {
      setPremiseError(normalizeError(caught));
      setPremiseSaveStatus("idle");
    }
  }

  async function saveFocusedStage(stage: StageKey, content: string) {
    if (!selectedThesis || !isEditableStage(stage) || focusedSaveStatus === "saving") return;

    setFocusedSaveStatus("saving");
    setFocusedError(undefined);
    try {
      const block = createStageBlock(selectedThesis, {
        stage,
        argumentRole: defaultRoleForStage(stage),
        content
      });
      const retainedBlocks = editableBlocks.filter((candidate) => candidate.stage !== stage);
      const nextBlocks = [...retainedBlocks, { ...block, order: retainedBlocks.length + 1 }];
      setEditableBlocks(nextBlocks);
      setSelectedBlockId(block.id);
      const previous = selectedThesis.stageArtifacts.find((artifact) => artifact.stage === stage);
      const saved = await saveBlocks(nextBlocks, `Updated ${STAGE_LABELS[stage]}.`, `${STAGE_LABELS[stage]} was saved from the focused stage surface.`, {
        original: previous?.exists ? compactDecisionText(previous.content) : undefined,
        replacement: compactDecisionText(content)
      });
      setFocusedSaveStatus(saved ? "saved" : "idle");
    } catch (caught) {
      setFocusedError(normalizeError(caught));
      setFocusedSaveStatus("idle");
    }
  }

  async function importCaptureDocuments() {
    if (!selectedThesis || captureImportStatus === "importing") return;

    setCaptureImportStatus("importing");
    setCaptureError(undefined);
    try {
      setInventory(await commands.importDocuments(selectedThesis.folder));
      setCaptureImportStatus("imported");
    } catch (caught) {
      const normalized = normalizeError(caught);
      if (normalized.code !== "DocumentImportCanceled") {
        setCaptureError(normalized);
      }
      setCaptureImportStatus("idle");
    }
  }

  async function saveResearchBrief() {
    if (!selectedThesis || !researchAutomation?.available || researchSaveStatus === "saving") return;

    setResearchSaveStatus("saving");
    setResearchSaveError(undefined);
    try {
      let nextInventory = await commands.saveStageArtifact(
        selectedThesis.folder,
        researchAutomation.targetRelativePath,
        researchAutomation.expectedModifiedAt,
        researchAutomation.briefMarkdown
      );
      nextInventory = await commands.appendDecision(
        selectedThesis.folder,
        "research",
        "Generated proof-dossier research brief.",
        "Topos derived local research-for, research-against, verification, and source-intake tasks from the thesis context."
      );
      setInventory(nextInventory);
      setResearchSaveStatus("saved");
    } catch (caught) {
      setResearchSaveError(normalizeError(caught));
      setResearchSaveStatus("idle");
    }
  }

  async function saveCiceroSettings() {
    setCiceroSettingsStatus("saving");
    setCiceroSettingsError(undefined);
    try {
      const provider = CICERO_CLAUDE_CODE_PROVIDER;
      const model = ciceroModel.trim() || CICERO_CLAUDE_CODE_DEFAULT_MODEL;
      const apiKey = "";
      const nextState = await commands.saveAgentSettings(provider, model, apiKey);
      setAppState(nextState);
      setCiceroProvider(nextState.ciceroProvider ?? provider);
      setCiceroModel(nextState.ciceroModel ?? model);
      setCiceroApiKey(isClaudeCodeProvider(nextState.ciceroProvider ?? provider) ? "" : (nextState.ciceroApiKey ?? apiKey));
      setCiceroSettingsStatus("saved");
    } catch (caught) {
      setCiceroSettingsError(normalizeError(caught));
      setCiceroSettingsStatus("idle");
    }
  }

  function updateCiceroProvider(provider: string) {
    setCiceroProvider(provider);
    if (isClaudeCodeProvider(provider)) {
      setCiceroModel((current) => current.trim() && current !== "gpt-4.1-mini" ? current : CICERO_CLAUDE_CODE_DEFAULT_MODEL);
      setCiceroApiKey("");
    }
  }

  async function sendCiceroMessage(message: string) {
    if (!selectedThesis || !blockWorkspace || !ciceroContext || isCiceroStreaming) return;
    if (ciceroProviderState.status === "blocked") {
      setCiceroError({ code: "CiceroProviderMissing", message: ciceroProviderState.message });
      return;
    }

    const turn = buildCiceroChatTurn({
      thesis: selectedThesis,
      workspace: blockWorkspace,
      context: ciceroContext,
      corpusFewShots,
      selectedBlockId,
      message
    });
    const prompt = buildCiceroProviderPrompt({
      thesis: selectedThesis,
      workspace: blockWorkspace,
      context: ciceroContext,
      corpusFewShots,
      selectedBlockId,
      message
    });
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: message
    };
    const ciceroMessageId = `cicero-${Date.now()}`;
    setChatMessages((messages) => [
      ...messages,
      userMessage,
      {
        id: ciceroMessageId,
        role: "cicero",
        text: "",
        streaming: true
      }
    ]);
    setCiceroProposals(turn.proposals);
    setCiceroError(undefined);
    setIsCiceroStreaming(true);

    if (isClaudeCodeProvider(ciceroProviderState.provider)) {
      try {
        const response = await commands.runCiceroProvider(
          CICERO_CLAUDE_CODE_PROVIDER,
          ciceroProviderState.model ?? CICERO_CLAUDE_CODE_DEFAULT_MODEL,
          prompt
        );
        streamCiceroText(ciceroMessageId, response.text);
      } catch (caught) {
        setCiceroError(normalizeError(caught));
        setChatMessages((messages) =>
          messages.map((candidate) =>
            candidate.id === ciceroMessageId
              ? {
                  ...candidate,
                  text: "Claude Code did not return a response.",
                  streaming: false
                }
              : candidate
          )
        );
        setIsCiceroStreaming(false);
      }
      return;
    }

    streamCiceroText(ciceroMessageId, turn.text);
  }

  function streamCiceroText(ciceroMessageId: string, text: string) {
    const chunks = chunkText(text, 64);
    chunks.forEach((chunk, index) => {
      window.setTimeout(() => {
        setChatMessages((messages) =>
          messages.map((candidate) =>
            candidate.id === ciceroMessageId
              ? {
                  ...candidate,
                  text: `${candidate.text}${chunk}`,
                  streaming: index < chunks.length - 1
                }
              : candidate
          )
        );
        if (index === chunks.length - 1) {
          setIsCiceroStreaming(false);
        }
      }, index * 20);
    });
  }

  async function acceptCiceroProposal(proposal: CiceroActionProposal) {
    const previousBlocks = editableBlocks;
    const sourceBlock = editableBlocks.find((block) => block.id === proposal.sourceBlockId);
    const nextBlocks = applyCiceroActionProposal(editableBlocks, proposal);
    const changedBlock = nextBlocks.find((block) => block.id === proposal.sourceBlockId);
    setEditableBlocks(nextBlocks);
    setCiceroProposals((proposals) => proposals.filter((candidate) => candidate.id !== proposal.id));
    const saved = await saveBlocks(nextBlocks, `Accepted Cicero proposal: ${proposal.title}.`, proposal.rationale, {
      original: sourceBlock ? describeBlockForDecision(sourceBlock) : undefined,
      replacement: changedBlock ? describeBlockForDecision(changedBlock) : proposal.content
    });
    if (saved) {
      setProposalUndo({ blocks: previousBlocks, title: proposal.title });
    }
  }

  async function undoLastProposal() {
    if (!proposalUndo) return;
    const saved = await saveBlocks(
      proposalUndo.blocks,
      `Undid Cicero proposal: ${proposalUndo.title}.`,
      "Reverted the last accepted proposal to the prior block state."
    );
    if (saved) {
      setProposalUndo(undefined);
    }
  }

  function rejectCiceroProposal(proposal: CiceroActionProposal) {
    setCiceroProposals((proposals) => proposals.filter((candidate) => candidate.id !== proposal.id));
  }

  return (
    <main className={isRailCollapsed ? "app-shell rail-collapsed" : "app-shell"}>
      <aside className="sidebar" aria-label="Theses">
        <div className="brand-block">
          {isRailCollapsed ? null : (
            <button
              type="button"
              className="brand-home"
              onClick={() => void showHome()}
              aria-current={selectedThesis ? undefined : "page"}
            >
              <span className="brand-lockup">
                <span className="brand-mark-frame" aria-hidden="true">
                  <img src={toposIconUrl} alt="" />
                </span>
                <span>
                  <span className="eyebrow">Topos</span>
                  <h1>Thesis Portfolio</h1>
                </span>
              </span>
            </button>
          )}
          <button
            type="button"
            className="rail-toggle"
            onClick={() => setIsRailCollapsed((collapsed) => !collapsed)}
            aria-label={isRailCollapsed ? "Expand left rail" : "Collapse left rail"}
            title={isRailCollapsed ? "Expand left rail" : "Collapse left rail"}
            aria-pressed={isRailCollapsed}
          >
            <PanelLeft aria-hidden="true" size={20} />
          </button>
        </div>

        {isRailCollapsed ? null : (
          <>
            <div className="toolbar">
              <button type="button" onClick={chooseWorkspace} title="Choose workspace folder" disabled={isLoading}>
                <FolderOpen size={16} />
                Workspace
              </button>
              <button type="button" onClick={createPaper} title="Create new paper" disabled={isLoading}>
                <Plus size={16} />
                New
              </button>
              <button
                type="button"
                onClick={showCiceroSetup}
                title="Cicero setup"
                aria-current={activeScreen === "cicero-setup" ? "page" : undefined}
              >
                <Settings size={16} />
                Setup
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={refreshWorkspace}
                title="Refresh workspace scan"
                aria-label="Refresh workspace"
                disabled={isLoading}
              >
                <RefreshCw size={16} />
              </button>
              <button type="button" className="icon-button" onClick={clearWorkspace} title="Return to sample workspace" disabled={isLoading}>
                <RotateCcw size={16} />
              </button>
            </div>

            <ScanStatus workspace={workspace} appState={appState} isLoading={isLoading} error={error} />

            <StageFilter selectedStage={railStageFilter} onSelect={setRailStageFilter} />

            <nav className="thesis-list" aria-label="Thesis index">
              {railTheses.map((thesis) => (
                <button
                  key={thesis.id}
                  type="button"
                  className={thesis.id === selectedThesis?.id ? "thesis-row selected" : "thesis-row"}
                  onClick={() => void selectThesis(thesis)}
                >
                  <span className="thesis-row-copy">
                    <strong>{thesis.title}</strong>
                    <small className="thesis-stage-line">
                      {STAGE_LABELS[thesis.currentStage]} · {thesis.completedStages.length}/{STAGES.length} landed
                    </small>
                    {needsReviewCount(thesis) ? <small className="thesis-review-line">{needsReviewCount(thesis)} needs review</small> : null}
                    <small className="thesis-folder-line">{thesis.folder}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
              {!railTheses.length ? <div className="empty-rail-state">No theses in this stage.</div> : null}
            </nav>
          </>
        )}
      </aside>

      <section className="workspace">
        {activeScreen === "cicero-setup" ? (
          <CiceroSetupScreen
            providerState={ciceroProviderState}
            provider={ciceroProvider}
            model={ciceroModel}
            apiKey={ciceroApiKey}
            settingsStatus={ciceroSettingsStatus}
            settingsError={ciceroSettingsError}
            onProviderChange={updateCiceroProvider}
            onModelChange={setCiceroModel}
            onApiKeyChange={setCiceroApiKey}
            onSaveSettings={() => void saveCiceroSettings()}
          />
        ) : selectedThesis ? (
          <section className="selected-workspace">
            <SelectedThesisMasthead
              thesis={selectedThesis}
              selectedStage={selectedStage}
              onMarkReviewed={(stage) => void markStageReviewed(stage)}
            />
            <StagePipeline thesis={selectedThesis} selectedStage={selectedStage} onSelect={(stage) => void selectStage(stage)} />
            {stageNotice ? (
              <p className="stage-notice" role="status">
                {STAGE_LABELS[stageNotice.requested]} is not available for this thesis yet — showing{" "}
                {STAGE_LABELS[stageNotice.fallback]}, its current stage.
                <button type="button" onClick={() => setStageNotice(undefined)}>
                  Dismiss
                </button>
              </p>
            ) : null}

            <section className="stage-workspace focus-mode">
              <div className="primary-stage">
                {selectedStage === "eval" && evalRun ? (
                  <EvalStagePanel run={evalRun} />
                ) : selectedStage === "draft" && draftCanvasState ? (
                  <DraftCanvas
                    state={draftCanvasState}
                    value={draftText}
                    selection={draftSelection}
                    note={draftNote}
                    proposal={draftProposal}
                    status={draftSaveStatus}
                    error={draftError}
                    decisionStatus={decisionStatus}
                    decisionError={decisionError}
                    onChange={updateDraftText}
                    onSelectionChange={setDraftSelection}
                    onNoteChange={setDraftNote}
                    onAddNote={addDraftNote}
                    onPropose={proposeDraftEdit}
                    onAccept={acceptDraftProposal}
                    onReject={rejectDraftProposal}
                    onSave={() => void saveDraft()}
                  />
                ) : ciceroContext ? (
                  <StageChatPanel
                    activeStage={activeStage}
                    selectedStage={selectedStage}
                    context={ciceroContext}
                    providerState={ciceroProviderState}
                    messages={chatMessages}
                    proposals={ciceroProposals}
                    blockWorkspace={blockWorkspace}
                    error={ciceroError}
                    isStreaming={isCiceroStreaming}
                    researchAutomation={researchAutomation}
                    researchSaveStatus={researchSaveStatus}
                    researchSaveError={researchSaveError}
                    onSend={sendCiceroMessage}
                    onCaptureThought={(content) => void captureThought(content)}
                    onImportDocuments={() => void importCaptureDocuments()}
                    captureSaveStatus={captureSaveStatus}
                    captureImportStatus={captureImportStatus}
                    captureError={captureError}
                    onSavePremise={(content) => void savePremise(content)}
                    premiseSaveStatus={premiseSaveStatus}
                    premiseError={premiseError}
                    onSaveFocusedStage={(stage, content) => void saveFocusedStage(stage, content)}
                    focusedSaveStatus={focusedSaveStatus}
                    focusedError={focusedError}
                    onSaveResearchBrief={() => void saveResearchBrief()}
                    onSelectStage={(stage) => void selectStage(stage)}
                    onAcceptProposal={(proposal) => void acceptCiceroProposal(proposal)}
                    onRejectProposal={rejectCiceroProposal}
                  />
                ) : null}
              </div>
            </section>
            {blockSaveError ? (
              <div className="inline-error block-save-error">
                <AlertTriangle size={16} />
                <span>
                  <strong>{blockSaveError.code}</strong>{" "}
                  {blockSaveError.code === "DraftWriteConflict"
                    ? "This stage changed on disk since it was loaded — likely an external edit. Reload the workspace to pick up the latest files, then reapply your change."
                    : blockSaveError.message}
                </span>
                {blockSaveError.code === "DraftWriteConflict" ? (
                  <button type="button" onClick={() => void refreshWorkspace()} disabled={isLoading}>
                    Reload workspace
                  </button>
                ) : null}
              </div>
            ) : null}
            {proposalUndo ? (
              <p className="stage-notice" role="status">
                Accepted "{proposalUndo.title}".
                <button type="button" onClick={() => void undoLastProposal()} disabled={blockSaveStatus === "saving"}>
                  Undo
                </button>
              </p>
            ) : null}
            {voiceLearning?.suggestions.length ? (
              <VoiceLearningPanel
                learning={voiceLearning}
                status={voiceLearningStatus}
                error={voiceLearningError}
                onApply={() => void applyVoiceLearning()}
              />
            ) : null}
            <DecisionTrailPanel decisions={selectedThesis.decisions} selectedStage={selectedStage} />
          </section>
        ) : workspace.theses.length ? (
          <section className="portfolio-workspace">
            <PortfolioOverview workspace={workspace} />
            <PortfolioBoard workspace={workspace} selectedThesisId={undefined} onSelect={selectThesis} />
          </section>
        ) : (
          <div className="empty-state wide">No theses found in this workspace.</div>
        )}
      </section>
    </main>
  );
}

function VoiceLearningPanel({
  learning,
  status,
  error,
  onApply
}: {
  learning: VoiceLearningLoop;
  status: "idle" | "saving" | "saved";
  error?: AppError;
  onApply(): void;
}) {
  return (
    <section className="voice-learning" aria-label="Learned voice rules">
      <div>
        <span className="eyebrow">Voice learning</span>
        <h3>
          {learning.suggestions.length} learned rule{learning.suggestions.length === 1 ? "" : "s"} from accepted edits
        </h3>
        <p>Promote these into {learning.targetPath} so future drafts inherit them.</p>
      </div>
      <ul>
        {learning.suggestions.slice(0, 5).map((suggestion) => (
          <li key={suggestion.id}>{suggestion.ruleText}</li>
        ))}
      </ul>
      <button type="button" onClick={onApply} disabled={status === "saving"}>
        <Save size={15} />
        {status === "saving" ? "Writing" : status === "saved" ? "Written" : "Add to voice rules"}
      </button>
      {error ? (
        <div className="inline-error">
          <AlertTriangle size={16} />
          <span>
            <strong>{error.code}</strong> {error.message}
          </span>
        </div>
      ) : null}
    </section>
  );
}

function DecisionTrailPanel({ decisions, selectedStage }: { decisions: ParsedDecision[]; selectedStage: StageKey }) {
  if (!decisions.length) return null;

  const stageLabel = STAGE_LABELS[selectedStage].toLowerCase();
  const forStage = decisions.filter((decision) => decision.stageLabel.toLowerCase() === stageLabel);
  const shown = (forStage.length ? forStage : decisions).slice(0, 5);

  return (
    <section className="decision-trail" aria-label="Decision trail">
      <div>
        <span className="eyebrow">Decision trail</span>
        <h3>{forStage.length ? `${STAGE_LABELS[selectedStage]} decisions` : "Recent decisions"}</h3>
      </div>
      <ul>
        {shown.map((decision, index) => (
          <li key={`${decision.timestamp}-${index}`}>
            <strong>
              {decision.stageLabel} · {formatDecisionTimestamp(decision.timestamp)}
            </strong>
            <span>{decision.decision}</span>
            {decision.why ? <span className="decision-why">{decision.why}</span> : null}
            {decision.original && decision.replacement ? (
              <span className="decision-diff">
                "{decision.original}" → "{decision.replacement}"
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatDecisionTimestamp(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return parsed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function compactDecisionText(value: string | undefined): string | undefined {
  const clean = (value ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > 160 ? `${clean.slice(0, 157).trim()}...` : clean;
}

function describeBlockForDecision(block: StageBlock): string | undefined {
  const content = compactDecisionText(block.content);
  const assignment = `${STAGE_LABELS[block.stage]} / ${block.argumentRole}${block.spineSlot ? ` / ${block.spineSlot}` : ""}`;
  return content ? `[${assignment}] ${content}` : `[${assignment}]`;
}

function StageFilter({
  selectedStage,
  onSelect
}: {
  selectedStage: StageKey | "all";
  onSelect(stage: StageKey | "all"): void;
}) {
  return (
    <section className="stage-filter" aria-label="Stage filter">
      <div className="rail-section-label">
        <span>Stage filter</span>
        <strong>{selectedStage === "all" ? "All" : STAGE_LABELS[selectedStage]}</strong>
      </div>
      <div className="stage-filter-track">
        <button
          type="button"
          className={selectedStage === "all" ? "selected" : undefined}
          onClick={() => onSelect("all")}
          aria-pressed={selectedStage === "all"}
        >
          All
        </button>
        {STAGES.map((stage) => (
          <button
            type="button"
            key={stage}
            className={selectedStage === stage ? "selected" : undefined}
            onClick={() => onSelect(stage)}
            aria-pressed={selectedStage === stage}
          >
            {STAGE_LABELS[stage]}
          </button>
        ))}
      </div>
    </section>
  );
}

function SelectedThesisMasthead({
  thesis,
  selectedStage,
  onMarkReviewed
}: {
  thesis: Thesis;
  selectedStage: StageKey;
  onMarkReviewed(stage: StageKey): void;
}) {
  const activeStage = thesis.stageArtifacts.find((artifact) => artifact.stage === selectedStage);
  const landedCount = thesis.completedStages.length;
  const reviewSummary = activeStage ? formatMastheadReview(activeStage) : undefined;
  const rippleTargets = thesis.stageArtifacts.filter(
    (artifact) =>
      artifact.review.status === "needs-review" &&
      artifact.review.reasons.some((reason) => reason.upstreamStage === selectedStage)
  );

  return (
    <header className="thesis-masthead">
      <div className="masthead-copy">
        <span className="eyebrow">Selected thesis</span>
        <h1>{thesis.title}</h1>
      </div>
      <dl className="masthead-meta" aria-label="Selected thesis metadata">
        <div>
          <dt>Stage</dt>
          <dd>{STAGE_LABELS[selectedStage]}</dd>
        </div>
        <div>
          <dt>Artifact</dt>
          <dd>{activeStage?.scaffold ? "Scaffold" : (activeStage?.relativePath ?? "No artifact yet")}</dd>
        </div>
        <div className={activeStage?.review.status === "needs-review" ? "needs-review" : undefined}>
          <dt>Review</dt>
          <dd>
            {reviewSummary}
            {activeStage?.review.status === "needs-review" ? (
              <button type="button" className="mark-reviewed" onClick={() => onMarkReviewed(selectedStage)}>
                Mark reviewed
              </button>
            ) : null}
          </dd>
        </div>
        {rippleTargets.length ? (
          <div className="needs-review">
            <dt>Ripples to</dt>
            <dd>{rippleTargets.map((artifact) => artifact.label).join(", ")}</dd>
          </div>
        ) : null}
        <div>
          <dt>Progress</dt>
          <dd>{landedCount}/{STAGES.length} landed</dd>
        </div>
      </dl>
    </header>
  );
}

function StagePipeline({
  thesis,
  selectedStage,
  onSelect
}: {
  thesis: Thesis;
  selectedStage: StageKey;
  onSelect(stage: StageKey): void;
}) {
  return (
    <nav className="stage-pipeline" aria-label={`${thesis.title} pipeline`}>
      <div className="pipeline-heading">
        <span className="eyebrow">Pipeline</span>
        <strong>{thesis.title}</strong>
      </div>
      <div className="pipeline-track">
        {thesis.stageArtifacts.map((artifact) => (
          <button
            type="button"
            key={artifact.stage}
            className={artifact.stage === selectedStage ? "pipeline-step selected" : "pipeline-step"}
            onClick={() => onSelect(artifact.stage)}
            aria-current={artifact.stage === selectedStage ? "step" : undefined}
          >
            <StageStateIcon artifact={artifact} isActive={artifact.stage === selectedStage} />
            <span>
              <strong>{artifact.label}</strong>
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function StageStateIcon({
  artifact,
  isActive
}: {
  artifact: Thesis["stageArtifacts"][number];
  isActive: boolean;
}) {
  if (artifact.review.status === "needs-review") {
    return (
      <span className="stage-state needs-review" aria-label="Needs review">
        <AlertTriangle size={12} />
      </span>
    );
  }

  if (artifact.exists) {
    return <span className="stage-state locked" aria-label="Has content" />;
  }

  if (artifact.scaffold) {
    return <span className={isActive ? "stage-state active-scaffold" : "stage-state scaffold"} aria-label={isActive ? "Active scaffold" : "Scaffold"} />;
  }

  return <span className={isActive ? "stage-state active" : "stage-state open"} aria-label={isActive ? "Active" : "Open"} />;
}

function StageChatPanel({
  activeStage,
  selectedStage,
  context,
  providerState,
  messages,
  proposals,
  blockWorkspace,
  error,
  isStreaming,
  researchAutomation,
  researchSaveStatus,
  researchSaveError,
  onSend,
  onCaptureThought,
  onImportDocuments,
  captureSaveStatus,
  captureImportStatus,
  captureError,
  onSavePremise,
  premiseSaveStatus,
  premiseError,
  onSaveFocusedStage,
  focusedSaveStatus,
  focusedError,
  onSaveResearchBrief,
  onSelectStage,
  onAcceptProposal,
  onRejectProposal
}: {
  activeStage?: Thesis["stageArtifacts"][number];
  selectedStage: StageKey;
  context: CiceroStageContext;
  providerState: CiceroProviderState;
  messages: ChatMessage[];
  proposals: CiceroActionProposal[];
  blockWorkspace?: BlockWorkspace;
  error?: AppError;
  isStreaming: boolean;
  researchAutomation?: ResearchAutomation;
  researchSaveStatus: "idle" | "saving" | "saved";
  researchSaveError?: AppError;
  onSend(message: string): void;
  onCaptureThought(content: string): void;
  onImportDocuments(): void;
  captureSaveStatus: "idle" | "saving" | "saved";
  captureImportStatus: "idle" | "importing" | "imported";
  captureError?: AppError;
  onSavePremise(content: string): void;
  premiseSaveStatus: "idle" | "saving" | "saved";
  premiseError?: AppError;
  onSaveFocusedStage(stage: StageKey, content: string): void;
  focusedSaveStatus: "idle" | "saving" | "saved";
  focusedError?: AppError;
  onSaveResearchBrief(): void;
  onSelectStage(stage: StageKey): void;
  onAcceptProposal(proposal: CiceroActionProposal): void;
  onRejectProposal(proposal: CiceroActionProposal): void;
}) {
  const reviewSummary = activeStage ? formatStageReviewSummary(activeStage) : undefined;

  if (selectedStage === "capture") {
    return (
      <CaptureWorkspace
        activeStage={activeStage}
        providerState={providerState}
        messages={messages}
        error={error ?? captureError}
        isStreaming={isStreaming}
        saveStatus={captureSaveStatus}
        importStatus={captureImportStatus}
        onCaptureThought={onCaptureThought}
        onSend={onSend}
        onImportDocuments={onImportDocuments}
      />
    );
  }

  if (selectedStage === "premise") {
    return (
      <PremiseWorkspace
        activeStage={activeStage}
        messages={messages}
        error={error ?? premiseError}
        isStreaming={isStreaming}
        saveStatus={premiseSaveStatus}
        providerState={providerState}
        onSavePremise={onSavePremise}
        onSend={onSend}
      />
    );
  }

  return (
    <FocusedStageWorkspace
      activeStage={activeStage}
      selectedStage={selectedStage}
      context={context}
      providerState={providerState}
      messages={messages}
      proposals={proposals}
      blockWorkspace={blockWorkspace}
      error={error ?? focusedError}
      isStreaming={isStreaming}
      saveStatus={focusedSaveStatus}
      reviewSummary={reviewSummary}
      researchAutomation={researchAutomation}
      researchSaveStatus={researchSaveStatus}
      researchSaveError={researchSaveError}
      onSaveStage={onSaveFocusedStage}
      onSend={onSend}
      onSaveResearchBrief={onSaveResearchBrief}
      onSelectStage={onSelectStage}
      onAcceptProposal={onAcceptProposal}
      onRejectProposal={onRejectProposal}
    />
  );
}

function FocusedStageWorkspace({
  activeStage,
  selectedStage,
  context,
  providerState,
  messages,
  proposals,
  blockWorkspace,
  error,
  isStreaming,
  saveStatus,
  reviewSummary,
  researchAutomation,
  researchSaveStatus,
  researchSaveError,
  onSaveStage,
  onSend,
  onSaveResearchBrief,
  onSelectStage,
  onAcceptProposal,
  onRejectProposal
}: {
  activeStage?: Thesis["stageArtifacts"][number];
  selectedStage: StageKey;
  context: CiceroStageContext;
  providerState: CiceroProviderState;
  messages: ChatMessage[];
  proposals: CiceroActionProposal[];
  blockWorkspace?: BlockWorkspace;
  error?: AppError;
  isStreaming: boolean;
  saveStatus: "idle" | "saving" | "saved";
  reviewSummary?: string;
  researchAutomation?: ResearchAutomation;
  researchSaveStatus: "idle" | "saving" | "saved";
  researchSaveError?: AppError;
  onSaveStage(stage: StageKey, content: string): void;
  onSend(message: string): void;
  onSaveResearchBrief(): void;
  onSelectStage(stage: StageKey): void;
  onAcceptProposal(proposal: CiceroActionProposal): void;
  onRejectProposal(proposal: CiceroActionProposal): void;
}) {
  const landedText = extractLandedStageText(activeStage);
  const [entry, setEntry] = useState(landedText ?? "");

  useEffect(() => {
    setEntry(landedText ?? "");
  }, [activeStage?.relativePath, activeStage?.modifiedAt, landedText]);

  const trimmedEntry = entry.trim();
  const canSave = Boolean(trimmedEntry) && isEditableStage(selectedStage) && saveStatus !== "saving";
  const canAsk = Boolean(trimmedEntry) && !isStreaming && providerState.status !== "blocked";

  function askCicero() {
    if (!canAsk) return;
    onSend(trimmedEntry);
  }

  return (
    <section className="focused-stage-workspace" aria-label={`${STAGE_LABELS[selectedStage]} workspace`}>
      <section className="focused-entry-panel">
        <div className="focused-entry-header">
          <span className="eyebrow">{STAGE_LABELS[selectedStage]}</span>
          {activeStage?.relativePath ? <span>{activeStage.relativePath}</span> : null}
        </div>
        <textarea
          aria-label={`${STAGE_LABELS[selectedStage]} note`}
          placeholder={focusedStagePrompt(selectedStage)}
          rows={8}
          value={entry}
          onChange={(event) => setEntry(event.currentTarget.value)}
        />
        <div className="focused-actions">
          <span>{focusedStageStatusLabel(selectedStage, saveStatus, Boolean(landedText))}</span>
          <div>
            {isEditableStage(selectedStage) ? (
              <button type="button" onClick={() => onSaveStage(selectedStage, trimmedEntry)} disabled={!canSave}>
                <Save size={16} />
                Save {STAGE_LABELS[selectedStage].toLowerCase()}
              </button>
            ) : null}
            <button type="button" className="send-button" onClick={askCicero} disabled={!canAsk} aria-label="Ask Cicero">
              <Send size={16} />
              Ask Cicero
            </button>
          </div>
        </div>
        {activeStage?.review.status === "needs-review" && reviewSummary ? (
          <div className="review-banner compact">
            <AlertTriangle size={16} />
            <span>
              <strong>Needs review</strong>
              {reviewSummary}
            </span>
          </div>
        ) : null}
        {error ? (
          <div className="inline-error">
            <AlertTriangle size={16} />
            <span>
              <strong>{error.code}</strong> {error.message}
            </span>
          </div>
        ) : null}
      </section>

      {researchAutomation ? (
        <ResearchAutomationPanel
          automation={researchAutomation}
          status={researchSaveStatus}
          error={researchSaveError}
          onSave={onSaveResearchBrief}
          onGoToStage={onSelectStage}
          compact
        />
      ) : null}

      <section className="capture-conversation" aria-label={`${STAGE_LABELS[selectedStage]} conversation`}>
        {messages.length ? (
          messages.map((message) => (
            <div key={message.id} className={`chat-message ${message.role}`}>
              <strong>{message.role === "user" ? "You" : "Cicero"}</strong>
              <p>{message.text || (message.streaming ? "Streaming..." : "")}</p>
            </div>
          ))
        ) : (
          <p className="rule-empty">{context.contextSignal}</p>
        )}
      </section>

      {selectedStage === "spine" && blockWorkspace ? <SpineOutline workspace={blockWorkspace} /> : null}

      {proposals.length ? (
        <section className="proposal-review focused" aria-label="Review proposals">
          <h3>Review proposals</h3>
          <ul>
            {proposals.map((proposal) => (
              <li key={proposal.id}>
                <div>
                  <strong>{proposal.title}</strong>
                  <p>{proposal.rationale}</p>
                </div>
                <div>
                  <button type="button" onClick={() => onAcceptProposal(proposal)} disabled={isStreaming}>
                    <Check size={15} />
                    Accept proposal
                  </button>
                  <button type="button" onClick={() => onRejectProposal(proposal)}>
                    <X size={15} />
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

function SpineOutline({ workspace }: { workspace: BlockWorkspace }) {
  const spineBlocks = workspace.blocks.filter((block) => block.stage === "spine");
  const spineSlots = workspace.spine.slots.map((slot) => {
    const blocks = uniqueSpineBlocks(spineBlocks.filter((block) => block.spineSlot === slot.key));
    const status = !blocks.length ? "missing" : blocks.some((block) => block.confidence !== "low") ? "filled" : "weak";
    return { ...slot, blocks, status };
  });
  const filledCount = spineSlots.filter((slot) => slot.status === "filled").length;

  return (
    <section className="spine-outline" aria-label="Spine outline">
      <div className="spine-outline-header">
        <span className="eyebrow">Spine outline</span>
        <span>
          {filledCount}/{spineSlots.length} filled
        </span>
      </div>
      <ol>
        {spineSlots.map((slot) => {
          return (
            <li key={slot.key} className={slot.status}>
              <div className="spine-outline-slot">
                <span>{slot.label}</span>
                <small>{slot.blocks.length ? formatSpineSlotStatus(slot.blocks) : "empty"}</small>
              </div>
              {slot.blocks.length ? (
                <div className="spine-outline-details">
                  {slot.blocks.map((block) => (
                    <article key={block.id}>
                      <p>{formatSpineBlockContent(block.content)}</p>
                      <small>
                        {formatBlockStatus(block.status)}
                        {block.source.relativePath ? ` · ${block.source.relativePath}` : ""}
                      </small>
                    </article>
                  ))}
                </div>
              ) : (
                <p>{spineSlotPrompt(slot.key)}</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CaptureWorkspace({
  activeStage,
  providerState,
  messages,
  error,
  isStreaming,
  saveStatus,
  importStatus,
  onCaptureThought,
  onSend,
  onImportDocuments
}: {
  activeStage?: Thesis["stageArtifacts"][number];
  providerState: CiceroProviderState;
  messages: ChatMessage[];
  error?: AppError;
  isStreaming: boolean;
  saveStatus: "idle" | "saving" | "saved";
  importStatus: "idle" | "importing" | "imported";
  onCaptureThought(content: string): void;
  onSend(message: string): void;
  onImportDocuments(): void;
}) {
  const [entry, setEntry] = useState("");
  const trimmedEntry = entry.trim();
  const canCapture = Boolean(trimmedEntry) && saveStatus !== "saving";
  const canAsk = Boolean(trimmedEntry) && !isStreaming && providerState.status !== "blocked";

  function captureEntry() {
    if (!canCapture) return;
    onCaptureThought(trimmedEntry);
    setEntry("");
  }

  function askCicero() {
    if (!canAsk) return;
    onSend(trimmedEntry);
    setEntry("");
  }

  return (
    <section className="capture-workspace" aria-label="Capture workspace">
      <section className="capture-entry-panel">
        <div className="capture-entry-header">
          <span className="eyebrow">Capture</span>
          {activeStage?.relativePath ? <span>{activeStage.relativePath}</span> : null}
        </div>
        <textarea
          aria-label="Capture thought"
          placeholder="Capture a thought, paste notes, or rough out what you are trying to say..."
          rows={9}
          value={entry}
          onChange={(event) => setEntry(event.currentTarget.value)}
        />
        <div className="capture-actions">
          <span>
            {saveStatus === "saving"
              ? "Saving capture"
              : saveStatus === "saved"
                ? "Captured"
                : importStatus === "imported"
                  ? "Documents added"
                  : "Open capture"}
          </span>
          <div>
            <button type="button" onClick={onImportDocuments} disabled={importStatus === "importing"}>
              <Upload size={16} />
              {importStatus === "importing" ? "Adding" : "Add documents"}
            </button>
            <button type="button" onClick={captureEntry} disabled={!canCapture}>
              <Plus size={16} />
              Capture thought
            </button>
            <button type="button" className="send-button" onClick={askCicero} disabled={!canAsk} aria-label="Ask Cicero">
              <Send size={18} />
            </button>
          </div>
        </div>
        {error ? (
          <div className="inline-error">
            <AlertTriangle size={16} />
            <span>
              <strong>{error.code}</strong> {error.message}
            </span>
          </div>
        ) : null}
      </section>

      {messages.length ? (
        <section className="capture-conversation" aria-label="Capture conversation">
          {messages.map((message) => (
            <div key={message.id} className={`chat-message ${message.role}`}>
              <strong>{message.role === "user" ? "You" : "Cicero"}</strong>
              <p>{message.text || (message.streaming ? "Streaming..." : "")}</p>
            </div>
          ))}
        </section>
      ) : null}
    </section>
  );
}

function PremiseWorkspace({
  activeStage,
  messages,
  error,
  isStreaming,
  saveStatus,
  providerState,
  onSavePremise,
  onSend
}: {
  activeStage?: Thesis["stageArtifacts"][number];
  messages: ChatMessage[];
  error?: AppError;
  isStreaming: boolean;
  saveStatus: "idle" | "saving" | "saved";
  providerState: CiceroProviderState;
  onSavePremise(content: string): void;
  onSend(message: string): void;
}) {
  const landedPremise = extractLandedStageText(activeStage);
  const [entry, setEntry] = useState(landedPremise ?? "");

  useEffect(() => {
    setEntry(landedPremise ?? "");
  }, [activeStage?.relativePath, activeStage?.modifiedAt, landedPremise]);

  const trimmedEntry = entry.trim();
  const canSave = Boolean(trimmedEntry) && saveStatus !== "saving";
  const canAsk = Boolean(trimmedEntry) && !isStreaming && providerState.status !== "blocked";

  function askCicero() {
    if (!canAsk) return;
    onSend(trimmedEntry);
  }

  return (
    <section className="focused-stage-workspace premise-workspace" aria-label="Premise workspace">
      <section className="focused-entry-panel">
        <div className="focused-entry-header">
          <span className="eyebrow">Premise</span>
          {activeStage?.relativePath ? <span>{activeStage.relativePath}</span> : null}
        </div>
        <textarea
          aria-label="Premise argument"
          placeholder="What is the one to two sentence argument you want to make?"
          rows={7}
          value={entry}
          onChange={(event) => setEntry(event.currentTarget.value)}
        />
        <div className="focused-actions">
          <span>{saveStatus === "saving" ? "Saving premise" : saveStatus === "saved" ? "Premise saved" : landedPremise ? "Landed premise" : "Open premise"}</span>
          <div>
            <button type="button" onClick={() => onSavePremise(trimmedEntry)} disabled={!canSave}>
              <Save size={16} />
              Save premise
            </button>
            <button type="button" className="send-button" onClick={askCicero} disabled={!canAsk} aria-label="Ask Cicero">
              <Send size={18} />
            </button>
          </div>
        </div>
        {error ? (
          <div className="inline-error">
            <AlertTriangle size={16} />
            <span>
              <strong>{error.code}</strong> {error.message}
            </span>
          </div>
        ) : null}
      </section>

      {messages.length ? (
        <section className="capture-conversation" aria-label="Premise conversation">
          {messages.map((message) => (
            <div key={message.id} className={`chat-message ${message.role}`}>
              <strong>{message.role === "user" ? "You" : "Cicero"}</strong>
              <p>{message.text || (message.streaming ? "Streaming..." : "")}</p>
            </div>
          ))}
        </section>
      ) : null}
    </section>
  );
}

function CorpusFewShotPanel({ context }: { context: CorpusFewShotContext }) {
  return (
    <section className="corpus-few-shot" aria-label="Corpus examples">
      <div>
        <span className="eyebrow">Corpus</span>
        <h3>{context.available ? `${context.examples.length} few-shot example${context.examples.length === 1 ? "" : "s"}` : "No corpus examples yet"}</h3>
        <p>{context.available ? "Cicero will use these approved local examples as style and judgment references." : context.emptyReason}</p>
      </div>
      {context.available ? (
        <ul>
          {context.examples.map((example) => (
            <li key={example.id}>
              <strong>{example.label}</strong>
              <span>{example.before ? `${example.before} -> ${example.after}` : example.after}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

const RESEARCH_INPUT_STAGES: Record<string, StageKey> = {
  [STAGE_LABELS.premise]: "premise",
  "Spine or beats": "beats",
  [STAGE_LABELS.proof]: "proof"
};

function ResearchAutomationPanel({
  automation,
  status,
  error,
  onSave,
  onGoToStage,
  compact = false
}: {
  automation: ResearchAutomation;
  status: "idle" | "saving" | "saved";
  error?: AppError;
  compact?: boolean;
  onSave(): void;
  onGoToStage(stage: StageKey): void;
}) {
  const supportCount = automation.tasks.filter((task) => task.kind === "support").length;
  const counterCount = automation.tasks.filter((task) => task.kind === "counterargument").length;
  const verificationCount = automation.tasks.filter((task) => task.kind === "verification").length;

  return (
    <section className={compact ? "research-automation compact" : "research-automation"} aria-label="Research automation">
      <div>
        <span className="eyebrow">Research automation</span>
        <h3>{automation.available ? "Proof-dossier brief ready" : "Research brief not ready"}</h3>
        {automation.available ? (
          <p>
            {supportCount} for, {counterCount} against, {verificationCount} verification, {automation.sourceCandidates.length} source intake.
          </p>
        ) : (
          <p>
            Complete {automation.missingInputs.join(", ")} first — the research brief is generated from them.
          </p>
        )}
      </div>
      {!automation.available ? (
        <div className="research-missing-actions">
          {automation.missingInputs.map((label) => {
            const stage = RESEARCH_INPUT_STAGES[label];
            if (!stage) return null;
            return (
              <button type="button" key={label} onClick={() => onGoToStage(stage)}>
                Go to {STAGE_LABELS[stage]}
              </button>
            );
          })}
        </div>
      ) : null}
      {automation.available ? (
        <>
          {compact ? null : (
            <ul>
              {automation.tasks.slice(0, 4).map((task) => (
                <li key={task.id}>{task.prompt}</li>
              ))}
            </ul>
          )}
          <button type="button" onClick={onSave} disabled={status === "saving"}>
            <Save size={15} />
            {status === "saving" ? "Writing" : status === "saved" ? "Written" : "Write research brief"}
          </button>
        </>
      ) : null}
      {error ? (
        <div className="inline-error">
          <AlertTriangle size={16} />
          <span>
            <strong>{error.code}</strong> {error.message}
          </span>
        </div>
      ) : null}
    </section>
  );
}

function ChatComposer({
  selectedStage,
  disabled,
  statusLabel,
  onSend,
  onCreateBlock
}: {
  selectedStage: StageKey;
  disabled?: boolean;
  statusLabel: string;
  onSend(message: string): void;
  onCreateBlock?(input: { stage: BlockEditStage; argumentRole: ArgumentRole; spineSlot?: SpineSlotKey; content: string }): void;
}) {
  const [message, setMessage] = useState("");
  const initialStage = isEditableStage(selectedStage) ? selectedStage : "capture";
  const [captureStage, setCaptureStage] = useState<BlockEditStage>(initialStage);
  const [captureRole, setCaptureRole] = useState<ArgumentRole>(defaultRoleForStage(initialStage));
  const [captureSpineSlot, setCaptureSpineSlot] = useState<SpineSlotKey | "">("");

  useEffect(() => {
    setCaptureStage(initialStage);
    setCaptureRole(defaultRoleForStage(initialStage));
    setCaptureSpineSlot("");
  }, [initialStage]);

  const trimmedMessage = message.trim();
  const inputDisabled = Boolean(disabled && !onCreateBlock);
  const canSend = Boolean(trimmedMessage) && !disabled;
  const canCaptureBlock = Boolean(trimmedMessage) && Boolean(onCreateBlock) && !inputDisabled;

  function captureBlock() {
    if (!trimmedMessage || !onCreateBlock) return;
    onCreateBlock({
      stage: captureStage,
      argumentRole: captureRole,
      spineSlot: captureSpineSlot || undefined,
      content: trimmedMessage
    });
    setMessage("");
  }

  return (
    <form
      className="chat-composer"
      aria-label="Cicero chat composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSend) return;
        onSend(trimmedMessage);
        setMessage("");
      }}
    >
      <textarea
        aria-label="Message Cicero"
        placeholder={`Work the ${STAGE_LABELS[selectedStage]} stage...`}
        rows={3}
        value={message}
        onChange={(event) => setMessage(event.currentTarget.value)}
        disabled={inputDisabled}
      />
      {onCreateBlock ? (
        <div className="composer-capture-controls" aria-label="Block capture metadata">
          <label>
            <span>Stage</span>
            <select
              aria-label="Block stage"
              value={captureStage}
              onChange={(event) => {
                const stage = event.currentTarget.value as BlockEditStage;
                setCaptureStage(stage);
                setCaptureRole(defaultRoleForStage(stage));
              }}
            >
              {BLOCK_EDIT_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Role</span>
            <select
              aria-label="Argument role"
              value={captureRole}
              onChange={(event) => setCaptureRole(event.currentTarget.value as ArgumentRole)}
            >
              {ARGUMENT_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ARGUMENT_ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Spine</span>
            <select
              aria-label="Spine slot"
              value={captureSpineSlot}
              onChange={(event) => setCaptureSpineSlot(event.currentTarget.value as SpineSlotKey | "")}
            >
              <option value="">Unlinked</option>
              {SPINE_SLOT_KEYS.map((slot) => (
                <option key={slot} value={slot}>
                  {SPINE_SLOT_LABELS[slot]}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      <div className="composer-actions">
        <span>{statusLabel}</span>
        <div className="composer-button-group">
          {onCreateBlock ? (
            <button type="button" className="composer-capture-button" onClick={captureBlock} disabled={!canCaptureBlock}>
              <Plus size={16} />
              Add block
            </button>
          ) : null}
          <button type="submit" className="send-button" aria-label="Send message" disabled={!canSend}>
            <Send size={18} />
          </button>
        </div>
      </div>
    </form>
  );
}

function LockLedger({
  thesis,
  activeStage,
  selectedStage
}: {
  thesis: Thesis;
  activeStage?: Thesis["stageArtifacts"][number];
  selectedStage: StageKey;
}) {
  const items = buildLockLedgerItems(thesis, activeStage, selectedStage);
  const title = selectedStage === "spine" ? "Spine context" : "Beat context";

  return (
    <aside className="lock-ledger" aria-label="Landed context">
      <div className="section-heading">
        <span className="eyebrow">Landed context</span>
        <h2>{title}</h2>
      </div>
      <p className="lock-ledger-note">
        {selectedStage === "spine"
          ? "Track the thesis and spine points that later stages must preserve."
          : "Track the argument beats that drafting and proof should not drift from."}
      </p>
      <ul className="lock-list">
        {items.map((item) => (
          <li key={item.id} className={item.locked ? "locked" : "working"}>
            <span className="lock-mark" aria-label={item.locked ? "Landed" : "Working"}>
              <span />
            </span>
            <span>
              <strong>{item.label}</strong>
              <p>{item.body}</p>
              <small>{item.locked ? "Landed" : "Open"}</small>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function BlockWorkspacePanel({
  workspace,
  selectedStage,
  selectedBlockId,
  saveStatus,
  error,
  onSelectBlock,
  onUpdateBlock,
  onSaveBlocks
}: {
  workspace: BlockWorkspace;
  selectedStage: StageKey;
  selectedBlockId?: string;
  saveStatus: BlockSaveStatus;
  error?: AppError;
  onSelectBlock(blockId: string): void;
  onUpdateBlock(blockId: string, input: { stage?: BlockEditStage; argumentRole?: ArgumentRole; spineSlot?: SpineSlotKey; content?: string }): void;
  onSaveBlocks(): void;
}) {
  const roleCounts = workspace.blocks.reduce<Map<ArgumentRole, number>>((counts, block) => {
    counts.set(block.argumentRole, (counts.get(block.argumentRole) ?? 0) + 1);
    return counts;
  }, new Map());
  const roles = Array.from(roleCounts.entries()).sort(([a], [b]) => ARGUMENT_ROLE_LABELS[a].localeCompare(ARGUMENT_ROLE_LABELS[b]));
  const visibleBlocks = workspace.blocks.slice(0, 10);
  const diagnostics = workspace.diagnostics.slice(0, 4);
  const completeness = workspace.spine.completeness;
  const reviewBlockCount = workspace.blocks.filter((block) => block.status === "needs-review").length;
  const nextSlot = completeness.nextMissingSlot ? SPINE_SLOT_LABELS[completeness.nextMissingSlot] : "Complete";
  const statusLabel =
    saveStatus === "dirty"
      ? "Unsaved blocks"
      : saveStatus === "saving"
        ? "Saving blocks"
        : saveStatus === "saved"
          ? "Blocks saved"
          : "Blocks ready";

  return (
    <aside className="block-workspace-panel" aria-label="Block workspace">
      <div className="section-heading">
        <span className="eyebrow">Argument blocks</span>
        <h2>Block workspace</h2>
      </div>

      <div className="block-workspace-actions">
        <strong>{statusLabel}</strong>
        <button type="button" className="primary-action" onClick={onSaveBlocks} disabled={saveStatus !== "dirty"}>
          <Save size={15} />
          Save blocks
        </button>
      </div>

      {error ? (
        <div className="inline-error">
          <AlertTriangle size={16} />
          <span>
            <strong>{error.code}</strong> {error.message}
          </span>
        </div>
      ) : null}

      <div className="block-summary-grid" aria-label="Block summary">
        <span>
          <strong>{workspace.blocks.length}</strong>
          <small>blocks</small>
        </span>
        <span>
          <strong>
            {completeness.filled}/{completeness.total}
          </strong>
          <small>spine</small>
        </span>
        <span>
          <strong>{workspace.diagnostics.length}</strong>
          <small>diagnostics</small>
        </span>
        <span className={reviewBlockCount ? "needs-review" : undefined}>
          <strong>{reviewBlockCount}</strong>
          <small>review</small>
        </span>
      </div>

      <section className="block-role-cloud" aria-label="Argument roles">
        {roles.length ? (
          roles.map(([role, count]) => (
            <span key={role} className="block-role-chip">
              <span>{ARGUMENT_ROLE_LABELS[role]}</span>
              <b>{count}</b>
            </span>
          ))
        ) : (
          <p className="rule-empty">No derived roles yet.</p>
        )}
      </section>

      <section className="block-spine-summary" aria-label="Spine coverage">
        <div>
          <h3>Spine coverage</h3>
          <span>Next: {nextSlot}</span>
        </div>
        <ul className="spine-slot-list">
          {workspace.spine.slots.map((slot) => (
            <li key={slot.key} className={`spine-slot ${slot.status}`}>
              <span>{slot.label}</span>
              <small>{slot.status}</small>
            </li>
          ))}
        </ul>
      </section>

      <section className="block-list-section" aria-label="Derived blocks">
        <h3>Blocks</h3>
        {visibleBlocks.length ? (
          <ul className="block-list">
            {visibleBlocks.map((block) => (
              <li key={block.id} className={block.id === selectedBlockId ? `selected ${block.confidence}` : block.confidence}>
                <div>
                  <strong>{ARGUMENT_ROLE_LABELS[block.argumentRole]}</strong>
                  <small>{block.source.relativePath ?? STAGE_LABELS[block.stage]}</small>
                </div>
                <textarea
                  aria-label={`Content for ${block.id}`}
                  value={block.content}
                  onChange={(event) => onUpdateBlock(block.id, { content: event.currentTarget.value })}
                  rows={3}
                />
                <div className="block-edit-grid">
                  <select
                    aria-label={`Stage for ${block.id}`}
                    value={isEditableStage(block.stage) ? block.stage : "capture"}
                    onChange={(event) => onUpdateBlock(block.id, { stage: event.currentTarget.value as BlockEditStage })}
                  >
                    {BLOCK_EDIT_STAGES.map((stage) => (
                      <option key={stage} value={stage}>
                        {STAGE_LABELS[stage]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`Role for ${block.id}`}
                    value={block.argumentRole}
                    onChange={(event) => onUpdateBlock(block.id, { argumentRole: event.currentTarget.value as ArgumentRole })}
                  >
                    {ARGUMENT_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ARGUMENT_ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`Spine slot for ${block.id}`}
                    value={block.spineSlot ?? ""}
                    onChange={(event) => onUpdateBlock(block.id, { spineSlot: (event.currentTarget.value || undefined) as SpineSlotKey | undefined })}
                  >
                    <option value="">Unlinked</option>
                    {SPINE_SLOT_KEYS.map((slot) => (
                      <option key={slot} value={slot}>
                        {SPINE_SLOT_LABELS[slot]}
                      </option>
                    ))}
                  </select>
                </div>
                <footer>
                  <span>{block.spineSlot ? SPINE_SLOT_LABELS[block.spineSlot] : "unlinked"}</span>
                  <span>{block.confidence} confidence</span>
                  <button type="button" onClick={() => onSelectBlock(block.id)} aria-pressed={block.id === selectedBlockId}>
                    Select block
                  </button>
                </footer>
                <details className="block-provenance">
                  <summary>Provenance</summary>
                  <p>{block.source.relativePath ?? "Manual block"}</p>
                  {block.source.headingPath?.length ? <p>{block.source.headingPath.join(" / ")}</p> : null}
                  {block.source.line ? (
                    <p>
                      line {block.source.line}
                      {block.source.lineEnd ? `-${block.source.lineEnd}` : ""}
                    </p>
                  ) : null}
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rule-empty">No blocks yet.</p>
        )}
      </section>

      {diagnostics.length ? (
        <section className="block-diagnostics" aria-label="Block diagnostics">
          <h3>Diagnostics</h3>
          <ul>
            {diagnostics.map((diagnostic) => (
              <li key={diagnostic.id} className={diagnostic.severity}>
                <strong>{diagnostic.severity}</strong>
                <p>{diagnostic.message}</p>
                {diagnostic.sourcePath ? <small>{diagnostic.sourcePath}</small> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}

function DraftCanvas({
  state,
  value,
  selection,
  note,
  proposal,
  status,
  error,
  decisionStatus,
  decisionError,
  onChange,
  onSelectionChange,
  onNoteChange,
  onAddNote,
  onPropose,
  onAccept,
  onReject,
  onSave
}: {
  state: DraftCanvasState;
  value: string;
  selection: DraftSelection;
  note: string;
  proposal?: DraftProposal;
  status: "idle" | "dirty" | "saving" | "saved";
  error?: AppError;
  decisionStatus: "idle" | "capturing" | "captured" | "error";
  decisionError?: AppError;
  onChange(value: string): void;
  onSelectionChange(selection: DraftSelection): void;
  onNoteChange(value: string): void;
  onAddNote(): void;
  onPropose(): void;
  onAccept(): void;
  onReject(): void;
  onSave(): void;
}) {
  const wordCount = draftWordCount(value);
  const statusLabel = status === "dirty" ? "Unsaved" : status === "saving" ? "Saving" : status === "saved" ? "Saved" : "Ready";
  const canSave = state.writable && status === "dirty";
  const decisionLabel =
    decisionStatus === "capturing" ? "Decision pending" : decisionStatus === "captured" ? "Decision captured" : undefined;

  return (
    <article className="reader draft-canvas" aria-label="Draft canvas">
      <div className="draft-topbar">
        <div className="section-heading">
          <span className="eyebrow">Draft Canvas</span>
          <h2>{state.title}</h2>
        </div>
        <div className="draft-meta">
          <span>{state.relativePath ?? "new draft"}</span>
          <span>{wordCount} words</span>
          <strong>{state.writable ? statusLabel : "Sample only"}</strong>
        </div>
      </div>

      <div className="draft-actions">
        <label className="draft-note-field">
          <span>Note</span>
          <input
            value={note}
            onChange={(event) => onNoteChange(event.currentTarget.value)}
            aria-label="Note"
            disabled={!state.writable}
          />
        </label>
        <button type="button" onClick={onAddNote} disabled={!state.writable}>
          <StickyNote size={15} />
          Add note
        </button>
        <button type="button" onClick={onPropose} disabled={!state.writable || !selection.text.trim()}>
          <Sparkles size={15} />
          Propose edit
        </button>
        <button type="button" className="primary-action" onClick={onSave} disabled={!canSave}>
          <Save size={15} />
          Save
        </button>
      </div>

      {proposal ? (
        <div className="proposal-strip">
          <div>
            <strong>{proposal.label}</strong>
            <p>{proposal.replacement}</p>
          </div>
          <div>
            <button type="button" onClick={onAccept}>
              <Check size={15} />
              Accept
            </button>
            <button type="button" onClick={onReject}>
              <X size={15} />
              Reject
            </button>
          </div>
        </div>
      ) : null}

      {decisionLabel ? <div className="decision-status">{decisionLabel}</div> : null}

      {error ? (
        <div className="inline-error">
          <AlertTriangle size={16} />
          <span>
            <strong>{error.code}</strong> {error.message}
          </span>
        </div>
      ) : null}

      {decisionError ? (
        <div className="inline-error">
          <AlertTriangle size={16} />
          <span>
            <strong>{decisionError.code}</strong> {decisionError.message}
          </span>
        </div>
      ) : null}

      <MarkdownEditor
        ariaLabel="Draft markdown"
        value={value}
        disabled={!state.writable}
        onChange={onChange}
        onSelectionChange={onSelectionChange}
      />
    </article>
  );
}

function EvalStagePanel({ run }: { run: EvalRun }) {
  const failedAssertions = run.assertions.filter((assertion) => assertion.status === "fail").length;
  return (
    <section className={`reader eval-runner ${run.status}`} aria-label="Eval runner">
      <div className="eval-hero">
        <div className="section-heading">
          <span className="eyebrow">Eval Runner</span>
          <h2>Ship gate</h2>
        </div>
        <div className="eval-score" aria-label="Depth score">
          <Gauge size={22} aria-hidden="true" />
          <span>
            <strong>{run.totalScore}</strong>
            <small>/ {run.maxScore}</small>
          </span>
        </div>
      </div>

      <div className="eval-status-row">
        <span className={`eval-status-pill ${run.status}`}>{run.statusLabel}</span>
        <span>{failedAssertions ? `${failedAssertions} repair signal${failedAssertions === 1 ? "" : "s"}` : "All assertions holding"}</span>
      </div>

      <div className="eval-rubrics">
        <h3>Rubric source</h3>
        <ul>
          {run.rubricSources.map((source) => (
            <li key={source.id}>{source.relativePath ?? source.label}</li>
          ))}
        </ul>
      </div>

      {run.blockers.length ? (
        <div className="plain-callout">
          <h3>Missing inputs</h3>
          <ul>
            {run.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="eval-grid">
        <section className="eval-section" aria-label="Binary assertions">
          <h3>Binary assertions</h3>
          <ul className="eval-assertions">
            {run.assertions.map((assertion) => (
              <li key={assertion.id} className={assertion.status}>
                <span className="assertion-mark" aria-label={assertion.status === "pass" ? "Passing" : "Needs repair"}>
                  {assertion.status === "pass" ? <Check size={14} /> : <AlertTriangle size={14} />}
                </span>
                <span>
                  <strong>{assertion.label}</strong>
                  <small>{assertion.evidence}</small>
                  {assertion.repair ? <p>{assertion.repair}</p> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="eval-section" aria-label="Depth lens">
          <h3>Depth lens</h3>
          <ul className="eval-categories">
            {run.categories.map((category) => (
              <li key={category.id}>
                <span>
                  <strong>{category.label}</strong>
                  <small>{category.summary}</small>
                </span>
                <b>
                  {category.score}/{category.maxScore}
                </b>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="eval-section" aria-label="Repair list">
        <h3>Repairs</h3>
        {run.repairs.length ? (
          <ol className="repair-list">
            {run.repairs.map((repair) => (
              <li key={repair}>{repair}</li>
            ))}
          </ol>
        ) : (
          <p className="rule-empty">No repairs required by the deterministic gate.</p>
        )}
      </section>
    </section>
  );
}

function PortfolioBoard({
  workspace,
  selectedThesisId,
  onSelect
}: {
  workspace: ParsedWorkspace;
  selectedThesisId?: string;
  onSelect(thesis: Thesis): void | Promise<void>;
}) {
  const overlaps = buildThesisOverlaps(workspace.theses);
  return (
    <section className="board" aria-label="Portfolio board">
      {STAGES.map((stage) => {
        const theses = workspace.theses.filter((thesis) => thesis.currentStage === stage);
        return (
          <div key={stage} className="stage-column">
            <header>
              <span>{STAGE_LABELS[stage]}</span>
              <strong>{theses.length}</strong>
            </header>
            <div className="card-stack">
              {theses.map((thesis) => (
                <ThesisCard
                  key={thesis.id}
                  thesis={thesis}
                  selected={thesis.id === selectedThesisId}
                  overlap={overlaps.byThesisId.get(thesis.id)?.[0]}
                  onSelect={onSelect}
                />
              ))}
              {!theses.length ? <div className="empty-column-state">No theses</div> : null}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function ThesisCard({
  thesis,
  selected,
  overlap,
  onSelect
}: {
  thesis: Thesis;
  selected: boolean;
  overlap?: ThesisOverlap;
  onSelect(thesis: Thesis): void | Promise<void>;
}) {
  return (
    <button type="button" className={selected ? "thesis-card selected" : "thesis-card"} onClick={() => void onSelect(thesis)}>
      <strong>{thesis.title}</strong>
      <span>{thesis.completedStages.length}/{STAGES.length} stages</span>
      {needsReviewCount(thesis) ? <span className="card-review-flag">Needs review</span> : null}
      {overlap ? (
        <span className="card-overlap-flag">
          Overlaps {overlap.otherTitle}: {overlap.sharedConcepts.slice(0, 3).join(", ")}
        </span>
      ) : null}
      <small className="thesis-card-folder">{thesis.folder}</small>
      <small>{thesis.resumeContext.contextSignal}</small>
    </button>
  );
}

function PortfolioOverview({ workspace }: { workspace: ParsedWorkspace }) {
  const warnings = workspace.diagnostics.filter((diagnostic) => diagnostic.severity !== "info");
  const activeStages = STAGES.filter((stage) => workspace.theses.some((thesis) => thesis.currentStage === stage)).length;

  return (
    <header className="portfolio-overview">
      <div>
        <span className="eyebrow">{workspace.workspaceName}</span>
        <h1>Portfolio board</h1>
        <p>
          {formatCount(workspace.theses.length, "thesis")} across {formatCount(activeStages, "active stage")}.
        </p>
      </div>
      <dl aria-label="Workspace summary">
        <div>
          <dt>Files</dt>
          <dd>{workspace.summary.filesRead}</dd>
        </div>
        <div>
          <dt>Warnings</dt>
          <dd>{warnings.length}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd>{formatTime(workspace.scannedAt)}</dd>
        </div>
      </dl>
    </header>
  );
}

function CiceroSetupScreen({
  providerState,
  provider,
  model,
  apiKey,
  settingsStatus,
  settingsError,
  onProviderChange,
  onModelChange,
  onApiKeyChange,
  onSaveSettings
}: {
  providerState: CiceroProviderState;
  provider: string;
  model: string;
  apiKey: string;
  settingsStatus: "idle" | "saving" | "saved";
  settingsError?: AppError;
  onProviderChange(value: string): void;
  onModelChange(value: string): void;
  onApiKeyChange(value: string): void;
  onSaveSettings(): void;
}) {
  return (
    <section className="setup-workspace" aria-label="Cicero setup">
      <header className="setup-hero">
        <div>
          <span className="eyebrow">Setup</span>
          <h1>Cicero provider</h1>
          <p>Configure the local provider used by live stage counsel. The working surface only shows provider status.</p>
        </div>
        <div className={`provider-state ${providerState.status}`}>
          <strong>{providerState.status === "configured" ? "Provider configured" : "Provider missing"}</strong>
          <span>{providerState.message}</span>
        </div>
      </header>

      <form
        className="provider-settings setup-provider-card"
        aria-label="Cicero provider settings"
        onSubmit={(event) => {
          event.preventDefault();
          onSaveSettings();
        }}
      >
        <label>
          <span>Provider</span>
          <input
            aria-label="Provider"
            value={CICERO_CLAUDE_CODE_PROVIDER}
            placeholder={CICERO_CLAUDE_CODE_PROVIDER}
            readOnly
            onChange={(event) => onProviderChange(event.currentTarget.value)}
          />
        </label>
        <label>
          <span>Model</span>
          <input
            aria-label="Model"
            value={model}
            placeholder={CICERO_CLAUDE_CODE_DEFAULT_MODEL}
            onChange={(event) => onModelChange(event.currentTarget.value)}
          />
        </label>
        <div className="provider-note">
          <strong>Claude Code login</strong>
          <span>Topos uses your local Claude Code login. Run `claude /status` in Terminal to confirm subscription auth.</span>
        </div>
        <button type="submit" className="primary-action" disabled={settingsStatus === "saving"}>
          <Save size={15} />
          Save provider
        </button>
        {settingsStatus === "saved" ? <small>Provider saved locally.</small> : null}
        {settingsError ? (
          <div className="inline-error">
            <AlertTriangle size={16} />
            <span>
              <strong>{settingsError.code}</strong> {settingsError.message}
            </span>
          </div>
        ) : null}
      </form>
    </section>
  );
}

function ResumePanel({ thesis }: { thesis: Thesis }) {
  const context = thesis.resumeContext;
  return (
    <aside className="context-panel" aria-label="Resume context">
      <div className="section-heading">
        <span className="eyebrow">Resume Context</span>
        <h2>{context.contextSignal}</h2>
      </div>
      <ContextBlock title="Thesis" value={context.thesisSentence} />
      <ContextBlock title="Spine" value={context.argumentSpine} />
      <ContextBlock title="Proof" value={context.proofDossier} />
      <div className="context-block">
        <h3>Beats</h3>
        {context.lockedBeats.length ? (
          <ul>
            {context.lockedBeats.map((beat) => (
              <li key={beat}>{beat}</li>
            ))}
          </ul>
        ) : (
          <p>Missing.</p>
        )}
      </div>
      <div className="context-block">
        <h3>Decisions</h3>
        {context.recentDecisions.length ? (
          <ul>
            {context.recentDecisions.map((decision) => (
              <li key={decision}>{decision}</li>
            ))}
          </ul>
        ) : (
          <p>Missing.</p>
        )}
      </div>
    </aside>
  );
}

function ContextBlock({ title, value }: { title: string; value?: string }) {
  return (
    <div className="context-block">
      <h3>{title}</h3>
      <p>{value ?? "Missing."}</p>
    </div>
  );
}

interface LockLedgerItem {
  id: string;
  label: string;
  body: string;
  locked: boolean;
}

function isLockingStage(stage: StageKey): boolean {
  return stage === "spine" || stage === "beats";
}

function isResearchAutomationStage(stage: StageKey): boolean {
  return stage === "proof" || stage === "research";
}

function buildLockLedgerItems(
  thesis: Thesis,
  activeStage: Thesis["stageArtifacts"][number] | undefined,
  selectedStage: StageKey
): LockLedgerItem[] {
  const items: LockLedgerItem[] = [];

  if (selectedStage === "spine") {
    const completedActiveStage = activeStage?.exists ? activeStage : undefined;
    addLockLedgerItem(items, "Thesis sentence", thesis.resumeContext.thesisSentence, true);
    addLockLedgerItem(items, "Argument spine", thesis.resumeContext.argumentSpine, true);

    for (const section of extractArtifactSections(completedActiveStage)) {
      addLockLedgerItem(items, section.label, section.body, Boolean(activeStage?.exists));
    }

    for (const line of extractCandidateLines(completedActiveStage?.content)) {
      addLockLedgerItem(items, `Spine point ${items.length + 1}`, line, Boolean(activeStage?.exists));
    }

    if (!items.length) {
      addLockLedgerItem(items, "Thesis sentence", "No saved spine point yet. Use the chat to pressure-test this section before landing it.", false);
    }
  }

  if (selectedStage === "beats") {
    thesis.resumeContext.lockedBeats.forEach((beat, index) => {
      addLockLedgerItem(items, `Beat ${index + 1}`, beat, true);
    });

    for (const line of extractCandidateLines(activeStage?.content)) {
      addLockLedgerItem(items, `Beat ${items.length + 1}`, line, Boolean(activeStage?.exists));
    }

    if (!items.length) {
      addLockLedgerItem(items, "Beat 1", "No beat has landed yet. Use the chat to sequence the spine into necessary beats.", false);
    }
  }

  return items.slice(0, 5);
}

function findCreatedThesis(workspace: ParsedWorkspace, workingTitle: string): Thesis | undefined {
  const normalizedTitle = normalizeTitleMatch(workingTitle);
  return workspace.theses.find((thesis) => {
    const folderLeaf = thesis.folder.split("/").at(-1) ?? thesis.folder;
    return normalizeTitleMatch(thesis.title) === normalizedTitle || normalizeTitleMatch(folderLeaf) === normalizedTitle;
  });
}

function normalizeTitleMatch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function addLockLedgerItem(items: LockLedgerItem[], label: string, value: string | undefined, locked: boolean) {
  const body = compactLockText(value);
  if (!body) return;

  const duplicate = items.some((item) => item.label.toLowerCase() === label.toLowerCase() || item.body === body);
  if (duplicate) return;

  items.push({
    id: `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${items.length}`,
    label,
    body,
    locked
  });
}

function extractArtifactSections(artifact: Thesis["stageArtifacts"][number] | undefined): Array<{ label: string; body: string }> {
  if (!artifact?.content) return [];

  const lines = artifact.content.split(/\r?\n/);
  const sections: Array<{ label: string; body: string }> = [];
  let currentLabel: string | undefined;
  let currentBody: string[] = [];

  function flushSection() {
    if (!currentLabel) return;
    const body = currentBody.map(cleanMarkdownLine).filter(Boolean).join(" ");
    if (body) sections.push({ label: currentLabel, body });
  }

  for (const line of lines) {
    const heading = line.match(/^#{2,3}\s+(.+)$/);
    if (heading) {
      flushSection();
      currentLabel = heading[1].trim();
      currentBody = [];
    } else if (currentLabel) {
      currentBody.push(line);
    }
  }

  flushSection();
  return sections;
}

function extractCandidateLines(content: string | undefined): string[] {
  if (!content) return [];

  return content
    .split(/\r?\n/)
    .map(cleanMarkdownLine)
    .filter((line) => line.length > 32)
    .slice(0, 8);
}

function cleanMarkdownLine(value: string): string {
  return value
    .replace(/^#{1,6}\s+/, "")
    .replace(/^[-*]\s+/, "")
    .replace(/^>\s+/, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .trim();
}

function compactLockText(value: string | undefined): string | undefined {
  const clean = value?.replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > 180 ? `${clean.slice(0, 177).trim()}...` : clean;
}

function ScanStatus({
  workspace,
  appState,
  isLoading,
  error
}: {
  workspace: ParsedWorkspace;
  appState: AppState;
  isLoading: boolean;
  error?: AppError;
}) {
  const warnings = workspace.diagnostics.filter((diagnostic) => diagnostic.severity !== "info");
  return (
    <section className="scan-status" aria-label="Scan status" aria-busy={isLoading}>
      <div>
        <strong>{workspace.workspaceName}</strong>
        <small>{appState.workspacePath ?? workspace.workspacePath ?? "sample workspace"}</small>
      </div>
      <dl>
        <div>
          <dt>Read</dt>
          <dd>{workspace.summary.filesRead}</dd>
        </div>
        <div>
          <dt>Skip</dt>
          <dd>{workspace.summary.skippedFiles}</dd>
        </div>
        <div>
          <dt>Warn</dt>
          <dd>{warnings.length}</dd>
        </div>
      </dl>
      <small>{isLoading ? "Scanning..." : `Scanned ${formatTime(workspace.scannedAt)}`}</small>
      {error ? (
        <div className="inline-error">
          <AlertTriangle size={15} />
          <span>{error.code}: {error.message}</span>
        </div>
      ) : null}
      <Diagnostics diagnostics={workspace.diagnostics} />
    </section>
  );
}

function Diagnostics({ diagnostics }: { diagnostics: ScanDiagnostic[] }) {
  if (!diagnostics.length) return null;
  return (
    <details className="diagnostics">
      <summary>Diagnostics</summary>
      <ul>
        {diagnostics.map((diagnostic, index) => (
          <li key={`${diagnostic.code}-${diagnostic.path ?? index}`}>
            <strong>{diagnostic.code}</strong>
            <span>{diagnostic.path ? `${diagnostic.path}: ` : ""}{diagnostic.message}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function isEditableStage(stage: StageKey): stage is BlockEditStage {
  return (BLOCK_EDIT_STAGES as readonly string[]).includes(stage);
}

function chunkText(value: string, size: number): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < value.length; index += size) {
    chunks.push(value.slice(index, index + size));
  }
  return chunks.length ? chunks : [""];
}

function extractLandedStageText(artifact?: Thesis["stageArtifacts"][number]): string | undefined {
  if (!artifact?.exists || artifact.scaffold) return undefined;
  const text = (artifact.content ?? "")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (trimmed.startsWith("#")) return false;
      if (trimmed.startsWith("<!--") && trimmed.endsWith("-->")) return false;
      if (trimmed === "_No blocks yet._") return false;
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || undefined;
}

function focusedStagePrompt(stage: StageKey): string {
  switch (stage) {
    case "spine":
      return "What are the few claims, turns, and dependencies that make the argument hold?";
    case "proof":
      return "What would prove this to a skeptical reader?";
    case "beats":
      return "What sequence does the reader need to follow?";
    case "research":
      return "What needs to be found, checked, or ruled out?";
    case "signed-off":
      return "What is ready to sign off, and what still feels unresolved?";
    case "capture":
      return "Capture a thought, paste notes, or rough out what you are trying to say...";
    case "premise":
      return "What is the one to two sentence argument you want to make?";
    case "draft":
      return "Draft the argument...";
    case "eval":
      return "What should be evaluated?";
  }
}

function focusedStageStatusLabel(stage: StageKey, status: "idle" | "saving" | "saved", hasLandedText: boolean): string {
  if (status === "saving") return `Saving ${STAGE_LABELS[stage].toLowerCase()}`;
  if (status === "saved") return `${STAGE_LABELS[stage]} saved`;
  if (hasLandedText) return `Landed ${STAGE_LABELS[stage].toLowerCase()}`;
  return `Open ${STAGE_LABELS[stage].toLowerCase()}`;
}

function appendCaptureEntry(existingContent: string | undefined, entry: string, now = new Date()): string {
  const base = existingContent?.trimEnd() || "# Capture";
  return `${base}\n\n## ${formatCaptureTimestamp(now)}\n\n${entry.trim()}\n`;
}

function formatCaptureTimestamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

function spineSlotPrompt(slot: SpineSlotKey): string {
  switch (slot) {
    case "live-question":
      return "What question is the argument answering?";
    case "stakes":
      return "Why does this matter now?";
    case "thesis":
      return "What is the claim?";
    case "because-chain":
      return "What makes the claim true?";
    case "necessary-beats":
      return "What turns must the reader follow?";
    case "proof-burden":
      return "What would make this credible?";
    case "strongest-objection":
      return "What is the best objection?";
    case "answer-refutation":
      return "How does the argument answer it?";
    case "boundaries":
      return "Where does the claim stop?";
    case "so-what":
      return "What changes if the reader believes it?";
  }
}

function formatSpineSlotStatus(blocks: StageBlock[]): string {
  if (blocks.some((block) => block.status === "locked")) return "landed";
  if (blocks.some((block) => block.status === "needs-review")) return "review";
  return "drafting";
}

function uniqueSpineBlocks(blocks: StageBlock[]): StageBlock[] {
  const seen = new Set<string>();
  return blocks.filter((block) => {
    const key = block.content.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatSpineBlockContent(content: string): string {
  const clean = content.replace(/\s+/g, " ").trim();
  return clean.length > 220 ? `${clean.slice(0, 217).trim()}...` : clean;
}

function formatBlockStatus(status: StageBlock["status"]): string {
  switch (status) {
    case "locked":
      return "landed";
    case "needs-review":
      return "needs review";
    case "working":
      return "drafting";
  }
}

function normalizeError(caught: unknown): AppError {
  if (typeof caught === "object" && caught && "code" in caught && "message" in caught) {
    return caught as AppError;
  }

  if (caught instanceof Error) {
    return { code: "CommandFailed", message: caught.message };
  }

  return { code: "CommandFailed", message: String(caught) };
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric"
  }).format(date);
}

function formatCount(count: number, noun: string): string {
  const plural = noun === "thesis" ? "theses" : `${noun}s`;
  return `${count} ${count === 1 ? noun : plural}`;
}

function needsReviewCount(thesis: Thesis): number {
  return thesis.stageArtifacts.filter((artifact) => artifact.review.status === "needs-review").length;
}

function formatStageReviewSummary(artifact: Thesis["stageArtifacts"][number]): string {
  if (artifact.review.status !== "needs-review") return "Current";
  const firstReason = artifact.review.reasons[0];
  if (!firstReason) return "Needs review";
  const suffix = artifact.review.reasons.length > 1 ? ` +${artifact.review.reasons.length - 1}` : "";
  const firstImpact = firstReason.impacts[0];
  const impactCopy = firstImpact ? `; review ${firstImpact.targetLabel}` : "";
  return `${firstReason.upstreamLabel} changed after ${artifact.label}${impactCopy}${suffix}`;
}

function formatMastheadReview(artifact?: Thesis["stageArtifacts"][number]): string {
  if (!artifact || !artifact.exists) return "Not started";
  if (artifact.review.status === "needs-review") return `Needs review: ${formatStageReviewSummary(artifact)}`;
  return "Current";
}
