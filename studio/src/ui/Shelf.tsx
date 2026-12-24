import { ArrowRight, Trash2 } from "lucide-react";
import { useState } from "react";
import { draftText, pieceName, shorten, wordCount, type Piece } from "../model";
import { nextMove, settledCount } from "../path";
import { OPENING_QUESTION } from "../partner";
import { Words } from "./fields";
import { PathMarks } from "./PathMark";

interface Props {
  pieces: Piece[] | null;
  slow: boolean;
  onDevice: boolean;
  begin: (thought: string, reader: string) => void;
  open: (piece: Piece) => void;
  remove: (id: string) => Promise<void>;
}

export function Shelf({ pieces, slow, onDevice, begin, open, remove }: Props) {
  const [latest, ...rest] = pieces ?? [];
  return (
    <div className="shelf">
      <header className="masthead">
        <h1>Topos</h1>
        <p>You write the paper. Topos asks the next question, presses on the weak spots and argues the other side.</p>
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
                <span className="next">{nextMove(latest).say} <ArrowRight size={16} aria-hidden="true" /></span>
              </button>
              <Facts piece={latest} remove={remove} />
            </section>
          )}
          {rest.length > 0 && (
            <ul className="papers">
              {rest.map((piece) => (
                <li key={piece.id}>
                  <button className="paper" onClick={() => open(piece)}>
                    <span className="name">{pieceName(piece)}</span>
                    <span className="next">{nextMove(piece).say}</span>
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
      <PathMarks piece={piece} />
      <span className="count">
        {settledCount(piece)} of 6 settled{words > 0 && `, ${words.toLocaleString()} words`}
      </span>
      {sure ? (
        <span className="confirm">
          Delete this paper for good?
          <button className="link danger" onClick={() => void remove(piece.id)}>Delete</button>
          <button className="link" onClick={() => setSure(false)}>Keep it</button>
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
  const [thought, setThought] = useState("");
  const [reader, setReader] = useState("");
  const go = () => thought.trim() && begin(thought, reader);
  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <h2>{first ? OPENING_QUESTION : "Start another paper"}</h2>
      <Words
        label={OPENING_QUESTION}
        hideLabel
        value={thought}
        onChange={setThought}
        onDone={go}
        placeholder="Say it badly. A rough version is enough to begin."
      />
      <label className="line">
        <span>Who needs to hear it?</span>
        <input value={reader} onChange={(e) => setReader(e.target.value)} placeholder="A person or a group you can picture" />
      </label>
      <button className="button strong" disabled={!thought.trim()}>Start this paper</button>
    </form>
  );
}
