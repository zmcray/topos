import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { STEPS, type Piece, type Step } from "../model";
import { nextMove, stepState, STEP_NAMES } from "../path";
import type { Model } from "../runtime";
import type { SaveState } from "../store";
import { useAsker, type Asker } from "./fields";
import { PathMark } from "./PathMark";
import { Argue } from "./steps/Argue";
import { Claim } from "./steps/Claim";
import { Defend } from "./steps/Defend";
import { Draft } from "./steps/Draft";
import { Finish } from "./steps/Finish";
import { Think } from "./steps/Think";

export interface StepProps {
  piece: Piece;
  edit: (change: (piece: Piece) => Piece) => void;
  asker: Asker;
  /** What the next-move bar last pointed at. `n` changes on every press. */
  target: { id: string; n: number } | null;
  go: (step: Step, target?: string) => void;
}

const VIEWS: Record<Step, ComponentType<StepProps>> = {
  think: Think,
  claim: Claim,
  argue: Argue,
  draft: Draft,
  defend: Defend,
  finish: Finish,
};

const SAVE_WORDS: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving",
  waiting: "Saving",
  failed: "Not saved yet. Kept in this browser.",
  "too-big": "Too long to save. Kept in this browser.",
};

interface Props {
  piece: Piece;
  edit: StepProps["edit"];
  leave: () => void;
  model: Model | null | undefined;
  modelGone: () => void;
  save: SaveState;
  onDevice: boolean;
  retrySave: () => void;
}

export function Room({ piece, edit, leave, model, modelGone, save, onDevice, retrySave }: Props) {
  const asker = useAsker(model, modelGone);
  const [target, setTarget] = useState<StepProps["target"]>(null);
  const main = useRef<HTMLElement>(null);
  const move = nextMove(piece);
  const View = VIEWS[piece.step];

  const go = (step: Step, id?: string) => {
    if (step !== piece.step) {
      edit((p) => ({ ...p, step }));
      window.scrollTo(0, 0);
    }
    setTarget((t) => (id ? { id, n: (t?.n ?? 0) + 1 } : null));
  };

  /* Bring the target into view and put the cursor in it. */
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      const el = main.current?.querySelector<HTMLElement>(`[data-target="${CSS.escape(target.id)}"]`);
      if (!el) return;
      const field =
        [...el.querySelectorAll<HTMLTextAreaElement>("textarea")].find((t) => !t.value.trim() && !t.readOnly) ??
        el.querySelector<HTMLElement>(".cm-content, textarea");
      field?.focus({ preventScroll: true });
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      (field ?? el).scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const showNext = move.done !== true && (move.step !== piece.step || Boolean(move.target));

  return (
    <div className="room">
      <header className="top">
        <button className="back" onClick={leave}>
          <ArrowLeft size={16} aria-hidden="true" /> <span>Papers</span>
        </button>
        <input
          className="title"
          aria-label="Title"
          value={piece.title}
          placeholder="Untitled paper"
          onChange={(e) => edit((p) => ({ ...p, title: e.target.value }))}
        />
        <span className={`save ${save}`} role="status">
          {save === "saved" && onDevice ? "Saved in this browser" : SAVE_WORDS[save]}
          {save === "failed" && <button className="link" onClick={retrySave}>Try again</button>}
        </span>
      </header>
      <nav className="path" aria-label="Steps">
        {STEPS.map((step) => (
          <button key={step} aria-current={piece.step === step ? "step" : undefined} onClick={() => go(step)}>
            <PathMark state={stepState(piece, step)} />
            <span className="step">{STEP_NAMES[step]}</span>
          </button>
        ))}
      </nav>
      <main ref={main} className={`work at-${piece.step}`}>
        {model === null && (
          <p className="fine">Claude can't be reached here, so Topos has only its built-in questions. Everything you write still saves.</p>
        )}
        <View piece={piece} edit={edit} asker={asker} target={target} go={go} />
      </main>
      {showNext && (
        <div className="nextbar">
          <button onClick={() => go(move.step, move.target)}>
            <span className="eyebrow">Next</span>
            <span className="say">{move.say}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
