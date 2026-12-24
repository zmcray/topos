import { ArrowRight, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { draftText, ENOUGH_TO_READ, pieceName, shorten, wordCount, type Piece } from "../model";
import { nextMove } from "../path";
import { OPENING_QUESTION } from "../partner";
import { scratch } from "../store";
import { Words } from "./fields";

interface Props {
  pieces: Piece[] | null;
  slow: boolean;
  onDevice: boolean;
  model: boolean;
  begin: (words: string, reader: string, isDraft: boolean) => void;
  open: (piece: Piece) => void;
  remove: (id: string) => Promise<void>;
}

export function Shelf({ pieces, slow, onDevice, model, begin, open, remove }: Props) {
  const [latest, ...rest] = pieces ?? [];
  return (
    <div className="shelf">
      <header className="masthead">
        <h1>Topos</h1>
        <p>You write the paper. Topos asks the next question, finds the gaps, argues the other side, and says when it is ready.</p>
      </header>
      {pieces === null ? (
        <p className="loading" role="status">{slow ? "Your papers are taking a while to open. Still trying." : "Opening your papers"}</p>
      ) : (
        <main>
          {latest && (
            <section className="resume" aria-label="Pick up where you left off">
              <button className="latest" onClick={() => open(latest)}>
                <span className="eyebrow">Pick up where you left off</span>
                <span className="name">{pieceName(latest)}</span>
                <span className="next">{nextMove(latest, model).say} <ArrowRight size={16} aria-hidden="true" /></span>
              </button>
              <Facts key={latest.id} piece={latest} remove={remove} />
            </section>
          )}
          {rest.length > 0 && (
            <ul className="papers">
              {rest.map((piece) => (
                <li key={piece.id}>
                  <button className="paper" onClick={() => open(piece)}>
                    <span className="name">{pieceName(piece)}</span>
                    <span className="next">{nextMove(piece, model).say}</span>
                  </button>
                  <Facts piece={piece} remove={remove} />
                </li>
              ))}
            </ul>
          )}
          <Start begin={begin} first={!latest} />
          {onDevice && <p className="fine">Papers are saved in this browser only.</p>}
        </main>
      )}
    </div>
  );
}

function Facts({ piece, remove }: { piece: Piece; remove: (id: string) => Promise<void> }) {
  const [sure, setSure] = useState(false);
  const words = wordCount(draftText(piece));
  return (
    <div className="facts">
      {words > 0 && <span className="count">{words.toLocaleString()} words</span>}
      {sure ? (
        <span className="confirm" onKeyDown={(e) => e.key === "Escape" && setSure(false)}>
          <span role="status">Delete this paper for good?</span>
          <button className="link danger" onClick={() => void remove(piece.id)}>Delete</button>
          <button className="link" autoFocus onClick={() => setSure(false)}>Keep it</button>
        </span>
      ) : (
        <button className="icon" aria-label={`Delete ${shorten(pieceName(piece), 40)}`} onClick={() => setSure(true)}>
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
}

function Start({ begin, first }: { begin: Props["begin"]; first: boolean }) {
  const kept = useMemo(() => ({ thought: scratch("thought"), draft: scratch("draft"), reader: scratch("reader") }), []);
  const [thought, setThought] = useState(kept.thought.read);
  const [draft, setDraft] = useState(kept.draft.read);
  const [reader, setReader] = useState(kept.reader.read);
  const [bringing, setBringing] = useState(() => Boolean(draft));
  const words = bringing ? draft : thought;
  const change = (text: string) => {
    (bringing ? setDraft : setThought)(text);
    kept[bringing ? "draft" : "thought"].write(text);
  };
  const go = () => {
    if (!words.trim()) return;
    kept[bringing ? "draft" : "thought"].write("");
    kept.reader.write("");
    begin(words, reader, bringing);
  };
  const heading = bringing ? "Paste your draft" : first ? OPENING_QUESTION : "Start another paper";
  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <h2>{heading}</h2>
      <Words
        key={bringing ? "draft" : "thought"}
        label={bringing ? heading : OPENING_QUESTION}
        hideLabel
        value={words}
        onChange={change}
        onDone={go}
        rich={bringing}
        eager={bringing}
        placeholder={bringing ? "The whole thing, as it is" : "Say it badly. A rough version is enough to begin."}
      />
      <Words
        label="Who is it for?"
        value={reader}
        silent
        onDone={go}
        onChange={(text) => {
          setReader(text.replace(/\n/g, " "));
          kept.reader.write(text);
        }}
        placeholder="A person or a group you can picture"
      />
      <div className="row">
        <button className="button strong" disabled={!words.trim()}>{!bringing ? "Start this paper" : wordCount(draft) < ENOUGH_TO_READ ? "Work on it" : "Get it read"}</button>
        <button type="button" className="button bare" onClick={() => setBringing(!bringing)}>{bringing ? "Start from a thought instead" : "I already have a draft"}</button>
      </div>
    </form>
  );
}
