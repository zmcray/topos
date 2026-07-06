import { describe, expect, it } from "vitest";

import { diffReviewSections, extractReviewSections, parseReviewState } from "../src/domain/review-diff";

describe("review diff", () => {
  it("extracts sections with stable hashes and snippets", () => {
    const sections = extractReviewSections("Preamble text.\n\n# Spine\n\nBecause chain.\n\n## Stakes\n\nWhy it matters.");

    expect(sections.map((section) => section.heading)).toEqual(["Introduction", "Spine", "Stakes"]);
    expect(sections[1].snippet).toBe("Because chain.");
    expect(sections[1].hash).toBe(extractReviewSections("# Spine\n\nBecause chain.")[0].hash);
  });

  it("names changed, added, and removed sections", () => {
    const before = extractReviewSections("# Thesis\n\nOperators win.\n\n## Objection\n\nToo slow.");
    const after = extractReviewSections("# Thesis\n\nOperators win because cadence compounds.\n\n## Stakes\n\nNew section.");

    const changes = diffReviewSections(before, after);

    expect(changes).toContain('"Thesis" changed');
    expect(changes).toContain('"Stakes" added');
    expect(changes).toContain('"Objection" removed');
  });

  it("reports nothing without a snapshot and nothing when content is unchanged", () => {
    const sections = extractReviewSections("# Thesis\n\nOperators win.");
    expect(diffReviewSections(undefined, sections)).toEqual([]);
    expect(diffReviewSections(sections, sections)).toEqual([]);
  });

  it("parses review state defensively", () => {
    expect(parseReviewState(undefined)).toEqual({});
    expect(parseReviewState("not json")).toEqual({});
    expect(parseReviewState('{"operator":{}}')).toEqual({ operator: {} });
  });
});
