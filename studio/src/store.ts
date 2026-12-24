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

function browserShelf(): Shelf | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function hold(piece: Piece, shelf = browserShelf()): void {
  try {
    shelf?.setItem(HELD + piece.id, JSON.stringify(piece));
  } catch {
    /* Full or blocked. The store is still the main copy. */
  }
}

export function release(id: string, upTo: number, shelf = browserShelf()): void {
  try {
    const held = readPiece(JSON.parse(shelf?.getItem(HELD + id) ?? "null"));
    if (held && held.updatedAt <= upTo) shelf?.removeItem(HELD + id);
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

export function deviceId(shelf = browserShelf()): string {
  try {
    const known = shelf?.getItem("topos:device");
    if (known) return known;
    const id = newId();
    shelf?.setItem("topos:device", id);
    return id;
  } catch {
    return newId();
  }
}

/* What to do when a paper changes elsewhere. */

export type Verdict = { keep: "mine" } | { keep: "theirs" } | { keep: "both"; copy: Piece };

/**
 * `synced` is the time stamp of the last copy this device and the store agreed on.
 * Typed words are never overwritten: if both sides moved, the other one becomes its own paper.
 */
export function reconcile(mine: Piece, dirty: boolean, synced: number, theirs: Piece): Verdict {
  if (theirs.updatedAt <= synced || theirs.device === mine.device) return { keep: "mine" };
  if (!dirty) return { keep: "theirs" };
  const name = theirs.title.trim() || "Untitled paper";
  return { keep: "both", copy: { ...theirs, id: newId(), title: `${name} (from your other device)` } };
}

/* Saving: one write at a time, after a pause, always the latest text. */

export interface Saver {
  queue(piece: Piece): void;
  flush(): Promise<void>;
  /** True while the newest edit has not been confirmed. */
  dirty(): boolean;
}

export function createSaver(
  save: (piece: Piece) => Promise<void>,
  onState: (state: SaveState, piece: Piece) => void,
  delay = 900,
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
