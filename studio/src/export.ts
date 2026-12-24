import { findQuote } from "./guard";
import { draftText, onPage, ownWords, type Piece, type Source } from "./model";

/** Sources worth listing: kept by the writer, for a reason that is in the paper. One that cuts against them is listed only if the draft names it. */
export function sourcesOf(piece: Piece): Source[] {
  const seen = new Set<string>();
  const text = draftText(piece);
  const names = (site: string) => text.split(/[^\w.-]+|\.(?=\s|$)/).some((word) => word.replace(/^www\./, "") === site);
  const host = (url: string) => url.replace(/^https:\/\/(www\.)?/, "").split("/")[0];
  return piece.reasons
    .flatMap((r) => r.sources)
    .filter((s) => s.bearing === "supports" || findQuote(text, s.title) || names(host(s.url)))
    .filter((s) => (seen.has(s.url) ? false : (seen.add(s.url), true)));
}

/** The writer hits return once between paragraphs as often as twice. Both mean a new paragraph, except inside a list, quote or table. */
export const paragraphs = (text: string): string[] => {
  const out: string[] = [];
  let listing = false;
  for (const row of text.trim().split("\n")) {
    if (!row.trim()) {
      listing = false;
      continue;
    }
    const item = /^\s*(([-*+>]|\d+[.)])\s|\|)/.test(row);
    if (item && listing) out[out.length - 1] += `\n${row.trimEnd()}`;
    else out.push(row.trimEnd());
    listing = item;
  }
  return out;
};

export type Block = { kind: "title" | "heading" | "text"; text: string } | { kind: "sources"; sources: Source[] };

/** The finished paper, piece by piece. The preview and the file are both made from this. */
export function blocks(piece: Piece): Block[] {
  const out: Block[] = [];
  if (piece.title.trim()) out.push({ kind: "title", text: piece.title.trim() });
  for (const section of piece.sections) {
    if (!onPage(section)) continue;
    if (section.heading.trim()) out.push({ kind: "heading", text: section.heading.trim() });
    for (const text of paragraphs(section.text)) out.push({ kind: "text", text });
  }
  const sources = sourcesOf(piece);
  if (sources.length && draftText(piece)) out.push({ kind: "sources", sources });
  return out;
}

export function toMarkdown(piece: Piece): string {
  const link = (s: Source) => `- [${s.title.replace(/[[\]<>]/g, "")}](${s.url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
  const parts = blocks(piece).map((b) => {
    if (b.kind === "title") return `# ${b.text}`;
    if (b.kind === "heading") return `## ${b.text}`;
    if (b.kind === "sources") return `## Sources\n\n${b.sources.map(link).join("\n")}`;
    return b.text;
  });
  return parts.length ? `${parts.join("\n\n")}\n` : "";
}

/** Every word the writer would lose, for when a paper can't be saved. */
export const everything = (piece: Piece): string =>
  [toMarkdown(piece), "## Not on the page", ownWords({ ...piece, title: "", sections: [] }), piece.answering].filter(Boolean).join("\n\n");

export function fileName(piece: Piece): string {
  const slug = (piece.title || piece.claim.text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^(.{0,60})(-.*)?$/, "$1");
  return `${slug || "paper"}.md`;
}
