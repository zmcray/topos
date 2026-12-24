import { Words } from "./fields";
import type { StepProps } from "./Room";

/** Questions the writer has put aside. Topos has stopped asking them. */
export function FindOut({ piece, edit }: Pick<StepProps, "piece" | "edit">) {
  if (!piece.unknowns.length) return null;
  const open = piece.unknowns.some((u) => !u.found.trim());
  return (
    <section className="findout">
      <h3>To find out</h3>
      {open && <p className="fine">You said you don't know these yet. Topos won't ask again. A paper can also say so plainly.</p>}
      {piece.unknowns.map((u) => (
        <div key={u.id}>
          <Words
            label={u.question}
            value={u.found}
            silent
            placeholder="When you know, put it here"
            onChange={(found) => edit((p) => ({ ...p, unknowns: p.unknowns.map((x) => (x.id === u.id ? { ...x, found } : x)) }))}
          />
          {!u.found.trim() && <button className="link" onClick={() => edit((p) => ({ ...p, unknowns: p.unknowns.filter((x) => x.id !== u.id) }))}>I don't need this</button>}
        </div>
      ))}
    </section>
  );
}
