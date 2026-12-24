import { ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Piece } from "../model";
import { holeCount, lineOf, nextMove, oppositionState, type Line, type Part } from "../path";
import type { StepProps } from "./Room";

const PART_WORDS: Record<Part, string> = { solid: "done", filled: "not settled yet", hole: "missing or weak" };

/** One reason in 3 pieces. Solid is dealt with, an outline is still open, and the first hole is amber. */
function Bar({ line, named }: { line: Line; named?: boolean }) {
  const parts = { Proof: line.proof, Answer: line.answer, Page: line.page };
  const first = Object.values(parts).indexOf("hole");
  return (
    <span className={named ? "bar named" : "bar"} aria-hidden="true">
      {Object.entries(parts).map(([name, part], i) => (
        <span key={name} className={i === first ? "hole first" : part}><i />{named && name}</span>
      ))}
    </span>
  );
}

export function Bars({ piece, model }: { piece: Piece; model: boolean }) {
  return (
    <span className="bars">
      {piece.reasons.map((r) => <Bar key={r.id} line={lineOf(piece, r, model)} />)}
    </span>
  );
}

const OPPONENT_WORDS = {
  none: "Not faced yet",
  stale: "Made against your old claim",
  unanswered: "No answer yet",
  untested: "Your answer isn't tested",
  failing: "Your answer leaves it open",
  answered: "Answered",
} as const;

interface Props {
  piece: Piece;
  model: boolean;
  go: StepProps["go"];
}

/** The whole argument at a glance. Everything in it goes to the place it is about. */
export function Argument({ piece, model, go }: Props) {
  const move = nextMove(piece, model);
  const against = oppositionState(piece);
  return (
    <>
      <button className="railclaim" onClick={() => go("claim", "claim")}>
        <span className="hidden">Your claim: </span>{piece.claim.text.trim() || "No claim yet"}
      </button>
      <ol>
        {piece.reasons.map((r) => {
          const line = lineOf(piece, r, model);
          return (
            <li key={r.id}>
              <button onClick={() => go(line.step, line.target)}>
                <span className="because" dir="auto">{r.claim.trim() || "A new reason"}</span>
                <Bar line={line} named />
                <span className={line.good ? "says-good" : "says-hole"}>{line.says}</span>
                {line.keystone && <span className="fine">The claim falls without this one</span>}
                <span className="hidden">
                  . Proof {PART_WORDS[line.proof]}, answer {PART_WORDS[line.answer]}, page {PART_WORDS[line.page]}.
                </span>
              </button>
            </li>
          );
        })}
        {piece.opposition && (
          <li>
            <button onClick={() => go("case", "opposition")}>
              <span className="against">The case against you</span>
              <span className={against === "answered" ? "says-good" : "says-hole"}>{OPPONENT_WORDS[against]}</span>
            </button>
          </li>
        )}
      </ol>
      {!move.done && (
        <button className="railnext" onClick={() => go(move.step, move.target, move.act)}>
          <span className="eyebrow">Next</span>
          <span>{move.say} <ArrowRight size={14} aria-hidden="true" /></span>
        </button>
      )}
    </>
  );
}

/** The same drawing on a small screen: a strip under the steps that opens the full one. */
export function Strip({ piece, model, go }: Props) {
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const move = nextMove(piece, model);
  const holes = holeCount(piece);
  useEffect(() => {
    if (open) sheet.current?.showModal();
  }, [open]);
  const close = () => sheet.current?.close();
  return (
    <div className="strip">
      <button className="nextmove" onClick={() => (move.done ? setOpen(true) : go(move.step, move.target, move.act))}>
        <span>{move.done ? "Finished" : move.say}</span> {!move.done && <ArrowRight size={14} aria-hidden="true" />}
      </button>
      <button className="drawing" onClick={() => setOpen(true)}>
        <span className="hidden">See your argument: </span>{holes === 0 ? "No holes" : holes === 1 ? "1 hole" : `${holes} holes`}
      </button>
      {open && (
        <dialog ref={sheet} className="sheet rail" aria-label="Your argument" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && close()}>
          <button className="icon" aria-label="Close" onClick={close}><X size={18} /></button>
          <Argument
            piece={piece}
            model={model}
            go={(step, target, act) => {
              close();
              go(step, target, act);
            }}
          />
        </dialog>
      )}
    </div>
  );
}
