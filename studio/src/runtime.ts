import type { Ask } from "./partner";
import { accountStore, deviceStore, type Db, type Store } from "./store";

/** The parts of the Claude page runtime Topos uses. Each may be missing, and the app still works. */

interface SampleOptions {
  signal?: AbortSignal;
  modelTier?: "default" | "complex";
  cache?: boolean;
  webSearch?: boolean;
}
interface Sample {
  json(input: string, options?: SampleOptions): Promise<unknown>;
  limits(): Promise<{ webSearch?: unknown }>;
}
export interface Dictation {
  start(): Promise<void>;
  stop(): Promise<void>;
  onPartial(handler: (e: { text: string }) => void): () => void;
  onFinal(handler: (e: { text: string }) => void): () => void;
  onState(handler: (e: { state: string; reason?: string }) => void): () => void;
}
interface Downloads {
  save(file: { filename: string; data: string | Blob }): Promise<unknown>;
}
interface User {
  id(): Promise<string | null>;
}
interface Capabilities {
  sample: Sample;
  db: Db;
  user: User;
  dictation: Dictation;
  downloads: Downloads;
}
interface ClaudeRuntime {
  use<K extends keyof Capabilities>(name: K): Promise<Capabilities[K] | null>;
  hot?: {
    data?: unknown;
    ready?: (start: (data: unknown) => void) => void;
    snapshot?: (take: () => unknown) => void;
  };
}
declare global {
  interface Window {
    claude?: ClaudeRuntime;
  }
}

async function use<K extends keyof Capabilities>(name: K): Promise<Capabilities[K] | null> {
  try {
    return (await window.claude?.use(name)) ?? null;
  } catch {
    return null;
  }
}

export async function openStore(): Promise<Store> {
  if (!window.claude) return deviceStore();
  const [db, user] = await Promise.all([use("db"), use("user")]);
  const id = await user?.id().catch(() => null);
  return db && id ? accountStore(db, id) : deviceStore();
}

export interface Model {
  ask: Ask;
  canSearch: boolean;
}

export async function openModel(): Promise<Model | null> {
  const sample = await use("sample");
  if (!sample) return null;
  const limits = await sample.limits().catch(() => null);
  return {
    canSearch: Boolean(limits?.webSearch),
    ask: (prompt, { signal, deep, search }) =>
      sample.json(prompt, {
        signal,
        cache: false,
        modelTier: deep ? "complex" : "default",
        ...(search ? { webSearch: true } : {}),
      }),
  };
}

export const openDictation = (): Promise<Dictation | null> => use("dictation");

/** Returns false when the file could not be handed over, so the app can say so. */
export async function saveFile(filename: string, data: string): Promise<boolean> {
  const downloads = await use("downloads");
  if (!downloads) return false;
  try {
    await downloads.save({ filename, data });
    return true;
  } catch {
    return false;
  }
}

/** Codes after which there is no point offering the model again in this visit. */
export const MODEL_GONE = new Set(["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"]);

export function explain(error: unknown): string {
  const e = error as { code?: string; reason?: string } | null;
  switch (e?.code) {
    case "cancelled":
      return "";
    case "wording":
      return "Topos started writing it for you, so that reply was thrown out. Ask again.";
    case "unmatched":
      return "The notes that came back didn't match your sentences, so they were thrown out. Ask again.";
    case "timeout":
      return "Claude took too long. Nothing in your paper changed. Ask again.";
    case "rate_limited":
      return e.reason === "usage_limit"
        ? "You have reached your Claude usage limit. Your paper is safe, and you can keep writing."
        : "Claude is busy. Wait a moment and ask again.";
    case "session_expired":
      return "Sign in to Claude again, then ask once more.";
    case "refused":
      return "Claude declined to respond to this one. Try after changing the text.";
    case "not_granted":
      return "Topos can't use Claude here. You can still write, and the built-in questions still work.";
    case "sampling_disabled":
    case "not_declared":
    case "capability_disabled":
    case "capability_removed":
      return "Claude isn't available on this account. You can still write, and the built-in questions still work.";
    default:
      return "That didn't come back right. Nothing in your paper changed. Ask again.";
  }
}
