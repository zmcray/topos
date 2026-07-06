import { useMemo } from "react";

import { formatCount, formatTime, needsReviewCount } from "../app-helpers";
import { buildThesisOverlaps, type ThesisOverlap } from "../domain/overlap";
import { STAGES, STAGE_LABELS, type ParsedWorkspace, type Thesis } from "../domain/topos";

export function PortfolioBoard({
  workspace,
  selectedThesisId,
  onSelect
}: {
  workspace: ParsedWorkspace;
  selectedThesisId?: string;
  onSelect(thesis: Thesis): void | Promise<void>;
}) {
  const overlaps = useMemo(() => buildThesisOverlaps(workspace.theses), [workspace.theses]);
  return (
    <section className="board" aria-label="Portfolio board">
      {STAGES.map((stage) => {
        const theses = workspace.theses.filter((thesis) => thesis.currentStage === stage);
        return (
          <div key={stage} className="stage-column">
            <header>
              <span>{STAGE_LABELS[stage]}</span>
              <strong>{theses.length}</strong>
            </header>
            <div className="card-stack">
              {theses.map((thesis) => (
                <ThesisCard
                  key={thesis.id}
                  thesis={thesis}
                  selected={thesis.id === selectedThesisId}
                  overlap={overlaps.byThesisId.get(thesis.id)?.[0]}
                  onSelect={onSelect}
                />
              ))}
              {!theses.length ? <div className="empty-column-state">No theses</div> : null}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function ThesisCard({
  thesis,
  selected,
  overlap,
  onSelect
}: {
  thesis: Thesis;
  selected: boolean;
  overlap?: ThesisOverlap;
  onSelect(thesis: Thesis): void | Promise<void>;
}) {
  return (
    <button type="button" className={selected ? "thesis-card selected" : "thesis-card"} onClick={() => void onSelect(thesis)}>
      <strong>{thesis.title}</strong>
      <span>{thesis.completedStages.length}/{STAGES.length} stages</span>
      {needsReviewCount(thesis) ? <span className="card-review-flag">Needs review</span> : null}
      {overlap ? (
        <span className="card-overlap-flag">
          Overlaps {overlap.otherTitle}: {overlap.sharedConcepts.slice(0, 3).join(", ")}
        </span>
      ) : null}
      <small className="thesis-card-folder">{thesis.folder}</small>
      <small>{thesis.resumeContext.contextSignal}</small>
    </button>
  );
}

export function PortfolioOverview({ workspace }: { workspace: ParsedWorkspace }) {
  const warnings = workspace.diagnostics.filter((diagnostic) => diagnostic.severity !== "info");
  const activeStages = STAGES.filter((stage) => workspace.theses.some((thesis) => thesis.currentStage === stage)).length;

  return (
    <header className="portfolio-overview">
      <div>
        <span className="eyebrow">{workspace.workspaceName}</span>
        <h1>Portfolio board</h1>
        <p>
          {formatCount(workspace.theses.length, "thesis")} across {formatCount(activeStages, "active stage")}.
        </p>
      </div>
      <dl aria-label="Workspace summary">
        <div>
          <dt>Files</dt>
          <dd>{workspace.summary.filesRead}</dd>
        </div>
        <div>
          <dt>Warnings</dt>
          <dd>{warnings.length}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd>{formatTime(workspace.scannedAt)}</dd>
        </div>
      </dl>
    </header>
  );
}
