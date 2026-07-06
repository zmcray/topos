export interface DraftSessionState {
  text: string;
  selection: { from: number; to: number };
  scrollTop: number;
  // modifiedAt of the draft file this unsaved text was based on. If the file
  // has changed on disk since (external edit), the stale session text is
  // discarded instead of clobbering the newer content.
  baseModifiedAt?: number;
}

// sessionState[thesisFolder].draft — device-local UI state, stored beside app
// settings, never inside the workspace folder.
export type SessionState = Record<string, { draft?: DraftSessionState }>;

export function parseSessionState(raw: string | undefined): SessionState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as SessionState) : {};
  } catch {
    return {};
  }
}

export function restorableDraftSession(
  state: SessionState,
  thesisFolder: string,
  persistedText: string,
  persistedModifiedAt: number | undefined
): DraftSessionState | undefined {
  const draft = state[thesisFolder]?.draft;
  if (!draft) return undefined;
  if (draft.baseModifiedAt !== persistedModifiedAt) return undefined;
  if (draft.text === persistedText) {
    // Nothing unsaved — still worth restoring cursor and scroll.
    return draft;
  }
  return draft;
}

export function withDraftSession(
  state: SessionState,
  thesisFolder: string,
  draft: DraftSessionState | undefined
): SessionState {
  if (!draft) {
    if (!state[thesisFolder]?.draft) return state;
    const next = { ...state, [thesisFolder]: { ...state[thesisFolder] } };
    delete next[thesisFolder].draft;
    return next;
  }
  return { ...state, [thesisFolder]: { ...state[thesisFolder], draft } };
}
