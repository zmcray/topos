import { describe, expect, it } from "vitest";

import { buildAcceptedEditDecision, parseDecisionLog } from "../src/domain/decisions";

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

  it("parses the decision log back into entries, newest first", () => {
    const log = [
      "# Decisions",
      "",
      "## 2026-06-23T10:00:00Z - Draft",
      "",
      "- Decision: Accepted draft edit.",
      "- Why: Weakener removed.",
      "- Original: really very important",
      "- Replacement: important",
      "",
      "## 2026-06-24T11:30:00Z - Blocks",
      "",
      "- Decision: Accepted Cicero proposal: Tighten thesis.",
      "- Why: The thesis line hedged."
    ].join("\n");

    const entries = parseDecisionLog(log);

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      timestamp: "2026-06-24T11:30:00Z",
      stageLabel: "Blocks",
      decision: "Accepted Cicero proposal: Tighten thesis.",
      why: "The thesis line hedged."
    });
    expect(entries[1]).toMatchObject({
      original: "really very important",
      replacement: "important"
    });
  });

  it("returns no entries for empty or malformed logs", () => {
    expect(parseDecisionLog("")).toEqual([]);
    expect(parseDecisionLog("# Decisions\n\nJust prose, no entries.")).toEqual([]);
  });

  it("refuses empty or unchanged accepted edits", () => {
    expect(buildAcceptedEditDecision("draft", { original: "", replacement: "New" })).toBeUndefined();
    expect(buildAcceptedEditDecision("draft", { original: "Same", replacement: " Same " })).toBeUndefined();
  });
});
