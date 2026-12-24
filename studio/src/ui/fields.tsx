import { Mic, Square } from "lucide-react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Model, Dictation } from "../runtime";
import { explain, MODEL_GONE } from "../runtime";
import { insist, type Ask } from "../partner";
import { scratch } from "../store";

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
  look?: "plain" | "claim" | "headline" | "quiet";
  hideLabel?: boolean;
  /** Take the cursor when it appears, unless the writer is typing somewhere else. */
  eager?: boolean;
  /** Cmd or Ctrl with Enter. */
  onDone?: () => void;
  readOnly?: boolean;
  /** No microphone. */
  silent?: boolean;
}

/** A box that grows with what is written in it. */
export function Words({ label, value, onChange, placeholder, look = "plain", hideLabel, eager, onDone, readOnly, silent }: WordsProps) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(value);
  latest.current = value;
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      if (!el) return;
      const at = window.scrollY;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
      if (window.scrollY !== at) window.scrollTo(window.scrollX, at);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  useEffect(() => {
    const free = !document.activeElement || document.activeElement === document.body;
    if (eager && free && window.matchMedia("(pointer: fine)").matches) box.current?.focus({ preventScroll: true });
  }, [eager]);
  const key = (e: KeyboardEvent) => {
    if (onDone && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onDone();
    }
  };
  return (
    <div className={`words ${look}`}>
      <label htmlFor={id} className={hideLabel ? "hidden" : ""}>{label}</label>
      <div className="box">
        <textarea
          id={id}
          ref={box}
          rows={1}
          dir="auto"
          value={value}
          placeholder={placeholder}
          readOnly={readOnly}
          onKeyDown={key}
          onChange={(e) => onChange(e.target.value)}
        />
        {!readOnly && !silent && <MicButton label={label} hear={(heard) => onChange(joinSpoken(latest.current, heard))} />}
      </div>
    </div>
  );
}

/* Asking the model. */

export interface Asker {
  ready: boolean;
  loading: boolean;
  canSearch: boolean;
  busy(key: string): boolean;
  problem(key: string): string;
  run<T>(key: string, request: (ask: Ask, signal: AbortSignal) => Promise<T>, use: (result: T) => void): Promise<void>;
  stop(key: string): void;
}

const PATIENCE = { ask: 100_000, search: 240_000 };

/** Each request has its own name, so a slow one never blocks the rest. */
export function useAsker(model: Model | null | undefined, gone: () => void): Asker {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [problems, setProblems] = useState<Record<string, string>>({});
  const running = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const all = running.current;
    return () => all.forEach((c) => c.abort());
  }, []);
  const mark = () => setBusy(new Set(running.current.keys()));
  return {
    ready: Boolean(model),
    loading: model === undefined,
    canSearch: model?.canSearch ?? false,
    busy: (key) => busy.has(key),
    problem: (key) => problems[key] ?? "",
    async run(key, request, use) {
      if (!model) return;
      running.current.get(key)?.abort();
      const mine = new AbortController();
      running.current.set(key, mine);
      mark();
      setProblems(({ [key]: _, ...rest }) => rest);
      let late: ReturnType<typeof setTimeout> | undefined;
      const patience = new Promise<never>((_, reject) => {
        late = setTimeout(() => reject({ code: "timeout" }), key.startsWith("sources") ? PATIENCE.search : PATIENCE.ask);
      });
      try {
        const result = await Promise.race([insist(model.ask, (ask) => request(ask, mine.signal)), patience]);
        if (!mine.signal.aborted) use(result);
      } catch (error) {
        if (!mine.signal.aborted) {
          const text = explain(error);
          if (text) setProblems((all) => ({ ...all, [key]: text }));
          if (MODEL_GONE.has((error as { code?: string })?.code ?? "")) gone();
          mine.abort();
        }
      } finally {
        clearTimeout(late);
        if (running.current.get(key) === mine) {
          running.current.delete(key);
          mark();
        }
      }
    },
    stop(key) {
      running.current.get(key)?.abort();
      running.current.delete(key);
      mark();
    },
  };
}

interface AskButtonProps {
  asker: Asker;
  name: string;
  children: ReactNode;
  onAsk: () => void;
  strong?: boolean;
  bare?: boolean;
  disabled?: boolean;
  working?: string;
}

/** While a request runs, the same button stops it. */
export function AskButton({ asker, name, children, onAsk, strong, bare, disabled, working = "Thinking" }: AskButtonProps) {
  const problem = asker.problem(name) && <p className="problem" role="alert">{asker.problem(name)}</p>;
  if (!asker.ready && !asker.loading) return problem || null;
  return (
    <>
      {asker.busy(name) ? (
        <button type="button" className="button" onClick={() => asker.stop(name)}>
          <span className="pulse" aria-hidden="true" /> <span role="status">{working}</span> <span className="stop">Stop</span>
        </button>
      ) : (
        <button type="button" className={`button${strong ? " strong" : ""}${bare ? " bare" : ""}`} onClick={onAsk} disabled={disabled || asker.loading}>
          {children}
        </button>
      )}
      {problem}
    </>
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

/** A place to answer something Topos said. What is typed is kept in this browser until it is sent. */
export function Reply({ name, label, placeholder, send, onSend }: { name: string; label: string; placeholder?: string; send: string; onSend: (words: string) => void }) {
  const kept = useMemo(() => scratch(name), [name]);
  const [words, setWords] = useState(() => kept.read());
  const change = (text: string) => {
    setWords(text);
    kept.write(text);
  };
  const done = () => {
    if (!words.trim()) return;
    onSend(words.trim());
    change("");
  };
  return (
    <div className="reply">
      <Words label={label} hideLabel placeholder={placeholder} value={words} onChange={change} onDone={done} />
      {words.trim() && <button type="button" className="button" onClick={done}>{send}</button>}
    </div>
  );
}
