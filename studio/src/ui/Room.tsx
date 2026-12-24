import { ArrowLeft } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { everything, fileName } from "../export";
import { pieceName, STEPS, type Piece, type Step } from "../model";
import type { Nudge } from "../partner";
import { stepState, STEP_NAMES, type Act } from "../path";
import { saveFile, type Model } from "../runtime";
import type { SaveState } from "../store";
import { useAsker, type Asker } from "./fields";
import { MEANING, PathMark } from "./PathMark";
import { Strip } from "./Argument";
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

const VIEWS: Record<Exclude<Step, "draft">, ComponentType<StepProps>> = { claim: Claim, case: Case, read: Read };

const SAVE_WORDS: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving",
  waiting: "Saving",
  failed: "Not saved yet. Kept in this browser, and trying again.",
  "too-big": "Too long to save. Kept in this browser only, so download a copy.",
  unsafe: "Not saved anywhere. Download it now.",
  gone: "Deleted in another window. Change a word to keep it.",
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
  const View = piece.step === "draft" ? null : VIEWS[piece.step];
  /* The draft stays built once it has been opened, so leaving it costs neither the place, the cursor nor the undo. */
  const drafted = useRef(false);
  if (piece.step === "draft") drafted.current = true;
  const places = useRef<Partial<Record<Step, number>>>({});
  const [failed, setFailed] = useState(false);
  const live = model !== null;

  const go: StepProps["go"] = (step, id, act) => {
    if (step !== piece.step) {
      history.pushState({ step }, "", location.href);
      edit((p) => ({ ...p, step }));
    }
    setTarget((t) => (id || act ? { id: id ?? "", act, n: (t?.n ?? 0) + 1 } : null));
  };

  /* The browser's Back goes to the step before, and leaves the paper only from the first one. */
  const first = useMemo(() => piece.step, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    history.replaceState({ step: first }, "", location.href);
    const back = (e: PopStateEvent) => {
      const step = (e.state as { step?: Step } | null)?.step;
      if (!step || !STEPS.includes(step)) return;
      setTarget(null);
      edit((p) => (p.step === step ? p : { ...p, step }));
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [first, edit]);

  /* Each step opens where it was left, and a screen reader starts at its heading. */
  const was = useRef(piece.step);
  useEffect(() => {
    const keep = () => (places.current[was.current] = window.scrollY);
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, []);
  useLayoutEffect(() => {
    if (was.current === piece.step) return;
    was.current = piece.step;
    const place = piece.step === "draft" ? (places.current.draft ?? 0) : 0;
    window.scrollTo(0, place);
    /* The editors only measure themselves once they show, and until then the page is too short to go there. */
    if (place && !target) setTimeout(() => was.current === "draft" && window.scrollTo(0, place), 80);
    asker.hush();
    if (!target) focusOn(view());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece.step]);

  /* A paper that has just been opened starts at its heading. */
  useEffect(() => {
    if (document.activeElement === document.body) focusOn(view());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* Words that are kept nowhere are worth a warning. */
  useEffect(() => {
    if (save !== "unsafe") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  /** The step on screen. A draft that was opened is still there, hidden. */
  const view = () => main.current?.querySelector<HTMLElement>(".view:not([hidden])") ?? null;
  const focusOn = (el: HTMLElement | null) => {
    const at = el?.matches("h2") ? el : (el?.querySelector<HTMLElement>("h2") ?? el);
    if (!at) return;
    at.tabIndex = -1;
    at.focus({ preventScroll: true });
  };
  /* When the control that was pressed goes away, the keyboard stays near where it was. */
  const trail = useRef<HTMLElement[]>([]);
  useEffect(() => {
    if ((document.activeElement !== document.body && !document.activeElement?.matches(":disabled")) || !trail.current.length) return;
    const usable = (el: HTMLElement) => el.isConnected && !el.matches(":disabled");
    if (usable(trail.current[0])) return;
    const near = trail.current.find(usable);
    trail.current = [];
    if (near && main.current?.contains(near)) {
      /* Taking a <details> out of the tab order would take everything in it out too. */
      const at = near.matches("details") ? near.querySelector<HTMLElement>("summary")! : near;
      if (!at.matches("summary, button, a")) at.tabIndex = -1;
      at.focus({ preventScroll: true });
    }
  });
  const follow = (el: HTMLElement) => {
    const up: HTMLElement[] = [];
    for (let at: HTMLElement | null = el; at && at !== main.current; at = at.parentElement) up.push(at);
    trail.current = up;
  };

  /* Bring the target into view and put the cursor in it. A note is a place in the text, so it only scrolls. */
  useEffect(() => {
    if (!target) return;
    /* A moment for the step to open what surrounds the target, which moves it. */
    const wait = setTimeout(() => {
      /* The draft goes to the sentence a note is about by itself. */
      if (piece.notes.some((n) => n.id === target.id)) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior = still ? "auto" : "smooth";
      const button = target.act && view()?.querySelector<HTMLButtonElement>(`[data-act="${target.act}"]:not(:disabled)`);
      if (button) {
        button.scrollIntoView({ block: "center", behavior });
        button.click();
        return;
      }
      const el = view()?.querySelector<HTMLElement>(`[data-target="${CSS.escape(target.id)}"]`);
      if (!el) return;
      const fault = el.querySelector(".mend");
      const boxes = [...(fault ?? el).querySelectorAll<HTMLElement>(".cm-content, textarea:not([readonly])")].filter((box) => !box.closest(".heading"));
      const field = boxes.find((box) => box instanceof HTMLTextAreaElement && !box.value.trim()) ?? boxes[0];
      if (field) field.focus({ preventScroll: true });
      else focusOn(el);
      const tall = (field ?? el).getBoundingClientRect().height > window.innerHeight * 0.6;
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
    const timer = setTimeout(() => setUndo(null), 30_000);
    return () => clearTimeout(timer);
  }, [undo]);

  const mapped = piece.step !== "claim" && (piece.reasons.length > 0 || piece.sections.length > 0);
  const props: Omit<StepProps, "target"> = { piece, edit, asker, go, aside, setAside, removed: (say, back) => setUndo({ say, back }) };
  return (
    <div className="room">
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
          {(save === "failed" || save === "unsafe") && <button className="link" onClick={retrySave}>Try now</button>}
          {(save === "failed" || save === "too-big" || save === "unsafe") && (
            <button className="link" onClick={() => void saveFile(fileName(piece), everything(piece)).then((ok) => setFailed(!ok))}>{failed ? "The file was not saved. Try again" : "Download"}</button>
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
      <main ref={main} className="work" onFocus={(e) => follow(e.target)}>
        <h1 className="hidden">{pieceName(piece)}</h1>
        {!live && (
          <p className="fine">Claude can't be reached here, so nothing gets tested and Topos only has its built-in questions. Everything you write still saves.</p>
        )}
        {View && <div className="view" key={piece.step}><View {...props} target={target} /></div>}
        {drafted.current && <div className="view" hidden={piece.step !== "draft"}><Draft {...props} target={piece.step === "draft" ? target : null} shown={piece.step === "draft"} /></div>}
      </main>
      <p className="hidden" role="status">{asker.said}</p>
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
