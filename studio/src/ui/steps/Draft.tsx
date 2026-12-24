import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findQuote } from "../../guard";
import { answers, draftText, ENOUGH_TO_READ, editSection, isWhole, layOut, moveSection, park, placeWords, removeSection, settleNote, shorten, splitPart, stillFits, wordCount, type Note, type NoteKind, type Piece, type Section } from "../../model";
import { houseNudge, readNotes, unstick } from "../../partner";
import { answerPlace, claimMoved, fromReader, liveNotes, noteHolds, openNotes, readingIsCurrent, sectionName, unplaced } from "../../path";
import { AskButton, MicButton, reveal, Says, useArrival, Words, type Asker } from "../fields";
import { PageEditor } from "../PageEditor";
import type { StepProps } from "../Room";

export const KIND_NAMES: Record<NoteKind, string> = {
  buried: "Buried",
  missing: "Something is missing",
  leap: "A missing step",
  unsupported: "Needs support",
  contradicts: "Goes against your own case",
  sums: "The numbers don't agree",
  unclear: "Unclear",
  cut: "You could lose this",
  lost: "Where the reader got lost",
  attack: "What stops the reader",
  asked: "The reader still asks",
  repeats: "Said already",
  borrowed: "A stock phrase",
};

/** What a section is for, asked as a question so the answer is the writer's. */
function purpose(section: Section): string {
  switch (section.kind) {
    case "opening":
      return "What are you asking your reader to do or believe? Get there in the first few lines.";
    case "closing":
      return "What should your reader now see, believe or do? Say it once, and stop.";
    case "against":
      return "What will your reader say back first, and what would you do about it?";
    case "loose":
      return "This passage lost its reason. Move its words, keep it, or let it go.";
    case "whole":
      return "";
    default:
      return "What shows this is true, and why does it mean your claim is right?";
  }
}

/** What the writer worked out for this section in the case. */
function worked(piece: Piece, section: Section): { label: string; text: string }[] {
  const met = answers(piece).map((a) => ({ label: `Your answer to: ${shorten(a.against, 90)}`, text: a.reply }));
  const placed = piece.sections.some((s) => s.kind === "against");
  if (section.kind === "against") return met;
  if (section.kind === "opening" || section.kind === "closing") return [{ label: "Your claim", text: piece.claim.text }, ...(section.kind === "closing" && !placed ? met : [])].filter((m) => m.text.trim());
  const r = piece.reasons.find((x) => x.id === section.reasonId);
  if (section.kind !== "reason" || !r) return [];
  return [
    { label: "Your reason", text: r.claim },
    { label: "How you know", text: r.proof },
    { label: "Why that shows it", text: r.link },
    { label: `Your answer to: ${shorten(r.objection, 90)}`, text: r.answer },
  ].filter((m) => m.text.trim());
}

/** `shown` is false while another step is on screen. The page stays built, but the microphone doesn't. */
export function Draft({ piece, edit, asker, target, go, aside, setAside, removed, shown }: StepProps & { shown: boolean }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [seek, setSeek] = useState<{ section: string; quote: string; n: number } | null>(null);
  const page = useRef<HTMLDivElement>(null);

  /* The page always has a place for every reason. */
  const unset = piece.sections.length === 0 || unplaced(piece);
  useEffect(() => {
    if (unset) edit(layOut);
  }, [unset, edit]);

  /* What stands beside one section goes away above the next one, so the page is held still under the writer's finger. */
  const held = useRef<{ el: HTMLElement; top: number } | null>(null);
  const enter = (id: string, el: HTMLElement | null) => {
    if (id === activeId) return;
    if (el) held.current = { el, top: el.getBoundingClientRect().top };
    setActiveId(id);
  };
  useLayoutEffect(() => {
    const at = held.current;
    held.current = null;
    if (at?.el.isConnected) window.scrollBy({ top: at.el.getBoundingClientRect().top - at.top, behavior: "instant" });
  }, [activeId]);
  /* A heading typed or pasted into a part becomes a part once the writer has left it. */
  const left = useRef<string | null>(null);
  useEffect(() => {
    const from = left.current;
    left.current = shown ? activeId : null;
    if (from && from !== left.current) edit((p) => splitPart(p, from));
  }, [activeId, shown, edit]);

  const show = (note: Note) => {
    setPicked(note.id);
    setActiveId(note.sectionId);
    setSeek((s) => ({ section: note.sectionId, quote: note.quote, n: (s?.n ?? 0) + 1 }));
  };
  useEffect(() => {
    if (!target) return;
    const note = piece.notes.find((n) => n.id === target.id);
    if (note) show(note);
    else if (piece.sections.some((s) => s.id === target.id)) setActiveId(target.id);
    // Follows the pointer, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (!piece.sections.length) return null;
  const words = wordCount(draftText(piece));
  const active = piece.sections.find((s) => s.id === activeId) ?? piece.sections.find((s) => !s.text.trim()) ?? piece.sections[0];
  /* "The first empty part" would move on as soon as a word went into it. */
  if (activeId !== active.id) setActiveId(active.id);
  /** A sentence was clicked: bring up its note, which on a small screen sits under the section. */
  const pick = (id: string) => {
    setPicked(id);
    requestAnimationFrame(() => page.current?.querySelector(`[data-note-card="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <div className="draft" ref={page}>
      {claimMoved(piece) && (
        <p className="banner">
          Your claim changed after you wrote this. It now says: <span className="nowsays" dir="auto">{piece.claim.text}</span>
          <button className="link" onClick={() => edit(stillFits)}>The draft still fits</button>
        </p>
      )}
      {isWhole(piece) && piece.sections.length > 3 && (
        <details className="parts">
          <summary>{piece.sections.length} parts</summary>
          <ol>
            {piece.sections.map((s) => {
              const n = liveNotes(piece, s.id).length;
              return <li key={s.id}><button className="link" onClick={() => go("draft", s.id)}>{sectionName(piece, s)}{n > 0 && `, ${n} ${n === 1 ? "note" : "notes"}`}</button></li>;
            })}
          </ol>
        </details>
      )}
      {piece.sections.map((section, i) => {
        const here = section.id === active.id;
        const open = liveNotes(piece, section.id);
        const name = sectionName(piece, section);
        const focus = () => enter(section.id, page.current?.querySelector<HTMLElement>(`[data-target="${CSS.escape(section.id)}"] .page-editor`) ?? null);
        return (
          <section key={section.id} className={here ? "part here" : "part"} data-target={section.id}>
            <div className="page">
              <div className="partname">
                <h2 dir="auto">{section.kind === "whole" && section.heading ? `Part ${i + 1}` : name}</h2>
                {open.length > 0 && <button className="link notecount" onClick={() => show(open[0])}>{open.length} {open.length === 1 ? "note" : "notes"}</button>}
                {shown && <MicButton label={name} hear={(heard) => edit((p) => placeWords(p, section.id, heard, " "))} />}
              </div>
              {(section.heading || (section.kind !== "whole" && section.kind !== "opening" && section.text.trim())) && (
                <div className={section.heading ? "heading" : "heading none"} onFocus={focus}>
                  <Words
                    look="quiet"
                    label={`Heading for ${name}`}
                    hideLabel
                    placeholder="Add a heading"
                    value={section.heading}
                    silent
                    onChange={(heading) => edit((p) => editSection(p, section.id, { heading: heading.replace(/\n/g, " ") }))}
                  />
                </div>
              )}
              <PageEditor
                label={name}
                value={section.text}
                notes={open.map((n) => ({ id: n.id, quote: n.quote, hot: n.id === picked }))}
                onChange={(text) => edit((p) => editSection(p, section.id, { text }))}
                onFocus={focus}
                onPick={pick}
                seek={seek?.section === section.id ? seek : null}
              />
            </div>
            {here && (
              <Margin
                piece={piece}
                section={section}
                index={i}
                edit={edit}
                asker={asker}
                picked={picked}
                show={show}
                aside={aside}
                setAside={setAside}
                removed={removed}
              />
            )}
          </section>
        );
      })}
      <div className="row end">
        {words > 0 && <span className="count">{words.toLocaleString()} words</span>}
        {words >= ENOUGH_TO_READ && !readingIsCurrent(piece) && <button className="button strong" onClick={() => go("read", undefined, "read")}>{piece.reading ? "Get it read again" : "Get it read"}</button>}
        {words > 0 && words < ENOUGH_TO_READ && <span className="fine">A reader needs about {ENOUGH_TO_READ} to go on.</span>}
      </div>
    </div>
  );
}

interface MarginProps extends Pick<StepProps, "piece" | "edit" | "aside" | "setAside" | "removed"> {
  section: Section;
  index: number;
  asker: Asker;
  picked: string | null;
  show: (note: Note) => void;
}

function Margin({ piece, section, index, edit, asker, picked, show, aside, setAside, removed }: MarginProps) {
  const [all, setAll] = useState(false);
  const notes = openNotes(piece, section.id);
  /* The picked note is always in the first 3. */
  const top = all ? notes : [...notes.filter((n) => n.id === picked), ...notes.filter((n) => n.id !== picked)].slice(0, 3);
  const shown = notes.filter((n) => top.includes(n));
  const place = (words: string) => edit((p) => placeWords(p, section.id, words));
  const draft = draftText(piece);
  const beside = useRef<HTMLElement>(null);
  const own = worked(piece, section).filter((m) => !findQuote(draft, m.text));
  const said = section.kind === "opening" || section.kind === "closing" ? piece.talk.filter((t) => t.answer.trim() && !findQuote(draft, t.answer)) : [];
  const found = isWhole(piece)
    ? [...piece.reasons.map((r) => ({ label: r.claim, text: r.proof })), ...answers(piece).map((a) => ({ label: a.against, text: a.reply }))].filter((m) => m.text.trim() && !findQuote(draft, m.text))
    : [];
  const nudge = aside.nudges[section.id];
  const asked = useArrival<HTMLDivElement>(nudge?.question ?? "");
  const clean = aside.clean[section.id];
  const say = purpose(section);
  const [stuck, read] = [`stuck:${section.id}`, `notes:${section.id}`];
  const blank = wordCount(section.text) < 15;
  const parts = isWhole(piece) && piece.sections.length > 1;

  const keepNudge = (next: { question: string; said: string[] }) => setAside((a) => ({ ...a, nudges: { ...a.nudges, [section.id]: next } }));
  const help = () => {
    if (asker.ready) void asker.run(stuck, (ask, signal) => unstick(ask, piece, section, signal), keepNudge, (n) => `Topos asks: ${n.question}`);
    else keepNudge({ question: houseNudge(section), said: [] });
  };
  const letGo = () => {
    const at = piece.sections.indexOf(section);
    const gone = piece.notes.filter((n) => n.sectionId === section.id);
    edit((p) => removeSection(p, section.id));
    removed(section.kind === "loose" ? "Passage removed." : "Left out.", (p) => {
      if (p.sections.some((s) => s.id === section.id)) return p;
      const sections = [...p.sections];
      sections.splice(at, 0, section);
      return { ...p, sections, notes: [...p.notes, ...gone] };
    });
  };

  return (
    <div className="side"><aside className="margin" aria-label="Beside the page" ref={beside}>
      {say && !section.text.trim() && <p className="purpose">{say}</p>}
      {(section.kind === "loose" || (section.kind === "against" && !section.text.trim())) && <button className="link start-self" onClick={letGo}>{section.kind === "loose" ? "Remove this passage" : "Leave this part out"}</button>}

      {shown.map((note) => <NoteCard key={note.id} note={note} changed={!noteHolds(piece, note)} hot={picked === note.id} untouched={fromReader(note) && readingIsCurrent(piece)} edit={edit} show={show} />)}
      {notes.length > shown.length && <button className="link start-self" onClick={() => setAll(true)}>{notes.length - shown.length} more</button>}
      {clean !== undefined && clean === section.text && !notes.length && <p className="fine">No notes on this part.</p>}

      {piece.reading?.against && answerPlace(piece)?.id === section.id && <Says label="Your reader will say">{piece.reading.against}</Says>}

      {nudge && (
        <>
          <Says at={asked}>{nudge.question}</Says>
          {nudge.said.map((words) => <Material key={words} label="You said this elsewhere" text={words} onPage={Boolean(findQuote(section.text, words))} place={place} />)}
        </>
      )}

      <div className="row">
        {asker.ready || asker.loading ? (
          <AskButton asker={asker} name={stuck} bare={!blank} onAsk={help} working="Finding a way in">I'm stuck</AskButton>
        ) : (
          <button className="button" onClick={help}>I'm stuck</button>
        )}
        {!blank && (
          <AskButton
            asker={asker}
            name={read}
            bare
            working="Reading it"
            onAsk={() =>
              void asker.run(
                read,
                (ask, signal) => readNotes(ask, piece, section, signal),
                (found) => {
                  if (!found.length) return setAside((a) => ({ ...a, clean: { ...a.clean, [section.id]: section.text } }));
                  /* Asking again closes the notes whose sentences were rewritten. */
                  setTimeout(() => reveal(beside.current?.querySelector<HTMLElement>(`[data-note-card="${CSS.escape(found[0].id)}"]`)), 50);
                  edit((p) => ({ ...p, notes: [...found, ...p.notes.map((n) => (n.sectionId === section.id && n.state === "open" && !noteHolds(p, n) ? { ...n, state: "settled" as const } : n))] }));
                },
                (found) => (found.length ? `${found.length} ${found.length === 1 ? "note" : "notes"} on this part.` : "No notes on this part."),
              )
            }
          >
            Give me notes
          </AskButton>
        )}
        {parts && (
          <>
            <button className="button bare" disabled={index === 0} onClick={() => edit((p) => moveSection(p, section.id, -1))}>Move up</button>
            <button className="button bare" disabled={index === piece.sections.length - 1} onClick={() => edit((p) => moveSection(p, section.id, 1))}>Move down</button>
          </>
        )}
      </div>
      {own.map((m) => <Material key={m.label} label={m.label} text={m.text} onPage={false} place={place} />)}
      {said.length > 0 && (
        <details>
          <summary>What you have said</summary>
          {said.map((t) => <Material key={t.id} label={t.question} text={t.answer} onPage={false} place={place} />)}
        </details>
      )}
      {found.length > 0 && (
        <details>
          <summary>What you worked out</summary>
          {found.map((m) => <Material key={m.label} label={m.label} text={m.text} onPage={false} place={place} />)}
        </details>
      )}
    </aside></div>
  );
}

function Material({ label, text, onPage, place }: { label: string; text: string; onPage: boolean; place: (words: string) => void }) {
  return (
    <div className="material">
      <span className="eyebrow">{label}</span>
      <p dir="auto">{text}</p>
      {onPage ? <span className="fine">In the draft</span> : <button className="link" onClick={() => place(text)}>Put this in the draft</button>}
    </div>
  );
}

function NoteCard({ note, hot, changed, untouched, edit, show }: { note: Note; hot?: boolean; changed?: boolean; /** Nothing on the page has changed since the reader said this. */ untouched?: boolean; edit: StepProps["edit"]; show: (note: Note) => void }) {
  const close = (state: Note["state"]) => edit((p) => settleNote(p, note.id, state));
  return (
    <div className={hot ? "note hot" : "note"} data-note-card={note.id}>
      <h3 className="eyebrow">{KIND_NAMES[note.kind]}</h3>
      {changed && <p className="fine">You changed this sentence. Did that deal with it?</p>}
      {note.quote && (changed ? <blockquote>{note.quote}</blockquote> : <button className="quote" onClick={() => show(note)}>{note.quote}</button>)}
      <p>{note.text}</p>
      <div className="row">
        {!untouched && <button className="link" onClick={() => close("settled")}>I dealt with it</button>}
        <button className="link" onClick={() => close("kept")}>Leave it as it is</button>
        {!changed && (
          <button
            className="link"
            onClick={() => {
              close("kept");
              edit((p) => park(p, note.text));
            }}
          >
            I don't know yet
          </button>
        )}
      </div>
    </div>
  );
}
