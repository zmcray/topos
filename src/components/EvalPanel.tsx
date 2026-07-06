import { AlertTriangle, Check, Gauge, PenLine } from "lucide-react";

import type { EvalRun } from "../domain/evaluation";

export function EvalStagePanel({ run, onWorkRepair }: { run: EvalRun; onWorkRepair(repair: string): void }) {
  const failedAssertions = run.assertions.filter((assertion) => assertion.status === "fail").length;
  return (
    <section className={`reader eval-runner ${run.status}`} aria-label="Eval runner">
      <div className="eval-hero">
        <div className="section-heading">
          <span className="eyebrow">Eval Runner</span>
          <h2>Ship gate</h2>
        </div>
        <div className="eval-score" aria-label="Depth score">
          <Gauge size={22} aria-hidden="true" />
          <span>
            <strong>{run.totalScore}</strong>
            <small>/ {run.maxScore}</small>
          </span>
        </div>
      </div>

      <div className="eval-status-row">
        <span className={`eval-status-pill ${run.status}`}>{run.statusLabel}</span>
        <span>{failedAssertions ? `${failedAssertions} repair signal${failedAssertions === 1 ? "" : "s"}` : "All assertions holding"}</span>
      </div>

      <div className="eval-rubrics">
        <h3>Rubric source</h3>
        <ul>
          {run.rubricSources.map((source) => (
            <li key={source.id}>{source.relativePath ?? source.label}</li>
          ))}
        </ul>
      </div>

      {run.blockers.length ? (
        <div className="plain-callout">
          <h3>Missing inputs</h3>
          <ul>
            {run.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="eval-grid">
        <section className="eval-section" aria-label="Binary assertions">
          <h3>Binary assertions</h3>
          <ul className="eval-assertions">
            {run.assertions.map((assertion) => (
              <li key={assertion.id} className={assertion.status}>
                <span className="assertion-mark" aria-label={assertion.status === "pass" ? "Passing" : "Needs repair"}>
                  {assertion.status === "pass" ? <Check size={14} /> : <AlertTriangle size={14} />}
                </span>
                <span>
                  <strong>{assertion.label}</strong>
                  <small>{assertion.evidence}</small>
                  {assertion.repair ? <p>{assertion.repair}</p> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="eval-section" aria-label="Depth lens">
          <h3>Depth lens</h3>
          <ul className="eval-categories">
            {run.categories.map((category) => (
              <li key={category.id}>
                <span>
                  <strong>{category.label}</strong>
                  <small>{category.summary}</small>
                </span>
                <b>
                  {category.score}/{category.maxScore}
                </b>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="eval-section" aria-label="Repair list">
        <h3>Repairs</h3>
        {run.repairs.length ? (
          <ol className="repair-list">
            {run.repairs.map((repair) => (
              <li key={repair}>
                <span>{repair}</span>
                <button type="button" onClick={() => onWorkRepair(repair)}>
                  <PenLine size={13} />
                  Work in Draft
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rule-empty">No repairs required by the deterministic gate.</p>
        )}
      </section>
    </section>
  );
}
