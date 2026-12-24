import { LockOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isWhole, keepAnswer, lockClaim, newId, park, rememberClaim, reopenClaim, setClaim, type ClaimTestId, type Piece } from "../../model";
import { findLeads, houseQuestion, interview, testClaim } from "../../partner";
import { AskButton, Says, useArrival, Words } from "../fields";
import type { StepProps } from "../Room";

const FAILS: Record<ClaimTestId, string> = {
  arguable: "Nobody would argue with it",
  specific: "It could be taken two ways",
  reader: "Your reader could agree and change nothing",
};
/** Questions before Topos says that is enough. */
const ENOUGH = 3;

/** Talk until there is something to argue, then put it in one sentence. Never both at once. */
export function Claim(props: StepProps) {
  const { piece, edit, go, target } = props;
  const [knows, setKnows] = useState(false);
  const [more, setMore] = useState(false);
  const said = piece.talk.filter((t) => t.answer.trim()).length;
  const enough = Boolean(piece.asking?.ready) || said > ENOUGH;
  const sentence = knows || enough || Boolean(piece.claim.text.trim()) || isWhole(piece) || target?.id === "claim";
  /* Talking about a claim ends with the next answer that is enough to argue. */
  const since = useRef(said);
  useEffect(() => {
    if (more && piece.asking?.ready && said > since.current) setMore(false);
  }, [more, piece.asking?.ready, said]);
  const talk = (question?: string) => {
    since.current = said;
    if (question) edit((p) => ({ ...keepAnswer(p, p.asking?.question ?? ""), asking: { question, ready: false, closest: "" } }));
    setMore(true);
  };
  const talking = !piece.claim.locked && (!sentence || more);
  return (
    <div className="column">
      {talking ? <Talk {...props} /> : <OneSentence {...props} talk={talk} />}
      {talking && (
        <button
          className="link start-self"
          onClick={() => {
            setKnows(true);
            setMore(false);
            go("claim", "claim");
          }}
        >
          {more ? "Back to my claim" : "I can already say my claim"}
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
  const top = useRef<HTMLElement>(null);

  /* `now` is the paper with the answer that was just given, which the model must see. */
  const askNext = (now: Piece, passed: string[]) => {
    if (!asker.ready) {
      edit((p) => ({ ...p, asking: { question: houseQuestion(now, passed), ready: false, closest: "" } }));
      return;
    }
    const typed = now.answering;
    void asker.run(
      "interview",
      (ask, signal) => interview(ask, now, passed, signal),
      /* Words typed since then answer the question that is still on screen, so it stays. */
      (asking) => edit((p) => (p.asking && p.answering.trim() && p.answering !== typed ? p : { ...p, asking })),
      (asking) => (asking.ready ? "That is enough to argue. Put your claim in one sentence." : `Topos asks: ${asking.question}`),
    );
  };

  /* Starting a paper is asking for the first question. */
  const begun = useRef(false);
  const fresh = piece.talk.length === 1 && !question && !piece.claim.text;
  useEffect(() => {
    if (begun.current || !fresh || asker.loading || thinking) return;
    begun.current = true;
    askNext(piece, []);
    // Runs once, as soon as the model has answered or turned out to be missing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, asker.loading]);

  /* A new question starts where the writer is looking. */
  const first = useRef(question);
  useEffect(() => {
    if (question === first.current) return;
    first.current = question;
    const at = top.current?.getBoundingClientRect().top ?? 0;
    if (question && (at < 100 || at > window.innerHeight * 0.5)) window.scrollBy(0, at - 120);
  }, [question]);

  const give = (answer: string, unknown = false) => {
    if (!answer.trim() || !question) return;
    const add = (p: Piece): Piece => {
      const next = { ...p, talk: [...p.talk, { id: newId(), question, answer: answer.trim() }], asking: null, answering: "" };
      return unknown ? park(next, question) : next;
    };
    edit(add);
    setSkipped([]);
    askNext(add(piece), []);
  };
  const skip = () => {
    const passed = [...skipped, question];
    setSkipped(passed);
    askNext(piece, passed);
  };

  return (
    <section className="question" data-target="question" ref={top}>
      {question ? (
        <>
          <p className="asked">{question}</p>
          <Words
            look="headline"
            label={question}
            hideLabel
            value={piece.answering}
            onChange={(answering) => edit((p) => ({ ...p, answering }))}
            onDone={() => give(piece.answering)}
            placeholder="Answer the way you would out loud"
            eager
          />
          <div className="row">
            <button className="button strong" onClick={() => give(piece.answering)} disabled={!piece.answering.trim()}>Answer</button>
            {!piece.answering.trim() && <button className="button bare" onClick={() => give("I don't know yet.", true)}>I don't know yet</button>}
            <button className="button bare" onClick={skip} disabled={thinking}>{thinking ? "Finding another" : "Ask me something else"}</button>
          </div>
          {asker.problem("interview") && <p className="problem" role="alert">{asker.problem("interview")}</p>}
        </>
      ) : (
        <div className="row">
          {asker.ready || asker.loading ? (
            <AskButton asker={asker} name="interview" onAsk={() => askNext(piece, skipped)} working="Reading what you said">Ask me a question</AskButton>
          ) : (
            <button className="button" onClick={() => askNext(piece, skipped)}>Ask me a question</button>
          )}
        </div>
      )}
    </section>
  );
}

function OneSentence({ piece, edit, asker, go, talk }: StepProps & { talk: (question?: string) => void }) {
  const { text, locked } = piece.claim;
  const check = piece.claimCheck;
  const current = check !== null && check.of === text.trim() && (!check.reader || check.reader === piece.reader.trim());
  /* One fault at a time, the worst first. It stays in view while it is being mended. */
  const failed = check?.tests.find((t) => !t.holds);
  const passed = current && !failed;
  const ready = (p: Piece) => keepAnswer(rememberClaim(p), p.asking?.question ?? "");
  const arrived = useArrival<HTMLDivElement>(check && current ? `${check.of} ${failed?.id ?? ""}` : "");

  /* A draft the writer brought is searched for its argument once. */
  const looked = useRef(false);
  const whole = isWhole(piece);
  const look = () => void asker.run("leads", (ask, signal) => findLeads(ask, piece, signal), (leads) => edit((p) => ({ ...p, leads })));
  useEffect(() => {
    if (!whole || text.trim() || piece.leads || looked.current || !asker.ready) return;
    looked.current = true;
    look();
    // Runs once, when the model is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whole, asker.ready]);

  /* The line that comes closest is already in the box, for the writer to keep or change. */
  const closest = piece.asking?.closest ?? "";
  const filled = useRef(false);
  useEffect(() => {
    if (filled.current || locked || text.trim() || whole || !closest) return;
    filled.current = true;
    edit((p) => (p.claim.text.trim() ? p : setClaim(p, closest)));
  }, [closest, locked, text, whole, edit]);
  const has = (line: string) => text.toLowerCase().includes(line.toLowerCase().replace(/[.!]$/, ""));
  const offers = locked ? [] : whole ? (text.trim() ? [] : (piece.leads?.claims ?? [])) : closest && text.trim() && !has(closest) ? [closest] : [];

  const settle = () => {
    edit((p) => lockClaim(ready(p)));
    go("case");
  };
  const heading = locked ? "Your claim" : whole && !text.trim() ? "What is your draft's point?" : closest && text.trim() === closest ? "Is this your claim?" : "Your claim, in one sentence";

  return (
    <section className="one" data-target="claim">
      <h2 className="ask">{heading}</h2>
      {(asker.busy("leads") || (asker.problem("leads") && !piece.leads)) && (
        <div className="row"><AskButton asker={asker} name="leads" onAsk={look} working="Looking for the argument in your draft">Look for it again</AskButton></div>
      )}
      {offers.length > 0 && (
        <div className="offers">
          <p>{whole ? "These lines of yours come closest. Take one, or write it fresh." : "You have since said this."}</p>
          {offers.map((line) => (
            <button key={line} className="offer" onClick={() => edit((p) => setClaim(rememberClaim(p), line))}>
              <span>{line}</span> <span className="take">Use this line</span>
            </button>
          ))}
        </div>
      )}
      {failed && !locked && (
        <div className="fault" ref={arrived}>
          <strong>{FAILS[failed.id]}</strong>
          {failed.why && <p>{failed.why}</p>}
          {check?.question && <p className="asks">{check.question}</p>}
        </div>
      )}
      <Words
        look="claim"
        label="Your claim"
        hideLabel
        value={text}
        readOnly={locked}
        placeholder="What you want your reader to accept"
        onChange={(value) =>
          /* Once the writer changes the sentence, a line from before it is not news. */
          edit((p) => setClaim(p.asking?.closest ? { ...p, asking: { ...p.asking, closest: "" } } : p, value))
        }
      />
      <Words
        look="quiet"
        label="Who is it for?"
        value={piece.reader}
        silent
        placeholder="A person or a group you can picture"
        onChange={(reader) => edit((p) => ({ ...p, reader: reader.replace(/\n/g, " ") }))}
      />
      {passed && !locked && (
        <div className="judged" ref={arrived}><strong>That is a claim worth arguing.</strong></div>
      )}
      <div className="row">
        {locked ? (
          <>
            <button className="button strong" onClick={() => go("case")}>{piece.reasons.length ? "Go to the case" : "Build the case for it"}</button>
            <button className="button bare" onClick={() => edit(reopenClaim)}><LockOpen size={15} aria-hidden="true" /> Change it</button>
          </>
        ) : (
          <>
            {!passed && (
              <AskButton
                asker={asker}
                name="claim"
                act="claim"
                strong={!current}
                disabled={!text.trim() || current}
                working="Testing it"
                onAsk={() => {
                  edit(ready);
                  void asker.run(
                    "claim",
                    (ask, signal) => testClaim(ask, ready(piece), signal),
                    (claimCheck) => edit((p) => ({ ...p, claimCheck })),
                    ({ tests }) => (tests.every((t) => t.holds) ? "That is a claim worth arguing." : "Claim tested. There is one thing to look at."),
                  );
                }}
              >
                {check ? "Test it again" : "Test this claim"}
              </AskButton>
            )}
            {passed || (!asker.ready && !asker.loading) ? (
              <button className="button strong" disabled={!text.trim()} onClick={settle}>{piece.reasons.length ? "Use this claim" : "Build the case for it"}</button>
            ) : (
              check && <button className="button bare" disabled={!text.trim() || asker.busy("claim")} onClick={settle}>Use it as it is</button>
            )}
            {!passed && asker.ready && (
              <button className="button bare" onClick={() => talk(current ? check?.question : undefined)}>{current ? "Talk it through" : "Ask me more first"}</button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** What was said stays as it was said, until the writer asks to change it. */
function Said({ piece, edit }: StepProps) {
  const [changing, setChanging] = useState("");
  const past = piece.claim.past.filter((old) => old !== piece.claim.text.trim());
  if (!piece.talk.length && !past.length) return null;
  return (
    <details className="said">
      <summary>What you have said</summary>
      <ol>
        {[...piece.talk].reverse().map((turn) => (
          <li key={turn.id}>
            {changing === turn.id ? (
              <Words
                look="quiet"
                label={turn.question}
                value={turn.answer}
                onChange={(text) => edit((p) => ({ ...p, talk: p.talk.map((t) => (t.id === turn.id ? { ...t, answer: text } : t)) }))}
              />
            ) : (
              <>
                <span className="eyebrow">{turn.question}</span>
                <p dir="auto">{turn.answer}</p>
                <button className="link" onClick={() => setChanging(turn.id)}>Edit</button>
              </>
            )}
          </li>
        ))}
        {[...past].reverse().map((old) => (
          <li key={old}>
            <span className="eyebrow">An earlier claim</span>
            <p dir="auto">{old}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
