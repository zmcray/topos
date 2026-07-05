import { AlertTriangle, Check, Plus, Save, Send, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";

import {
  extractLandedStageText,
  focusedStagePrompt,
  focusedStageStatusLabel,
  formatBlockStatus,
  formatSpineBlockContent,
  formatSpineSlotStatus,
  formatStageReviewSummary,
  isEditableStage,
  spineSlotPrompt,
  uniqueSpineBlocks,
  type AppError,
  type ChatMessage
} from "../app-helpers";
import {
  ARGUMENT_ROLES,
  ARGUMENT_ROLE_LABELS,
  BLOCK_EDIT_STAGES,
  SPINE_SLOT_LABELS,
  SPINE_SLOT_KEYS,
  defaultRoleForStage,
  type ArgumentRole,
  type BlockEditStage,
  type BlockWorkspace,
  type SpineSlotKey
} from "../domain/blocks";
import type { CiceroStageContext } from "../domain/cicero";
import type { CiceroActionProposal, CiceroProviderState } from "../domain/cicero-live";
import type { ResearchAutomation } from "../domain/research";
import { STAGE_LABELS, type StageKey, type Thesis } from "../domain/topos";
import { ResearchAutomationPanel } from "./Panels";

export function StageChatPanel({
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

export function FocusedStageWorkspace({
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

export function SpineOutline({ workspace }: { workspace: BlockWorkspace }) {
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

export function CaptureWorkspace({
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

export function PremiseWorkspace({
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

export function ChatComposer({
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
