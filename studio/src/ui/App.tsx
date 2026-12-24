import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ENOUGH_TO_READ, newId, newPiece, splitDraft, splitTitle, wordCount, type Piece } from "../model";
import { openDictation, openModel, openStore, type Dictation, type Model } from "../runtime";
import { createLibrary, type Library } from "../store";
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
  const [library, setLibrary] = useState<Library | null>(null);
  const [onDevice, setOnDevice] = useState(false);
  const [model, setModel] = useState<Model | null | undefined>(undefined);
  const [dictation, setDictation] = useState<Dictation | null>(null);
  const [slow, setSlow] = useState(false);
  const [lostStore, setLostStore] = useState(false);
  const [message, setMessage] = useState("");
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  /** What the address or a reload asks for, until it turns up or the writer opens something else. */
  const wanted = useRef(carried?.id ?? fromHash());
  /** A new room for every visit, but the same one when the open paper becomes a copy. */
  const visit = useRef(0);

  const enter = useCallback((from: Library, id: string) => {
    wanted.current = null;
    from.open = id;
    from.flush();
    visit.current++;
    if (fromHash() !== id) location.hash = HASH + id;
    window.scrollTo(0, 0);
    onOpen(from.get(id) ?? null);
    redraw();
  }, [onOpen]);

  const leave = useCallback(() => {
    if (!library) return;
    library.flush();
    library.open = null;
    if (fromHash()) history.pushState(null, "", location.pathname + location.search);
    window.scrollTo(0, 0);
    onOpen(null);
    redraw();
  }, [library, onOpen]);

  const edit = useCallback(
    (change: (piece: Piece) => Piece) => {
      const before = library?.get(library.open);
      const after = before && change(before);
      if (after && after !== before) library?.edit(after);
    },
    [library],
  );

  useEffect(() => {
    let stop: (() => void) | null = () => {};
    void openStore().then((store) => {
      if (!stop) return;
      const mine = createLibrary(
        store,
        {
          changed() {
            if (wanted.current && mine.get(wanted.current)) enter(mine, wanted.current);
            if (mine.open && fromHash() && fromHash() !== mine.open) history.replaceState(history.state, "", HASH + mine.open);
            onOpen(mine.get(mine.open) ?? null);
            redraw();
          },
          split: () => setMessage("A paper changed in two places at once, so Topos kept both. The other one is in your papers, marked with its time."),
          lost: () => setLostStore(true),
        },
        carried,
      );
      setOnDevice(store.kind === "device");
      setLibrary(mine);
      stop = mine.start();
    });
    void openModel().then((m) => stop && setModel(m));
    void openDictation().then((d) => stop && setDictation(d));
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => {
      stop?.();
      stop = null;
      clearTimeout(timer);
    };
  }, [carried, enter, onOpen]);

  useEffect(() => {
    if (!library) return;
    const follow = () => {
      const id = fromHash();
      if (id === library.open) return;
      if (id && library.get(id)) enter(library, id);
      else if (!id) leave();
    };
    const hidden = () => document.visibilityState === "hidden" && library.flush();
    window.addEventListener("popstate", follow);
    window.addEventListener("online", library.flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("popstate", follow);
      window.removeEventListener("online", library.flush);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [library, enter, leave]);

  const begin = (words: string, reader: string, isDraft: boolean) => {
    if (!library) return;
    const piece: Piece = { ...newPiece(), reader: reader.trim() };
    if (isDraft) {
      const { title, text } = splitTitle(words);
      piece.title = title;
      piece.sections = splitDraft(text);
      /* Being read is the best thing Topos can do for a draft, so it comes first. A few lines are a claim to work on. */
      piece.step = wordCount(text) < ENOUGH_TO_READ ? "claim" : "read";
    } else piece.talk = [{ id: newId(), question: OPENING_QUESTION, answer: words.trim() }];
    library.edit(piece);
    enter(library, piece.id);
  };

  const remove = async (id: string) => {
    await library?.remove(id).catch(() => setMessage("That paper could not be deleted. Try again in a moment."));
  };

  const open = library?.get(library.open);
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
          key={visit.current}
          piece={open}
          edit={edit}
          leave={leave}
          model={model}
          modelGone={() => setModel(null)}
          save={library?.state(open.id) ?? "saved"}
          onDevice={onDevice}
          retrySave={() => library?.flush()}
        />
      ) : (
        <Shelf pieces={library?.papers() ?? null} slow={slow} onDevice={onDevice} begin={begin} model={model !== null} open={(piece) => library && enter(library, piece.id)} remove={remove} />
      )}
    </DictationContext.Provider>
  );
}
