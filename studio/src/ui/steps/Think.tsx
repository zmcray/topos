import { useEffect, useRef, useState } from "react";
import { newId, setClaim } from "../../model";
import { houseQuestion, interview } from "../../partner";
import { AskButton, Words } from "../fields";
import type { StepProps } from "../Room";

/** A conversation that pulls the argument out of the writer, one question at a time. */
export function Think({ piece, edit, asker, go }: StepProps) {
  const asked = piece.asking;
  const [skipped, setSkipped] = useState<string[]>([]);
  const [answer, setAnswer] = useState("");
  const question = asked?.question ?? "";
  const builtIn = (now = piece, passed = skipped) =>
    edit((p) => ({ ...p, asking: { question: houseQuestion(now, passed), ready: false, closest: "" } }));

  /* `add` is the answer that was just given, which the model must see. */
  const askNext = (passed: string[], add?: { question: string; answer: string }) => {
    const now = add ? { ...piece, talk: [...piece.talk, { id: "new", ...add }] } : piece;
    if (!asker.ready) {
      builtIn(now, passed);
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
    const words = answer.trim();
    if (!words || !question) return;
    const turn = { question, answer: words };
    edit((p) => ({ ...p, talk: [...p.talk, { id: newId(), ...turn }], asking: null }));
    setAnswer("");
    setSkipped([]);
    askNext([], turn);
  };

  const skip = () => {
    const passed = [...skipped, question];
    setSkipped(passed);
    askNext(passed);
  };

  const enough = asked?.ready || piece.talk.filter((t) => t.answer.trim()).length >= 3;
  const thinking = asker.busy === "interview";

  return (
    <div className="column">
      <section className="question" aria-live="polite">
        {question ? (
          <>
            <h2>{question}</h2>
            <Words label={question} hideLabel value={answer} onChange={setAnswer} onDone={give} placeholder="Answer the way you would out loud" autoFocus />
            <div className="row">
              <button className="button strong" onClick={give} disabled={!answer.trim()}>Answer</button>
              <button className="button bare" onClick={skip} disabled={thinking}>Ask me something else</button>
            </div>
          </>
        ) : (
          <>
            <h2 className="soft">{thinking || asker.loading ? "Reading what you said" : "There is more in this"}</h2>
            {asker.ready || asker.loading ? (
              <AskButton asker={asker} name="interview" strong onAsk={() => askNext(skipped)} working="Finding the question">
                Ask me a question
              </AskButton>
            ) : (
              <button className="button strong" onClick={() => askNext(skipped)}>Ask me a question</button>
            )}
            {asker.problem?.key === "interview" && asker.ready && (
              <button className="button bare" onClick={() => builtIn()}>Use a built-in question</button>
            )}
          </>
        )}
      </section>

      {enough && !piece.claim.text.trim() && (
        <aside className="ready">
          <p>
            {asked?.closest
              ? "You have said something people could argue with. This line of yours comes closest to a claim:"
              : "You have enough to try a claim. You can come back here whenever you like."}
          </p>
          {asked?.closest && <blockquote>{asked.closest}</blockquote>}
          <div className="row">
            {asked?.closest && (
              <button
                className="button"
                onClick={() => {
                  const line = asked.closest;
                  edit((p) => setClaim(p, line));
                  go("claim");
                }}
              >
                Start the claim from this line
              </button>
            )}
            <button className="button bare" onClick={() => go("claim")}>Write the claim fresh</button>
          </div>
        </aside>
      )}

      <section className="said">
        <h3>What you have said</h3>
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
        <label className="line">
          <span>Who needs to hear it?</span>
          <input
            value={piece.reader}
            placeholder="A person or a group you can picture"
            onChange={(e) => edit((p) => ({ ...p, reader: e.target.value }))}
          />
        </label>
      </section>
    </div>
  );
}
