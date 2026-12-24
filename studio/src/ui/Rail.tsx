import { ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Piece } from "../model";
import { holeCount, lineOf, nextMove, oppositionState, type Line, type Part } from "../path";
import type { StepProps } from "./Room";

const PART_WORDS: Record<Part, string> = { solid: "done", filled: "not tested", hole: "missing or weak" };

/** One reason, drawn in 3 pieces: proof, answer, page. A hole in the argument is a hole in the drawing. */
function Bar({ line }: { line: Line }) {
  const parts = [line.proof, line.answer, line.page];
  const first = parts.indexOf("hole");
  return (
    <span className={line.keystone ? "bar key" : "bar"} aria-hidden="true">
      {parts.map((part, i) => <i key={i} className={i === first ? "hole first" : part} />)}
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
  failing: "Your answer leaves it open",
  answered: "",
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
                <Bar line={line} />
                <span className="what">
                  <span className="because">{r.claim.trim() || "A new reason"}</span>
                  {line.keystone && <span className="fine">The claim falls without this</span>}
                  {line.says && <span className="says-hole">{line.says}</span>}
                  <span className="hidden">
                    . Proof {PART_WORDS[line.proof]}, answer {PART_WORDS[line.answer]}, page {line.page === "solid" ? "written" : "not finished"}.
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {piece.opposition && (
          <li>
            <button onClick={() => go("case", "opposition")}>
              <span className="bar one" aria-hidden="true"><i className={against === "answered" ? "solid" : "hole first"} /></span>
              <span className="what">
                <span className="against">The case against you</span>
                {OPPONENT_WORDS[against] && <span className="says-hole">{OPPONENT_WORDS[against]}</span>}
                {against === "answered" && <span className="hidden">, answered</span>}
              </span>
            </button>
          </li>
        )}
      </ol>
      {!move.done && (
        <button className="railnext" onClick={() => go(move.step, move.target)}>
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
      <button className="drawing" onClick={() => setOpen(true)} aria-label={`See your argument. ${holes === 1 ? "1 hole" : `${holes} holes`}`}>
        <Bars piece={piece} model={model} />
      </button>
      <button className="nextmove" onClick={() => (move.done ? setOpen(true) : go(move.step, move.target))}>
        <span>{move.done ? "Finished" : move.say}</span> {!move.done && <ArrowRight size={14} aria-hidden="true" />}
      </button>
      {open && (
        <dialog ref={sheet} className="sheet rail" aria-label="Your argument" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && close()}>
          <button className="icon" aria-label="Close" onClick={close}><X size={18} /></button>
          <Argument
            piece={piece}
            model={model}
            go={(step, target) => {
              close();
              go(step, target);
            }}
          />
        </dialog>
      )}
    </div>
  );
}
