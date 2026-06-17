import {
  AlertTriangle,
  Check,
  ChevronRight,
  FolderOpen,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  StickyNote,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { MarkdownEditor } from "./components/MarkdownEditor";
import { sampleInventory } from "./sample-data";
import { buildCiceroStageContext, type CiceroStageContext } from "./domain/cicero";
import { buildAcceptedEditDecision, type AcceptedEditDecision } from "./domain/decisions";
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
import { buildVoiceRulesHarness, type VoiceRulesHarness } from "./domain/rules";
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

export function App({ commands = tauriCommands }: AppProps) {
  const [inventory, setInventory] = useState<WorkspaceInventory>(sampleInventory);
  const [appState, setAppState] = useState<AppState>({});
  const [selectedThesisId, setSelectedThesisId] = useState<string>();
  const [selectedStage, setSelectedStage] = useState<StageKey>("capture");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<AppError>();

  const workspace = useMemo(() => parseWorkspaceInventory(inventory), [inventory]);
  const selectedThesis = workspace.theses.find((thesis) => thesis.id === selectedThesisId) ?? workspace.theses[0];
  const activeStage = selectedThesis?.stageArtifacts.find((artifact) => artifact.stage === selectedStage);
  const ciceroContext = selectedThesis ? buildCiceroStageContext(selectedThesis, selectedStage) : undefined;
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
      return;
    }

    const selectedExists = workspace.theses.some((thesis) => thesis.id === selectedThesisId);
    if (!selectedThesisId || !selectedExists) {
      setSelectedThesisId(workspace.theses[0].id);
    }
  }, [selectedThesisId, workspace.theses]);

  useEffect(() => {
    if (!selectedThesis) return;
    if (!selectedThesis.stageArtifacts.some((artifact) => artifact.stage === selectedStage)) {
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

  async function chooseWorkspace() {
    setIsLoading(true);
    setError(undefined);
    try {
      const nextInventory = await commands.chooseWorkspace();
      setInventory(nextInventory);
      const parsed = parseWorkspaceInventory(nextInventory);
      const first = parsed.theses[0];
      setSelectedThesisId(first?.id);
      setSelectedStage(first?.currentStage ?? "capture");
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

  async function clearWorkspace() {
    setIsLoading(true);
    setError(undefined);
    try {
      const nextState = await commands.clearWorkspace();
      setAppState(nextState);
      setInventory(sampleInventory);
      setSelectedThesisId(undefined);
      setSelectedStage("capture");
    } catch (caught) {
      setError(normalizeError(caught));
    } finally {
      setIsLoading(false);
    }
  }

  async function selectThesis(thesis: Thesis) {
    setSelectedThesisId(thesis.id);
    setSelectedStage(thesis.currentStage);
    setAppState(await commands.saveSelection(thesis.id, thesis.currentStage));
  }

  async function selectStage(stage: StageKey) {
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

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Theses">
        <div className="brand-block">
          <div>
            <span className="eyebrow">Topos</span>
            <h1>Thesis Portfolio</h1>
          </div>
          <PanelLeft aria-hidden="true" size={20} />
        </div>

        <div className="toolbar">
          <button type="button" onClick={chooseWorkspace} title="Choose workspace folder" disabled={isLoading}>
            <FolderOpen size={16} />
            Workspace
          </button>
          <button type="button" onClick={refreshWorkspace} title="Refresh workspace scan" disabled={isLoading}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button type="button" className="icon-button" onClick={clearWorkspace} title="Return to sample workspace" disabled={isLoading}>
            <RotateCcw size={16} />
          </button>
        </div>

        <ScanStatus workspace={workspace} appState={appState} isLoading={isLoading} error={error} />

        <nav className="thesis-list">
          {workspace.theses.map((thesis) => (
            <button
              key={thesis.id}
              type="button"
              className={thesis.id === selectedThesis?.id ? "thesis-row selected" : "thesis-row"}
              onClick={() => void selectThesis(thesis)}
            >
              <span>
                <strong>{thesis.title}</strong>
                <small>{STAGE_LABELS[thesis.currentStage]} · {thesis.resumeContext.contextSignal}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </nav>
      </aside>

      <section className="workspace">
        <PortfolioBoard workspace={workspace} selectedThesisId={selectedThesis?.id} onSelect={selectThesis} />

        {selectedThesis ? (
          <section className="detail-grid">
            <div className="stage-panel">
              <div className="section-heading">
                <span className="eyebrow">Pipeline</span>
                <h2>{selectedThesis.title}</h2>
              </div>
              <div className="stage-list">
                {selectedThesis.stageArtifacts.map((artifact) => (
                  <button
                    type="button"
                    key={artifact.stage}
                    className={artifact.stage === selectedStage ? "stage-row selected" : "stage-row"}
                    onClick={() => void selectStage(artifact.stage)}
                  >
                    <span className={artifact.exists ? "stage-dot complete" : "stage-dot"}>{artifact.exists ? <Check size={12} /> : null}</span>
                    <span>
                      <strong>{artifact.label}</strong>
                      <small>{artifact.relativePath ?? "No artifact yet"}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {selectedStage === "draft" && draftCanvasState ? (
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
                voiceRulesHarness={voiceRulesHarness}
                onChange={updateDraftText}
                onSelectionChange={setDraftSelection}
                onNoteChange={setDraftNote}
                onAddNote={addDraftNote}
                onPropose={proposeDraftEdit}
                onAccept={acceptDraftProposal}
                onReject={rejectDraftProposal}
                onSave={() => void saveDraft()}
              />
            ) : (
              <Reader activeStage={activeStage} selectedStage={selectedStage} />
            )}

            <div className="side-stack">
              {ciceroContext ? <CiceroPanel context={ciceroContext} /> : null}
              {selectedStage === "eval" ? <VoiceRulesPanel harness={voiceRulesHarness} title="Eval voice signal" /> : null}
              <ResumePanel thesis={selectedThesis} />
            </div>
          </section>
        ) : (
          <div className="empty-state wide">No theses found in this workspace.</div>
        )}
      </section>
    </main>
  );
}

function Reader({ activeStage, selectedStage }: { activeStage?: Thesis["stageArtifacts"][number]; selectedStage: StageKey }) {
  return (
    <article className="reader">
      <div className="section-heading">
        <span className="eyebrow">{activeStage?.label ?? STAGE_LABELS[selectedStage]}</span>
        <h2>{activeStage?.title ?? "Missing artifact"}</h2>
      </div>
      {activeStage?.exists ? (
        <>
          <div className="heading-strip">
            {activeStage.headings.slice(0, 8).map((heading) => (
              <span key={`${heading.line}-${heading.text}`}>{heading.text}</span>
            ))}
          </div>
          <pre>{activeStage.content}</pre>
        </>
      ) : (
        <div className="empty-state">No markdown artifact matched this stage.</div>
      )}
    </article>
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
  voiceRulesHarness,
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
  voiceRulesHarness: VoiceRulesHarness;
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
    <article className="reader draft-canvas">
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

      <VoiceRulesPanel harness={voiceRulesHarness} title="Voice & rules" />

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

function VoiceRulesPanel({ harness, title }: { harness: VoiceRulesHarness; title: string }) {
  const visibleViolations = harness.violations.slice(0, 5);

  return (
    <section className="voice-rules-panel" aria-label={title}>
      <div className="section-heading">
        <span className="eyebrow">Voice & rules</span>
        <h2>{title}</h2>
      </div>

      <div className="rule-summary">
        <strong>{formatCount(harness.summary.violationCount, "violation")}</strong>
        <span>{formatCount(harness.summary.ruleCount, "rule")}</span>
        <span>{formatCount(harness.summary.sourceCount, "source")}</span>
      </div>

      {harness.summary.status === "no-rules" ? (
        <p className="rule-empty">No voice rule files found.</p>
      ) : visibleViolations.length ? (
        <ul className="rule-violations">
          {visibleViolations.map((violation) => (
            <li key={violation.id}>
              <strong>{violation.match}</strong>
              <small>{violation.sourcePath} · line {violation.line}</small>
              <p>{violation.excerpt}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rule-empty">No rule violations in this draft.</p>
      )}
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
                <button
                  type="button"
                  key={thesis.id}
                  className={thesis.id === selectedThesisId ? "thesis-card selected" : "thesis-card"}
                  onClick={() => void onSelect(thesis)}
                >
                  <strong>{thesis.title}</strong>
                  <span>{thesis.completedStages.length}/{STAGES.length} stages</span>
                  <small>{thesis.resumeContext.contextSignal}</small>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function CiceroPanel({ context }: { context: CiceroStageContext }) {
  return (
    <aside className="cicero-panel" aria-label="Cicero">
      <div className="section-heading">
        <span className="eyebrow">Cicero</span>
        <h2>Stage counsel</h2>
      </div>
      <p className="cicero-mission">{context.mission}</p>

      <div className="context-block">
        <h3>Inputs in use</h3>
        <ul className="input-list">
          {context.contextInputs.map((input) => (
            <li key={input.stage} className={input.present ? "input-row present" : "input-row missing"}>
              <span>
                <strong>{input.label}</strong>
                <small>{input.relativePath ?? "Missing artifact"}</small>
              </span>
              {input.excerpt ? <p>{input.excerpt}</p> : null}
            </li>
          ))}
        </ul>
      </div>

      {context.missingInputs.length ? (
        <div className="context-block">
          <h3>Missing inputs</h3>
          <ul>
            {context.missingInputs.map((input) => (
              <li key={input.stage}>{input.action}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="context-block">
        <h3>Next moves</h3>
        <ul>
          {context.nextMoves.map((move) => (
            <li key={move}>{move}</li>
          ))}
        </ul>
      </div>

      <div className="context-block">
        <h3>Future wrapper</h3>
        <p>{context.wrapperHook}</p>
      </div>
    </aside>
  );
}

function ResumePanel({ thesis }: { thesis: Thesis }) {
  const context = thesis.resumeContext;
  return (
    <aside className="context-panel">
      <div className="section-heading">
        <span className="eyebrow">Resume Context</span>
        <h2>{context.contextSignal}</h2>
      </div>
      <ContextBlock title="Thesis" value={context.thesisSentence} />
      <ContextBlock title="Spine" value={context.argumentSpine} />
      <ContextBlock title="Proof" value={context.proofDossier} />
      <div className="context-block">
        <h3>Locked Beats</h3>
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
    <section className="scan-status" aria-label="Scan status">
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
          <dt>Skipped</dt>
          <dd>{workspace.summary.skippedFiles}</dd>
        </div>
        <div>
          <dt>Warnings</dt>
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
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
