import { Lock, LockOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isWhole, keepAnswer, lockClaim, newId, rememberClaim, reopenClaim, setClaim, type ClaimTestId, type Piece } from "../../model";
import { findLeads, houseQuestion, interview, testClaim } from "../../partner";
import { AskButton, Says, Words } from "../fields";
import type { StepProps } from "../Room";

const HOLDS: Record<ClaimTestId, string> = {
  arguable: "Someone could disagree",
  specific: "The words are pinned down",
  size: "It fits what you can show",
  reader: "Your reader has a stake in it",
};
const FAILS: Record<ClaimTestId, string> = {
  arguable: "Nobody would argue with it",
  specific: "A word is still loose",
  size: "It claims more than you can show",
  reader: "Your reader has nothing at stake",
};

/** Talk until there is something to argue, then put it in one sentence. */
export function Claim(props: StepProps) {
  const { piece, go } = props;
  const [knows, setKnows] = useState(false);
  const enough = Boolean(piece.asking?.ready) || piece.talk.filter((t) => t.answer.trim()).length >= 3;
  /* The order is set on arrival, so nothing moves while the writer is typing. */
  const [claimFirst] = useState(() => Boolean(piece.claim.text.trim()) || isWhole(piece));
  const showClaim = claimFirst || knows || enough || Boolean(piece.claim.text.trim());

  /* 1 question at a time: once a claim has been tested, the test asks. */
  const talk = !piece.claimCheck && <Talk key="talk" {...props} />;
  const claim = showClaim && <OneSentence key="claim" {...props} />;
  return (
    <div className="column">
      {claimFirst ? claim : talk}
      {claimFirst ? !piece.claim.locked && talk : claim}
      {!showClaim && (
        <button
          className="link start-self"
          onClick={() => {
            setKnows(true);
            go("claim", "claim");
          }}
        >
          I can already say my claim
        </button>
      )}
      <Said {...props} />
    </div>
  );
}

/** A conversation that pulls the argument out of the writer, one question at a time. */
function Talk({ piece, edit, asker }: StepProps) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const question = piece.asking?.question ?? "";
  const thinking = asker.busy("interview");
  const settled = Boolean(piece.claim.text.trim()) || isWhole(piece);

  /* `add` is the answer that was just given, which the model must see. */
  const askNext = (passed: string[], add?: { question: string; answer: string }) => {
    const now = add ? { ...piece, talk: [...piece.talk, { id: "new", ...add }] } : piece;
    if (!asker.ready) {
      edit((p) => ({ ...p, asking: { question: houseQuestion(now, passed), ready: false, closest: "" } }));
      return;
    }
    void asker.run("interview", (ask, signal) => interview(ask, now, passed, signal), (asking) => edit((p) => ({ ...p, asking })));
  };

  /* Starting a paper is asking for the first question. */
  const begun = useRef(false);
  const fresh = piece.talk.length === 1 && !question && !piece.claim.text;
  useEffect(() => {
    if (begun.current || !fresh || asker.loading) return;
    begun.current = true;
    askNext([]);
    // Runs once, as soon as the model has answered or turned out to be missing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, asker.loading]);

  const give = () => {
    const answer = piece.answering.trim();
    if (!answer || !question) return;
    edit((p) => ({ ...p, talk: [...p.talk, { id: newId(), question, answer }], asking: null, answering: "" }));
    setSkipped([]);
    askNext([], { question, answer });
  };
  const skip = () => {
    const passed = [...skipped, question];
    setSkipped(passed);
    askNext(passed);
  };
  const last = skipped[skipped.length - 1];

  return (
    <section className="question" aria-live="polite" data-target="question">
      {question ? (
        <>
          <p className="asked">{question}</p>
          <Words
            look="headline"
            label={question}
            hideLabel
            value={piece.answering}
            onChange={(answering) => edit((p) => ({ ...p, answering }))}
            onDone={give}
            placeholder="Answer the way you would out loud"
            eager={!settled}
          />
          <div className="row">
            <button className={settled ? "button" : "button strong"} onClick={give} disabled={!piece.answering.trim()}>Answer</button>
            <button className="button bare" onClick={skip} disabled={thinking}>{thinking ? "Finding another" : "Ask me something else"}</button>
            {last && last !== question && !thinking && (
              <button
                className="button bare"
                onClick={() => {
                  setSkipped(skipped.slice(0, -1));
                  edit((p) => ({ ...p, asking: { question: last, ready: p.asking?.ready ?? false, closest: p.asking?.closest ?? "" } }));
                }}
              >
                Back to the last question
              </button>
            )}
          </div>
          {asker.problem("interview") && <p className="problem" role="alert">{asker.problem("interview")}</p>}
        </>
      ) : (
        <>
          {!settled && <p className="asked soft">{thinking || asker.loading ? "Reading what you said" : "There is more in this"}</p>}
          <div className="row">
            {asker.ready || asker.loading ? (
              <AskButton asker={asker} name="interview" strong={!settled} onAsk={() => askNext(skipped)} working="Finding the question">
                {settled ? "Ask me what I really think" : "Ask me a question"}
              </AskButton>
            ) : (
              <button className="button" onClick={() => askNext(skipped)}>Ask me a question</button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function OneSentence({ piece, edit, asker, go }: StepProps) {
  const { text, locked } = piece.claim;
  const check = piece.claimCheck;
  const current = check !== null && check.of === text.trim();
  const failed = check?.tests.filter((t) => !t.holds) ?? [];
  /* Whatever is half answered counts, and is kept. */
  const question = check?.question ?? piece.asking?.question ?? "";
  const ready = (p: Piece) => keepAnswer(rememberClaim(p), question);
  const held = check?.tests.filter((t) => t.holds) ?? [];
  const closest = piece.asking?.closest;

  /* A draft the writer brought is searched for its argument once. */
  const looked = useRef(false);
  const whole = isWhole(piece);
  const look = () => void asker.run("leads", (ask, signal) => findLeads(ask, piece, signal), (leads) => edit((p) => ({ ...p, leads })));
  useEffect(() => {
    if (!whole || piece.leads || looked.current || !asker.ready) return;
    looked.current = true;
    look();
    // Runs once, when the model is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whole, asker.ready]);

  const offers = !text.trim() ? (whole ? (piece.leads?.claims ?? []) : closest ? [closest] : []) : [];

  return (
    <section className="one" data-target="claim">
      <h2>{locked ? "Your claim" : whole && !text.trim() ? "What is your draft's point?" : "Say it in one sentence"}</h2>
      {asker.busy("leads") && (
        <div className="row"><AskButton asker={asker} name="leads" onAsk={look} working="Looking for the argument in your draft">Look again</AskButton></div>
      )}
      {asker.problem("leads") && !piece.leads && (
        <div className="row"><AskButton asker={asker} name="leads" onAsk={look}>Look for it again</AskButton></div>
      )}
      {offers.length > 0 && (
        <div className="offers">
          <p>{whole ? "These lines of yours come closest. Take one, or write it fresh." : "You have said something people could argue with. This line of yours comes closest."}</p>
          {offers.map((line) => (
            <button key={line} className="offer" onClick={() => edit((p) => setClaim(p, line))}>
              <span>{line}</span> <span className="take">Start from this</span>
            </button>
          ))}
        </div>
      )}
      <Words
        look="claim"
        label="Your claim"
        hideLabel
        value={text}
        readOnly={locked}
        placeholder="The sentence the whole paper has to earn"
        onChange={(value) => edit((p) => setClaim(p, value))}
      />
      <label className="line">
        <span>Who needs to hear it?</span>
        <input
          dir="auto"
          value={piece.reader}
          placeholder="A person or a group you can picture"
          onChange={(e) => edit((p) => ({ ...p, reader: e.target.value }))}
        />
      </label>
      <div className="row">
        {locked ? (
          <>
            <button className="button strong" onClick={() => go("case", piece.reasons[0]?.id)}>{piece.reasons.length ? "Go to the case" : "Build the case for it"}</button>
            <button className="button bare" onClick={() => edit(reopenClaim)}><LockOpen size={15} aria-hidden="true" /> Reopen it</button>
          </>
        ) : (
          <>
            <AskButton
              asker={asker}
              name="claim"
              act="claim"
              strong={!current}
              disabled={!text.trim()}
              working="Testing it"
              onAsk={() => {
                edit(ready);
                void asker.run("claim", (ask, signal) => testClaim(ask, ready(piece), signal), (claimCheck) => edit((p) => ({ ...p, claimCheck })));
              }}
            >
              {check ? "Test it again" : "Test this claim"}
            </AskButton>
            <button
              className={(current && !failed.length) || !asker.ready ? "button strong" : "button"}
              disabled={!text.trim()}
              onClick={() => {
                edit((p) => lockClaim(keepAnswer(p, question)));
                go("case");
              }}
            >
              <Lock size={15} aria-hidden="true" /> {current && failed.length ? "Lock it anyway" : "Lock it"}
            </button>
          </>
        )}
      </div>

      {check && !locked && (
        <div className={current ? "tests" : "tests stale"}>
          {!current && <p className="fine">These results are about the claim before your last edit.</p>}
          {failed.length === 0 && <p>Nothing here to fix. It is specific, the right size, and someone will argue with it.</p>}
          {failed.map((t) => (
            <div key={t.id} className="fault">
              <strong>{FAILS[t.id]}</strong>
              {t.why && <p>{t.why}</p>}
            </div>
          ))}
          <Says>{check.question}</Says>
          <Words
            label={check.question}
            hideLabel
            placeholder="Think it through here, then change the claim"
            value={piece.answering}
            onChange={(answering) => edit((p) => ({ ...p, answering }))}
          />
          {piece.answering.trim() && <p className="fine">Your next test takes this into account.</p>}
          {held.length > 0 && (
            <details>
              <summary>What holds up</summary>
              {held.map((t) => <p key={t.id}><strong>{HOLDS[t.id]}.</strong> {t.why}</p>)}
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function Said({ piece, edit }: StepProps) {
  const past = piece.claim.past.filter((old) => old !== piece.claim.text.trim());
  if (!piece.talk.length && !past.length) return null;
  return (
    <section className="said">
      {piece.talk.length > 0 && (
        <details open={!piece.claim.text.trim()}>
          <summary>What you have said</summary>
          <ol>
            {[...piece.talk].reverse().map((turn) => (
              <li key={turn.id}>
                <Words
                  look="quiet"
                  label={turn.question}
                  value={turn.answer}
                  onChange={(text) => edit((p) => ({ ...p, talk: p.talk.map((t) => (t.id === turn.id ? { ...t, answer: text } : t)) }))}
                />
              </li>
            ))}
          </ol>
        </details>
      )}
      {past.length > 0 && (
        <details>
          <summary>Earlier versions of the claim</summary>
          <ul className="lines">{past.map((old, i) => <li key={i}>{old}</li>)}</ul>
        </details>
      )}
    </section>
  );
}
