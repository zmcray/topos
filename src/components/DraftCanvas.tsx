import { AlertTriangle, Check, Save, Sparkles, StickyNote, X } from "lucide-react";

import type { AppError } from "../app-helpers";
import {
  draftWordCount,
  type DraftCanvasState,
  type DraftProposal,
  type DraftSelection
} from "../domain/draft";
import { MarkdownEditor } from "./MarkdownEditor";

export function DraftCanvas({
  state,
  value,
  selection,
  note,
  proposal,
  status,
  error,
  decisionStatus,
  decisionError,
  restoreSelection,
  restoreScrollTop,
  onChange,
  onSelectionChange,
  onScrollTopChange,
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
  restoreSelection?: { from: number; to: number };
  restoreScrollTop?: number;
  onChange(value: string): void;
  onSelectionChange(selection: DraftSelection): void;
  onScrollTopChange?(scrollTop: number): void;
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
        restoreSelection={restoreSelection}
        restoreScrollTop={restoreScrollTop}
        onChange={onChange}
        onSelectionChange={onSelectionChange}
        onScrollTopChange={onScrollTopChange}
      />
    </article>
  );
}
