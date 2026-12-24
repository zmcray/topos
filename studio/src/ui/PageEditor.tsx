import { defaultKeymap, history, historyKeymap, isolateHistory } from "@codemirror/commands";
import { Compartment, EditorState, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, EditorView, keymap, placeholder, type DecorationSet } from "@codemirror/view";
import { useEffect, useLayoutEffect, useRef } from "react";
import { findQuote } from "../guard";
import { htmlToMarkdown } from "../paste";

export interface Highlight {
  id: string;
  quote: string;
  hot?: boolean;
}

const setHighlights = StateEffect.define<Highlight[]>();

/** Notes follow their sentence by looking the words up again after every edit. */
const highlights = StateField.define<{ list: Highlight[]; marks: DecorationSet }>({
  create: () => ({ list: [], marks: Decoration.none }),
  update(value, tr) {
    let { list } = value;
    for (const effect of tr.effects) if (effect.is(setHighlights)) list = effect.value;
    if (list === value.list && !tr.docChanged) return value;
    const text = tr.state.doc.toString();
    const ranges = list.flatMap((h) => {
      const span = findQuote(text, h.quote);
      return span ? [Decoration.mark({ class: h.hot ? "noted hot" : "noted", attributes: { "data-note": h.id } }).range(span.from, span.to)] : [];
    });
    return { list, marks: Decoration.set(ranges, true) };
  },
  provide: (field) => EditorView.decorations.from(field, (v) => v.marks),
});

interface Props {
  label: string;
  value: string;
  notes: Highlight[];
  onChange: (value: string) => void;
  onFocus: () => void;
  onPick: (noteId: string) => void;
  /** A sentence to go to. `n` changes on every ask. */
  seek?: { quote: string; n: number } | null;
}

export function PageEditor({ label, value, notes, onChange, onFocus, onPick, seek }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const calls = useRef({ onChange, onFocus, onPick });
  calls.current = { onChange, onFocus, onPick };
  const named = useRef(new Compartment());
  const naming = (name: string) => EditorView.contentAttributes.of({ "aria-label": name, dir: "auto", spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" });

  useLayoutEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        selection: { anchor: value.length },
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.lineWrapping,
          EditorView.scrollMargins.of(() => ({ top: 110, bottom: 130 })),
          placeholder("Write here"),
          highlights,
          named.current.of(naming(label)),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((t) => t.annotation(Transaction.remote))) calls.current.onChange(u.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            focus: () => calls.current.onFocus(),
            paste: (event, editor) => {
              const text = htmlToMarkdown(event.clipboardData?.getData("text/html") ?? "");
              if (!text) return false;
              event.preventDefault();
              editor.dispatch(editor.state.replaceSelection(text), { userEvent: "input.paste", scrollIntoView: true });
              return true;
            },
            click: (event) => {
              const id = (event.target as HTMLElement).closest<HTMLElement>("[data-note]")?.dataset.note;
              if (id) calls.current.onPick(id);
            },
          }),
        ],
      }),
    });
    view.current = editor;
    return () => editor.destroy();
    // The editor is built once. Later changes to its text arrive through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Before the next key can land, or that key is undone and put back in the wrong place. */
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const now = editor.state.doc.toString();
    if (now === value) return;
    /* Change only what differs, so the cursor and undo history survive. */
    let start = 0;
    while (start < now.length && start < value.length && now[start] === value[start]) start++;
    let end = 0;
    while (end < now.length - start && end < value.length - start && now[now.length - 1 - end] === value[value.length - 1 - end]) end++;
    editor.dispatch({
      changes: { from: start, to: now.length - end, insert: value.slice(start, value.length - end) },
      /* Words added at the end while the writer was elsewhere: they carry on after them, not in the middle. */
      ...(start === now.length && !editor.hasFocus ? { selection: { anchor: value.length } } : {}),
      annotations: [Transaction.remote.of(true), isolateHistory.of("full")],
    });
  }, [value]);

  const wanted = JSON.stringify(notes);
  useEffect(() => {
    view.current?.dispatch({ effects: setHighlights.of(JSON.parse(wanted) as Highlight[]) });
  }, [wanted]);
  useEffect(() => {
    view.current?.dispatch({ effects: named.current.reconfigure(naming(label)) });
  }, [label]);

  useEffect(() => {
    const editor = view.current;
    if (!seek || !editor) return;
    const span = findQuote(editor.state.doc.toString(), seek.quote);
    const at = span?.from ?? editor.state.doc.length;
    editor.focus();
    editor.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "center" }) });
    // Follows the ask, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seek]);

  return <div className="page-editor" ref={host} />;
}
