import { describe, expect, it } from "vitest";

import { appendChatExchange, chatHistoryForStage, parseCiceroChatLog } from "../src/domain/cicero-chat";

describe("cicero chat log", () => {
  it("appends exchanges as legible markdown and parses them back per stage", () => {
    const first = appendChatExchange(undefined, "spine", "Pressure-test my thesis line.", "The because chain hedges.", "2026-07-06T10:00:00Z");
    const second = appendChatExchange(first, "draft", "Tighten the opening.", "Cut the throat-clearing.", "2026-07-06T11:00:00Z");

    expect(second.startsWith("# Cicero Chat")).toBe(true);

    const entries = parseCiceroChatLog(second);
    expect(entries).toHaveLength(4);
    expect(entries[0]).toMatchObject({ stage: "spine", role: "user", text: "Pressure-test my thesis line." });
    expect(entries[1]).toMatchObject({ stage: "spine", role: "cicero", text: "The because chain hedges." });
    expect(chatHistoryForStage(entries, "draft").map((entry) => entry.text)).toEqual([
      "Tighten the opening.",
      "Cut the throat-clearing."
    ]);
  });

  it("flattens multi-line turns and caps per-stage history", () => {
    const log = appendChatExchange(undefined, "spine", "line one\nline two", "reply", "2026-07-06T10:00:00Z");
    const entries = parseCiceroChatLog(log);
    expect(entries[0].text).toBe("line one line two");

    const many = Array.from({ length: 12 }, (_, index) => ({
      stage: "spine" as const,
      role: "user" as const,
      text: `turn ${index}`
    }));
    const history = chatHistoryForStage(many, "spine", 8);
    expect(history).toHaveLength(8);
    expect(history[0].text).toBe("turn 4");
  });

  it("returns nothing for empty or unrecognized logs", () => {
    expect(parseCiceroChatLog(undefined)).toEqual([]);
    expect(parseCiceroChatLog("# Notes\n\nJust prose.")).toEqual([]);
  });
});
