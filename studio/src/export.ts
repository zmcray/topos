import type { Piece, Source } from "./model";

export function sourcesOf(piece: Piece): Source[] {
  const seen = new Set<string>();
  return piece.reasons
    .flatMap((r) => r.sources)
    .filter((s) => (seen.has(s.url) ? false : (seen.add(s.url), true)));
}

export function toMarkdown(piece: Piece): string {
  const parts: string[] = [];
  if (piece.title.trim()) parts.push(`# ${piece.title.trim()}`);
  for (const section of piece.sections) {
    if (!section.text.trim()) continue;
    if (section.heading.trim()) parts.push(`## ${section.heading.trim()}`);
    parts.push(section.text.trim());
  }
  const sources = sourcesOf(piece);
  if (sources.length) {
    parts.push("## Sources");
    parts.push(sources.map((s) => `- [${s.title.replace(/[[\]]/g, "")}](${s.url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`).join("\n"));
  }
  return parts.length ? `${parts.join("\n\n")}\n` : "";
}

export function fileName(piece: Piece): string {
  const slug = (piece.title || piece.claim.text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${slug || "paper"}.md`;
}
