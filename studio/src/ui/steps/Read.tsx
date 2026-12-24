import { useState } from "react";
import { blocks, fileName, toMarkdown } from "../../export";
import { draftText, newId, wordCount, type Note } from "../../model";
import { readWhole } from "../../partner";
import { liveNotes, readingIsCurrent, writtenForOldClaim } from "../../path";
import { saveFile } from "../../runtime";
import { AskButton, Says } from "../fields";
import type { StepProps } from "../Room";
import { KIND_NAMES } from "./Draft";

const FROM_READING = new Set<Note["kind"]>(["attack", "lost", "asked"]);

/** Two readers who only know what the page says: a stranger and an opponent. */
export function Read({ piece, edit, asker, go }: StepProps) {
  const [said, setSaid] = useState("");
  const text = draftText(piece);
  const words = wordCount(text);
  const reading = piece.reading;
  const current = readingIsCurrent(piece);
  const hits = liveNotes(piece).filter((n) => FROM_READING.has(n.kind));
  const old = piece.sections.filter((s) => writtenForOldClaim(piece, s)).length;
  /** Something said about the whole paper goes to the end of the draft as a note, so it can be answered there. */
  const take = (kind: "asked" | "attack", words: string) => {
    const there = piece.notes.find((n) => n.text === words && n.state === "open");
    const section = [...piece.sections].reverse().find((s) => s.text.trim());
    if (!section) return;
    const note: Note = there ?? { id: newId(), sectionId: section.id, quote: "", kind, text: words, state: "open" };
    if (!there) edit((p) => ({ ...p, notes: [note, ...p.notes] }));
    go("draft", note.id);
  };
  const judge = (verdict: "yes" | "no") => edit((p) => (p.reading ? { ...p, reading: { ...p.reading, verdict } } : p));

  if (!text) {
    return (
      <div className="column">
        <h2>Nothing to read yet</h2>
        <p className="lead">Once there is a draft, 2 readers who know nothing about it will tell you what they took away.</p>
        <div className="row"><button className="button strong" onClick={() => go("draft")}>Go to the draft</button></div>
      </div>
    );
  }

  const read = () =>
    void asker.run("read", (ask, signal) => readWhole(ask, piece, signal), ({ reading: next, opponent, attacks }) =>
      edit((p) => {
        const lost = next?.lost;
        const section = lost && p.sections.find((s) => s.text.includes(lost.quote));
        const found: Note[] = [
          ...(lost && section ? [{ id: newId(), sectionId: section.id, quote: lost.quote, kind: "lost" as const, text: lost.why, state: "open" as const }] : []),
          ...attacks,
        ];
        /* A new reading replaces what the last one left open. */
        const earlier = p.notes.filter((n) => !(n.state === "open" && FROM_READING.has(n.kind)));
        return {
          ...p,
          notes: [...found, ...earlier],
          opponent: opponent || p.opponent,
          heard: next && p.reading ? [...p.heard, p.reading.understood] : p.heard,
          reading: next ?? p.reading,
        };
      }),
    );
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
      <h2>{reading ? "What they took away" : "Hand it to someone who has never met you"}</h2>
      {!reading && asker.ready && (
        <p className="lead">2 readers see your paper and nothing else. A stranger says what they understood and whether it moved them. An opponent goes for the weakest sentences.</p>
      )}
      {!asker.ready && !asker.loading && <p className="lead">Read it out loud once, start to finish. Wherever you stumble or skip, your reader will too.</p>}
      {reading && (
        <section className={current ? "reading" : "reading stale"}>
          {!current && <p className="fine">Your paper has changed since this reading.</p>}
          <div className="mirror">
            <div>
              <span className="eyebrow">You meant</span>
              <p dir="auto">{piece.claim.text || "You never wrote a claim down."}</p>
            </div>
            <div className="theirs">
              <span className="eyebrow">They heard</span>
              <p>{reading.understood}</p>
            </div>
          </div>
          {reading.moved && <Says label="Did it move them?">{reading.moved}</Says>}
          {reading.before && <p className="fine">The reader before said: {reading.before}</p>}
          {reading.stillAsking && (
            <div className="answerable">
              <Says label="The question they were left with">{reading.stillAsking}</Says>
              {current && <button className="link start-self" onClick={() => take("asked", reading.stillAsking)}>Answer it in the draft</button>}
            </div>
          )}
          {(reading.reasons.length > 0 || piece.heard.length > 0) && (
            <details>
              <summary>What stuck</summary>
              <ul className="stuck-list">{reading.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
              {piece.heard.length > 0 && (
                <>
                  <h3>What earlier readers heard</h3>
                  <ul className="stuck-list">{[...piece.heard].reverse().map((h, i) => <li key={i}>{h}</li>)}</ul>
                </>
              )}
            </details>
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
                  go("draft", hits[0]?.id);
                }}
              >
                Not yet, back to the draft
              </button>
            </div>
          )}
        </section>
      )}
      {piece.opponent && (
        <section className={current || !reading ? "opposition" : "opposition stale"}>
          <h3>Your opponent</h3>
          <Says label="Why they say you are wrong">{piece.opponent}</Says>
          {current && <button className="link start-self" onClick={() => take("attack", piece.opponent)}>Answer it in the draft</button>}
        </section>
      )}
      {hits.length > 0 && (
        <section className="hits">
          <h3>Where you are exposed</h3>
          {hits.map((n) => (
            <button key={n.id} className="hit" onClick={() => go("draft", n.id)}>
              <span className="eyebrow">{KIND_NAMES[n.kind]}</span>
              {n.quote && <span className="quote">{n.quote}</span>}
              <span>{n.text}</span>
              <span className="take">Answer it in the draft</span>
            </button>
          ))}
        </section>
      )}
      {old > 0 && (
        <p className="fine">
          {old === 1 ? "1 part was" : `${old} parts were`} written before you settled this claim. <button className="link" onClick={() => go("draft")}>Check first</button>
        </p>
      )}
      <div className="row">
        <AskButton asker={asker} name="read" act="read" strong={!current} disabled={words < 60} working="2 readers have your paper" onAsk={read}>
          {reading ? "Have it read again" : "Have it read"}
        </AskButton>
        {words < 60 && <p className="fine">There isn't enough on the page to read yet.</p>}
      </div>

      <section className="final">
        <header>
          <h3>Your paper</h3>
          <span className="count">{words.toLocaleString()} words</span>
          <button className="button" onClick={() => void copy()}>Copy</button>
          <button className="button" onClick={() => void download()}>Download</button>
        </header>
        {said && <p className="fine" role="status">{said}</p>}
        <article dir="auto">
          {blocks(piece).map((b, i) =>
            b.kind === "title" ? (
              <h1 key={i}>{b.text}</h1>
            ) : b.kind === "heading" ? (
              <h2 key={i}>{b.text}</h2>
            ) : b.kind === "sources" ? (
              <div key={i}>
                <h2>Sources</h2>
                {b.sources.map((s) => <p key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></p>)}
              </div>
            ) : (
              <p key={i}>{b.text}</p>
            ),
          )}
        </article>
      </section>
    </div>
  );
}
