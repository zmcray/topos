import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { findQuote } from "../../guard";
import {
  draftText,
  editSection,
  isWhole,
  layOut,
  placeWords,
  removeSection,
  settleNote,
  wordCount,
  type Note,
  type NoteKind,
  type Piece,
  type Section,
} from "../../model";
import { houseNudge, readNotes, unstick } from "../../partner";
import { liveNotes, sectionName, writtenForOldClaim } from "../../path";
import { AskButton, MicButton, Says, Words, type Asker } from "../fields";
import { PageEditor } from "../PageEditor";
import type { StepProps } from "../Room";

export const KIND_NAMES: Record<NoteKind, string> = {
  unsupported: "Needs support",
  leap: "A leap",
  contradicts: "Goes against your own case",
  missing: "Something you know and don't say",
  sums: "The numbers don't agree",
  repeats: "Said already",
  unclear: "Unclear",
  borrowed: "A borrowed phrase",
  lost: "Where a reader got lost",
  attack: "Your opponent",
};

function useWide(): boolean {
  const query = "(min-width: 1000px)";
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setWide(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return wide;
}

/** What a section is for, asked as a question so the answer is the writer's. */
function purpose(section: Section): string {
  switch (section.kind) {
    case "opening":
      return "What does your reader see first, and why should they keep going?";
    case "closing":
      return "What should your reader do or believe now?";
    case "loose":
      return "This passage lost its reason. Move its words, keep it, or let it go.";
    case "whole":
      return "";
    default:
      return "What would make your reader believe this one thing?";
  }
}

/** Things the writer already said that belong in this section. */
function material(piece: Piece, section: Section): { label: string; text: string }[] {
  if (section.kind === "reason") {
    const r = piece.reasons.find((x) => x.id === section.reasonId);
    if (!r) return [];
    return [
      { label: "The reason", text: r.claim },
      { label: "How you know", text: r.proof },
      { label: "Why that shows it", text: r.link },
      { label: "Your answer to the objection", text: r.answer },
    ].filter((m) => m.text.trim());
  }
  if (section.kind === "loose" || section.kind === "whole") return [];
  return [
    { label: "Your claim", text: piece.claim.text },
    ...(piece.opposition?.reply.trim() ? [{ label: "Your answer to the case against you", text: piece.opposition.reply }] : []),
    ...piece.talk.map((t) => ({ label: t.question, text: t.answer })),
  ].filter((m) => m.text.trim());
}

export function Draft({ piece, edit, asker, target, go, aside, setAside, removed }: StepProps) {
  const wide = useWide();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  /* The page always has a place for every reason. */
  const missing = !isWhole(piece) && piece.reasons.some((r) => r.claim.trim() && !piece.sections.some((s) => s.reasonId === r.id));
  const unset = piece.sections.length === 0 || missing;
  useEffect(() => {
    if (unset) edit(layOut);
  }, [unset, edit]);

  useEffect(() => {
    if (!target) return;
    const note = piece.notes.find((n) => n.id === target.id);
    if (note) setPicked(note.id);
    setActiveId(note?.sectionId ?? target.id);
    // Follows the pointer, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (!piece.sections.length) return null;
  const words = wordCount(draftText(piece));
  const active = piece.sections.find((s) => s.id === activeId) ?? piece.sections.find((s) => !s.text.trim()) ?? piece.sections[0];
  const old = piece.sections.filter((s) => writtenForOldClaim(piece, s));
  const margin = (
    <Margin key={active.id} piece={piece} section={active} edit={edit} asker={asker} picked={picked} pick={setPicked} go={go} aside={aside} setAside={setAside} removed={removed} />
  );
  const pickedNote = !wide ? liveNotes(piece).find((n) => n.id === picked) : undefined;

  return (
    <div className="draft">
      <article className="page">
        {old.length > 0 && (
          <p className="banner">
            Your claim changed after you wrote {old.length === 1 ? "1 part" : `${old.length} parts`} of this. Read {old.length === 1 ? "it" : "them"} against the new one.{" "}
            <button className="link" onClick={() => edit((p) => ({ ...p, sections: p.sections.map((s) => ({ ...s, forClaim: p.claim.text.trim() })) }))}>It all still fits</button>
          </p>
        )}
        {piece.sections.map((section) => {
          const here = section.id === active.id;
          const open = liveNotes(piece, section.id);
          const name = sectionName(piece, section);
          return (
            <section key={section.id} className={here ? "part here" : "part"} data-target={section.id}>
              <div className="partname">
                <span dir="auto">{name}</span>
                {open.length > 0 && <span className="notecount">{open.length} {open.length === 1 ? "note" : "notes"}</span>}
                {old.includes(section) && <span className="notecount">Written for the old claim</span>}
                <MicButton
                  label={name}
                  hear={(heard) => edit((p) => placeWords(p, section.id, heard, " "))}
                />
              </div>
              {(here || section.heading) && section.kind !== "whole" && (
                <div className="heading" onFocus={() => setActiveId(section.id)}>
                  <Words
                    look="quiet"
                    label={`Heading for ${name}`}
                    hideLabel
                    placeholder="Heading, if you want one"
                    value={section.heading}
                    silent
                    onChange={(heading) => edit((p) => editSection(p, section.id, { heading: heading.replace(/\n/g, " ") }))}
                  />
                </div>
              )}
              <PageEditor
                label={name}
                value={section.text}
                hint="Write here"
                notes={open.map((n) => ({ id: n.id, quote: n.quote, hot: n.id === picked }))}
                onChange={(text) => edit((p) => editSection(p, section.id, { text }))}
                onFocus={() => setActiveId(section.id)}
                onPick={(id) => {
                  setPicked(id);
                  if (!wide) (document.activeElement as HTMLElement | null)?.blur();
                }}
              />
              {!wide && here && margin}
            </section>
          );
        })}
        <div className="row end">
          {words > 0 && <span className="count">{words.toLocaleString()} words</span>}
          {words >= 60 && <button className="button" onClick={() => go("read")}>Have the whole paper read</button>}
        </div>
      </article>
      {wide && margin}
      {pickedNote && (
        <div className="notesheet">
          <button className="icon" aria-label="Close this note" onClick={() => setPicked(null)}><X size={18} /></button>
          <NoteCard note={pickedNote} edit={edit} />
        </div>
      )}
    </div>
  );
}

interface MarginProps extends Pick<StepProps, "piece" | "edit" | "go" | "aside" | "setAside" | "removed"> {
  section: Section;
  asker: Asker;
  picked: string | null;
  pick: (id: string) => void;
}

function Margin({ piece, section, edit, asker, picked, pick, go, aside, setAside, removed }: MarginProps) {
  const live = liveNotes(piece, section.id);
  const notes = [...live.filter((n) => n.id === picked), ...live.filter((n) => n.id !== picked)];
  const place = (words: string) => edit((p) => placeWords(p, section.id, words));
  const own = material(piece, section);
  const reason = piece.reasons.find((r) => r.id === section.reasonId);
  const nudge = aside.nudges[section.id];
  const clean = aside.clean[section.id];
  const say = purpose(section);
  const [stuck, read] = [`stuck:${section.id}`, `notes:${section.id}`];

  const keepNudge = (next: { question: string; said: string[] }) => setAside((a) => ({ ...a, nudges: { ...a.nudges, [section.id]: next } }));
  const help = () => {
    if (asker.ready) void asker.run(stuck, (ask, signal) => unstick(ask, piece, section, signal), keepNudge);
    else keepNudge({ question: houseNudge(section), said: [] });
  };
  const letGo = () => {
    const at = piece.sections.indexOf(section);
    edit((p) => removeSection(p, section.id));
    removed("Passage removed.", (p) => {
      const sections = [...p.sections];
      sections.splice(at, 0, section);
      return { ...p, sections };
    });
  };

  return (
    <aside className="margin" aria-label="Beside the page">
      {say && !section.text.trim() && <p className="purpose">{say}</p>}
      {section.kind === "loose" && <button className="link start-self" onClick={letGo}>Remove this passage</button>}

      {notes.map((note) => <NoteCard key={note.id} note={note} hot={picked === note.id} edit={edit} pick={pick} />)}
      {live.length > 2 && (
        <button className="link start-self" onClick={() => edit((p) => live.reduce((now, n) => settleNote(now, n.id, "kept"), p))}>
          Leave all {live.length} as they are
        </button>
      )}
      {clean !== undefined && clean === section.text && !live.length && <p className="fine" role="status">Nothing here needs a note. Keep going.</p>}

      {nudge && (
        <>
          <Says>{nudge.question}</Says>
          {nudge.said.map((words) => (
            <Material key={words} label="You said this elsewhere" text={words} onPage={Boolean(findQuote(section.text, words))} place={place} />
          ))}
        </>
      )}

      <div className="row">
        {asker.ready || asker.loading ? (
          <AskButton asker={asker} name={stuck} onAsk={help} working="Finding a way in">I'm stuck</AskButton>
        ) : (
          <button className="button" onClick={help}>I'm stuck</button>
        )}
        {wordCount(section.text) >= 15 && (
          <AskButton
            asker={asker}
            name={read}
            working="Reading it"
            onAsk={() =>
              void asker.run(read, (ask, signal) => readNotes(ask, piece, section, signal), (found) => {
                if (found.length) edit((p) => ({ ...p, notes: [...found, ...p.notes] }));
                else setAside((a) => ({ ...a, clean: { ...a.clean, [section.id]: section.text } }));
              })
            }
          >
            Give me notes
          </AskButton>
        )}
      </div>

      {reason?.objection.trim() && (
        <div className="material against">
          <span className="eyebrow">They will say</span>
          <p>{reason.objection}</p>
        </div>
      )}
      {own.length > 0 && (
        <details open={section.kind === "reason"}>
          <summary>What you have already said</summary>
          {own.map((m, i) => <Material key={i} label={m.label} text={m.text} onPage={Boolean(findQuote(section.text, m.text))} place={place} />)}
        </details>
      )}
      {reason && <button className="link start-self" onClick={() => go("case", reason.id)}>Go back to this reason</button>}
    </aside>
  );
}

function Material({ label, text, onPage, place }: { label: string; text: string; onPage: boolean; place: (words: string) => void }) {
  return (
    <div className="material">
      <span className="eyebrow">{label}</span>
      <p dir="auto">{text}</p>
      {onPage ? <span className="fine">On the page</span> : <button className="link" onClick={() => place(text)}>Put this on the page</button>}
    </div>
  );
}

function NoteCard({ note, hot, edit, pick }: { note: Note; hot?: boolean; edit: StepProps["edit"]; pick?: (id: string) => void }) {
  const close = (state: Note["state"]) => edit((p) => settleNote(p, note.id, state));
  return (
    <div className={hot ? "note hot" : "note"}>
      <span className="eyebrow">{KIND_NAMES[note.kind]}</span>
      {pick ? <button className="quote" onClick={() => pick(note.id)}>{note.quote}</button> : <blockquote>{note.quote}</blockquote>}
      <p>{note.text}</p>
      <div className="row">
        <button className="link" onClick={() => close("settled")}>I dealt with it</button>
        <button className="link" onClick={() => close("kept")}>Leave it as it is</button>
      </div>
    </div>
  );
}
