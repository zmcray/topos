import { newId, pieceName, readPiece, type Piece } from "./model";

/** "unsafe": neither saved nor kept in this browser. "gone": deleted in another window while it was open here. */
export type SaveState = "saved" | "saving" | "waiting" | "failed" | "too-big" | "unsafe" | "gone";

export interface Store {
  /** "account" follows the writer to other devices. "device" stays in this browser. */
  kind: "account" | "device";
  /** Calls back with every paper, then again whenever one changes. `sure` is false for a copy not yet confirmed. */
  watch(next: (pieces: Piece[], sure: boolean) => void, fail: () => void): () => void;
  read(id: string): Promise<Piece | null>;
  save(piece: Piece): Promise<void>;
  remove(id: string): Promise<void>;
}

/** The store refuses documents over 256 KiB. Leave room for its own overhead. */
export const MAX_BYTES = 250_000;
export const pieceBytes = (piece: Piece): number => new TextEncoder().encode(JSON.stringify(piece)).length;

/* Versions. Clocks differ between devices, so what a version was built on decides, never which is newest. */

/** Each open tab writes under its own name, so 2 tabs are treated like 2 devices. */
export const tabId: string = newId();

/** Sign an edit with who made it, when, and the versions it was built on. */
export function signed(piece: Piece, me: string, now = Date.now()): Piece {
  const has = piece.device ? { ...piece.has, [piece.device]: piece.updatedAt } : piece.has;
  const recent = Object.entries(has).sort((a, b) => b[1] - a[1]).slice(0, 50);
  return { ...piece, device: me, updatedAt: Math.max(now, piece.updatedAt + 1, (has[me] ?? 0) + 1), has: Object.fromEntries(recent) };
}

/** Whether `a` was built on `b`, or is `b`. One device's edits follow each other, so the newest one it took in is enough. */
export const includes = (a: Piece, b: Piece): boolean =>
  (a.device === b.device ? a.updatedAt : (a.has[b.device] ?? 0)) >= b.updatedAt;

/** Moving between steps in 2 windows is not 2 versions. */
const sameWords = (a: Piece, b: Piece): boolean => {
  const words = (p: Piece) => JSON.stringify({ ...p, step: "", device: "", updatedAt: 0, has: {} });
  return words(a) === words(b);
};

/** The same version always gets the same new id, so 2 tabs that rescue it make 1 paper. */
const copyOf = (piece: Piece): Piece => ({
  ...piece,
  id: `${piece.device || "old"}-${piece.updatedAt.toString(36)}`,
  title: `${pieceName(piece)} (copy from ${new Date(piece.updatedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })})`,
});

/* This browser: a net under every edit until the store confirms it. */

const HELD = "topos:held:";
const ALL = "topos:pieces";

export type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

function browserShelf(): Shelf | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const parse = (raw: string | null | undefined): unknown => {
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
};
const keysOf = (shelf: Shelf | null, start: string): string[] =>
  Array.from({ length: shelf?.length ?? 0 }, (_, i) => shelf?.key(i) ?? "").filter((k) => k.startsWith(start));

function put(key: string, text: string, shelf: Shelf | null): boolean {
  try {
    shelf?.setItem(key, text);
    return shelf !== null;
  } catch {
    return false; /* Full or blocked. */
  }
}

/** `by` is the tab that holds it, so no tab ever writes over what another one holds. */
export const hold = (piece: Piece, by = tabId, shelf = browserShelf()): boolean => put(`${HELD}${piece.id}:${by}`, JSON.stringify(piece), shelf);

const heldAt = (shelf: Shelf | null, id = "") =>
  keysOf(shelf, id ? `${HELD}${id}:` : HELD).flatMap((key) => {
    const piece = readPiece(parse(shelf?.getItem(key)));
    return piece ? [{ key, piece }] : [];
  });

/** Edits that never reached the store, newest first. */
export const heldPieces = (shelf = browserShelf()): Piece[] => heldAt(shelf).map((h) => h.piece).sort((a, b) => b.updatedAt - a.updatedAt);

/** Let go of held copies whose words are all in this version, but for the one `keep` holds. */
export function release(piece: Piece, shelf = browserShelf(), keep = ""): void {
  for (const held of heldAt(shelf, piece.id)) if (includes(piece, held.piece) && held.key !== `${HELD}${piece.id}:${keep}`) shelf?.removeItem(held.key);
}

const devicePapers = (shelf: Shelf | null): Piece[] => {
  const raw = parse(shelf?.getItem(ALL));
  return Array.isArray(raw) ? raw.map(readPiece).filter((p): p is Piece => p !== null) : [];
};

/** Text typed before there is a paper to keep it in. Each tab has its own, and a new tab takes over one left behind. */
export function scratch(name: string, me = tabId, shelf = browserShelf()): { read(): string; write(text: string): void } {
  const root = `topos:scratch:${name}`;
  const mine = `${root}:${me}`;
  const write = (text: string) => void (text ? put(mine, text, shelf) : shelf?.removeItem(mine));
  return {
    write,
    read() {
      const from = shelf?.getItem(mine) ? mine : keysOf(shelf, root)[0];
      const text = (from && shelf?.getItem(from)) || "";
      if (from && from !== mine && put(mine, text, shelf)) shelf?.removeItem(from);
      return text;
    },
  };
}

/* Saving: one write at a time, after a pause, always the latest text. */

export interface Saver {
  queue(piece: Piece): void;
  flush(): Promise<void>;
  /** True while the newest edit has not been confirmed. */
  dirty(): boolean;
  /** The write under way, if there is one. */
  idle(): Promise<void>;
  /** Give up on what is waiting, and hand it back. */
  stop(): Piece | null;
}

export function createSaver(
  save: (piece: Piece) => Promise<void>,
  onState: (state: SaveState, piece: Piece) => void,
  delay = 900,
  again = 15_000,
  patience = 20_000,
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
        let late: ReturnType<typeof setTimeout> | undefined;
        const tooLong = new Promise<never>((_, reject) => (late = setTimeout(reject, patience)));
        await Promise.race([save(piece), tooLong]).finally(() => clearTimeout(late));
      } catch {
        clearTimeout(timer);
        if (!latest) return;
        onState("failed", piece);
        timer = setTimeout(run, again);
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
      if (piece === latest) return;
      latest = piece;
      onState("waiting", piece);
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    },
    flush: () => (latest ? run() : Promise.resolve()),
    dirty: () => latest !== null,
    idle: () => running ?? Promise.resolve(),
    stop() {
      clearTimeout(timer);
      const left = latest;
      latest = null;
      return left;
    },
  };
}

/* Every paper this tab knows about, and the one rule for 2 versions of a paper: nothing seen is ever dropped. */

export interface Library {
  /** The paper on screen. It changes by itself when that paper has to become a copy. */
  open: string | null;
  /** Null until the store first answers. */
  papers(): Piece[] | null;
  get(id: string | null): Piece | undefined;
  state(id: string): SaveState;
  edit(piece: Piece): void;
  remove(id: string): Promise<void>;
  flush(): void;
  start(): () => void;
}

interface Events {
  changed(): void;
  /** A paper changed in 2 places, and both versions are now on the shelf. */
  split(): void;
  lost(): void;
}

export function createLibrary(store: Store, on: Events, carried: Piece | null = null, me = tabId, shelf = browserShelf()): Library {
  const known = new Map<string, Piece>();
  const savers = new Map<string, Saver>();
  const states = new Map<string, SaveState>();
  /** Papers this browser had no room to keep. */
  const loose = new Set<string>();
  let started = false;
  /** What the store held the last time it was sure. */
  let seen = new Set<string>();

  const send = async (piece: Piece): Promise<void> => {
    const there = await store.read(piece.id);
    if (there && !includes(piece, there)) return arrive(there);
    /* While we looked, this paper may have been deleted, or become a copy. */
    const now = known.get(piece.id);
    if (now && includes(now, piece) && !(there && includes(there, piece))) await store.save(piece);
  };

  const push = (piece: Piece): boolean => {
    known.set(piece.id, piece);
    const safe = hold(piece, me, shelf);
    if (safe) loose.delete(piece.id);
    else loose.add(piece.id);
    let saver = savers.get(piece.id);
    if (!saver) {
      saver = createSaver(send, (state, saved) => {
        states.set(saved.id, state);
        if (state === "saved") release(saved, shelf);
        on.changed();
      });
      savers.set(piece.id, saver);
    }
    saver.queue(piece);
    return safe;
  };

  /** Words from this browser. Returns the copy they moved to, if the paper has gone another way. */
  const offer = (mine: Piece): Piece | null => {
    const now = known.get(mine.id);
    if (!now || (includes(mine, now) && !includes(now, mine))) {
      if (push(mine)) release(mine, shelf, me);
    }
    else if (includes(now, mine) || sameWords(now, mine)) release(mine, shelf);
    else {
      const copy = copyOf(mine);
      offer(copy);
      if (heldAt(shelf, copy.id).length || !savers.get(copy.id)?.dirty()) release(mine, shelf);
      on.split();
      return copy;
    }
    return null;
  };

  /** A version from the store. It keeps the paper's address, and whatever it leaves out becomes a copy. */
  const arrive = (theirs: Piece): void => {
    const { id } = theirs;
    const mine = known.get(id);
    if (mine && includes(mine, theirs)) {
      /* An old write landed late, on top of a newer one. */
      if (!includes(theirs, mine)) push(mine);
      return;
    }
    savers.get(id)?.stop();
    states.delete(id);
    known.set(id, theirs);
    const copy = mine && offer(mine);
    if (copy && library.open === id) library.open = copy.id;
    on.changed();
  };

  const library: Library = {
    open: null,
    papers: () => (started ? [...known.values()].sort((a, b) => b.updatedAt - a.updatedAt) : null),
    get: (id) => known.get(id ?? ""),
    state: (id) => {
      const state = states.get(id) ?? "saved";
      return loose.has(id) && (state === "failed" || state === "too-big") ? "unsafe" : state;
    },
    edit: (piece) => void push(signed(piece, me)),
    flush: () => savers.forEach((s) => void s.flush()),
    async remove(id) {
      const saver = savers.get(id);
      const waiting = saver?.stop();
      const piece = known.get(id);
      /* Out of sight first, so a save already under way can't bring it back. */
      known.delete(id);
      try {
        await saver?.idle();
        await store.remove(id);
      } catch (error) {
        if (piece) known.set(id, piece);
        if (waiting) push(waiting);
        throw error;
      }
      states.delete(id);
      /* Words another window never got to save were not part of what was deleted, so they stay. */
      if (piece) release(piece, shelf);
      on.changed();
    },
    start: () =>
      store.watch((next, sure) => {
        for (const piece of next) if (sure || !known.has(piece.id)) arrive(piece);
        if (sure) {
          next.forEach((piece) => release(piece, shelf));
          const there = new Set(next.map((p) => p.id));
          for (const id of known.keys()) {
            if (there.has(id) || savers.get(id)?.dirty()) continue;
            if (id !== library.open) known.delete(id);
            else if (seen.has(id)) states.set(id, "gone");
          }
          seen = there;
        }
        if (!started) {
          started = true;
          /* Papers from a visit without the account move into it. */
          if (store.kind === "account" && devicePapers(shelf).every((p) => hold(p, "device", shelf))) shelf?.removeItem(ALL);
          for (const piece of [...(carried ? [carried] : []), ...heldPieces(shelf)]) offer(piece);
        }
        on.changed();
      }, on.lost),
  };
  return library;
}

/* The two stores. */

export function deviceStore(shelf = browserShelf()): Store {
  let tell = () => {};
  /* Other tabs write here too, so every change starts from what is there now. */
  const commit = (change: (pieces: Piece[]) => Piece[]) => {
    if (!shelf) throw new Error("No storage in this browser");
    shelf.setItem(ALL, JSON.stringify(change(devicePapers(shelf))));
    tell();
  };
  return {
    kind: "device",
    watch(next) {
      tell = () => next(devicePapers(shelf), true);
      const heard = (e: StorageEvent) => (e.key === ALL || e.key === null) && tell();
      window.addEventListener("storage", heard);
      tell();
      return () => {
        tell = () => {};
        window.removeEventListener("storage", heard);
      };
    },
    read: async (id) => devicePapers(shelf).find((p) => p.id === id) ?? null,
    save: async (piece) => commit((all) => [...all.filter((p) => p.id !== piece.id), piece]),
    remove: async (id) => commit((all) => all.filter((p) => p.id !== id)),
  };
}

interface DbDoc {
  data(): Record<string, unknown> | undefined;
  metadata?: { fromCache?: boolean };
}
interface DbSnapshot {
  docs: DbDoc[];
  metadata: { fromCache: boolean; hasPendingWrites?: boolean };
}
export interface Db {
  collection(path: string): {
    doc(id: string): { get(): Promise<DbDoc>; set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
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
            /* A write of our own shows here before the server has it. */
            !snap.metadata.fromCache && !snap.metadata.hasPendingWrites,
          ),
        fail,
      ),
    read: async (id) => {
      const doc = await mine.doc(id).get();
      /* An old copy could hide a newer version. The saver tries again. */
      if (doc.metadata?.fromCache) throw new Error("Only an old copy could be read");
      return readPiece(doc.data());
    },
    save: (piece) => mine.doc(piece.id).set(JSON.parse(JSON.stringify(piece)) as Record<string, unknown>),
    remove: (id) => mine.doc(id).delete(),
  };
}
