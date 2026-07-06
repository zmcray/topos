import { markdown } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { useEffect, useMemo, useRef } from "react";

import type { DraftSelection } from "../domain/draft";

interface MarkdownEditorProps {
  value: string;
  disabled?: boolean;
  ariaLabel: string;
  restoreSelection?: { from: number; to: number };
  restoreScrollTop?: number;
  onChange(value: string): void;
  onSelectionChange(selection: DraftSelection): void;
  onScrollTopChange?(scrollTop: number): void;
}

const editorTheme = EditorView.theme({
  "&": {
    minHeight: "420px",
    color: "#efeee8",
    backgroundColor: "#1c1c1a",
    fontSize: "14px"
  },
  ".cm-scroller": {
    fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
    lineHeight: "1.55",
    minHeight: "420px"
  },
  ".cm-content": {
    caretColor: "#d87948",
    padding: "18px",
    maxWidth: "920px"
  },
  ".cm-line": {
    padding: "0 2px"
  },
  ".cm-gutters": {
    color: "#67645d",
    backgroundColor: "#222220",
    borderRight: "1px solid #373733"
  },
  ".cm-activeLineGutter, .cm-activeLine": {
    backgroundColor: "rgba(216, 121, 72, 0.08)"
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "rgba(216, 121, 72, 0.32)"
  },
  "&.cm-focused": {
    outline: "1px solid #d87948"
  }
});

export function MarkdownEditor({
  value,
  disabled = false,
  ariaLabel,
  restoreSelection,
  restoreScrollTop,
  onChange,
  onSelectionChange,
  onScrollTopChange
}: MarkdownEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onScrollTopChangeRef = useRef(onScrollTopChange);
  const restoreRef = useRef({ selection: restoreSelection, scrollTop: restoreScrollTop });
  const lastValueRef = useRef(value);
  const isTestRuntime = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent);

  onChangeRef.current = onChange;
  onSelectionChangeRef.current = onSelectionChange;
  onScrollTopChangeRef.current = onScrollTopChange;
  restoreRef.current = { selection: restoreSelection, scrollTop: restoreScrollTop };

  const extensions = useMemo(
    () => [
      basicSetup,
      markdown(),
      editorTheme,
      EditorView.lineWrapping,
      EditorView.editable.of(!disabled),
      EditorState.readOnly.of(disabled),
      EditorView.updateListener.of((update: ViewUpdate) => {
        if (update.docChanged) {
          const nextValue = update.state.doc.toString();
          lastValueRef.current = nextValue;
          onChangeRef.current(nextValue);
        }

        if (update.selectionSet || update.docChanged) {
          const range = update.state.selection.main;
          onSelectionChangeRef.current({
            from: range.from,
            to: range.to,
            text: update.state.sliceDoc(range.from, range.to)
          });
        }
      })
    ],
    [disabled]
  );

  useEffect(() => {
    if (isTestRuntime || !hostRef.current) return;

    const view = new EditorView({
      state: EditorState.create({ doc: value, extensions }),
      parent: hostRef.current
    });
    viewRef.current = view;
    lastValueRef.current = value;

    const { selection, scrollTop } = restoreRef.current;
    if (selection) {
      const anchor = Math.min(selection.from, view.state.doc.length);
      const head = Math.min(selection.to, view.state.doc.length);
      view.dispatch({
        selection: { anchor, head },
        effects: EditorView.scrollIntoView(anchor)
      });
    }
    if (scrollTop !== undefined) {
      requestAnimationFrame(() => {
        view.scrollDOM.scrollTop = scrollTop;
      });
    }

    const handleScroll = () => onScrollTopChangeRef.current?.(view.scrollDOM.scrollTop);
    view.scrollDOM.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      view.scrollDOM.removeEventListener("scroll", handleScroll);
      view.destroy();
      viewRef.current = null;
    };
  }, [extensions, isTestRuntime]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || value === lastValueRef.current) return;

    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value }
    });
    lastValueRef.current = value;
  }, [value]);

  if (isTestRuntime) {
    return (
      <textarea
        aria-label={ariaLabel}
        className="markdown-editor-fallback"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onSelect={(event) => {
          const target = event.currentTarget;
          onSelectionChange({
            from: target.selectionStart,
            to: target.selectionEnd,
            text: target.value.slice(target.selectionStart, target.selectionEnd)
          });
        }}
      />
    );
  }

  return <div ref={hostRef} className="markdown-editor" aria-label={ariaLabel} />;
}
