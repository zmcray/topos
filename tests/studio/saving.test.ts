import { afterEach, beforeEach, describe as group, expect, it, vi } from "vitest";
import * as m from "../../studio/src/model";
import { createLibrary, deviceStore, heldPieces, hold, includes, release, scratch, signed, type Library, type Store } from "../../studio/src/store";

/** One account store, and a line to it for each tab. */
const cloud = new Map<string, m.Piece>();
const lines = new Set<() => void>();
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function line() {
  const state = { deaf: false, fail: false, hang: false, lag: 0, hear: () => {} };
  const act = async (change: () => void) => {
    if (state.hang) return new Promise<void>(() => {});
    if (state.fail) throw new Error("offline");
    if (state.lag) await new Promise((r) => setTimeout(r, state.lag));
    change();
    lines.forEach((tell) => tell());
  };
  const store: Store = {
    kind: "account",
    watch(next) {
      state.hear = () => next([...cloud.values()].map(copy), true);
      const tell = () => void (state.deaf || state.hear());
      lines.add(tell);
      state.hear();
      return () => lines.delete(tell);
    },
    async read(id) {
      if (state.fail) throw new Error("offline");
      return copy(cloud.get(id) ?? null);
    },
    save: (p) => act(() => cloud.set(p.id, copy(p))),
    remove: (id) => act(() => cloud.delete(id)),
  };
  return Object.assign(state, { store });
}

/** A copy is named after the minute it was made. */
const plain = (titles: (string | undefined)[]) => titles.map((t) => (t ?? "").replace(/ \(copy from [^)]+\)/, " (copy)"));
let count = 0;
const closers: (() => void)[] = [];
function tab(at = line(), store = at.store) {
  const on = { changed: vi.fn(), split: vi.fn(), lost: vi.fn() };
  const library: Library = createLibrary(store, on, null, `tab${++count}`);
  const stop = library.start();
  /* A closed tab hears nothing and sends nothing more. */
  const close = () => {
    stop();
    at.fail = true;
  };
  closers.push(close);
  return Object.assign(at, {
    library, on, close,
    start(title: string) {
      const p = m.newPiece();
      library.edit({ ...p, title });
      library.open = p.id;
      return p.id;
    },
    type(words: string) {
      const p = library.get(library.open);
      if (p) library.edit({ ...p, title: `${p.title} ${words}` });
    },
    screen: () => library.get(library.open)?.title,
    shelf: () => (library.papers() ?? []).map((p) => p.title).sort(),
  });
}
const wait = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);
const stored = () => [...cloud.values()].map((p) => p.title).sort();

/** 2 tabs with the same saved paper open. */
async function pair() {
  const a = tab();
  const id = a.start("BASE");
  await wait();
  const b = tab();
  b.library.open = id;
  return { a, b, id };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  cloud.clear();
});
afterEach(() => {
  closers.splice(0).forEach((f) => f());
  vi.useRealTimers();
});

group("never losing a word", () => {
  it("1. keeps both when 2 tabs save without having heard each other", async () => {
    const { a, b } = await pair();
    a.deaf = b.deaf = true;
    a.type("ALPHA");
    await wait();
    b.type("BRAVO");
    await wait(2000);
    expect(plain(stored())).toEqual(["BASE ALPHA", "BASE BRAVO (copy)"]);
    expect(plain([a.screen(), b.screen()])).toEqual(["BASE ALPHA", "BASE BRAVO (copy)"]);
    expect(b.on.split).toHaveBeenCalled();
  });

  it("1. keeps both when both writes land at the same moment", async () => {
    const { a, b } = await pair();
    a.lag = b.lag = 500;
    a.type("ALPHA");
    b.type("BRAVO");
    await wait(20_000);
    expect(new Set(plain(stored()).map((t) => t.replace(" (copy)", "")))).toEqual(new Set(["BASE ALPHA", "BASE BRAVO"]));
    const settled = stored();
    await wait(120_000);
    expect(stored()).toEqual(settled);
  });

  it("1. keeps the version a closed device saved while this one was offline, whatever the clocks say", async () => {
    const { a, b } = await pair();
    a.fail = a.deaf = true;
    a.type("TRAIN");
    await wait();
    b.type("DESK");
    await wait();
    b.close();
    a.fail = a.deaf = false;
    a.library.flush();
    await wait();
    expect(plain(stored())).toEqual(["BASE DESK", "BASE TRAIN (copy)"]);
    a.close();
    expect(tab().shelf()).toEqual(stored());
  });

  it("1. keeps both when held words meet a version from a device with a slow clock", async () => {
    const { a, b, id } = await pair();
    a.fail = a.deaf = true;
    a.type("LAPTOP");
    await wait();
    a.close();
    b.close();
    cloud.set(id, { ...signed(cloud.get(id)!, "phone"), updatedAt: 5, title: "BASE PHONE" });
    const c = tab();
    await wait();
    expect(plain(stored())).toEqual(["BASE LAPTOP (copy)", "BASE PHONE"]);
    expect(c.shelf()).toEqual(stored());
    expect(heldPieces()).toEqual([]);
  });

  it("takes in what another tab wrote on top of this one, without a copy", async () => {
    const { a, b } = await pair();
    a.type("ALPHA");
    await wait();
    b.type("BRAVO");
    await wait();
    a.type("AGAIN");
    await wait();
    expect(plain(stored())).toEqual(["BASE ALPHA BRAVO AGAIN"]);
    expect(plain([a.screen(), b.screen()])).toEqual(["BASE ALPHA BRAVO AGAIN", "BASE ALPHA BRAVO AGAIN"]);
  });

  it("makes no copy when the 2 tabs only stood on different steps", async () => {
    const { a, b } = await pair();
    a.deaf = b.deaf = true;
    for (const [t, step] of [[a, "case"], [b, "draft"]] as const) t.library.edit({ ...t.library.get(t.library.open)!, step });
    await wait();
    expect(plain(stored())).toEqual(["BASE"]);
  });

  it("2. without the account store, 2 tabs keep each other's papers", async () => {
    const a = tab(line(), deviceStore());
    const b = tab(line(), deviceStore());
    a.start("PAPER A");
    await wait();
    b.start("PAPER B");
    await wait();
    expect(tab(line(), deviceStore()).shelf()).toEqual(["PAPER A", "PAPER B"]);
    window.dispatchEvent(new StorageEvent("storage", { key: "topos:pieces" }));
    expect(a.shelf()).toEqual(["PAPER A", "PAPER B"]);
  });

  it("3. reopens the saved words after the connection is lost", async () => {
    const { a, id } = await pair();
    a.deaf = true;
    a.type("ALPHA");
    await wait();
    a.library.open = null;
    expect(a.library.get(id)?.title).toBe("BASE ALPHA");
    a.library.open = id;
    a.type("NEXT");
    await wait();
    expect(plain(stored())).toEqual(["BASE ALPHA NEXT"]);
  });

  it("4. brings back both when 2 closed tabs held unsaved words", async () => {
    const { a, b } = await pair();
    a.fail = b.fail = true;
    a.type("ALPHA");
    await wait(10);
    b.type("BRAVO");
    await wait();
    a.close();
    b.close();
    const c = tab();
    const d = tab();
    await wait();
    expect(plain(stored())).toEqual(["BASE ALPHA (copy)", "BASE BRAVO"]);
    expect([c.shelf(), d.shelf()]).toEqual([stored(), stored()]);
    expect(heldPieces()).toEqual([]);
  });

  it.each([[true], [false]])("5. shows a paper that never saved, still failing: %s", async (fail) => {
    const a = tab(Object.assign(line(), { fail: true }));
    const id = a.start("NEW");
    await wait();
    a.close();
    const b = tab(Object.assign(line(), { fail }));
    expect(b.shelf()).toEqual(["NEW"]);
    expect(b.library.get(id)?.title).toBe("NEW");
    await wait();
    expect(b.library.state(id)).toBe(fail ? "failed" : "saved");
    expect(heldPieces()).toHaveLength(fail ? 1 : 0);
    expect(plain(stored())).toEqual(fail ? [] : ["NEW"]);
  });

  it("6. holds the copy until it is saved, and never writes over the other version", async () => {
    const { a, b } = await pair();
    a.fail = true;
    a.type("ALPHA");
    await wait();
    b.type("BRAVO");
    await wait();
    expect(plain(a.shelf())).toEqual(["BASE ALPHA (copy)", "BASE BRAVO"]);
    expect(plain(heldPieces().map((p) => p.title))).toEqual(["BASE ALPHA (copy)"]);
    a.fail = false;
    a.library.flush();
    await wait();
    expect(plain(stored())).toEqual(["BASE ALPHA (copy)", "BASE BRAVO"]);
    expect(heldPieces()).toEqual([]);
  });

  it("7. moves papers from a visit without the account into it", async () => {
    const a = tab(line(), deviceStore());
    a.start("STRANDED");
    await wait();
    a.close();
    const b = tab();
    await wait();
    expect([b.shelf(), stored()]).toEqual([["STRANDED"], ["STRANDED"]]);
    expect(localStorage.length).toBe(0);
  });

  it("8. puts the newest words back when an old write lands late", async () => {
    const { a, b, id } = await pair();
    b.close();
    a.type("ONE");
    const slow = tab(Object.assign(line(), { lag: 2500 }));
    a.type("TWO");
    await wait(1500);
    expect(plain(stored())).toEqual(["BASE ONE TWO"]);
    await wait(6000);
    expect(plain(stored())).toEqual(["BASE ONE TWO"]);
    expect(slow.library.get(id)?.title).toBe("BASE ONE TWO");
  });

  it("9. gives up on a save that never answers, and saves the next one", async () => {
    const { a } = await pair();
    a.hang = true;
    a.type("HUNG");
    await wait();
    a.hang = false;
    a.type("LATER");
    await wait(20_000);
    expect(a.library.state(a.library.open!)).toBe("failed");
    await wait(15_000);
    expect(plain(stored())).toEqual(["BASE HUNG LATER"]);
  });

  it("10. keeps the start box of each tab, and gives a new tab what a closed one left", () => {
    const [a, b] = [scratch("thought", "a"), scratch("thought", "b")];
    a.write("typed in A");
    b.write("typed in B");
    expect([a.read(), b.read()]).toEqual(["typed in A", "typed in B"]);
    b.write("");
    expect(scratch("thought", "c").read()).toBe("typed in A");
    expect(scratch("thought", "d").read()).toBe("typed in A");
    expect(scratch("reader", "c").read()).toBe("");
  });
});

group("the small parts", () => {
  it("knows what a version was built on, across a store and back", () => {
    const one = signed(m.newPiece(5), "a", 10);
    const two = signed(one, "b", 3);
    expect([includes(two, one), includes(one, two), two.updatedAt]).toEqual([true, false, 11]);
    expect(includes(m.readPiece(copy(signed(two, "c")))!, one)).toBe(true);
    let long = one;
    for (let i = 0; i < 80; i++) long = signed(long, `t${i}`);
    expect(Object.keys(long.has)).toHaveLength(50);
  });

  it("reads past a broken held copy, and lets go only of what is included", () => {
    const one = signed(m.newPiece(5), "a", 10);
    localStorage.setItem("topos:held:bad:x", "{");
    hold(one, "a");
    hold({ ...one, device: "b", updatedAt: 4 }, "b");
    expect(heldPieces()).toHaveLength(2);
    release(one);
    expect(heldPieces().map((p) => p.device)).toEqual(["b"]);
  });

  it("doesn't bring a deleted paper back with a waiting save", async () => {
    const { a, id } = await pair();
    a.type("LAST");
    await a.library.remove(id);
    await wait(30_000);
    expect([stored(), heldPieces()]).toEqual([[], []]);
  });

  it("drops a paper deleted elsewhere, unless it holds unsaved words", async () => {
    const { a, b, id } = await pair();
    b.library.open = null;
    await a.library.remove(id);
    expect(b.shelf()).toEqual([]);
  });
});
