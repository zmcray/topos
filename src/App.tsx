import {
  AlertTriangle,
  ChevronRight,
  FolderOpen,
  PanelLeft,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings
} from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import {
  appendCaptureEntry,
  chunkText,
  compactDecisionText,
  describeBlockForDecision,
  findCreatedThesis,
  isEditableStage,
  isResearchAutomationStage,
  needsReviewCount,
  normalizeError,
  type AppError,
  type BlockSaveStatus,
  type ChatMessage,
  type SaveStatus
} from "./app-helpers";
import toposIconUrl from "./assets/brand/topos-icon.svg";
import { CiceroSetupScreen } from "./components/CiceroSetup";
import { DraftCanvas } from "./components/DraftCanvas";
import { EvalStagePanel } from "./components/EvalPanel";
import { SelectedThesisMasthead, StageFilter, StagePipeline } from "./components/Masthead";
import { DecisionTrailPanel, ScanStatus, VoiceLearningPanel } from "./components/Panels";
import { PortfolioBoard, PortfolioOverview } from "./components/Portfolio";
import { StageChatPanel } from "./components/StageWorkspaces";
import { sampleInventory } from "./sample-data";
import {
  buildBlockWorkspaceFromBlocks,
  buildBlockWorkspace,
  buildCanonicalStageWrites,
  createStageBlock,
  defaultRoleForStage,
  updateStageBlockAssignment,
  type ArgumentRole,
  type BlockEditStage,
  type SpineSlotKey,
  type StageBlock
} from "./domain/blocks";
import { buildCiceroStageContext } from "./domain/cicero";
import {
  appendChatExchange,
  chatHistoryForStage,
  ciceroChatRelativePath,
  parseCiceroChatLog
} from "./domain/cicero-chat";
import {
  CICERO_CLAUDE_CODE_DEFAULT_MODEL,
  CICERO_CLAUDE_CODE_PROVIDER,
  applyCiceroActionProposal,
  buildCiceroChatTurn,
  buildCiceroProviderPrompt,
  buildCiceroProviderState,
  isClaudeCodeProvider,
  type CiceroActionProposal
} from "./domain/cicero-live";
import { buildCorpusFewShotContext } from "./domain/corpus";
import { buildAcceptedEditDecision, type AcceptedEditDecision } from "./domain/decisions";
import {
  applyDraftProposal,
  buildDraftCanvasState,
  createTighteningProposal,
  insertDraftNote,
  type DraftProposal,
  type DraftSelection
} from "./domain/draft";
import { buildEvalRun } from "./domain/evaluation";
import { buildVoiceLearningLoop, buildVoiceLearningWrite, buildVoiceRulesHarness } from "./domain/rules";
import { buildResearchAutomation } from "./domain/research";
import {
  diffReviewSections,
  extractReviewSections,
  parseReviewState,
  type ReviewSection,
  type ReviewState
} from "./domain/review-diff";
import { parseSessionState, restorableDraftSession, withDraftSession, type SessionState } from "./domain/session-state";
import { STAGE_LABELS, STAGES, upstreamStagesFor, type StageKey, type Thesis, parseWorkspaceInventory } from "./domain/topos";
import type { AppState, WorkspaceInventory } from "./domain/scan";
import { type ToposCommands, tauriCommands } from "./tauri";

interface AppProps {
  commands?: ToposCommands;
}

type AppScreen = "workspace" | "cicero-setup";

export function App({ commands = tauriCommands }: AppProps) {
  const [inventory, setInventory] = useState<WorkspaceInventory>(sampleInventory);
  const [appState, setAppState] = useState<AppState>({});
  const [activeScreen, setActiveScreen] = useState<AppScreen>("workspace");
  const [selectedThesisId, setSelectedThesisId] = useState<string>();
  const [selectedStage, setSelectedStage] = useState<StageKey>("capture");
  const [railStageFilter, setRailStageFilter] = useState<StageKey | "all">("all");
  const [stageNotice, setStageNotice] = useState<{ requested: StageKey; fallback: StageKey }>();
  const [reviewState, setReviewState] = useState<ReviewState>({});
  const sessionStateRef = useRef<SessionState>({});
  const [sessionReady, setSessionReady] = useState(false);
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
  const [ciceroSettingsStatus, setCiceroSettingsStatus] = useState<SaveStatus>("idle");
  const [ciceroSettingsError, setCiceroSettingsError] = useState<AppError>();
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatThreadCache = useRef(new Map<string, ChatMessage[]>());
  const chatThreadKey = useRef<string | undefined>(undefined);
  const [ciceroProposals, setCiceroProposals] = useState<CiceroActionProposal[]>([]);
  const [ciceroError, setCiceroError] = useState<AppError>();
  const [isCiceroStreaming, setIsCiceroStreaming] = useState(false);
  const [researchSaveStatus, setResearchSaveStatus] = useState<SaveStatus>("idle");
  const [researchSaveError, setResearchSaveError] = useState<AppError>();
  const [captureSaveStatus, setCaptureSaveStatus] = useState<SaveStatus>("idle");
  const [captureImportStatus, setCaptureImportStatus] = useState<"idle" | "importing" | "imported">("idle");
  const [captureError, setCaptureError] = useState<AppError>();
  const [premiseSaveStatus, setPremiseSaveStatus] = useState<SaveStatus>("idle");
  const [premiseError, setPremiseError] = useState<AppError>();
  const [focusedSaveStatus, setFocusedSaveStatus] = useState<SaveStatus>("idle");
  const [focusedError, setFocusedError] = useState<AppError>();

  const workspace = useMemo(() => parseWorkspaceInventory(inventory), [inventory]);
  const railTheses = useMemo(
    () => (railStageFilter === "all" ? workspace.theses : workspace.theses.filter((thesis) => thesis.currentStage === railStageFilter)),
    [railStageFilter, workspace.theses]
  );
  const selectedThesis = workspace.theses.find((thesis) => thesis.id === selectedThesisId);
  const activeStage = selectedThesis?.stageArtifacts.find((artifact) => artifact.stage === selectedStage);
  const ciceroContext = useMemo(
    () => (selectedThesis ? buildCiceroStageContext(selectedThesis, selectedStage) : undefined),
    [selectedStage, selectedThesis]
  );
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
  const draftCanvasState = useMemo(
    () => (selectedThesis ? buildDraftCanvasState(selectedThesis, workspace.workspacePath) : undefined),
    [selectedThesis, workspace.workspacePath]
  );
  const persistedDraftText = selectedThesis?.stageArtifacts.find((artifact) => artifact.stage === "draft")?.content ?? "";
  const [draftText, setDraftText] = useState("");
  const [draftSelection, setDraftSelection] = useState<DraftSelection>({ from: 0, to: 0, text: "" });
  const [draftNote, setDraftNote] = useState("tighten this");
  const [draftProposal, setDraftProposal] = useState<DraftProposal>();
  const [draftSaveStatus, setDraftSaveStatus] = useState<BlockSaveStatus>("idle");
  const [draftError, setDraftError] = useState<AppError>();
  const [decisionStatus, setDecisionStatus] = useState<"idle" | "capturing" | "captured" | "error">("idle");
  const [decisionError, setDecisionError] = useState<AppError>();
  const [draftRestore, setDraftRestore] = useState<{ selection?: { from: number; to: number }; scrollTop?: number }>({});
  const [draftScrollTop, setDraftScrollTop] = useState(0);
  const draftLoadKey = `${selectedThesis?.id ?? "none"}:${selectedStage}:${draftCanvasState?.relativePath ?? "new"}`;
  // Deferring the draft text keeps rule scanning and eval scoring off the
  // per-keystroke render path; React catches the derived work up when idle.
  const deferredDraftText = useDeferredValue(draftText);
  const voiceRulesHarness = useMemo(
    () => buildVoiceRulesHarness(inventory, selectedStage === "draft" ? deferredDraftText : persistedDraftText),
    [deferredDraftText, inventory, persistedDraftText, selectedStage]
  );
  const evalRun = useMemo(
    () =>
      selectedThesis && selectedStage === "eval"
        ? buildEvalRun({
            thesis: selectedThesis,
            voiceRulesHarness,
            workspaceFiles: inventory.files
          })
        : undefined,
    [inventory.files, selectedStage, selectedThesis, voiceRulesHarness]
  );
  const upstreamChanges = useMemo(() => {
    if (!selectedThesis || !activeStage || activeStage.review.status !== "needs-review") return [];
    const snapshots = reviewState[selectedThesis.folder]?.[selectedStage];
    if (!snapshots) return [];
    return activeStage.review.reasons.flatMap((reason) => {
      const upstream = selectedThesis.stageArtifacts.find((candidate) => candidate.stage === reason.upstreamStage);
      if (!upstream?.content) return [];
      const changes = diffReviewSections(snapshots[reason.upstreamStage], extractReviewSections(upstream.content));
      return changes.length ? [`${reason.upstreamLabel}: ${changes.join(", ")}`] : [];
    });
  }, [activeStage, reviewState, selectedStage, selectedThesis]);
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
  const [voiceLearningStatus, setVoiceLearningStatus] = useState<SaveStatus>("idle");
  const [voiceLearningError, setVoiceLearningError] = useState<AppError>();
  const [proposalUndo, setProposalUndo] = useState<{ blocks: StageBlock[]; title: string }>();
  const [activeRepair, setActiveRepair] = useState<string>();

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

        setReviewState(parseReviewState(await commands.loadReviewState().catch(() => "{}")));
        if (cancelled) return;
        sessionStateRef.current = parseSessionState(await commands.loadSessionState().catch(() => "{}"));
        if (cancelled) return;
        setSessionReady(true);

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

    // Restore unsaved edits, cursor, and scroll from the last session — but
    // only if the draft file on disk is still the version they were based on.
    const session =
      sessionReady && selectedThesis
        ? restorableDraftSession(sessionStateRef.current, selectedThesis.folder, draftCanvasState.content, draftCanvasState.modifiedAt)
        : undefined;

    setDraftText(session?.text ?? draftCanvasState.content);
    setDraftSelection(
      session
        ? {
            from: session.selection.from,
            to: session.selection.to,
            text: session.text.slice(session.selection.from, session.selection.to)
          }
        : { from: 0, to: 0, text: "" }
    );
    setDraftRestore(session ? { selection: session.selection, scrollTop: session.scrollTop } : {});
    setDraftProposal(undefined);
    setDraftSaveStatus(session && session.text !== draftCanvasState.content ? "dirty" : "idle");
    setDraftError(undefined);
    setDecisionStatus("idle");
    setDecisionError(undefined);
  }, [draftLoadKey, selectedStage, sessionReady]);

  // Persist the draft session (unsaved text, cursor, scroll) device-locally,
  // debounced off the typing path.
  useEffect(() => {
    if (!sessionReady || selectedStage !== "draft" || !selectedThesis || !draftCanvasState?.writable) return;

    const timer = window.setTimeout(() => {
      const next = withDraftSession(sessionStateRef.current, selectedThesis.folder, {
        text: draftText,
        selection: { from: draftSelection.from, to: draftSelection.to },
        scrollTop: draftScrollTop,
        baseModifiedAt: draftCanvasState.modifiedAt
      });
      sessionStateRef.current = next;
      void commands.saveSessionState(JSON.stringify(next)).catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [draftScrollTop, draftSelection, draftText, selectedStage, sessionReady]);

  useEffect(() => {
    const nextBlocks = derivedBlockWorkspace?.blocks ?? [];
    setEditableBlocks(nextBlocks);
    // Rescans after saves land here too; keep the writer's block selection
    // instead of snapping back to the first block.
    setSelectedBlockId((current) =>
      current && nextBlocks.some((block) => block.id === current) ? current : nextBlocks[0]?.id
    );
    setBlockSaveStatus("idle");
    setBlockSaveError(undefined);
    // Proposals are cleared by the chat-thread effect on thesis/stage change,
    // not here: rescans also happen after chat persistence, and wiping fresh
    // proposals on every save would discard them moments after they appear.
  }, [derivedBlockWorkspace?.thesisId, inventory.summary.scannedAt, inventory.files.length]);

  useEffect(() => {
    setProposalUndo(undefined);
    setActiveRepair(undefined);
  }, [derivedBlockWorkspace?.thesisId]);

  // Each thesis+stage pair is its own Cicero conversation. Threads live in a
  // session cache; a thread visited for the first time hydrates from the
  // thesis-local cicero-chat.md log.
  useEffect(() => {
    const nextKey = selectedThesis ? `${selectedThesis.id}:${selectedStage}` : undefined;
    if (nextKey === chatThreadKey.current) return;

    setChatMessages((current) => {
      if (chatThreadKey.current) {
        chatThreadCache.current.set(chatThreadKey.current, current);
      }
      chatThreadKey.current = nextKey;
      if (!nextKey || !selectedThesis) return [];

      const cached = chatThreadCache.current.get(nextKey);
      if (cached) return cached;

      const logContent = inventory.files.find(
        (candidate) => candidate.relativePath === ciceroChatRelativePath(selectedThesis.folder)
      )?.content;
      return chatHistoryForStage(parseCiceroChatLog(logContent), selectedStage).map((entry, index) => ({
        id: `restored-${nextKey}-${index}`,
        role: entry.role,
        text: entry.text
      }));
    });
    setCiceroProposals([]);
  }, [inventory.files, selectedStage, selectedThesis]);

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

  function workRepair(repair: string) {
    setActiveRepair(repair);
    setDraftNote(repair);
    void selectStage("draft");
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

      // Snapshot each upstream stage's sections so the next staleness can say
      // WHAT changed, not just that something did.
      const snapshots: Partial<Record<StageKey, ReviewSection[]>> = {};
      for (const upstreamStage of upstreamStagesFor(stage)) {
        const upstream = selectedThesis.stageArtifacts.find((candidate) => candidate.stage === upstreamStage);
        if (upstream?.exists && upstream.content !== undefined) {
          snapshots[upstreamStage] = extractReviewSections(upstream.content);
        }
      }
      const nextReviewState: ReviewState = {
        ...reviewState,
        [selectedThesis.folder]: {
          ...reviewState[selectedThesis.folder],
          [stage]: snapshots
        }
      };
      setReviewState(nextReviewState);
      await commands.saveReviewState(JSON.stringify(nextReviewState));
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
      const nextInventory = await commands.saveStageArtifacts(
        selectedThesis.folder,
        writes.map((write) => ({
          relativePath: write.relativePath,
          expectedModifiedAt: write.expectedModifiedAt,
          content: write.content
        })),
        "blocks",
        decision,
        why,
        edit?.original,
        edit?.replacement
      );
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

    const history = chatMessages
      .filter((candidate) => !candidate.streaming && candidate.text.trim())
      .map((candidate) => ({ role: candidate.role, text: candidate.text }));
    const turnInput = {
      thesis: selectedThesis,
      workspace: blockWorkspace,
      context: ciceroContext,
      corpusFewShots,
      selectedBlockId,
      history,
      message
    };
    const turn = buildCiceroChatTurn(turnInput);
    const prompt = buildCiceroProviderPrompt(turnInput);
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
        void persistChatExchange(message, response.text);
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
    void persistChatExchange(message, turn.text);
  }

  async function persistChatExchange(userText: string, ciceroText: string) {
    if (!selectedThesis) return;
    try {
      const relativePath = ciceroChatRelativePath(selectedThesis.folder);
      const existing = inventory.files.find((candidate) => candidate.relativePath === relativePath);
      const content = appendChatExchange(existing?.content, selectedStage, userText, ciceroText, new Date().toISOString());
      setInventory(await commands.saveStageArtifact(selectedThesis.folder, relativePath, existing?.modifiedAt, content));
    } catch {
      // Chat persistence is best-effort; never block or fail the conversation.
    }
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
              upstreamChanges={upstreamChanges}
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
                  <EvalStagePanel run={evalRun} onWorkRepair={workRepair} />
                ) : selectedStage === "draft" && draftCanvasState ? (
                  <>
                    {activeRepair ? (
                      <p className="stage-notice repair-notice" role="status">
                        Working repair: {activeRepair}
                        <button type="button" onClick={() => setActiveRepair(undefined)}>
                          Done
                        </button>
                      </p>
                    ) : null}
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
                    restoreSelection={draftRestore.selection}
                    restoreScrollTop={draftRestore.scrollTop}
                    onChange={updateDraftText}
                    onSelectionChange={setDraftSelection}
                    onScrollTopChange={setDraftScrollTop}
                    onNoteChange={setDraftNote}
                    onAddNote={addDraftNote}
                    onPropose={proposeDraftEdit}
                    onAccept={acceptDraftProposal}
                    onReject={rejectDraftProposal}
                    onSave={() => void saveDraft()}
                  />
                  </>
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
