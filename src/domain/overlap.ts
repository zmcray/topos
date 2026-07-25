import type { Thesis } from "./topos";

export interface ThesisOverlap {
  thesisId: string;
  thesisTitle: string;
  otherThesisId: string;
  otherTitle: string;
  score: number;
  sharedConcepts: string[];
}

export interface ThesisOverlapIndex {
  pairs: ThesisOverlap[];
  byThesisId: Map<string, ThesisOverlap[]>;
}

const OVERLAP_STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "because",
  "before",
  "draft",
  "evidence",
  "from",
  "have",
  "into",
  "more",
  "operator",
  "operators",
  "paper",
  "proof",
  "stage",
  "that",
  "their",
  "there",
  "these",
  "they",
  "this",
  "through",
  "with"
]);

export function buildThesisOverlaps(theses: Thesis[]): ThesisOverlapIndex {
  const concepts = new Map(theses.map((thesis) => [thesis.id, thesisConcepts(thesis)]));
  const pairs: ThesisOverlap[] = [];

  for (let leftIndex = 0; leftIndex < theses.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < theses.length; rightIndex += 1) {
      const left = theses[leftIndex];
      const right = theses[rightIndex];
      const sharedConcepts = [...(concepts.get(left.id) ?? new Set<string>())]
        .filter((term) => concepts.get(right.id)?.has(term))
        .sort();

      if (sharedConcepts.length < 3) continue;

      const score = Math.min(100, sharedConcepts.length * 12);
      const pair = {
        thesisId: left.id,
        thesisTitle: left.title,
        otherThesisId: right.id,
        otherTitle: right.title,
        score,
        sharedConcepts: sharedConcepts.slice(0, 6)
      };
      pairs.push(pair);
    }
  }

  pairs.sort((a, b) => b.score - a.score || a.thesisTitle.localeCompare(b.thesisTitle));

  const byThesisId = new Map<string, ThesisOverlap[]>();
  for (const pair of pairs) {
    const leftOverlaps = byThesisId.get(pair.thesisId);
    if (leftOverlaps) leftOverlaps.push(pair);
    else byThesisId.set(pair.thesisId, [pair]);

    const reversePair = {
      thesisId: pair.otherThesisId,
      thesisTitle: pair.otherTitle,
      otherThesisId: pair.thesisId,
      otherTitle: pair.thesisTitle,
      score: pair.score,
      sharedConcepts: pair.sharedConcepts
    };
    const rightOverlaps = byThesisId.get(pair.otherThesisId);
    if (rightOverlaps) rightOverlaps.push(reversePair);
    else byThesisId.set(pair.otherThesisId, [reversePair]);
  }

  for (const [thesisId, overlaps] of byThesisId) {
    byThesisId.set(
      thesisId,
      overlaps.sort((a, b) => b.score - a.score || a.otherTitle.localeCompare(b.otherTitle))
    );
  }

  return { pairs, byThesisId };
}

function thesisConcepts(thesis: Thesis): Set<string> {
  const text = [
    thesis.title,
    thesis.resumeContext.thesisSentence,
    thesis.resumeContext.argumentSpine,
    thesis.resumeContext.lockedBeats.join(" "),
    thesis.resumeContext.proofDossier,
    ...thesis.stageArtifacts.map((artifact) => artifact.content ?? "")
  ]
    .filter(Boolean)
    .join(" ");

  return new Set(
    text
      .toLowerCase()
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/[`*_>#()[\]]/g, " ")
      .split(/[^a-z0-9]+/)
      .map((term) => term.trim())
      .filter((term) => term.length >= 4)
      .filter((term) => !OVERLAP_STOP_WORDS.has(term))
  );
}
