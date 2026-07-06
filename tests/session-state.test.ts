import { describe, expect, it } from "vitest";

import { parseSessionState, restorableDraftSession, withDraftSession } from "../src/domain/session-state";

const draft = {
  text: "Operators win because cadence compounds",
  selection: { from: 10, to: 14 },
  scrollTop: 320,
  baseModifiedAt: 42
};

describe("session state", () => {
  it("round-trips a draft session through withDraftSession", () => {
    const state = withDraftSession({}, "operator", draft);
    expect(state.operator.draft).toEqual(draft);

    const cleared = withDraftSession(state, "operator", undefined);
    expect(cleared.operator.draft).toBeUndefined();
  });

  it("restores only when the disk draft is still the version the session was based on", () => {
    const state = withDraftSession({}, "operator", draft);

    expect(restorableDraftSession(state, "operator", "persisted text", 42)).toEqual(draft);
    expect(restorableDraftSession(state, "operator", "persisted text", 99)).toBeUndefined();
    expect(restorableDraftSession(state, "other-thesis", "persisted text", 42)).toBeUndefined();
  });

  it("parses defensively", () => {
    expect(parseSessionState(undefined)).toEqual({});
    expect(parseSessionState("not json")).toEqual({});
    expect(parseSessionState('{"operator":{}}')).toEqual({ operator: {} });
  });
});
