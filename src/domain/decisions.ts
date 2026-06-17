export interface AcceptedEditDecision {
  stage: string;
  decision: string;
  why: string;
  original: string;
  replacement: string;
}

export function buildAcceptedEditDecision(
  stage: string,
  edit: { original: string; replacement: string }
): AcceptedEditDecision | undefined {
  const original = edit.original.trim();
  const replacement = edit.replacement.trim();

  if (!stage.trim() || !original || !replacement || original === replacement) {
    return undefined;
  }

  return {
    stage,
    decision: `Accepted ${stage} edit.`,
    why: "Local draft proposal accepted in Topos.",
    original,
    replacement
  };
}
