/**
 * Two promises Topos makes are kept here, in code:
 * a note always points at words the writer really wrote,
 * and Topos never offers wording for the paper.
 */

const fold = (ch: string): string =>
  /[\u2018\u2019\u201B]/.test(ch) ? "'" : /[\u201C\u201D]/.test(ch) ? '"' : /[\u2013\u2014]/.test(ch) ? "-" : ch.toLowerCase();

/** Case, curly quotes and runs of whitespace don't count. `at` maps each folded character back to the text. */
function flatten(text: string): { flat: string; at: number[] } {
  let flat = "";
  const at: number[] = [];
  let gap = false;
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) {
      gap = flat.length > 0;
      continue;
    }
    if (gap) {
      flat += " ";
      at.push(i - 1);
      gap = false;
    }
    for (const ch of fold(text[i])) {
      flat += ch;
      at.push(i);
    }
  }
  return { flat, at };
}

export interface Span {
  from: number;
  to: number;
}

/** Where a quote sits in a text. The model may wrap a quote in marks or trail off with dots, so try it bare too. */
export function findQuote(text: string, quote: string): Span | null {
  const bare = quote.trim().replace(/^["“]+|["”]+$/g, "").replace(/(…|\.\.\.)$/, "");
  return locate(text, quote.trim()) ?? locate(text, bare);
}

function locate(text: string, quote: string): Span | null {
  const needle = flatten(quote).flat;
  if (needle.length < 3) return null;
  const { flat, at } = flatten(text);
  const start = flat.indexOf(needle);
  if (start < 0) return null;
  return { from: at[start], to: at[start + needle.length - 1] + 1 };
}

const OFFERS = [
  /\b(you|we) (could|can|might|may|should) (write|say|phrase|word|put it|open with|start with|try)\b[^?]*[:"“]/i,
  /\b(try|consider) (writing|saying|rephrasing|rewording|something like|this)\b/i,
  /\b(rewrite|rephrase|reword|recast) (it|this|that|the \w+)?\s*(as|to|like)\b/i,
  /\b(change|replace|swap) .{0,80}\b(to|with|for)\s*[:"“]/i,
  /\bhow about\s*[:"“]/i,
  /\bhere(?:'s|’s| is) (a|an|one|my) (\w+ )?(version|draft|rewrite|sentence|paragraph|opening|way to (say|write|put|phrase))\b/i,
  /\b(suggested|possible|better|revised|sample) (wording|rewrite|phrasing|sentence|version|opening)\s*:/i,
  /\bfor example,? (write|say)\b/i,
];

const quoted = (text: string): string[] =>
  [...text.matchAll(/"([^"]+)"|“([^”]+)”/g)].map((m) => m[1] ?? m[2]).filter((q) => q.trim().split(/\s+/).length >= 5);

/** True when a reply hands the writer wording: a rewrite, or a quoted sentence they never wrote. */
export function offersWording(reply: string, own: string): boolean {
  if (OFFERS.some((pattern) => pattern.test(reply))) return true;
  return quoted(reply).some((q) => findQuote(own, q.replace(/[.,;:!?]+$/, "")) === null);
}
