import { useState } from "react";
import { fileName, toMarkdown } from "../../export";
import { draftText, wordCount } from "../../model";
import { coldRead } from "../../partner";
import { readingIsCurrent } from "../../path";
import { saveFile } from "../../runtime";
import { AskButton } from "../fields";
import type { StepProps } from "../Room";

export function Finish({ piece, edit, asker, go }: StepProps) {
  const [said, setSaid] = useState("");
  const text = draftText(piece);
  const reading = piece.reading;
  const current = readingIsCurrent(piece);
  const judge = (verdict: "yes" | "no") => edit((p) => (p.reading ? { ...p, reading: { ...p.reading, verdict } } : p));

  if (!text) {
    return (
      <div className="column">
        <h2>Nothing to read yet</h2>
        <p className="lead">Once there is a draft, a reader who knows nothing about it will tell you what they took away.</p>
        <button className="button strong" onClick={() => go("draft")}>Go to the draft</button>
      </div>
    );
  }

  const copy = () =>
    navigator.clipboard.writeText(toMarkdown(piece)).then(
      () => setSaid("Copied."),
      () => setSaid("Your browser blocked the copy. Select the text below instead."),
    );
  const download = async () => {
    setSaid((await saveFile(fileName(piece), toMarkdown(piece))) ? "" : "The file was not saved. You can copy the paper instead.");
  };

  return (
    <div className="column">
      <h2>{reading ? "What a cold reader took away" : "Hand it to someone who has never met you"}</h2>
      {!reading && (
        <p className="lead">The reader sees your paper and nothing else. Not your claim, not your notes. If they come back with your point, the paper works.</p>
      )}
      {reading && (
        <section className={current ? "reading" : "reading stale"}>
          {!current && <p className="fine">Your paper has changed since this reading.</p>}
          <div className="mirror">
            <div>
              <span className="eyebrow">You meant</span>
              <p>{piece.claim.text || "You never wrote a claim down."}</p>
            </div>
            <div>
              <span className="eyebrow">They heard</span>
              <p>{reading.understood}</p>
            </div>
          </div>
          {reading.reasons.length > 0 && (
            <>
              <h3>Reasons they remember</h3>
              <ul className="lines">{reading.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </>
          )}
          {reading.lost && (
            <>
              <h3>Where they lost the thread</h3>
              <blockquote>{reading.lost.quote}</blockquote>
              <p>{reading.lost.why}</p>
            </>
          )}
          {reading.stillAsking && (
            <>
              <h3>The question they were left with</h3>
              <p>{reading.stillAsking}</p>
            </>
          )}
          {current && (
            <div className="row">
              <button className={reading.verdict === "yes" ? "button chosen" : "button strong"} aria-pressed={reading.verdict === "yes"} onClick={() => judge("yes")}>
                That is what I meant
              </button>
              <button
                className="button"
                onClick={() => {
                  judge("no");
                  go("draft");
                }}
              >
                Not yet, back to the draft
              </button>
            </div>
          )}
        </section>
      )}
      <AskButton
        asker={asker}
        name="read"
        strong={!reading || !current}
        working="Reading your paper"
        onAsk={() => void asker.run("read", (ask, signal) => coldRead(ask, piece, signal), (next) => edit((p) => ({ ...p, reading: next })))}
      >
        {reading ? "Have it read again" : "Have it read"}
      </AskButton>

      <section className="final">
        <header>
          <h3>Your paper</h3>
          <span className="count">{wordCount(text).toLocaleString()} words</span>
          <button className="button" onClick={() => void copy()}>Copy</button>
          <button className="button" onClick={() => void download()}>Download</button>
        </header>
        {said && <p className="fine" role="status">{said}</p>}
        <article>
          {piece.title.trim() && <h1>{piece.title}</h1>}
          {piece.sections.map((s) => (
            <div key={s.id}>
              {s.heading.trim() && <h2>{s.heading}</h2>}
              {s.text.trim().split(/\n{2,}/).filter(Boolean).map((para, i) => <p key={i}>{para}</p>)}
            </div>
          ))}
        </article>
      </section>
    </div>
  );
}
