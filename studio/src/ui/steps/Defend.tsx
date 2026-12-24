import { draftText, placeWords, wordCount, type Attack } from "../../model";
import { takeOtherSide } from "../../partner";
import { sectionName } from "../../path";
import { AskButton, Says, Words } from "../fields";
import type { StepProps } from "../Room";
import { ClaimLine } from "./Argue";

const CLOSED: Record<Exclude<Attack["state"], "open">, string> = {
  answered: "Answered",
  conceded: "You let this one stand",
};

export function Defend({ piece, edit, asker, go }: StepProps) {
  const thin = wordCount(draftText(piece)) < 60;
  const set = (id: string, change: Partial<Attack>) =>
    edit((p) => ({ ...p, attacks: p.attacks.map((a) => (a.id === id ? { ...a, ...change } : a)) }));

  return (
    <div className="column">
      <ClaimLine piece={piece} go={go} />
      <h2>{piece.attacks.length ? "They say you are wrong" : "Hear it from someone who disagrees"}</h2>
      {!piece.attacks.length && (
        <p className="lead">
          {thin
            ? "There isn't enough on the page to attack yet. Write a little more first."
            : "Topos takes the other side, makes the strongest case it can, and goes after the sentences that leave you most exposed. Better here than in print."}
        </p>
      )}
      {piece.opposition && <Says label="Your opponent">{piece.opposition}</Says>}

      <ol className="attacks">
        {piece.attacks.map((attack) => {
          const section = piece.sections.find((s) => s.id === attack.sectionId);
          return (
            <li key={attack.id} data-target={attack.id} className={attack.state}>
              <blockquote>{attack.quote}</blockquote>
              <p className="hit">{attack.text}</p>
              {attack.state === "open" ? (
                <>
                  <Words label="What do you say back?" value={attack.reply} onChange={(reply) => set(attack.id, { reply })} />
                  <div className="row">
                    {section && (
                      <button
                        className="button strong"
                        disabled={!attack.reply.trim()}
                        onClick={() =>
                          edit((p) => {
                            const placed = placeWords(p, section.id, attack.reply);
                            return { ...placed, attacks: placed.attacks.map((a) => (a.id === attack.id ? { ...a, state: "answered" } : a)) };
                          })
                        }
                      >
                        Put my answer in the paper
                      </button>
                    )}
                    <button className="button" onClick={() => set(attack.id, { state: "answered" })}>I fixed it in the draft</button>
                    <button className="button bare" onClick={() => set(attack.id, { state: "conceded" })}>Let it stand</button>
                  </div>
                  {section && (
                    <button className="link" onClick={() => go("draft", section.id)}>Open this part of the draft: {sectionName(piece, section)}</button>
                  )}
                </>
              ) : (
                <p className="fine">
                  {CLOSED[attack.state]}. <button className="link" onClick={() => set(attack.id, { state: "open" })}>Take it up again</button>
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <div className="row">
        <AskButton
          asker={asker}
          name="defend"
          strong={!piece.attacks.length}
          disabled={thin}
          working="Building the case against you"
          onAsk={() =>
            void asker.run("defend", (ask, signal) => takeOtherSide(ask, piece, signal), ({ opposition, attacks }) =>
              edit((p) => ({ ...p, opposition, attacks: [...p.attacks.filter((a) => a.state !== "open" || a.reply.trim()), ...attacks] })),
            )
          }
        >
          {piece.attacks.length ? "Attack it again" : "Take the other side"}
        </AskButton>
        {thin && <button className="button" onClick={() => go("draft")}>Go to the draft</button>}
      </div>
    </div>
  );
}
