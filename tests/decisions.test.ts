import { describe, expect, it } from "vitest";

import { buildAcceptedEditDecision } from "../src/domain/decisions";

describe("decision capture domain", () => {
  it("builds an accepted-edit decision with context", () => {
    const decision = buildAcceptedEditDecision("draft", {
      original: "This is really important.",
      replacement: "This is important."
    });

    expect(decision).toMatchObject({
      stage: "draft",
      decision: "Accepted draft edit.",
      why: "Local draft proposal accepted in Topos.",
      original: "This is really important.",
      replacement: "This is important."
    });
  });

  it("refuses empty or unchanged accepted edits", () => {
    expect(buildAcceptedEditDecision("draft", { original: "", replacement: "New" })).toBeUndefined();
    expect(buildAcceptedEditDecision("draft", { original: "Same", replacement: " Same " })).toBeUndefined();
  });
});
