import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  answers,
  DONT_KNOW,
  editReason,
  fingerprint,
  moveReason,
  newId,
  newReason,
  park,
  reasonPrint,
  removeReason,
  reopenClaim,
  restoreReason,
  setAsideCase,
  shorten,
  type Lead,
  type Opposition,
  type Piece,
  type Reason,
  type Source,
} from "../../model";
import { findLeads, findSources, judgeReply, objectTo, searchable, testCase, testReason } from "../../partner";
import { oppositionState, reasonState, stateWords, WEAKNESS, WORST_FIRST } from "../../path";
import { FindOut } from "../FindOut";
import { AskButton, Says, useArrival, Words, type Asker } from "../fields";
import type { StepProps } from "../Room";

export function Case({ piece, edit, asker, target, go, aside, setAside, removed }: StepProps) {
  const settled = new Set(["holds", "kept"]);
  const [first] = useState(() => piece.reasons.find((r) => !settled.has(reasonState(r).is))?.id ?? null);
  const openId = aside.reason ?? first;
  const setOpenId = (id: string | null) => setAside((a) => ({ ...a, reason: id ?? "" }));
  useEffect(() => {
    if (target?.id && piece.reasons.some((r) => r.id === target.id)) setAside((a) => ({ ...a, reason: target.id }));
    // Follows the pointer, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  /* Nobody types their argument twice: what they said while thinking is searched for reasons, once for each thing said. */
  const words = searchable(piece);
  const looked = useRef(false);
  const look = () => void asker.run("leads", (ask, signal) => findLeads(ask, piece, signal), (leads) => edit((p) => ({ ...p, leads })), ({ reasons }) => (reasons.length ? "Some of your own lines look like reasons." : "No reasons found in what you said."));
  useEffect(() => {
    if (looked.current || !asker.ready || !words || !piece.claim.text.trim() || piece.reasons.length || piece.leads?.of === fingerprint(words)) return;
    looked.current = true;
    look();
    // Runs once, on arriving with nothing written down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asker.ready]);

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
  const none = piece.reasons.length === 0;

  return (
    <div className="column">
      {piece.claim.text.trim() && <button className="claimline" dir="auto" onClick={() => go("claim", "claim")}>{piece.claim.text}</button>}
      <h2>{none ? "Why should anyone believe it?" : "Because"}</h2>
      {none && !piece.claim.text.trim() && (
        <p className="lead">There is no claim yet. <button className="link" onClick={() => go("claim", "claim")}>Write one first</button>, and the rest gets easier.</p>
      )}
      {none && <p className="lead">Give the reason you would reach for first. A couple of good ones beat a long list.</p>}
      <ol className="reasons">
        {piece.reasons.map((reason, i) => (
          <ReasonCard
            key={reason.id}
            piece={piece}
            reason={reason}
            index={i}
            open={openId === reason.id}
            toggle={() => {
              setOpenId(openId === reason.id ? null : reason.id);
              /* An empty card that is closed was never a reason. */
              if (openId === reason.id && !reason.claim.trim() && !reason.proof.trim()) edit((p) => removeReason(p, reason.id));
            }}
            edit={edit}
            asker={asker}
            remove={() => remove(reason)}
          />
        ))}
      </ol>
      {asker.busy("leads") && <p className="fine">Looking for reasons in what you already said.</p>}
      {asker.problem("leads") && none && <div className="row"><AskButton asker={asker} name="leads" bare onAsk={look}>Look for reasons in what I said</AskButton></div>}
      {leads.length > 0 && (
        <details className="offers" open={piece.reasons.length < 2}>
          <summary>You already said these</summary>
          {leads.map((lead) => (
            <button key={lead.claim} className="offer" onClick={() => take(lead)}>
              <span>{lead.claim}</span> <span className="take">Take it as a reason</span>
            </button>
          ))}
        </details>
      )}
      <div className="row">
        <button className={none && !leads.length ? "button strong" : "button"} onClick={() => add(newReason())}>{none ? "Give a reason" : "Add a reason"}</button>
      </div>

      {piece.reasons.some((r) => reasonState(r).is !== "blank") && <Against piece={piece} edit={edit} asker={asker} go={go} />}
      <FindOut piece={piece} edit={edit} />
    </div>
  );
}

/** One test of the whole case: every reason that changed, and the best case against the claim. */
function Against({ piece, edit, asker, go }: Pick<StepProps, "piece" | "edit" | "asker" | "go">) {
  const [note, setNote] = useState("");
  const o = piece.opposition;
  const state = oppositionState(piece);
  const waiting = piece.reasons.filter((r) => reasonState(r).is === "untested").length;
  const weak = piece.reasons.filter((r) => reasonState(r).is === "weak").length;
  const fresh = state === "none" || state === "stale";
  const due = waiting > 0 || fresh;
  const set = (change: Partial<Opposition>) => edit((p) => (p.opposition ? { ...p, opposition: { ...p.opposition, ...change } } : p));
  const judged = o?.judged && o.judged.of === o.reply.trim() ? o.judged : null;
  const met = state === "answered" || state === "kept";
  const earlier = answers(piece).filter((a) => a.against !== o?.against);
  const said = useArrival<HTMLDivElement>(o?.against ?? "");
  const verdict = useArrival<HTMLDivElement>(judged ? `${judged.of} ${judged.met}` : "");

  const test = (another: boolean) => {
    setNote("");
    void asker.run(
      "case",
      (ask, signal) => testCase(ask, piece, another || fresh, signal),
      ({ verdicts, opposition, missed }) => {
        if (missed) setNote("Part of the test didn't come back. Press it again for the rest.");
        else if (opposition && opposition.against === (o?.against ?? earlier.at(-1)?.against)) setNote("Topos has no stronger case to make.");
        edit((p) => {
          /* Only for a reason that still says what was tested. */
          const reasons = p.reasons.map((r) => (verdicts[r.id]?.of === reasonPrint(r) ? { ...r, verdict: verdicts[r.id] } : r));
          /* A reply being typed is worth more than a new case. */
          if (!opposition || p.opposition?.reply !== piece.opposition?.reply) return { ...p, reasons };
          const kept = p.opposition?.against === opposition.against ? p : setAsideCase(p);
          return { ...kept, reasons, opposition, answered: kept.answered.filter((a) => a.against !== opposition.against) };
        });
      },
      ({ verdicts, opposition }) => {
        const bad = Object.values(verdicts).filter((v) => v.tests.some((t) => !t.holds)).length;
        return `${bad ? `${bad} ${bad === 1 ? "reason needs" : "reasons need"} work. ` : ""}${opposition ? `Your reader will say: ${opposition.against}` : "Tested."}`;
      },
    );
  };

  if (!asker.ready && !asker.loading && !o) return null;
  return (
    <section className="opposition" data-target="opposition">
      <h2>The case against you</h2>
      {!o && <p className="lead">Topos tests each reason, then makes the strongest case it can against your claim. Better here than from your reader.</p>}
      {earlier.map((a) => (
        <details key={a.id} className="earlier">
          <summary>{shorten(a.against, 90)}</summary>
          <p>{a.against}</p>
          <span className="eyebrow">You answered</span>
          <p dir="auto">{a.reply}</p>
        </details>
      ))}
      {o && (
        <>
          <Says label="Your reader will say" at={said}>{o.against}</Says>
          <Words
            label={o.question}
            placeholder="What would you do about it, or why is it worth the cost?"
            value={o.reply}
            onChange={(reply) => set({ reply })}
          />
          {state === "kept" ? (
            <p className="fine">{o.reply.trim() === DONT_KNOW ? "Left open. Your reader may still ask." : "Kept as is."}</p>
          ) : (
            judged && (
              <div className={judged.met ? "judged" : "fault"} ref={verdict}>
                <strong>{judged.met ? "Answered" : "Not answered fully"}</strong>
                {judged.why && <p>{judged.why}</p>}
              </div>
            )
          )}
        </>
      )}
      {note && <p className="fine" role="status">{note}</p>}
      <div className="row">
        {due && (
          <AskButton asker={asker} name="case" act="case" strong working="Testing your case" onAsk={() => test(false)}>
            {!o ? "Test your case" : state === "stale" ? "Test it again" : waiting === 1 ? "Test the reason you changed" : `Test the ${waiting} reasons you changed`}
          </AskButton>
        )}
        {state === "untested" && (
          <AskButton
            asker={asker}
            name="judge"
            act="judge"
            strong={!due}
            working="Weighing your answer"
            onAsk={() => void asker.run("judge", (ask, signal) => judgeReply(ask, piece, signal), (found) => edit((p) => (p.opposition?.against === o?.against ? { ...p, opposition: { ...p.opposition!, judged: found } } : p)), (found) => (found.met ? `Answered. ${found.why}` : `Not answered fully. ${found.why}`))}
          >
            Test my answer
          </AskButton>
        )}
        {state === "unanswered" && (
          <button className="button bare" onClick={() => edit((p) => park(p.opposition ? { ...p, opposition: { ...p.opposition, reply: DONT_KNOW, stoodOn: DONT_KNOW } } : p, o?.question ?? ""))}>
            I don't know yet
          </button>
        )}
        {state === "failing" && <button className="button" onClick={() => set({ stoodOn: o?.reply.trim() ?? "" })}>Keep it anyway</button>}
        {o && !due && met && <button className={weak ? "button" : "button strong"} onClick={() => go("draft")}>Go to the draft</button>}
        {o && !due && met && <AskButton asker={asker} name="case" bare working="Looking for another case" onAsk={() => test(true)}>Hear another case</AskButton>}
        {state === "failing" && (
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
    </section>
  );
}

/** Put another objection in place of this one. What the writer said, objection or answer, moves to what they have said, and the old verdict on it goes. */
function swap(piece: Piece, now: Reason, next: Pick<Reason, "objection" | "objectionBy">): Piece {
  const own = now.answer.trim() || (now.objectionBy === "writer" ? now.objection.trim() : "");
  const question = now.answer.trim() ? now.objection : `Against: ${now.claim}`;
  const verdict = now.verdict && { ...now.verdict, tests: now.verdict.tests.filter((t) => t.id !== "objection") };
  const talk = own ? [...piece.talk, { id: newId(), question, answer: own }] : piece.talk;
  return { ...editReason(piece, now.id, { ...next, answer: "", verdict }), talk };
}

interface CardProps {
  piece: StepProps["piece"];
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
  const [arguing, setArguing] = useState(false);
  const [nothing, setNothing] = useState(false);
  const state = reasonState(reason);
  const print = reasonPrint(reason);
  const verdict = reason.verdict;
  const current = verdict?.of === print;
  const settled = state.is === "holds" || state.is === "kept";
  const set = (change: Partial<Reason>) => edit((p) => editReason(p, reason.id, change));
  const key = (name: string) => `${name}:${reason.id}`;
  const showProof = Boolean(reason.claim.trim() || reason.proof);
  const byTopos = reason.objectionBy === "topos" && Boolean(reason.objection.trim());
  const objected = arguing || Boolean(reason.objection.trim() || reason.answer);

  /* The worst fault only, shown under the box it is about. It stays while the writer is fixing it. */
  const failed = state.is === "kept" ? undefined : WORST_FIRST.map((id) => verdict?.tests.find((t) => t.id === id && !t.holds)).find(Boolean);
  const arrived = useArrival<HTMLDivElement>(current && failed ? `${verdict.of} ${failed.id}` : "");
  const mend = (id: string) => (failed?.id === id ? "field mend" : "field");
  const fault = (id: string) =>
    failed?.id === id && (
      <div className="fault" ref={arrived}>
        <strong>{WEAKNESS[failed.id]}</strong>
        {failed.why && <p>{failed.why}</p>}
        {verdict?.question && <p className="asks">{verdict.question}</p>}
      </div>
    );
  /* Once this box has been opened it stays, or it would vanish from under the writer's hands. */
  const [linked, setLinked] = useState(Boolean(reason.link));
  const linkOpen = linked || failed?.id === "link";
  if (linkOpen && !linked) setLinked(true);

  const object = () => {
    setNothing(false);
    void asker.run(
      key("object"),
      (ask, signal) => objectTo(ask, piece, reason.id, signal),
      (objection) => {
        if (!objection) return setNothing(true);
        edit((p) => {
          const now = p.reasons.find((r) => r.id === reason.id);
          if (!now || now.objection !== reason.objection || now.answer !== reason.answer) return p;
          /* An answer to an objection that goes away is still the writer's thinking. */
          return swap(p, now, { objection, objectionBy: "topos" });
        });
      },
      (objection) => (objection ? `Topos objects: ${objection}` : "Nothing stronger to say."),
    );
  };

  return (
    <li className={open ? "reason open" : "reason"} data-target={reason.id}>
      {open ? (
        <div className="head">
          <span className="n">{index + 1}</span>
          <Words look="headline" label="The reason, in one sentence" hideLabel placeholder="The reason, in one sentence" value={reason.claim} onChange={(claim) => set({ claim })} />
          <div className="more" onKeyDown={(e) => e.key === "Escape" && setMenu(false)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenu(false)}>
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
      ) : (
        <button className="head" onClick={toggle} aria-expanded={false}>
          <span className="n">{index + 1}</span>
          <span className="what" dir="auto">{reason.claim.trim() || "A new reason"}</span>
          <span className={settled ? "state" : "state open"}>{stateWords(reason, asker.ready)}</span>
        </button>
      )}
      {open && (
        <div className="inner">
          {fault("separate")}
          {showProof && (
            <div className={mend("proof")}>
              {fault("proof")}
              <Words label="How do you know?" placeholder="What you saw, a number, a passage, a case" value={reason.proof} onChange={(proof) => set({ proof })} />
              <Sources piece={piece} reason={reason} set={set} edit={edit} asker={asker} name={key("sources")} />
            </div>
          )}
          {linkOpen && (
            <div className={mend("link")}>
              {fault("link")}
              <Words label="Why does that show it?" placeholder="How the proof leads to the reason, and the reason to your claim" value={reason.link} onChange={(link) => set({ link })} />
            </div>
          )}
          {objected && (
            <div className="field">
              {byTopos ? (
                <Says label="Topos objects">{reason.objection}</Says>
              ) : (
                <Words
                  label="What would someone say back?"
                  placeholder="Say it the way they would"
                  value={reason.objection}
                  onChange={(objection) => set({ objection, objectionBy: "writer" })}
                />
              )}
              {(reason.objection.trim() || reason.answer) && (
                <Words label="Your answer" placeholder="Answer it, or say why your reason still holds" value={reason.answer} onChange={(answer) => set({ answer })} />
              )}
              {fault("objection")}
              {nothing && <p className="fine">Nothing stronger to say against this one.</p>}
              <div className="row">
                <AskButton asker={asker} name={key("object")} bare working="Taking the other side" disabled={!reason.claim.trim()} onAsk={object}>
                  {reason.objection.trim() ? "Different objection" : "Let Topos object"}
                </AskButton>
                {(byTopos || !reason.objection.trim()) && (
                  <button
                    className="button bare"
                    onClick={() => {
                      setArguing(false);
                      setNothing(false);
                      edit((p) => {
                        const now = p.reasons.find((r) => r.id === reason.id);
                        return now ? swap(p, now, { objection: "", objectionBy: "writer" }) : p;
                      });
                    }}
                  >
                    Leave it out
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="row foot">
            {verdict && !current && state.is !== "blank" && (
              <AskButton
                asker={asker}
                name={key("test")}
                working="Testing it"
                onAsk={() =>
                  void asker.run(key("test"), (ask, signal) => testReason(ask, piece, reason.id, signal), (found) => set({ verdict: found }), (found) => {
                    const bad = WORST_FIRST.find((id) => found.tests.some((t) => t.id === id && !t.holds));
                    return bad ? `${WEAKNESS[bad]}. ${found.question}` : "This reason holds.";
                  })
                }
              >
                Test it again
              </AskButton>
            )}
            {state.is === "weak" && <button className="button" onClick={() => set({ stoodOn: print })}>Keep it anyway</button>}
            {(state.is === "holds" || state.is === "kept") && <span className="state">{stateWords(reason, true)}</span>}
            {!objected && showProof && reason.proof.trim() && <button className="link" onClick={() => setArguing(true)}>Face an objection to this one</button>}
            <button className="link close" onClick={toggle} aria-expanded>Close</button>
          </div>
        </div>
      )}
    </li>
  );
}

function Sources({ piece, reason, set, edit, asker, name }: { piece: Piece; reason: Reason; set: (change: Partial<Reason>) => void; edit: StepProps["edit"]; asker: Asker; name: string }) {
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
      {reason.found?.length === 0 && <p className="fine">Nothing solid turned up.</p>}
      {asker.canSearch && reason.claim.trim() && (
        <div className="row">
          <AskButton
            asker={asker}
            name={name}
            bare
            working="Searching the web"
            onAsk={() => void asker.run(name, (ask, signal) => findSources(ask, piece, reason, signal), (found) => edit((p) => (p.reasons.some((r) => r.id === reason.id && r.claim === reason.claim) ? editReason(p, reason.id, { found }) : p)))}
          >
            {reason.found ? "Search again" : "Find sources, for and against"}
          </AskButton>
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
