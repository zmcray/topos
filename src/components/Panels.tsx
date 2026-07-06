import { AlertTriangle, Save } from "lucide-react";

import {
  RESEARCH_INPUT_STAGES,
  formatDecisionTimestamp,
  formatTime,
  type AppError
} from "../app-helpers";
import type { ParsedDecision } from "../domain/decisions";
import type { ResearchAutomation } from "../domain/research";
import type { VoiceLearningLoop } from "../domain/rules";
import type { AppState, ScanDiagnostic } from "../domain/scan";
import { STAGE_LABELS, type ParsedWorkspace, type StageKey } from "../domain/topos";

export function VoiceLearningPanel({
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

export function DecisionTrailPanel({ decisions, selectedStage }: { decisions: ParsedDecision[]; selectedStage: StageKey }) {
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

export function ResearchAutomationPanel({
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

export function ScanStatus({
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

export function Diagnostics({ diagnostics }: { diagnostics: ScanDiagnostic[] }) {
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
