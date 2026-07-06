import type { StageKey } from "./topos";

export interface ReviewSection {
  heading: string;
  hash: string;
  snippet: string;
}

// reviewState[thesisFolder][downstreamStage][upstreamStage] = sections of the
// upstream artifact as they looked when the downstream stage was last marked
// reviewed. Device-local (stored beside app settings), not part of the
// workspace folder.
export type ReviewState = Record<string, Partial<Record<StageKey, Partial<Record<StageKey, ReviewSection[]>>>>>;

export function extractReviewSections(content: string): ReviewSection[] {
  const sections: ReviewSection[] = [];
  let current = { heading: "Introduction", body: [] as string[] };

  const push = () => {
    const body = current.body.join("\n").trim();
    if (!body && current.heading === "Introduction") return;
    sections.push({
      heading: current.heading,
      hash: hashText(body),
      snippet: body.replace(/\s+/g, " ").slice(0, 80).trim()
    });
  };

  for (const line of content.split(/\r?\n/)) {
    const heading = /^#{1,6}\s+(.+)$/.exec(line.trim());
    if (heading) {
      push();
      current = { heading: heading[1].trim(), body: [] };
      continue;
    }
    current.body.push(line);
  }
  push();

  return sections;
}

export function diffReviewSections(previous: ReviewSection[] | undefined, next: ReviewSection[]): string[] {
  if (!previous) return [];

  const previousByHeading = new Map(previous.map((section) => [section.heading.toLowerCase(), section]));
  const nextHeadings = new Set(next.map((section) => section.heading.toLowerCase()));
  const changes: string[] = [];

  for (const section of next) {
    const before = previousByHeading.get(section.heading.toLowerCase());
    if (!before) {
      changes.push(`"${section.heading}" added`);
    } else if (before.hash !== section.hash) {
      changes.push(`"${section.heading}" changed`);
    }
  }

  for (const section of previous) {
    if (!nextHeadings.has(section.heading.toLowerCase())) {
      changes.push(`"${section.heading}" removed`);
    }
  }

  return changes;
}

export function parseReviewState(raw: string | undefined): ReviewState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as ReviewState) : {};
  } catch {
    return {};
  }
}

function hashText(value: string): string {
  // djb2 — collision-tolerant here: a false "unchanged" just suppresses one
  // change line, never corrupts data.
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}
