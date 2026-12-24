import { useEffect, useRef, useState } from "react";
import { blocks, fileName, toMarkdown } from "../../export";
import { draftText, ENOUGH_TO_READ, isWhole, reopenClaim, wordCount } from "../../model";
import { readPaper } from "../../partner";
import { answerPlace, finished, fromReader, readerNotes, readingIsCurrent } from "../../path";
import { saveFile } from "../../runtime";
import { FindOut } from "../FindOut";
import { AskButton, Says, useArrival } from "../fields";
import { Markdown } from "../Markdown";
import type { StepProps } from "../Room";
import { KIND_NAMES } from "./Draft";

/** One reader who sees only the page, and has to say whether it is ready. */
export function Read({ piece, edit, asker, go }: StepProps) {
  const [said, setSaid] = useState("");
  const article = useRef<HTMLElement>(null);
  const text = draftText(piece);
  const words = wordCount(text);
  const reading = piece.reading;
  const current = readingIsCurrent(piece);
  const verdict = useArrival<HTMLHeadingElement>(reading ? `${reading.round} ${reading.of}` : "");
  const [worst, ...others] = readerNotes(piece);

  const read = () =>
    void asker.run(
      "read",
      (ask, signal) => readPaper(ask, piece, signal),
      ({ reading: next, found }) =>
        /* A new reading replaces what the last one left open, but later readers are told of it. */
        edit((p) => ({ ...p, reading: next, notes: [...found, ...p.notes.map((n) => (n.state === "open" && fromReader(n) ? { ...n, state: "settled" as const } : n))] })),
      ({ reading: next, found }) => (next.ready ? "Good enough to send." : `Not ready yet. ${found.length} ${found.length === 1 ? "thing" : "things"} to deal with.`),
    );

  /* Bringing a draft is asking to have it read. */
  const begun = useRef(false);
  const fresh = isWhole(piece) && !reading && words >= ENOUGH_TO_READ;
  useEffect(() => {
    if (begun.current || !fresh || !asker.ready || asker.busy("read")) return;
    begun.current = true;
    read();
    // Runs once, when the model is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, asker.ready]);

  if (!text) {
    return (
      <div className="column">
        <h2>Nothing to read yet</h2>
        <p className="lead">Once there is a draft, a reader who knows nothing about it will say what they took from it, and if it is ready.</p>
        <div className="row"><button className="button strong" onClick={() => go("draft")}>Go to the draft</button></div>
      </div>
    );
  }

  /* Pasted into Word or a document, the headings and links come along. Pasted anywhere else, it is Markdown. */
  const copy = async () => {
    const plain = toMarkdown(piece);
    try {
      const html = article.current?.innerHTML ?? "";
      if (html && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]);
      } else await navigator.clipboard.writeText(plain);
      setSaid("Copied.");
    } catch {
      setSaid(await navigator.clipboard.writeText(plain).then(() => "Copied.", () => "Your browser blocked the copy. Select the text below instead."));
    }
  };
  const download = async () => {
    setSaid((await saveFile(fileName(piece), toMarkdown(piece))) ? "" : "The file was not saved. You can copy the paper instead.");
  };

  const done = finished(piece);
  const ready = done && reading?.ready;
  const answerIt = () => go("draft", answerPlace(piece)?.id);
  const take = (
    <div className="row">
      <button className={done ? "button strong" : "button"} onClick={() => void copy()}>Copy</button>
      <button className="button" onClick={() => void download()}>Download</button>
      {said && <span className="fine" role="status">{said}</span>}
    </div>
  );
  return (
    <div className="column">
      <h2 ref={verdict}>{!reading ? "See what a reader takes from it" : ready ? "Good enough to send" : done ? "Finished, on your terms" : !current ? "Your paper changed since it was read" : reading.ready ? "Your claim changed since it was read" : "Not ready yet"}</h2>
      {!reading && asker.ready && <p className="lead">One reader sees your paper and nothing else. They say what they understood, whether it moved them, and if it is ready to send.</p>}
      {!asker.ready && !asker.loading && <p className="lead">Read it out loud once, start to finish. Wherever you stumble or skip, your reader will too.</p>}

      {reading?.moved && current && <Says label="Did it move them?">{reading.moved}</Says>}
      {done && take}

      {worst && !ready && (
        <section className="hits">
          {[worst].map((n) => (
            <div key={n.id} className="hit">
              <span className="eyebrow">{KIND_NAMES[n.kind]}</span>
              {n.quote && <span className="quote">{n.quote}</span>}
              <p>{n.text}</p>
              <button className="button strong" onClick={() => go("draft", n.id)}>Deal with it in the draft</button>
            </div>
          ))}
          {others.length > 0 && (
            <details>
              <summary>{others.length} more</summary>
              {others.map((n) => (
                <button key={n.id} className="hit" onClick={() => go("draft", n.id)}>
                  <span className="eyebrow">{KIND_NAMES[n.kind]}</span>
                  {n.quote && <span className="quote">{n.quote}</span>}
                  <span>{n.text}</span>
                </button>
              ))}
            </details>
          )}
        </section>
      )}

      {reading && (
        <section className={current ? "reading" : "reading old"}>
          <div className="mirror">
            {piece.claim.text.trim() && (
              <div>
                <span className="eyebrow">You meant</span>
                <p dir="auto">{piece.claim.text}</p>
                <button
                  className="link"
                  onClick={() => {
                    if (piece.claim.locked) edit(reopenClaim);
                    go("claim", "claim");
                  }}
                >
                  Change my claim to match
                </button>
              </div>
            )}
            <div className="theirs">
              <span className="eyebrow">They heard</span>
              <p>{reading.understood}</p>
            </div>
          </div>
          {reading.moved && !current && <Says label="Did it move them?">{reading.moved}</Says>}
          {reading.against && (
            <div>
              <Says label="Your reader will say">{reading.against}</Says>
              {current && <button className="link" onClick={answerIt}>Answer it in the draft</button>}
            </div>
          )}
        </section>
      )}

      {(!current || asker.busy("read")) && <div className="row">
        <AskButton asker={asker} name="read" act="read" strong disabled={words < ENOUGH_TO_READ} working="Someone is reading your paper" onAsk={read}>
          {reading ? "Get it read again" : "Get it read"}
        </AskButton>
        {words < ENOUGH_TO_READ && <p className="fine">A reader needs about {ENOUGH_TO_READ} words to go on. You have {words}. <button className="link" onClick={() => go("draft")}>Write some more</button></p>}
      </div>}
      {done && <p className="fine">Before it goes, give it to someone who disagrees with you. Topos can't stand in for them.</p>}
      <FindOut piece={piece} edit={edit} />

      <section className="final">
        <header>
          <h2>Your paper</h2>
          <span className="count">{words.toLocaleString()} words</span>
        </header>
        {!done && take}
        <article dir="auto" ref={article}>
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
              <Markdown key={i} text={b.text} />
            ),
          )}
        </article>
      </section>
    </div>
  );
}
