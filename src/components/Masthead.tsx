import { AlertTriangle } from "lucide-react";

import { formatMastheadReview } from "../app-helpers";
import { STAGES, STAGE_LABELS, type StageKey, type Thesis } from "../domain/topos";

export function StageFilter({
  selectedStage,
  onSelect
}: {
  selectedStage: StageKey | "all";
  onSelect(stage: StageKey | "all"): void;
}) {
  return (
    <section className="stage-filter" aria-label="Stage filter">
      <div className="rail-section-label">
        <span>Stage filter</span>
        <strong>{selectedStage === "all" ? "All" : STAGE_LABELS[selectedStage]}</strong>
      </div>
      <div className="stage-filter-track">
        <button
          type="button"
          className={selectedStage === "all" ? "selected" : undefined}
          onClick={() => onSelect("all")}
          aria-pressed={selectedStage === "all"}
        >
          All
        </button>
        {STAGES.map((stage) => (
          <button
            type="button"
            key={stage}
            className={selectedStage === stage ? "selected" : undefined}
            onClick={() => onSelect(stage)}
            aria-pressed={selectedStage === stage}
          >
            {STAGE_LABELS[stage]}
          </button>
        ))}
      </div>
    </section>
  );
}

export function SelectedThesisMasthead({
  thesis,
  selectedStage,
  upstreamChanges = [],
  onMarkReviewed
}: {
  thesis: Thesis;
  selectedStage: StageKey;
  upstreamChanges?: string[];
  onMarkReviewed(stage: StageKey): void;
}) {
  const activeStage = thesis.stageArtifacts.find((artifact) => artifact.stage === selectedStage);
  const landedCount = thesis.completedStages.length;
  const reviewSummary = activeStage ? formatMastheadReview(activeStage) : undefined;
  const rippleTargets = thesis.stageArtifacts.filter(
    (artifact) =>
      artifact.review.status === "needs-review" &&
      artifact.review.reasons.some((reason) => reason.upstreamStage === selectedStage)
  );

  return (
    <header className="thesis-masthead">
      <div className="masthead-copy">
        <span className="eyebrow">Selected thesis</span>
        <h1>{thesis.title}</h1>
      </div>
      <dl className="masthead-meta" aria-label="Selected thesis metadata">
        <div>
          <dt>Stage</dt>
          <dd>{STAGE_LABELS[selectedStage]}</dd>
        </div>
        <div>
          <dt>Artifact</dt>
          <dd>{activeStage?.scaffold ? "Scaffold" : (activeStage?.relativePath ?? "No artifact yet")}</dd>
        </div>
        <div className={activeStage?.review.status === "needs-review" ? "needs-review" : undefined}>
          <dt>Review</dt>
          <dd>
            {reviewSummary}
            {activeStage?.review.status === "needs-review" ? (
              <button type="button" className="mark-reviewed" onClick={() => onMarkReviewed(selectedStage)}>
                Mark reviewed
              </button>
            ) : null}
          </dd>
        </div>
        {upstreamChanges.length ? (
          <div className="needs-review">
            <dt>What changed</dt>
            <dd>
              {upstreamChanges.map((change) => (
                <span className="upstream-change" key={change}>
                  {change}
                </span>
              ))}
            </dd>
          </div>
        ) : null}
        {rippleTargets.length ? (
          <div className="needs-review">
            <dt>Ripples to</dt>
            <dd>{rippleTargets.map((artifact) => artifact.label).join(", ")}</dd>
          </div>
        ) : null}
        <div>
          <dt>Progress</dt>
          <dd>{landedCount}/{STAGES.length} landed</dd>
        </div>
      </dl>
    </header>
  );
}

export function StagePipeline({
  thesis,
  selectedStage,
  onSelect
}: {
  thesis: Thesis;
  selectedStage: StageKey;
  onSelect(stage: StageKey): void;
}) {
  return (
    <nav className="stage-pipeline" aria-label={`${thesis.title} pipeline`}>
      <div className="pipeline-heading">
        <span className="eyebrow">Pipeline</span>
        <strong>{thesis.title}</strong>
      </div>
      <div className="pipeline-track">
        {thesis.stageArtifacts.map((artifact) => (
          <button
            type="button"
            key={artifact.stage}
            className={artifact.stage === selectedStage ? "pipeline-step selected" : "pipeline-step"}
            onClick={() => onSelect(artifact.stage)}
            aria-current={artifact.stage === selectedStage ? "step" : undefined}
          >
            <StageStateIcon artifact={artifact} isActive={artifact.stage === selectedStage} />
            <span>
              <strong>{artifact.label}</strong>
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function StageStateIcon({
  artifact,
  isActive
}: {
  artifact: Thesis["stageArtifacts"][number];
  isActive: boolean;
}) {
  if (artifact.review.status === "needs-review") {
    return (
      <span className="stage-state needs-review" aria-label="Needs review">
        <AlertTriangle size={12} />
      </span>
    );
  }

  if (artifact.exists) {
    return <span className="stage-state locked" aria-label="Has content" />;
  }

  if (artifact.scaffold) {
    return <span className={isActive ? "stage-state active-scaffold" : "stage-state scaffold"} aria-label={isActive ? "Active scaffold" : "Scaffold"} />;
  }

  return <span className={isActive ? "stage-state active" : "stage-state open"} aria-label={isActive ? "Active" : "Open"} />;
}
