import { Mic, Square } from "lucide-react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Model, Dictation } from "../runtime";
import { explain, MODEL_GONE } from "../runtime";
import { insist, type Ask } from "../partner";

export const DictationContext = createContext<Dictation | null>(null);

/** Speak instead of typing. Hidden wherever the browser can't do it. */
export function MicButton({ hear, label }: { hear: (text: string) => void; label: string }) {
  const dictation = useContext(DictationContext);
  const [on, setOn] = useState(false);
  const [guess, setGuess] = useState("");
  const [problem, setProblem] = useState("");
  const hearRef = useRef(hear);
  hearRef.current = hear;
  const off = useRef<(() => void)[]>([]);
  const quiet = () => {
    off.current.forEach((f) => f());
    off.current = [];
    setOn(false);
    setGuess("");
  };
  useEffect(
    () => () => {
      if (off.current.length) {
        off.current.forEach((f) => f());
        void dictation?.stop().catch(() => undefined);
      }
    },
    [dictation],
  );
  if (!dictation) return null;

  const toggle = () => {
    if (on) {
      void dictation.stop().catch(() => undefined);
      return;
    }
    setProblem("");
    const started = dictation.start();
    setOn(true);
    off.current = [
      dictation.onPartial((e) => setGuess(e.text)),
      dictation.onFinal((e) => hearRef.current(e.text)),
      dictation.onState((e) => e.state === "idle" && quiet()),
    ];
    started.catch((e: { code?: string }) => {
      quiet();
      if (e?.code !== "stopped" && e?.code !== "dismissed") setProblem("The microphone isn't available. Keep typing.");
    });
  };
  return (
    <span className="mic">
      <button type="button" className={on ? "icon live" : "icon"} onClick={toggle} aria-pressed={on} aria-label={on ? "Stop listening" : `Speak: ${label}`}>
        {on ? <Square size={16} /> : <Mic size={16} />}
      </button>
      {(guess || problem) && <span className="guess" role="status">{guess || problem}</span>}
    </span>
  );
}

const joinSpoken = (before: string, heard: string): string =>
  before && !/\s$/.test(before) && !/^\s/.test(heard) ? `${before} ${heard}` : before ? before + heard : heard.trimStart();

interface WordsProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  look?: "plain" | "claim" | "quiet";
  hideLabel?: boolean;
  autoFocus?: boolean;
  /** Cmd or Ctrl with Enter. */
  onDone?: () => void;
  readOnly?: boolean;
}

/** A box that grows with what is written in it. */
export function Words({ label, value, onChange, placeholder, hint, look = "plain", hideLabel, autoFocus, onDone, readOnly }: WordsProps) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(value);
  latest.current = value;
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  const key = (e: KeyboardEvent) => {
    if (onDone && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onDone();
    }
  };
  return (
    <div className={`words ${look}`}>
      <label htmlFor={id} className={hideLabel ? "hidden" : ""}>{label}</label>
      {hint && <p className="hint">{hint}</p>}
      <div className="box">
        <textarea
          id={id}
          ref={box}
          rows={1}
          value={value}
          placeholder={placeholder}
          autoFocus={autoFocus}
          readOnly={readOnly}
          onKeyDown={key}
          onChange={(e) => onChange(e.target.value)}
        />
        {!readOnly && <MicButton label={label} hear={(heard) => onChange(joinSpoken(latest.current, heard))} />}
      </div>
    </div>
  );
}

/* Asking the model. */

export interface Asker {
  ready: boolean;
  loading: boolean;
  canSearch: boolean;
  busy: string | null;
  problem: { key: string; text: string } | null;
  run<T>(key: string, request: (ask: Ask, signal: AbortSignal) => Promise<T>, use: (result: T) => void): Promise<void>;
  stop(): void;
}

export function useAsker(model: Model | null | undefined, gone: () => void): Asker {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Asker["problem"]>(null);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  return {
    ready: Boolean(model),
    loading: model === undefined,
    canSearch: model?.canSearch ?? false,
    busy,
    problem,
    async run(key, request, use) {
      if (!model) return;
      control.current?.abort();
      const mine = new AbortController();
      control.current = mine;
      setBusy(key);
      setProblem(null);
      try {
        const result = await insist(model.ask, (ask) => request(ask, mine.signal));
        if (!mine.signal.aborted) use(result);
      } catch (error) {
        if (!mine.signal.aborted) {
          const text = explain(error);
          if (text) setProblem({ key, text });
          if (MODEL_GONE.has((error as { code?: string })?.code ?? "")) gone();
        }
      } finally {
        if (control.current === mine) {
          control.current = null;
          setBusy(null);
        }
      }
    },
    stop() {
      control.current?.abort();
      control.current = null;
      setBusy(null);
    },
  };
}

interface AskButtonProps {
  asker: Asker;
  name: string;
  children: ReactNode;
  onAsk: () => void;
  strong?: boolean;
  disabled?: boolean;
  working?: string;
}

/** One request at a time. While it runs, the same button stops it. */
export function AskButton({ asker, name, children, onAsk, strong, disabled, working = "Thinking" }: AskButtonProps) {
  if (!asker.ready && !asker.loading) {
    return asker.problem?.key === name ? <p className="problem" role="alert">{asker.problem.text}</p> : null;
  }
  const mine = asker.busy === name;
  return (
    <div className="ask">
      {mine ? (
        <button type="button" className="button" onClick={asker.stop}>
          <span className="pulse" aria-hidden="true" /> <span role="status">{working}</span> <span className="stop">Stop</span>
        </button>
      ) : (
        <button type="button" className={strong ? "button strong" : "button"} onClick={onAsk} disabled={disabled || asker.loading || asker.busy !== null}>
          {children}
        </button>
      )}
      {asker.problem?.key === name && <p className="problem" role="alert">{asker.problem.text}</p>}
    </div>
  );
}

/** Topos speaking. Always looks different from the writer's own words. */
export function Says({ children, label = "Topos asks" }: { children: ReactNode; label?: string }) {
  return (
    <div className="says" role="status">
      <span className="who">{label}</span>
      <p>{children}</p>
    </div>
  );
}
