import { Lock, LockOpen } from "lucide-react";
import { stepState, type StepState } from "../path";
import { STEPS, type Piece } from "../model";

const MEANING: Record<StepState, string> = {
  locked: "settled",
  reopened: "reopened",
  active: "in progress",
  open: "not settled",
};

export function PathMark({ state, silent }: { state: StepState; silent?: boolean }) {
  return (
    <span className={`mark ${state}`}>
      {state === "locked" ? <Lock size={14} aria-hidden="true" /> : state === "reopened" ? <LockOpen size={14} aria-hidden="true" /> : <i aria-hidden="true" />}
      {!silent && <span className="hidden">, {MEANING[state]}</span>}
    </span>
  );
}

export function PathMarks({ piece }: { piece: Piece }) {
  return (
    <span className="marks" aria-hidden="true">
      {STEPS.map((step) => (
        <PathMark key={step} state={stepState(piece, step)} silent />
      ))}
    </span>
  );
}
