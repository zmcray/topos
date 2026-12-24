import { useEffect, useState } from "react";
import { findQuote } from "../../guard";
import { draftText, editSection, layOut, placeWords, wordCount, type Note, type NoteKind, type Piece, type Section } from "../../model";
import { houseNudge, readNotes, unstick, type Nudge } from "../../partner";
import { sectionName } from "../../path";
import { AskButton, MicButton, Says, type Asker } from "../fields";
import { PageEditor } from "../PageEditor";
import type { StepProps } from "../Room";

const KIND_NAMES: Record<NoteKind, string> = {
  unclear: "Unclear",
  unsupported: "Needs support",
  leap: "A leap",
  repeats: "Said already",
  borrowed: "A borrowed phrase",
};

function useWide(): boolean {
  const query = "(min-width: 1080px)";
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
function purpose(piece: Piece, section: Section): string {
  switch (section.kind) {
    case "opening":
      return "What does your reader see first, and why should they keep going?";
    case "closing":
      return "What should your reader do or believe now?";
    case "loose":
      return "This passage lost its reason. Move it, keep it, or let it go.";
    default:
      return `Make them believe this: ${sectionName(piece, section)}`;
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
      { label: "Your answer to the objection", text: r.answer },
    ].filter((m) => m.text.trim());
  }
  if (section.kind === "loose") return [];
  return [
    { label: "Your claim", text: piece.claim.text },
    ...piece.talk.map((t) => ({ label: t.question, text: t.answer })),
  ].filter((m) => m.text.trim());
}

export function Draft({ piece, edit, asker, target, go }: StepProps) {
  const wide = useWide();
  const [activeId, setActiveId] = useState<string | null>(
    () => (piece.sections.find((s) => !s.text.trim()) ?? piece.sections[0])?.id ?? null,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [nudges, setNudges] = useState<Record<string, Nudge>>({});
  useEffect(() => {
    if (target) setActiveId(target.id);
  }, [target]);

  const usable = piece.reasons.filter((r) => r.claim.trim());
  const missing = piece.sections.length > 0 && usable.some((r) => !piece.sections.some((s) => s.reasonId === r.id));

  if (piece.sections.length === 0) {
    return (
      <div className="column">
        <h2>Set out the page</h2>
        <p className="lead">
          {usable.length
            ? `You get an opening, ${usable.length === 1 ? "a section for your reason" : `a section for each of your ${usable.length} reasons`}, and a closing. All of them start blank. What you have already said sits beside the page, ready to use.`
            : "You have no reasons yet, so the page would be an opening and a closing. You can add reasons first, or start writing now."}
        </p>
        <div className="row">
          <button className="button strong" onClick={() => edit(layOut)}>Set out the page</button>
          {!usable.length && <button className="button bare" onClick={() => go("argue")}>Add reasons first</button>}
        </div>
      </div>
    );
  }

  const words = wordCount(draftText(piece));
  const active = piece.sections.find((s) => s.id === activeId) ?? piece.sections[0];
  const margin = (
    <Margin
      key={active.id}
      piece={piece}
      section={active}
      edit={edit}
      asker={asker}
      picked={picked}
      nudge={nudges[active.id] ?? null}
      setNudge={(nudge) => setNudges((all) => ({ ...all, [active.id]: nudge }))}
      go={go}
    />
  );

  return (
    <div className="draft">
      <article className="page">
        {missing && (
          <p className="banner">
            Your argument has a reason that isn't on the page yet. <button className="link" onClick={() => edit(layOut)}>Add a section for it</button>
          </p>
        )}
        {piece.sections.map((section) => {
          const here = section.id === active.id;
          const open = piece.notes.filter((n) => n.sectionId === section.id && n.state === "open");
          return (
            <section key={section.id} className={here ? "part here" : "part"} data-target={section.id}>
              <div className="partname">
                <span>{sectionName(piece, section)}</span>
                {open.length > 0 && <span className="notecount">{open.length} {open.length === 1 ? "note" : "notes"}</span>}
                <MicButton
                  label={sectionName(piece, section)}
                  hear={(heard) =>
                    edit((p) => {
                      const now = p.sections.find((s) => s.id === section.id)?.text ?? "";
                      return editSection(p, section.id, { text: now && !/\s$/.test(now) && !/^\s/.test(heard) ? `${now} ${heard}` : now ? now + heard : heard.trimStart() });
                    })
                  }
                />
              </div>
              {(here || section.heading) && (
                <input
                  className="heading"
                  aria-label={`Heading for ${sectionName(piece, section)}`}
                  placeholder="Heading, if you want one"
                  value={section.heading}
                  onFocus={() => setActiveId(section.id)}
                  onChange={(e) => edit((p) => editSection(p, section.id, { heading: e.target.value }))}
                />
              )}
              <PageEditor
                label={sectionName(piece, section)}
                value={section.text}
                hint="Write here"
                notes={open.map((n) => ({ id: n.id, quote: n.quote }))}
                onChange={(text) => edit((p) => editSection(p, section.id, { text }))}
                onFocus={() => setActiveId(section.id)}
                onPick={setPicked}
              />
              {!wide && here && margin}
            </section>
          );
        })}
        {words > 0 && <p className="count">{words.toLocaleString()} words, all put here by you</p>}
      </article>
      {wide && margin}
    </div>
  );
}

interface MarginProps {
  piece: Piece;
  section: Section;
  edit: StepProps["edit"];
  asker: Asker;
  picked: string | null;
  nudge: Nudge | null;
  setNudge: (nudge: Nudge) => void;
  go: StepProps["go"];
}

function Margin({ piece, section, edit, asker, picked, nudge, setNudge, go }: MarginProps) {
  const [clean, setClean] = useState("");
  const notes = piece.notes.filter((n) => n.sectionId === section.id && n.state === "open");
  const place = (words: string) => edit((p) => placeWords(p, section.id, words));
  const own = material(piece, section);
  const reason = piece.reasons.find((r) => r.id === section.reasonId);

  const help = () => {
    if (!asker.ready) {
      setNudge({ question: houseNudge(section), said: [] });
      return;
    }
    void asker.run(`stuck:${section.id}`, (ask, signal) => unstick(ask, piece, section, signal), setNudge);
  };

  return (
    <aside className="margin" aria-label="Beside the page">
      <p className="purpose">{purpose(piece, section)}</p>

      {notes.map((note) => (
        <NoteCard key={note.id} note={note} text={section.text} hot={picked === note.id} edit={edit} />
      ))}
      {clean && !notes.length && clean === section.text && <p className="fine" role="status">Nothing here needs a note. Keep going.</p>}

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
          <AskButton asker={asker} name={`stuck:${section.id}`} onAsk={help} working="Finding a way in">I'm stuck</AskButton>
        ) : (
          <button className="button" onClick={help}>I'm stuck</button>
        )}
        <AskButton
          asker={asker}
          name={`notes:${section.id}`}
          disabled={wordCount(section.text) < 15}
          working="Reading it"
          onAsk={() =>
            void asker.run(`notes:${section.id}`, (ask, signal) => readNotes(ask, piece, section, signal), (found) => {
              if (found.length) edit((p) => ({ ...p, notes: [...p.notes, ...found] }));
              else setClean(section.text);
            })
          }
        >
          Give me notes
        </AskButton>
      </div>

      {reason?.objection.trim() && (
        <div className="material against">
          <span className="eyebrow">They will say</span>
          <p>{reason.objection}</p>
        </div>
      )}
      {own.length > 0 && (
        <details open={!section.text.trim() || section.kind === "reason"}>
          <summary>What you have already said</summary>
          {own.map((m, i) => (
            <Material key={i} label={m.label} text={m.text} onPage={Boolean(findQuote(section.text, m.text))} place={place} />
          ))}
        </details>
      )}
      {reason && (
        <button className="link" onClick={() => go("argue", reason.id)}>Go back to this reason</button>
      )}
    </aside>
  );
}

function Material({ label, text, onPage, place }: { label: string; text: string; onPage: boolean; place: (words: string) => void }) {
  return (
    <div className="material">
      <span className="eyebrow">{label}</span>
      <p>{text}</p>
      {onPage ? <span className="fine">On the page</span> : <button className="link" onClick={() => place(text)}>Put this on the page</button>}
    </div>
  );
}

function NoteCard({ note, text, hot, edit }: { note: Note; text: string; hot: boolean; edit: StepProps["edit"] }) {
  const there = findQuote(text, note.quote) !== null;
  const close = (state: Note["state"]) =>
    edit((p) => ({ ...p, notes: p.notes.map((n) => (n.id === note.id ? { ...n, state } : n)) }));
  return (
    <div className={hot ? "note hot" : "note"}>
      <span className="eyebrow">{KIND_NAMES[note.kind]}</span>
      <blockquote>{note.quote}</blockquote>
      <p>{note.text}</p>
      <div className="row">
        {there ? (
          <button className="link" onClick={() => close("kept")}>Leave it as it is</button>
        ) : (
          <>
            <span className="fine">You changed this sentence.</span>
            <button className="link" onClick={() => close("settled")}>That settles it</button>
          </>
        )}
      </div>
    </div>
  );
}
