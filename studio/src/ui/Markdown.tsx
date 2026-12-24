import { Fragment, type ReactNode } from "react";

/**
 * Shows the Markdown a paper uses: headings, bold, italic, lists, tables, links, quotes, paragraphs.
 * It only ever builds React elements, so HTML in the text shows as text. Only https links become links.
 * As in export.ts, every new line starts a paragraph.
 */
export function Markdown({ text }: { text: string }) {
  return <>{parse(text).map((block, i) => <Fragment key={i}>{show(block)}</Fragment>)}</>;
}

interface Item {
  indent: number;
  ordered: boolean;
  start: number;
  text: string;
}
type Block = { kind: "heading"; level: number; text: string } | { kind: "text"; text: string } | { kind: "quote"; lines: string[] } | { kind: "list"; items: Item[] } | { kind: "table"; rows: string[][] };

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.split(/\r?\n/)) {
    const last = blocks[blocks.length - 1];
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    const quote = /^\s*>\s?(.*)$/.exec(line);
    const item = /^(\s*)([-*+]|(\d{1,9})[.)])\s+(.+)$/.exec(line);
    if (!line.trim()) continue;
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      if (last?.kind !== "table") blocks.push({ kind: "table", rows: [cells] });
      else if (!cells.every((c) => /^:?-+:?$/.test(c))) last.rows.push(cells);
      continue;
    }
    if (heading) blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
    else if (quote) {
      if (last?.kind === "quote") last.lines.push(quote[1]);
      else blocks.push({ kind: "quote", lines: [quote[1]] });
    } else if (item) {
      const next = { indent: item[1].replace(/\t/g, "    ").length, ordered: item[3] !== undefined, start: Number(item[3] ?? 1), text: item[4] };
      if (last?.kind === "list" && (next.indent > last.items[0].indent || next.ordered === last.items[0].ordered)) last.items.push(next);
      else blocks.push({ kind: "list", items: [next] });
    } else blocks.push({ kind: "text", text: line.trim() });
  }
  return blocks;
}

function show(block: Block): ReactNode {
  switch (block.kind) {
    case "heading": {
      const Tag = `h${block.level}` as "h1";
      return <Tag dir="auto">{inline(block.text)}</Tag>;
    }
    case "quote":
      return <blockquote dir="auto"><Markdown text={block.lines.join("\n")} /></blockquote>;
    case "list":
      return list(block.items);
    case "table": {
      const [head, ...rows] = block.rows;
      return (
        <table>
          <thead><tr>{head.map((c, i) => <th key={i} dir="auto">{inline(c)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} dir="auto">{inline(c)}</td>)}</tr>)}</tbody>
        </table>
      );
    }
    case "text":
      return <p dir="auto">{inline(block.text)}</p>;
  }
}

/** Items indented further than the first belong to the item above them. */
function list(items: Item[]): ReactNode {
  const [first] = items;
  const groups: { item: Item; under: Item[] }[] = [];
  for (const item of items) {
    if (item.indent > first.indent) groups[groups.length - 1].under.push(item);
    else groups.push({ item, under: [] });
  }
  const rows = groups.map(({ item, under }, i) => (
    <li key={i} dir="auto">
      {inline(item.text)}
      {under.length > 0 && list(under)}
    </li>
  ));
  return first.ordered ? <ol start={first.start === 1 ? undefined : first.start}>{rows}</ol> : <ul>{rows}</ul>;
}

/* In order: [label](address), **bold**, *italic*, _italic_, ~~struck out~~. */
const MARKS = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(([^()\s]+)\)|\*\*(\S|\S.*?\S)\*\*(?!\*)|\*([^\s*]|[^\s*].*?[^\s*])\*(?!\*)|\b_([^\s_]|[^\s_].*?[^\s_])_\b|~~(\S|\S.*?\S)~~/;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  for (let m = MARKS.exec(rest); m; m = MARKS.exec(rest)) {
    const [whole, label, address, bold, starred, scored, struck] = m;
    if (m.index) out.push(rest.slice(0, m.index));
    const key = out.length;
    if (label !== undefined) {
      const href = secure(address);
      out.push(href ? <a key={key} href={href} target="_blank" rel="noreferrer">{inline(label)}</a> : <Fragment key={key}>{inline(label)}</Fragment>);
    } else if (bold !== undefined) out.push(<strong key={key}>{inline(bold)}</strong>);
    else if (struck !== undefined) out.push(<del key={key}>{inline(struck)}</del>);
    else out.push(<em key={key}>{inline(starred ?? scored)}</em>);
    rest = rest.slice(m.index + whole.length);
  }
  if (rest) out.push(rest);
  return out;
}

function secure(address: string): string | null {
  try {
    const url = new URL(address);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
