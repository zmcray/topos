import { Lock, LockOpen } from "lucide-react";
import type { StepState } from "../path";

export const MEANING: Record<StepState, string> = {
  locked: "settled",
  reopened: "reopened",
  active: "in progress",
  open: "not settled",
};

export function PathMark({ state }: { state: StepState }) {
  return (
    <span className={`mark ${state}`}>
      {state === "locked" ? <Lock size={14} aria-hidden="true" /> : state === "reopened" ? <LockOpen size={14} aria-hidden="true" /> : <i aria-hidden="true" />}
      
    </span>
  );
}
