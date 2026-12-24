import { Lock, LockOpen } from "lucide-react";
import { lockClaim, reopenClaim, setClaim, type ClaimTest } from "../../model";
import { testClaim } from "../../partner";
import { AskButton, Says, Words } from "../fields";
import type { StepProps } from "../Room";

const NAMES: Record<ClaimTest["id"], string> = {
  arguable: "Someone could disagree",
  specific: "The words are pinned down",
  single: "It makes 1 claim",
  reader: "Your reader has a stake in it",
};

export function Claim({ piece, edit, asker, go }: StepProps) {
  const { text, locked, past } = piece.claim;
  const check = piece.claimCheck;
  const stale = check !== null && check.of !== text.trim();
  const answers = piece.talk.filter((t) => t.answer.trim());

  return (
    <div className="column">
      <h2>{locked ? "Your claim is locked" : "Say it in one sentence"}</h2>
      <Words
        look="claim"
        label="Your claim"
        hideLabel
        value={text}
        readOnly={locked}
        placeholder="The sentence the whole paper has to earn"
        onChange={(value) => edit((p) => setClaim(p, value))}
      />
      <div className="row">
        {locked ? (
          <>
            <button className="button strong" onClick={() => go("argue")}>Build the case for it</button>
            <button className="button bare" onClick={() => edit(reopenClaim)}><LockOpen size={15} aria-hidden="true" /> Reopen it</button>
          </>
        ) : (
          <>
            <AskButton
              asker={asker}
              name="claim"
              strong={!check || stale}
              disabled={!text.trim()}
              working="Testing it"
              onAsk={() => void asker.run("claim", (ask, signal) => testClaim(ask, piece, signal), (claimCheck) => edit((p) => ({ ...p, claimCheck })))}
            >
              {check ? "Test it again" : "Test this claim"}
            </AskButton>
            <button className="button" disabled={!text.trim()} onClick={() => edit(lockClaim)}><Lock size={15} aria-hidden="true" /> Lock it</button>
          </>
        )}
      </div>

      {check && !locked && (
        <section className={stale ? "tests stale" : "tests"}>
          {stale && <p className="fine">These results are about the claim before your last edit.</p>}
          <dl>
            {check.tests.map((t) => (
              <div key={t.id}>
                <dt>{NAMES[t.id]} <span className={t.holds ? "holds" : "notyet"}>{t.holds ? "Holds" : "Not yet"}</span></dt>
                <dd>{t.why}</dd>
              </div>
            ))}
          </dl>
          <Says>{check.question}</Says>
        </section>
      )}

      {!locked && answers.length > 0 && (
        <section className="said">
          <h3>What you have said</h3>
          <ul className="lines">
            {answers.map((t) => <li key={t.id}>{t.answer}</li>)}
          </ul>
        </section>
      )}
      {past.length > 0 && (
        <section className="said">
          <h3>Earlier versions of the claim</h3>
          <ul className="lines">{past.map((old, i) => <li key={i}>{old}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
