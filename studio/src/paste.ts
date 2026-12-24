/**
 * Turns copied text/html into Markdown: headings, bold, italic, struck out, lists, tables, links, quotes, paragraphs.
 * Styles are ignored, except the few that are the only record of structure:
 * weight and slant (Google Docs) and `mso-list` (Word).
 * Literal Markdown in the copied text is kept as typed. Returns "" when there is nothing to paste.
 */

interface Marks {
  bold: boolean;
  italic: boolean;
  struck: boolean;
  href: string;
}
interface Run extends Marks {
  text: string;
}
interface Block {
  text: string;
  item: boolean;
}
interface Context extends Marks {
  /** Goes before each block, such as "## " or "> ". */
  prefix: string;
  /** Lists this deep. 0 is outside any list. */
  depth: number;
  pre: boolean;
}

const BLOCKS = new Set("P DIV H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE TABLE TR SECTION ARTICLE HEADER FOOTER MAIN ASIDE NAV FIGURE FIGCAPTION DL DT DD HR".split(" "));
const SKIPPED = new Set("STYLE SCRIPT TITLE TEMPLATE NOSCRIPT SVG IMG BUTTON SELECT TEXTAREA IFRAME OBJECT VIDEO AUDIO".split(" "));
const INDENT = "    ";

export function htmlToMarkdown(html: string): string {
  const out: Block[] = [];
  let runs: Run[] = [];
  /** The list item being read. Its marker is used once, and later text in it joins the same line. */
  let item: { marker: string; block: Block | null } | null = null;

  const flush = (prefix: string) => {
    const text = write(runs);
    runs = [];
    if (!text) return;
    if (item?.block) {
      item.block.text += ` ${flat(text)}`;
      return;
    }
    const block = item
      ? { text: prefix + item.marker + flat(text), item: true }
      : { text: prefix + (/#/.test(prefix) ? flat(text) : text.replace(/\n/g, `\n${prefix}`)), item: false };
    if (item) item.block = block;
    out.push(block);
  };

  const walk = (node: Node, at: Context): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.nodeValue ?? "";
      runs.push({ ...marks(at), text: at.pre ? raw : raw.replace(/\s+/g, " ") });
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName.toUpperCase();
    const style = node.getAttribute("style") ?? "";
    if (SKIPPED.has(tag) || /mso-list:\s*ignore|display:\s*none/i.test(style)) return;
    if (tag === "BR") {
      runs.push({ bold: false, italic: false, struck: false, href: "", text: "\n" });
      return;
    }

    const inside = dress(node, tag, style, at);
    const children = (context = inside) => node.childNodes.forEach((child) => walk(child, context));
    if (!BLOCKS.has(tag)) {
      children();
      if (tag === "TD" || tag === "TH") runs.push({ ...marks(at), text: " " });
      return;
    }

    flush(at.prefix);
    const outer = item;
    const rows = tag === "TABLE" && !item ? table(node as HTMLTableElement) : null;
    if (rows) {
      out.push({ text: rows, item: false });
      return;
    }
    const level = heading(node, tag);
    const word = /mso-list:[^;]*level(\d)/i.exec(style);
    if (tag === "UL" || tag === "OL") {
      let n = Number(node.getAttribute("start")) || 1;
      for (const child of node.childNodes) {
        /* Google Docs puts a nested list beside its item, not inside it. */
        if (!(child instanceof Element) || child.tagName !== "LI") {
          walk(child, { ...inside, depth: at.depth + 1 });
          continue;
        }
        flush(at.prefix);
        item = { marker: INDENT.repeat(at.depth) + (tag === "OL" ? `${n++}. ` : "- "), block: null };
        walk(child, { ...inside, depth: at.depth + 1 });
        flush(at.prefix);
        item = null;
      }
    } else if (word && !level) {
      const bullet = [...node.querySelectorAll("[style]")].find((el) => /mso-list:\s*ignore/i.test(el.getAttribute("style") ?? ""));
      const sign = bullet?.textContent?.trim() ?? "";
      const marker = /^\w+[.)]/.test(sign) ? `${parseInt(sign, 10) || 1}. ` : "- ";
      item = { marker: INDENT.repeat(Number(word[1]) - 1) + marker, block: null };
      children();
      flush(at.prefix);
    } else if (level && !item) {
      children({ ...inside, prefix: `${at.prefix}${"#".repeat(level)} ` });
      flush(`${at.prefix}${"#".repeat(level)} `);
    } else if (tag === "BLOCKQUOTE" && !item) {
      children({ ...inside, prefix: `${at.prefix}> ` });
      flush(`${at.prefix}> `);
    } else {
      children();
      flush(at.prefix);
    }
    item = outer;
  };

  const { body } = new DOMParser().parseFromString(html, "text/html");
  body.childNodes.forEach((child) => walk(child, { bold: false, italic: false, struck: false, href: "", prefix: "", depth: 0, pre: false }));
  flush("");
  return out.map((b, i) => (i === 0 ? "" : b.item && out[i - 1].item ? "\n" : "\n\n") + b.text).join("");
}

/** A real table becomes a Markdown one. A table used only to lay a page out, or with tables inside, is read as plain text. */
function table(node: HTMLTableElement): string | null {
  const rows = [...node.rows].map((row) => [...row.cells].map((cell) => flat(htmlToMarkdown(cell.innerHTML).replace(/^#+\s*/gm, "")).replace(/\|/g, "\\|").trim()));
  const width = Math.max(0, ...rows.map((r) => r.length));
  if (rows.length < 2 || width < 2 || node.querySelector("table")) return null;
  const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
  return [line(rows[0]), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n");
}

const flat = (text: string): string => text.replace(/\s*\n\s*/g, " ");
const marks = ({ bold, italic, struck, href }: Marks): Marks => ({ bold, italic, struck, href });

function heading(node: Element, tag: string): number {
  if (/^H[1-6]$/.test(tag)) return Number(tag[1]);
  return node.classList.contains("MsoTitle") ? 1 : 0;
}

/** What an element adds to the words inside it. An explicit weight beats the tag, which undoes Google's <b> wrapper. */
function dress(node: Element, tag: string, style: string, at: Context): Context {
  const weight = /(?:^|[;\s])font-weight:\s*(\w+)/i.exec(style)?.[1].toLowerCase();
  const slant = /(?:^|[;\s])font-style:\s*(\w+)/i.exec(style)?.[1].toLowerCase();
  const link = tag === "A" ? (node.getAttribute("href") ?? "") : "";
  return {
    ...at,
    bold: !heading(node, tag) && !at.prefix.includes("#") && (weight ? weight === "bold" || Number(weight) >= 600 : at.bold || tag === "B" || tag === "STRONG"),
    italic: slant ? slant !== "normal" : at.italic || tag === "I" || tag === "EM",
    struck: at.struck || tag === "S" || tag === "STRIKE" || tag === "DEL" || /text-decoration[\w-]*:[^;]*line-through/i.test(style),
    href: /^https?:\/\//i.test(link) ? link.replace(/[()\s]/g, encode) : at.href,
    pre: at.pre || tag === "PRE" || /white-space:\s*(pre|break-spaces)/i.test(style),
  };
}
const encode = (ch: string): string => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`;

/** Runs that share a mark are wrapped once, so split spans never give "**a****b**". */
function write(runs: Run[]): string {
  const group = (list: Run[], keys: (keyof Marks)[]): string => {
    const [key, ...rest] = keys;
    if (!key) return list.map((r) => r.text).join("");
    let text = "";
    for (let i = 0, end = 0; i < list.length; i = end) {
      const value = list[i][key];
      for (end = i; end < list.length && list[end][key] === value; ) end++;
      const inner = group(list.slice(i, end), rest);
      text += value ? wrap(inner, key === "href" ? `[|](${String(value)})` : key === "bold" ? "**|**" : key === "struck" ? "~~|~~" : "*|*") : inner;
    }
    return text;
  };
  return group(runs, ["href", "struck", "bold", "italic"])
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n\n")
    .trim();
}

/** Marks must touch the words they wrap, so outer spaces move outside. */
function wrap(text: string, around: string): string {
  const core = text.trim();
  if (!core) return text;
  const [before, after] = around.split("|");
  const start = text.indexOf(core);
  return text.slice(0, start) + before + core + after + text.slice(start + core.length);
}
