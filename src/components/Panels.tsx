import { AlertTriangle, Save } from "lucide-react";

import {
  RESEARCH_INPUT_STAGES,
  buildLockLedgerItems,
  formatDecisionTimestamp,
  formatTime,
  isEditableStage,
  type AppError,
  type BlockSaveStatus
} from "../app-helpers";
import {
  ARGUMENT_ROLES,
  ARGUMENT_ROLE_LABELS,
  BLOCK_EDIT_STAGES,
  SPINE_SLOT_LABELS,
  SPINE_SLOT_KEYS,
  type ArgumentRole,
  type BlockEditStage,
  type BlockWorkspace,
  type SpineSlotKey
} from "../domain/blocks";
import type { CorpusFewShotContext } from "../domain/corpus";
import type { ParsedDecision } from "../domain/decisions";
import type { ResearchAutomation } from "../domain/research";
import type { VoiceLearningLoop } from "../domain/rules";
import type { AppState, ScanDiagnostic } from "../domain/scan";
import { STAGE_LABELS, type ParsedWorkspace, type StageKey, type Thesis } from "../domain/topos";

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

export function CorpusFewShotPanel({ context }: { context: CorpusFewShotContext }) {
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

export function LockLedger({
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

export function BlockWorkspacePanel({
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

export function ResumePanel({ thesis }: { thesis: Thesis }) {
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

export function ContextBlock({ title, value }: { title: string; value?: string }) {
  return (
    <div className="context-block">
      <h3>{title}</h3>
      <p>{value ?? "Missing."}</p>
    </div>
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
