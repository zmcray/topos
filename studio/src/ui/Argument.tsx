import { ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { answers } from "../model";
import { nextMove, OPPOSITION_WORDS, oppositionState, reasonState, stateWords } from "../path";
import type { StepProps } from "./Room";

interface Props extends Pick<StepProps, "piece" | "go"> {
  model: boolean;
}

/** One line under the steps: what to do next, and a way to see the whole argument. */
export function Strip({ piece, model, go }: Props) {
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const move = nextMove(piece, model);
  useEffect(() => {
    if (open) sheet.current?.showModal();
  }, [open]);
  const close = () => sheet.current?.close();
  const visit: StepProps["go"] = (step, target) => {
    close();
    go(step, target);
  };
  const against = oppositionState(piece);
  /* The page already has the button that does it. */
  const here = move.step === piece.step && Boolean(move.act);
  return (
    <div className="strip">
      {move.done ? (
        <p className="nextmove">{move.say}</p>
      ) : here ? <span className="nextmove" /> : (
        <button className="nextmove" onClick={() => go(move.step, move.target, move.act)}>
          <span className="hidden">Next: </span><span>{move.say}</span> <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
      {piece.step !== "case" && piece.reasons.length > 0 && <button className="link" onClick={() => setOpen(true)}>Your argument</button>}
      {open && (
        <dialog ref={sheet} className="sheet" aria-label="Your argument" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && close()}>
          <button className="icon" aria-label="Close" onClick={close}><X size={18} /></button>
          <button className="claimline" dir="auto" onClick={() => visit("claim", "claim")}>{piece.claim.text.trim() || "No claim yet"}</button>
          <ol>
            {piece.reasons.map((r) => (
              <li key={r.id}>
                <button onClick={() => visit("case", r.id)}>
                  <span className="because" dir="auto">{r.claim.trim() || "A new reason"}</span>
                  {r.proof.trim() && <span className="fine" dir="auto">{r.proof}</span>}
                  <span className={["holds", "kept"].includes(reasonState(r).is) ? "state" : "state open"}>{stateWords(r, model)}</span>
                </button>
              </li>
            ))}
            {answers(piece).map((a) => (
              <li key={a.id}>
                <button onClick={() => visit("case", "opposition")}>
                  <span className="fine">Against: {a.against}</span>
                  <span className="because" dir="auto">{a.reply}</span>
                </button>
              </li>
            ))}
            {piece.opposition && !["answered", "kept"].includes(against) && (
              <li>
                <button onClick={() => visit("case", "opposition")}>
                  <span className="because">The case against you</span>
                  <span className="state open">{OPPOSITION_WORDS[against]}</span>
                </button>
              </li>
            )}
          </ol>
        </dialog>
      )}
    </div>
  );
}
