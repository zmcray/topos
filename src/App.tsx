import {
  AlertTriangle,
  Check,
  ChevronRight,
  FolderOpen,
  PanelLeft,
  RefreshCw,
  RotateCcw
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { sampleInventory } from "./sample-data";
import { buildCiceroStageContext, type CiceroStageContext } from "./domain/cicero";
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

            <div className="side-stack">
              {ciceroContext ? <CiceroPanel context={ciceroContext} /> : null}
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
