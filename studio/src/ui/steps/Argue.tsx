import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { editReason, moveReason, newReason, removeReason, shorten, type Piece, type Reason, type Source } from "../../model";
import { findFooting, findSources, objectTo, pressReason } from "../../partner";
import { reasonGap, type ReasonGap } from "../../path";
import { AskButton, Says, Words, type Asker } from "../fields";
import type { StepProps } from "../Room";

const GAP_WORDS: Record<Exclude<ReasonGap, null>, string> = {
  claim: "Say the reason",
  proof: "Needs proof",
  objection: "Needs an objection",
  answer: "Needs your answer",
};

export function Argue({ piece, edit, asker, target, go }: StepProps) {
  const [openId, setOpenId] = useState<string | null>(
    () => (piece.reasons.find((r) => reasonGap(r)) ?? piece.reasons[0])?.id ?? null,
  );
  useEffect(() => {
    if (target) setOpenId(target.id);
  }, [target]);

  const add = () => {
    const reason = newReason();
    edit((p) => ({ ...p, reasons: [...p.reasons, reason] }));
    go("argue", reason.id);
  };
  const footing = piece.footing;
  const footed = piece.reasons.findIndex((r) => r.id === footing?.reasonId);

  return (
    <div className="column">
      <ClaimLine piece={piece} go={go} />
      <h2>{piece.reasons.length ? "Because" : "Why should anyone believe that?"}</h2>
      {piece.reasons.length === 0 && (
        <p className="lead">Give the reason you would reach for first. Most papers stand on 2 to 4.</p>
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
          />
        ))}
      </ol>
      <div className="row">
        <button className={piece.reasons.length ? "button" : "button strong"} onClick={add}>
          {piece.reasons.length ? "Add a reason" : "Give a reason"}
        </button>
        {piece.reasons.filter((r) => r.claim.trim()).length > 1 && (
          <AskButton
            asker={asker}
            name="footing"
            working="Testing the whole argument"
            onAsk={() => void asker.run("footing", (ask, signal) => findFooting(ask, piece, signal), (f) => edit((p) => ({ ...p, footing: f })))}
          >
            Which reason holds this up?
          </AskButton>
        )}
      </div>
      {footing && footed >= 0 && (
        <section className="footing">
          <p>
            Your claim falls without <strong>reason {footed + 1}</strong>. The argument also assumes something it never says:
          </p>
          <p className="unstated">{footing.unstated}</p>
          <Says>{footing.question}</Says>
        </section>
      )}
    </div>
  );
}

export function ClaimLine({ piece, go }: { piece: Piece; go: StepProps["go"] }) {
  return (
    <button className="claimline" onClick={() => go("claim")}>
      <span className="eyebrow">Your claim</span>
      <span>{piece.claim.text.trim() || "No claim yet. Write one first, and the rest gets easier."}</span>
    </button>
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
}

function ReasonCard({ piece, reason, index, open, toggle, edit, asker }: CardProps) {
  const [sure, setSure] = useState(false);
  const [found, setFound] = useState<Source[] | null>(null);
  const gap = reasonGap(reason);
  const set = (change: Partial<Reason>) => edit((p) => editReason(p, reason.id, change));
  /* Later questions appear once the earlier ones have an answer, or if they already hold something. */
  const showProof = Boolean(reason.claim.trim() || reason.proof);
  const showObjection = Boolean((showProof && reason.proof.trim()) || reason.objection);
  const showAnswer = Boolean(reason.objection.trim() || reason.answer);
  const key = (name: string) => `${name}:${reason.id}`;
  const kept = new Set(reason.sources.map((s) => s.url));

  return (
    <li className={open ? "reason open" : "reason"} data-target={reason.id}>
      <button className="head" onClick={toggle} aria-expanded={open}>
        <span className="n">{index + 1}</span>
        <span className="what">{reason.claim.trim() || "A new reason"}</span>
        <span className={gap ? "gap" : "gap none"}>{gap ? GAP_WORDS[gap] : "Stands"}</span>
      </button>
      {open && (
        <div className="body">
          <Words label="The reason, in one sentence" value={reason.claim} onChange={(claim) => set({ claim })} />
          {showProof && (
            <>
              <Words
                label="How do you know?"
                placeholder="What you saw, a number, a case, a study"
                value={reason.proof}
                onChange={(proof) => set({ proof })}
              />
              {reason.sources.length > 0 && (
                <Sources sources={reason.sources} act={(s) => ({ label: "Remove", run: () => set({ sources: reason.sources.filter((x) => x.url !== s.url) }) })} />
              )}
              {asker.canSearch && (
                <AskButton
                  asker={asker}
                  name={key("sources")}
                  working="Searching the web"
                  onAsk={() => void asker.run(key("sources"), (ask, signal) => findSources(ask, reason, signal), setFound)}
                >
                  Find sources, for and against
                </AskButton>
              )}
              {asker.canSearch && !found && <p className="fine">This sends the sentence above to a web search, and nothing else from your paper.</p>}
              {found && (
                <div className="found">
                  {found.filter((s) => !kept.has(s.url)).length === 0 ? (
                    <p className="fine">{found.length ? "You kept everything it found." : "Nothing solid turned up. That tells you something about the reason."}</p>
                  ) : (
                    <>
                      <p className="fine">Open these and read them before you rely on them.</p>
                      <Sources
                        sources={found.filter((s) => !kept.has(s.url))}
                        act={(s) => ({ label: "Keep", run: () => edit((p) => editReason(p, reason.id, { sources: [...(p.reasons.find((r) => r.id === reason.id)?.sources ?? []), s] })) })}
                      />
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {showObjection && (
            <>
              <Words
                label="What is the best objection to it?"
                placeholder="Say it the way someone who disagrees would"
                value={reason.objection}
                onChange={(objection) => set({ objection, objectionBy: "writer" })}
              />
              <AskButton
                asker={asker}
                name={key("object")}
                working="Taking the other side"
                disabled={!reason.claim.trim()}
                onAsk={() =>
                  void asker.run(key("object"), (ask, signal) => objectTo(ask, piece, reason.id, signal), (objection) =>
                    edit((p) => {
                      const now = p.reasons.find((r) => r.id === reason.id);
                      /* Never overwrite an objection the writer typed. */
                      const mine = now?.objectionBy === "writer" && now.objection.trim();
                      return mine
                        ? editReason(p, reason.id, { question: `Someone will also say this. ${objection}` })
                        : editReason(p, reason.id, { objection, objectionBy: "topos" });
                    }),
                  )
                }
              >
                Argue against me
              </AskButton>
            </>
          )}
          {showAnswer && (
            <Words label="Your answer" placeholder="What do you say back?" value={reason.answer} onChange={(answer) => set({ answer })} />
          )}
          {reason.question && <Says>{reason.question}</Says>}
          <div className="row foot">
            {reason.claim.trim() && (
              <AskButton
                asker={asker}
                name={key("press")}
                working="Looking for the weak point"
                onAsk={() => void asker.run(key("press"), (ask, signal) => pressReason(ask, piece, reason.id, signal), (question) => set({ question }))}
              >
                Press on this reason
              </AskButton>
            )}
            <span className="tools">
              <button className="icon" aria-label="Move up" disabled={index === 0} onClick={() => edit((p) => moveReason(p, reason.id, -1))}><ArrowUp size={16} /></button>
              <button className="icon" aria-label="Move down" disabled={index === piece.reasons.length - 1} onClick={() => edit((p) => moveReason(p, reason.id, 1))}><ArrowDown size={16} /></button>
              {sure ? (
                <span className="confirm">
                  Remove it?
                  <button className="link danger" onClick={() => edit((p) => removeReason(p, reason.id))}>Remove</button>
                  <button className="link" onClick={() => setSure(false)}>Keep it</button>
                </span>
              ) : (
                <button className="icon" aria-label={`Remove reason: ${shorten(reason.claim, 40)}`} onClick={() => setSure(true)}><Trash2 size={16} /></button>
              )}
            </span>
          </div>
        </div>
      )}
    </li>
  );
}

function Sources({ sources, act }: { sources: Source[]; act: (source: Source) => { label: string; run: () => void } }) {
  return (
    <ul className="sources">
      {sources.map((s) => {
        const action = act(s);
        return (
          <li key={s.url}>
            <div>
              <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
              <span className={s.bearing}>{s.bearing === "against" ? "Cuts against you" : "Supports you"}</span>
              <p>{s.finding}</p>
            </div>
            <button className="link" onClick={action.run}>{action.label}</button>
          </li>
        );
      })}
    </ul>
  );
}
