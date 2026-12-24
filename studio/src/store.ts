import { newId, readPiece, type Piece } from "./model";

export type SaveState = "saved" | "saving" | "waiting" | "failed" | "too-big";

export interface Store {
  /** "account" follows the writer to other devices. "device" stays in this browser. */
  kind: "account" | "device";
  /** Calls back with every paper, then again whenever one changes. `sure` is false for a copy not yet confirmed. */
  watch(next: (pieces: Piece[], sure: boolean) => void, fail: () => void): () => void;
  save(piece: Piece): Promise<void>;
  remove(id: string): Promise<void>;
}

/** The store refuses documents over 256 KiB. Leave room for its own overhead. */
export const MAX_BYTES = 250_000;
export const pieceBytes = (piece: Piece): number => new TextEncoder().encode(JSON.stringify(piece)).length;

/* Local copies: a net under every edit until the store confirms it. */

const HELD = "topos:held:";
const ALL = "topos:pieces";

export interface Shelf {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

/** Text typed before there is a paper to keep it in. */
export function scratch(key: string, shelf = browserShelf()): { read(): string; write(text: string): void } {
  const at = `topos:scratch:${key}`;
  return {
    read() {
      try {
        return shelf?.getItem(at) ?? "";
      } catch {
        return "";
      }
    },
    write(text) {
      try {
        if (text) shelf?.setItem(at, text);
        else shelf?.removeItem(at);
      } catch {
        /* Full or blocked. */
      }
    },
  };
}

function browserShelf(): Shelf | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function hold(piece: Piece, shelf = browserShelf()): void {
  try {
    shelf?.setItem(`${HELD}${piece.id}:${piece.device}`, JSON.stringify(piece));
  } catch {
    /* Full or blocked. The store is still the main copy. */
  }
}

/** Let go of held copies up to a time stamp. With a device, only the ones written there. */
export function release(id: string, upTo: number, device?: string, shelf = browserShelf()): void {
  try {
    const keys = Array.from({ length: shelf?.length ?? 0 }, (_, i) => shelf?.key(i) ?? "");
    for (const key of keys.filter((k) => k.startsWith(HELD + id))) {
      const held = readPiece(JSON.parse(shelf?.getItem(key) ?? "null"));
      if (held && held.updatedAt <= upTo && (device === undefined || held.device === device)) shelf?.removeItem(key);
    }
  } catch {
    /* Nothing to release. */
  }
}

/** Edits that never reached the store, for example because the tab was closed offline. */
export function heldPieces(shelf = browserShelf()): Piece[] {
  const out: Piece[] = [];
  try {
    for (let i = 0; shelf && i < shelf.length; i++) {
      const key = shelf.key(i);
      if (!key?.startsWith(HELD)) continue;
      const piece = readPiece(JSON.parse(shelf.getItem(key) ?? "null"));
      if (piece) out.push(piece);
    }
  } catch {
    /* Unreadable storage is the same as none. */
  }
  return out;
}

/** The newest copy of a paper this browser knows about, and whether the store has it. */
export function newestCopy(stored: Piece, shelf = browserShelf()): { piece: Piece; unsaved: boolean } {
  const held = heldPieces(shelf)
    .filter((p) => p.id === stored.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return held && held.updatedAt > stored.updatedAt ? { piece: held, unsaved: true } : { piece: stored, unsaved: false };
}

/** Each open tab writes under its own name, so 2 tabs are treated like 2 devices. */
export const tabId: string = newId();

/* What to do when a paper changes elsewhere. */

export type Verdict = { keep: "mine" } | { keep: "theirs" } | { keep: "both"; copy: Piece };

/** Names one saved version of a paper. Clocks differ between devices, so versions are recognized, never ordered. */
export const stamp = (piece: Piece): string => `${piece.device}@${piece.updatedAt}`;

/**
 * `me` is this tab. `seen` holds the stamps of every stored version it has already taken in.
 * Typed words are never overwritten: if both sides moved, the other one becomes its own paper.
 */
export function reconcile(me: string, dirty: boolean, seen: ReadonlySet<string>, theirs: Piece): Verdict {
  if (theirs.device === me || seen.has(stamp(theirs))) return { keep: "mine" };
  if (!dirty) return { keep: "theirs" };
  const name = theirs.title.trim() || "Untitled paper";
  return { keep: "both", copy: { ...theirs, id: newId(), title: `${name} (from your other window)` } };
}

/* Saving: one write at a time, after a pause, always the latest text. */

export interface Saver {
  queue(piece: Piece): void;
  flush(): Promise<void>;
  /** True while the newest edit has not been confirmed. */
  dirty(): boolean;
  /** Give up on what is waiting, because another saver has taken it over. */
  stop(): Piece | null;
}

export function createSaver(
  save: (piece: Piece) => Promise<void>,
  onState: (state: SaveState, piece: Piece) => void,
  delay = 900,
  again = 15_000,
): Saver {
  let latest: Piece | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;

  const write = async (): Promise<void> => {
    while (latest) {
      const piece: Piece = latest;
      if (pieceBytes(piece) > MAX_BYTES) {
        onState("too-big", piece);
        return;
      }
      onState("saving", piece);
      try {
        await save(piece);
      } catch {
        onState("failed", piece);
        clearTimeout(timer);
        if (latest) timer = setTimeout(run, again);
        return;
      }
      if (latest === piece) {
        latest = null;
        onState("saved", piece);
      }
    }
  };
  const run = (): Promise<void> => {
    clearTimeout(timer);
    running ??= write().finally(() => {
      running = null;
    });
    return running;
  };
  return {
    queue(piece) {
      latest = piece;
      onState("waiting", piece);
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    },
    flush: () => (latest ? run() : Promise.resolve()),
    dirty: () => latest !== null,
    stop() {
      clearTimeout(timer);
      const left = latest;
      latest = null;
      return left;
    },
  };
}

/* The two stores. */

export function deviceStore(shelf = browserShelf()): Store {
  let pieces: Piece[] = [];
  try {
    const raw: unknown = JSON.parse(shelf?.getItem(ALL) ?? "[]");
    pieces = Array.isArray(raw) ? raw.map(readPiece).filter((p): p is Piece => p !== null) : [];
  } catch {
    pieces = [];
  }
  let notify: ((pieces: Piece[], sure: boolean) => void) | null = null;
  const commit = (next: Piece[]) => {
    if (!shelf) throw new Error("No storage in this browser");
    shelf.setItem(ALL, JSON.stringify(next));
    pieces = next;
    notify?.(pieces, true);
  };
  return {
    kind: "device",
    watch(next) {
      notify = next;
      next(pieces, true);
      return () => {
        notify = null;
      };
    },
    async save(piece) {
      commit([...pieces.filter((p) => p.id !== piece.id), piece]);
    },
    async remove(id) {
      commit(pieces.filter((p) => p.id !== id));
    },
  };
}

interface DbSnapshot {
  docs: { id: string; data(): Record<string, unknown> | undefined }[];
  metadata: { fromCache: boolean };
}
export interface Db {
  collection(path: string): {
    doc(id: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
    onSnapshot(next: (snap: DbSnapshot) => void, error?: (e: { code: string }) => void): () => void;
  };
}

/** Papers live under the viewer's own path, which nobody else can read, the page's owner included. */
export function accountStore(db: Db, userId: string): Store {
  const mine = db.collection(`data/users/${userId}`);
  return {
    kind: "account",
    watch: (next, fail) =>
      mine.onSnapshot(
        (snap) =>
          next(
            snap.docs.map((d) => readPiece(d.data())).filter((p): p is Piece => p !== null),
            !snap.metadata.fromCache,
          ),
        fail,
      ),
    save: (piece) => mine.doc(piece.id).set(JSON.parse(JSON.stringify(piece)) as Record<string, unknown>),
    remove: (id) => mine.doc(id).delete(),
  };
}
