import { MoreHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import {
  editReason,
  moveReason,
  newId,
  newReason,
  reasonPrint,
  removeReason,
  reopenClaim,
  restoreReason,
  shorten,
  type Lead,
  type Opposition,
  type Piece,
  type Reason,
  type ReasonTestId,
  type Source,
} from "../../model";
import { findSources, judgeReply, objectTo, testCase, testReason } from "../../partner";
import { oppositionState, reasonState, stateWords } from "../../path";
import { AskButton, Says, Words, type Asker } from "../fields";
import type { StepProps } from "../Room";

export function Case({ piece, edit, asker, target, go, aside, setAside, removed }: StepProps) {
  const settled = new Set(["holds", "stood-on"]);
  const [first] = useState(() => piece.reasons.find((r) => !settled.has(reasonState(piece, r).is))?.id ?? null);
  const openId = aside.reason ?? first;
  const setOpenId = (id: string | null) => setAside((a) => ({ ...a, reason: id ?? "" }));
  useEffect(() => {
    if (target?.id && target.id !== "opposition") setAside((a) => ({ ...a, reason: target.id }));
    // Follows the pointer, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const add = (reason: Reason) => {
    edit((p) => ({ ...p, reasons: [...p.reasons, reason] }));
    go("case", reason.id);
  };
  /** A line that was taken once is not offered again, even if its reason is dropped. */
  const take = (lead: Lead) => {
    edit((p) => (p.leads ? { ...p, leads: { ...p.leads, reasons: p.leads.reasons.filter((l) => l.claim !== lead.claim) } } : p));
    add(newReason(lead.claim, lead.proof));
  };
  const remove = (reason: Reason) => {
    const index = piece.reasons.indexOf(reason);
    const section = piece.sections.find((s) => s.reasonId === reason.id);
    edit((p) => removeReason(p, reason.id));
    removed("Reason removed.", (p) => restoreReason(p, reason, index, section));
  };
  const have = new Set(piece.reasons.map((r) => r.claim.trim()));
  const leads = (piece.leads?.reasons ?? []).filter((l) => !have.has(l.claim) && l.claim !== piece.claim.text.trim());
  const answers = piece.talk.filter((t) => t.answer.trim());

  return (
    <div className="column">
      {piece.claim.text.trim() && <button className="claimline" dir="auto" onClick={() => go("claim", "claim")}>{piece.claim.text}</button>}
      <h2>{piece.reasons.length ? "Because" : "Why should anyone believe it?"}</h2>
      {piece.reasons.length === 0 && (
        <>
          {!piece.claim.text.trim() && (
            <p className="lead">There is no claim yet. <button className="link" onClick={() => go("claim", "claim")}>Write one first</button>, and the rest gets easier.</p>
          )}
          <p className="lead">Give the reason you would reach for first. Most papers stand on 2 to 4.</p>
        </>
      )}
      <ol className="reasons">
        {piece.reasons.map((reason, i) => (
          <ReasonCard
            key={reason.id}
            piece={piece}
            reason={reason}
            index={i}
            open={openId === reason.id}
            toggle={() => setOpenId(openId === reason.id ? null : reason.id)}
            edit={edit}
            asker={asker}
            remove={() => remove(reason)}
          />
        ))}
      </ol>
      {leads.length > 0 && (
        <details className="offers" open={piece.reasons.length < 2}>
          <summary>Lines of your draft that look like reasons</summary>
          {leads.map((lead) => (
            <button key={lead.claim} className="offer" onClick={() => take(lead)}>
              <span>{lead.claim}</span> <span className="take">Take it as a reason</span>
            </button>
          ))}
        </details>
      )}
      <div className="row">
        <button className={piece.reasons.length ? "button" : "button strong"} onClick={() => add(newReason())}>
          {piece.reasons.length ? "Add a reason" : "Give a reason"}
        </button>
      </div>

      {piece.reasons.length > 0 && <Against piece={piece} edit={edit} asker={asker} go={go} />}

      {answers.length > 0 && (
        <section className="said">
          <details open={piece.reasons.length === 0}>
            <summary>What you said while thinking</summary>
            <ul className="lines">{answers.map((t) => <li key={t.id}>{t.answer}</li>)}</ul>
          </details>
        </section>
      )}
    </div>
  );
}

/** The case against the claim itself, faced before the draft. */
function Against({ piece, edit, asker, go }: Pick<StepProps, "piece" | "edit" | "asker" | "go">) {
  const o = piece.opposition;
  const state = oppositionState(piece);
  const complete = piece.reasons.some((r) => reasonState(piece, r).is !== "blank");
  const waiting = piece.reasons.filter((r) => reasonState(piece, r).is === "untested").length;
  const due = waiting > 0 || state === "none" || state === "stale";
  const set = (change: Partial<Opposition>) => edit((p) => (p.opposition ? { ...p, opposition: { ...p.opposition, ...change } } : p));

  const test = (again: boolean) =>
    void asker.run("case", (ask, signal) => testCase(ask, piece, again || state === "none" || state === "stale", signal), ({ verdicts, opposition }) =>
      edit((p) => {
        const reasons = p.reasons.map((r) => (verdicts[r.id] ? { ...r, verdict: verdicts[r.id] } : r));
        if (!opposition) return { ...p, reasons };
        /* An answer to the last opponent is the writer's own thinking, so it joins what they have said. */
        const last = p.opposition?.reply.trim() ? [{ id: newId(), question: p.opposition.against, answer: p.opposition.reply.trim() }] : [];
        return { ...p, reasons, opposition, talk: [...p.talk, ...last] };
      }),
    );

  if (!asker.ready && !asker.loading && !o) return null;
  return (
    <section className="opposition" data-target="opposition">
      <h3>The case against you</h3>
      {!o && <p className="lead">Topos tests every reason you have finished, then makes the strongest case it can against the claim itself. Better here than from your reader.</p>}
      {o && (
        <>
          {state === "stale" && <p className="fine">This was made against your claim before you changed it.</p>}
          <Says label="The other side">{o.against}</Says>
          <p className="assumed"><span className="eyebrow">Your argument assumes this and never says it</span>{o.unstated}</p>
          <Words
            label={o.question}
            placeholder="Answer it, or admit what it costs and say why you still believe the claim"
            value={o.reply}
            onChange={(reply) => set({ reply })}
          />
          {o.judged && o.judged.of === o.reply.trim() && (
            <div className={o.judged.met ? "judged" : "fault"}>
              <strong>{o.judged.met ? "That settles it" : o.stoodOn === o.judged.of ? "Your call" : "Still open"}</strong>
              {o.judged.why && <p>{o.judged.why}</p>}
              {o.judged.met && <p>If your answer changed what you are asking for, the claim should say so too.</p>}
            </div>
          )}
        </>
      )}
      <div className="row">
        {due && (
          <AskButton asker={asker} name="case" act="case" strong disabled={!complete} working="Testing the whole case" onAsk={() => test(false)}>
            {!o ? "Test the whole case" : state === "stale" ? "Test it against the new claim" : waiting === 1 ? "Test the reason you changed" : `Test the ${waiting} reasons you changed`}
          </AskButton>
        )}
        {o && o.reply.trim() && o.judged?.of !== o.reply.trim() && (
          <AskButton
            asker={asker}
            name="judge"
            act="judge"
            strong={!due}
            working="Weighing your answer"
            onAsk={() => void asker.run("judge", (ask, signal) => judgeReply(ask, piece, signal), (judged) => set({ judged }))}
          >
            Does that settle it?
          </AskButton>
        )}
        {state === "failing" && <button className="button" onClick={() => set({ stoodOn: o?.reply.trim() ?? "" })}>I'm standing on this</button>}
        {o && !due && <AskButton asker={asker} name="case" bare working="Building another case" onAsk={() => test(true)}>Hear a different case</AskButton>}
        {o && (
          <button
            className="button bare"
            onClick={() => {
              edit(reopenClaim);
              go("claim", "claim");
            }}
          >
            Change the claim
          </button>
        )}
      </div>
      {!complete && <p className="fine">Finish a reason first. It needs proof, an objection and your answer.</p>}
    </section>
  );
}

interface CardProps {
  piece: Piece;
  reason: Reason;
  index: number;
  open: boolean;
  toggle: () => void;
  edit: StepProps["edit"];
  asker: Asker;
  remove: () => void;
}

function ReasonCard({ piece, reason, index, open, toggle, edit, asker, remove }: CardProps) {
  const [menu, setMenu] = useState(false);
  const state = reasonState(piece, reason);
  const print = reasonPrint(piece, reason);
  const verdict = reason.verdict;
  const current = verdict?.of === print;
  const settled = state.is === "holds" || state.is === "stood-on";
  const set = (change: Partial<Reason>) => edit((p) => editReason(p, reason.id, change));
  const key = (name: string) => `${name}:${reason.id}`;
  /* Later questions appear once the earlier ones have an answer, or if they already hold something. */
  const showProof = Boolean(reason.claim.trim() || reason.proof);
  const showObjection = Boolean((showProof && reason.proof.trim()) || reason.objection);
  const byTopos = reason.objectionBy === "topos" && Boolean(reason.objection.trim());

  const object = () =>
    void asker.run(key("object"), (ask, signal) => objectTo(ask, piece, reason.id, signal), (objection) =>
      edit((p) => {
        const now = p.reasons.find((r) => r.id === reason.id);
        /* An objection with an answer, or one the writer typed, is never replaced. */
        const taken = now?.objection.trim() && (now.objectionBy === "writer" || now.answer.trim());
        return editReason(p, reason.id, taken ? { rival: objection } : { objection, objectionBy: "topos" });
      }),
    );

  /** What the last test found, shown under the box it is about. */
  const fault = (id: ReasonTestId, heading: string) => {
    const failed = verdict?.tests.find((t) => t.id === id && !t.holds);
    if (!failed) return null;
    return (
      <div className={current ? "fault" : "fault stale"}>
        <strong>{heading}</strong>
        {failed.why && <p>{failed.why}</p>}
      </div>
    );
  };
  const linkOpen = Boolean(reason.link) || verdict?.tests.some((t) => t.id === "link" && !t.holds);

  return (
    <li className={open ? "reason open" : "reason"} data-target={reason.id}>
      {open ? (
        <div className="head">
          <span className="n">{index + 1}</span>
          <Words look="headline" label="The reason, in one sentence" hideLabel placeholder="The reason, in one sentence" value={reason.claim} onChange={(claim) => set({ claim })} />
          <button className="link" onClick={toggle} aria-expanded aria-label="Close this reason">Close</button>
        </div>
      ) : (
        <button className="head" onClick={toggle} aria-expanded={false}>
          <span className="n">{index + 1}</span>
          <span className="what" dir="auto">{reason.claim.trim() || "A new reason"}</span>
          <span className={settled ? "state" : "state open"}>{stateWords(piece, reason, asker.ready)}</span>
        </button>
      )}
      {open && (
        <div className="inner">
          {fault("separate", "This repeats another reason")}
          {showProof && (
            <div className="field">
              <Words label="How do you know?" placeholder="What you saw, a number, a case, a study" value={reason.proof} onChange={(proof) => set({ proof })} />
              {fault("proof", "A reader could wave this away")}
              <Sources reason={reason} set={set} asker={asker} name={key("sources")} />
            </div>
          )}
          {linkOpen && (
            <div className="field">
              <Words label="Why does that show it?" placeholder="Join the proof to the reason" value={reason.link} onChange={(link) => set({ link })} />
              {fault("link", "The proof could be true and this still be wrong")}
            </div>
          )}
          {showObjection && (
            <div className="field">
              {byTopos ? (
                <>
                  <Says label="Topos objects">{reason.objection}</Says>
                  <button className="link start-self" onClick={() => set({ objection: "", objectionBy: "writer" })}>Write a different objection myself</button>
                </>
              ) : (
                <Words
                  label="What is the best objection to it?"
                  placeholder="Say it the way someone who disagrees would"
                  value={reason.objection}
                  onChange={(objection) => set({ objection, objectionBy: "writer" })}
                />
              )}
              {reason.rival && (
                <>
                  <Says label="Topos also objects">{reason.rival}</Says>
                  <button className="link start-self" onClick={() => set({ rival: "" })}>Drop this one</button>
                </>
              )}
              <div className="row">
                <AskButton asker={asker} name={key("object")} working="Taking the other side" disabled={!reason.claim.trim()} onAsk={object}>
                  {reason.objection.trim() ? "Find a harder objection" : "Argue against me"}
                </AskButton>
              </div>
              {(reason.objection.trim() || reason.answer) && (
                <Words label={reason.rival ? "Your answer to both" : "Your answer"} placeholder="What do you say back?" value={reason.answer} onChange={(answer) => set({ answer })} />
              )}
              {fault("objection", "The objection survives this")}
            </div>
          )}
          {verdict && (
            <div className={current ? "" : "stale"}>
              {current && state.is === "holds" ? <p className="judged">This reason holds.</p> : <Says>{verdict.question}</Says>}
            </div>
          )}
          <div className="row foot">
            {state.is !== "blank" && !current && (
              <AskButton
                asker={asker}
                name={key("test")}
                working="Testing it"
                onAsk={() => void asker.run(key("test"), (ask, signal) => testReason(ask, piece, reason.id, signal), (found) => set({ verdict: found }))}
              >
                {verdict ? "Test it again" : "Test this reason"}
              </AskButton>
            )}
            {state.is === "weak" && <button className="button" onClick={() => set({ stoodOn: print })}>I'm standing on this</button>}
            <div className="more" onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
              <button className="icon" aria-label="Move or remove this reason" aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal size={18} /></button>
              {menu && (
                <div className="menu">
                  <button disabled={index === 0} onClick={() => edit((p) => moveReason(p, reason.id, -1))}>Move up</button>
                  <button disabled={index === piece.reasons.length - 1} onClick={() => edit((p) => moveReason(p, reason.id, 1))}>Move down</button>
                  <button onClick={remove} aria-label={`Remove reason: ${shorten(reason.claim, 40)}`}>Remove</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function Sources({ reason, set, asker, name }: { reason: Reason; set: (change: Partial<Reason>) => void; asker: Asker; name: string }) {
  const kept = new Set(reason.sources.map((s) => s.url));
  const waiting = reason.found?.filter((s) => !kept.has(s.url)) ?? [];
  return (
    <>
      <SourceList sources={reason.sources} label="Remove" act={(s) => set({ sources: reason.sources.filter((x) => x.url !== s.url) })} />
      {waiting.length > 0 && (
        <div className="found">
          <p className="fine">Open these and read them before you rely on them.</p>
          <SourceList sources={waiting} label="Keep" act={(s) => set({ sources: [...reason.sources, s] })} />
        </div>
      )}
      {reason.found?.length === 0 && <p className="fine">Nothing solid turned up. That tells you something about the reason.</p>}
      {asker.canSearch && reason.claim.trim() && (
        <div className="row">
          <AskButton
            asker={asker}
            name={name}
            working="Searching the web"
            onAsk={() => void asker.run(name, (ask, signal) => findSources(ask, reason, signal), (found) => set({ found }))}
          >
            {reason.found ? "Search again" : "Find sources, for and against"}
          </AskButton>
          {!reason.found && <p className="fine">Only the reason itself is sent to the web search.</p>}
        </div>
      )}
    </>
  );
}

function SourceList({ sources, label, act }: { sources: Source[]; label: string; act: (source: Source) => void }) {
  if (!sources.length) return null;
  return (
    <ul className="sources">
      {sources.map((s) => (
        <li key={s.url}>
          <div>
            <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
            <span className={s.bearing}>{s.bearing === "against" ? "Cuts against you" : "Supports you"}</span>
            <p>{s.finding}</p>
          </div>
          <button className="link" onClick={() => act(s)}>{label}</button>
        </li>
      ))}
    </ul>
  );
}
