import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { fileName, toMarkdown } from "../export";
import { STEPS, type Piece, type Step } from "../model";
import type { Nudge } from "../partner";
import { stepState, STEP_NAMES, type Act } from "../path";
import { saveFile, type Model } from "../runtime";
import type { SaveState } from "../store";
import { useAsker, type Asker } from "./fields";
import { MEANING, PathMark } from "./PathMark";
import { Argument, Strip } from "./Rail";
import { Case } from "./steps/Case";
import { Claim } from "./steps/Claim";
import { Draft } from "./steps/Draft";
import { Read } from "./steps/Read";

/** Replies worth keeping while the writer moves between steps, but not worth saving. */
export interface Aside {
  nudges: Record<string, Nudge>;
  /** Section id to the text that was read and needed no note. */
  clean: Record<string, string>;
  /** The reason that was open in the case. */
  reason: string | null;
}

export interface StepProps {
  piece: Piece;
  edit: (change: (piece: Piece) => Piece) => void;
  asker: Asker;
  /** What was last pointed at. `n` changes on every press. */
  target: { id: string; act?: Act; n: number } | null;
  go: (step: Step, target?: string, act?: Act) => void;
  aside: Aside;
  setAside: (change: (aside: Aside) => Aside) => void;
  /** Say what was removed, with a way back. */
  removed: (say: string, back: (piece: Piece) => Piece) => void;
}

const VIEWS: Record<Step, ComponentType<StepProps>> = { claim: Claim, case: Case, draft: Draft, read: Read };

const SAVE_WORDS: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving",
  waiting: "Saving",
  failed: "Not saved yet. Kept in this browser, and trying again.",
  "too-big": "Too long to save. Kept in this browser only, so download a copy.",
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
  const [aside, setAside] = useState<Aside>({ nudges: {}, clean: {}, reason: null });
  const [undo, setUndo] = useState<{ say: string; back: (piece: Piece) => Piece } | null>(null);
  const main = useRef<HTMLElement>(null);
  const View = VIEWS[piece.step];
  const live = model !== null;

  const go: StepProps["go"] = (step, id, act) => {
    if (step !== piece.step) {
      history.pushState({ step }, "", location.href);
      edit((p) => ({ ...p, step }));
      window.scrollTo(0, 0);
    }
    setTarget((t) => (id || act ? { id: id ?? "", act, n: (t?.n ?? 0) + 1 } : null));
  };

  /* The browser's Back goes to the step before, and leaves the paper only from the first one. */
  const first = useMemo(() => piece.step, []); // eslint-disable-line react-hooks/exhaustive-deps
  const here = useRef(edit);
  here.current = edit;
  useEffect(() => {
    history.replaceState({ step: first }, "", location.href);
    const back = (e: PopStateEvent) => {
      const step = (e.state as { step?: Step } | null)?.step;
      if (step && STEPS.includes(step)) here.current((p) => (p.step === step ? p : { ...p, step }));
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [first]);

  /* Bring the target into view and put the cursor in it. A note is a place in the text, so it only scrolls. */
  useEffect(() => {
    if (!target) return;
    /* A moment for the step to open what surrounds the target, which moves it. */
    const wait = setTimeout(() => {
      const find = (kind: string) => main.current?.querySelector<HTMLElement>(`[data-${kind}="${CSS.escape(target.id)}"]`);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior = still ? "auto" : "smooth";
      const button = target.act && main.current?.querySelector<HTMLButtonElement>(`[data-act="${target.act}"]:not(:disabled)`);
      if (button) {
        button.scrollIntoView({ block: "center", behavior });
        button.click();
        return;
      }
      const note = find("note");
      const paperWide = piece.notes.find((n) => n.id === target.id)?.sectionId;
      const el = note ?? find("target") ?? (paperWide ? main.current?.querySelector<HTMLElement>(`[data-target="${CSS.escape(paperWide)}"]`) : null);
      if (!el) return;
      const field =
        [...el.querySelectorAll<HTMLTextAreaElement>("textarea")].find((t) => !t.value.trim() && !t.readOnly) ??
        el.querySelector<HTMLElement>(".cm-content, textarea:not([readonly])");
      field?.focus({ preventScroll: true });
      const tall = Boolean(note) || (field ?? el).getBoundingClientRect().height > window.innerHeight * 0.6;
      (field ?? el).scrollIntoView({ block: tall ? "start" : "center", behavior });
    }, 60);
    return () => clearTimeout(wait);
    // Follows the pointer, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  /* When a keyboard slides up, the line being typed stays in view. */
  useEffect(() => {
    const view = window.visualViewport;
    const follow = () => {
      const el = document.activeElement;
      if (!el?.closest("textarea, input, .cm-content")) return;
      const caret = el.closest(".cm-content") ? document.getSelection()?.getRangeAt(0).getBoundingClientRect() : null;
      const box = caret?.height ? caret : el.getBoundingClientRect();
      const low = box.bottom + 110 - (view?.height ?? window.innerHeight);
      if (low > 0) window.scrollBy(0, Math.min(low, Math.max(0, box.top - 120)));
    };
    view?.addEventListener("resize", follow);
    return () => view?.removeEventListener("resize", follow);
  }, []);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 12_000);
    return () => clearTimeout(timer);
  }, [undo]);

  const mapped = piece.reasons.length > 0;
  return (
    <div className={mapped ? "room mapped" : "room"}>
      <header className="top">
        <button className="back" onClick={leave} aria-label="Back to your papers">
          <ArrowLeft size={16} aria-hidden="true" /> <span>Papers</span>
        </button>
        <input
          className="title"
          aria-label="Title"
          dir="auto"
          value={piece.title}
          placeholder="Untitled paper"
          onChange={(e) => edit((p) => ({ ...p, title: e.target.value }))}
        />
        <span className={`save ${save}`} role="status">
          {save === "saved" && onDevice ? "Saved in this browser" : SAVE_WORDS[save]}
          {save === "failed" && <button className="link" onClick={retrySave}>Try now</button>}
          {(save === "failed" || save === "too-big") && (
            <button className="link" onClick={() => void saveFile(fileName(piece), toMarkdown(piece))}>Download</button>
          )}
        </span>
      </header>
      <div className="stuck">
        <nav className="path" aria-label="Steps">
          {STEPS.map((step) => (
            <button key={step} aria-current={piece.step === step ? "step" : undefined} onClick={() => go(step)}>
              <PathMark state={stepState(piece, step)} />
              <span className="step">{STEP_NAMES[step]}</span>
              <span className="hidden">, {MEANING[stepState(piece, step)]}</span>
            </button>
          ))}
        </nav>
        {mapped && <Strip piece={piece} model={live} go={go} />}
      </div>
      <div className="body">
        {mapped && (
          <aside className="rail" aria-label="Your argument">
            <Argument piece={piece} model={live} go={go} />
          </aside>
        )}
        <main ref={main} className="work">
          {!live && (
            <p className="fine">Claude can't be reached here, so nothing gets tested and Topos has only its built-in questions. Everything you write still saves.</p>
          )}
          <View
            piece={piece}
            edit={edit}
            asker={asker}
            target={target}
            go={go}
            aside={aside}
            setAside={setAside}
            removed={(say, back) => setUndo({ say, back })}
          />
        </main>
      </div>
      {undo && (
        <p className="undo" role="status">
          {undo.say}{" "}
          <button
            className="link"
            onClick={() => {
              edit(undo.back);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </p>
      )}
    </div>
  );
}
