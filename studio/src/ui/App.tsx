import { useCallback, useEffect, useRef, useState } from "react";
import { newId, newPiece, newSection, splitTitle, type Piece } from "../model";
import { openDictation, openModel, openStore, type Dictation, type Model } from "../runtime";
import { createSaver, heldPieces, hold, newestCopy, reconcile, release, stamp, tabId, type Saver, type SaveState, type Store } from "../store";
import { OPENING_QUESTION } from "../partner";
import { DictationContext } from "./fields";
import { Room } from "./Room";
import { Shelf } from "./Shelf";

const HASH = "#paper-";
const fromHash = (): string | null => (location.hash.startsWith(HASH) ? location.hash.slice(HASH.length) : null);

interface Props {
  carried: Piece | null;
  onOpen: (piece: Piece | null) => void;
}

export function App({ carried, onOpen }: Props) {
  const [store, setStore] = useState<Store | null>(null);
  const [model, setModel] = useState<Model | null | undefined>(undefined);
  const [dictation, setDictation] = useState<Dictation | null>(null);
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [slow, setSlow] = useState(false);
  const [lostStore, setLostStore] = useState(false);
  const [message, setMessage] = useState("");
  const [save, setSave] = useState<SaveState>("saved");
  const [open, setOpen] = useState<Piece | null>(null);

  const openRef = useRef<Piece | null>(null);
  const saver = useRef<Saver | null>(null);
  const savers = useRef(new Map<string, Saver>());
  /** Every stored version of the open paper this tab has already taken in. */
  const seen = useRef(new Set<string>());
  const recovered = useRef(false);
  const storeRef = useRef<Store | null>(null);

  const show = useCallback(
    (piece: Piece | null) => {
      openRef.current = piece;
      setOpen(piece);
      onOpen(piece);
    },
    [onOpen],
  );

  const enter = useCallback(
    (wanted: Piece, stored: Piece | null = wanted) => {
      const target = storeRef.current;
      if (!target) return;
      void saver.current?.flush();
      /* Words that never reached the store win over the stored copy they came from. */
      const waiting = savers.current.get(wanted.id)?.stop();
      const newest = [newestCopy(wanted).piece, ...(waiting ? [waiting] : [])].reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));
      const unsaved = !stored || newest.updatedAt > stored.updatedAt;
      const piece = unsaved ? { ...newest, device: tabId } : newest;
      seen.current = new Set(stored ? [stamp(stored)] : []);
      const mine = createSaver(target.save, (state, saved) => {
        if (state === "saved") {
          release(saved.id, saved.updatedAt, tabId);
          if (savers.current.get(saved.id) === mine && saver.current !== mine) savers.current.delete(saved.id);
        }
        if (saver.current === mine) setSave(state);
      });
      savers.current.set(piece.id, mine);
      saver.current = mine;
      setSave("saved");
      show(piece);
      if (unsaved) {
        release(piece.id, piece.updatedAt, newest.device);
        hold(piece);
        mine.queue(piece);
      }
      if (fromHash() !== piece.id) location.hash = HASH + piece.id;
      window.scrollTo(0, 0);
    },
    [show],
  );

  const leave = useCallback(() => {
    void saver.current?.flush();
    show(null);
    if (fromHash()) history.pushState(null, "", location.pathname + location.search);
    window.scrollTo(0, 0);
  }, [show]);

  const edit = useCallback(
    (change: (piece: Piece) => Piece) => {
      const before = openRef.current;
      if (!before) return;
      const after = change(before);
      if (after === before) return;
      const next = { ...after, device: tabId, updatedAt: Math.max(Date.now(), before.updatedAt + 1) };
      hold(next);
      show(next);
      saver.current?.queue(next);
    },
    [show],
  );

  useEffect(() => {
    let live = true;
    void openStore().then((s) => {
      if (!live) return;
      storeRef.current = s;
      setStore(s);
    });
    void openModel().then((m) => live && setModel(m));
    void openDictation().then((d) => live && setDictation(d));
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!store) return;
    return store.watch(
      (next, sure) => {
        setPieces([...next].sort((a, b) => b.updatedAt - a.updatedAt));
        const mine = openRef.current;
        const theirs = mine && next.find((p) => p.id === mine.id);
        if (mine && theirs) {
          const verdict = reconcile(tabId, saver.current?.dirty() ?? false, seen.current, theirs);
          seen.current.add(stamp(theirs));
          if (verdict.keep === "theirs") show(theirs);
          if (verdict.keep === "both") {
            void store.save(verdict.copy).catch(() => undefined);
            setMessage("This paper also changed in another window or on another device. That copy is now a separate paper on your shelf.");
          }
        }
        if (sure && !recovered.current) {
          recovered.current = true;
          recover(store, next, openRef.current?.id ?? fromHash());
        }
      },
      () => setLostStore(true),
    );
  }, [store, show]);

  /* Open what the address or a reload asks for, once the papers are here. */
  const settled = useRef(false);
  useEffect(() => {
    if (!pieces || settled.current) return;
    settled.current = true;
    if (carried) {
      enter(carried, pieces.find((p) => p.id === carried.id) ?? null);
      return;
    }
    const wanted = pieces.find((p) => p.id === fromHash());
    if (wanted) enter(wanted);
  }, [pieces, carried, enter]);

  useEffect(() => {
    const follow = () => {
      const id = fromHash();
      if (id === (openRef.current?.id ?? null)) return;
      const wanted = pieces?.find((p) => p.id === id);
      if (wanted) enter(wanted);
      else if (!id) leave();
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [pieces, enter, leave]);

  useEffect(() => {
    const all = savers.current;
    const flush = () => all.forEach((s) => void s.flush());
    const hidden = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("online", flush);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("online", flush);
    };
  }, []);

  const begin = (words: string, reader: string, isDraft: boolean) => {
    const piece: Piece = { ...newPiece(), device: tabId, reader: reader.trim() };
    if (isDraft) {
      const { title, text } = splitTitle(words);
      piece.title = title;
      piece.sections = [newSection("whole", null, text)];
    }
    if (!isDraft) piece.talk = [{ id: newId(), question: OPENING_QUESTION, answer: words.trim() }];
    enter(piece, null);
  };

  const remove = async (id: string) => {
    try {
      await store?.remove(id);
      savers.current.get(id)?.stop();
      release(id, Infinity);
    } catch {
      setMessage("That paper could not be deleted. Try again in a moment.");
    }
  };

  return (
    <DictationContext.Provider value={dictation}>
      {message && (
        <p className="banner" role="status">
          {message} <button className="link" onClick={() => setMessage("")}>Close</button>
        </p>
      )}
      {lostStore && (
        <p className="banner" role="status">
          Topos lost its connection to your saved papers. Your words are kept in this browser. Reload the page to reconnect.
        </p>
      )}
      {open ? (
        <Room
          key={open.id}
          piece={open}
          edit={edit}
          leave={leave}
          model={model}
          modelGone={() => setModel(null)}
          save={save}
          onDevice={store?.kind === "device"}
          retrySave={() => void saver.current?.flush()}
        />
      ) : (
        <Shelf pieces={pieces} slow={slow} onDevice={store?.kind === "device"} begin={begin} model={model !== null} open={(piece) => enter(piece)} remove={remove} />
      )}
    </DictationContext.Provider>
  );
}

/** Bring back edits that were typed here and never confirmed by the store. */
function recover(store: Store, stored: Piece[], openId: string | null): void {
  for (const held of heldPieces()) {
    /* The open paper has already taken its held words in. */
    if (held.id === openId) continue;
    const known = stored.find((p) => p.id === held.id);
    if (known && (known.updatedAt === held.updatedAt || (known.updatedAt > held.updatedAt && known.device === held.device))) {
      release(held.id, held.updatedAt, held.device);
      continue;
    }
    const piece =
      known && known.updatedAt > held.updatedAt
        ? { ...held, id: newId(), title: `${held.title.trim() || "Untitled paper"} (unsaved words from this device)` }
        : held;
    store.save(piece).then(
      () => release(held.id, held.updatedAt, held.device),
      () => undefined,
    );
  }
}
