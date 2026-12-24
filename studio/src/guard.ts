/**
 * Two promises Topos makes are kept here, in code:
 * a note always points at words the writer really wrote,
 * and Topos never offers wording for the paper.
 */

const fold = (ch: string): string =>
  /[\u2018\u2019\u201B]/.test(ch) ? "'" : /[\u201C\u201D]/.test(ch) ? '"' : /[\u2013\u2014]/.test(ch) ? "-" : ch.toLowerCase();

interface Flat {
  flat: string;
  at: number[];
}

/** Case, curly quotes and runs of whitespace don't count. `at` maps each folded character back to the text. */
function flatten(text: string): Flat {
  let flat = "";
  const at: number[] = [];
  let gap = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Plain letters skip the patterns: this runs over the whole paper on every key.
    const plain = code < 128;
    if (plain ? code === 32 || (code > 8 && code < 14) : /\s/.test(text[i])) {
      gap = flat.length > 0;
      continue;
    }
    if (gap) {
      flat += " ";
      at.push(i - 1);
      gap = false;
    }
    if (plain) {
      flat += code > 64 && code < 91 ? String.fromCharCode(code + 32) : text[i];
      at.push(i);
    } else {
      for (const ch of fold(text[i])) {
        flat += ch;
        at.push(i);
      }
    }
  }
  return { flat, at };
}

/** The last few texts searched. One key looks up every note in the same page, so it is flattened once. */
const KEPT = 8;
const kept = new Map<string, Flat>();
function flattened(text: string): Flat {
  const found = kept.get(text) ?? flatten(text);
  kept.delete(text);
  kept.set(text, found);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
  return found;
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
  const { flat, at } = flattened(text);
  const start = flat.indexOf(needle);
  if (start < 0) return null;
  return { from: at[start], to: at[start + needle.length - 1] + 1 };
}

/** Openers that hand over wording, unless what follows is itself a question. */
const LEADS = [
  /\b(?:you|we) (?:could|can|might|may|should) (?:write|say|phrase|word|put it|open with|start with|try)\b(?! (?:this|that|the same) (?:of|about))[^?:]*:/gi,
  /\b(?:try|consider)(?: this| something like)?\s*:/gi,
  /\b(?:how about|perhaps|maybe|something like)\s*:/gi,
  /\bhere(?:'s|’s| is) (?:a|an|one|my) (?:\w+ )?(?:version|draft|rewrite|opening|way to (?:say|write|put|phrase))\b[^:?]*:/gi,
];
/** Asking for a count or a date in place of a word is a fair question, not wording. */
const NOT_ASKING = String.raw`(?! (?:an?|the|your) (?:\w+ )?(?:count|number|figure|date|name|case|example|source|measure)\b)`;
const OFFERS = [
  /\btry (?:writing|saying|rephrasing|rewording)\b/i,
  /(?:^|[.!?:;,]\s+|\byou (?:could|can|might|may|should) )(?:say|write|claim|argue) instead\b(?!\s*\?)/i,
  /\b(?:rewrite|rephrase|reword|recast) (?:it|this|that|the \w+)?\s*(?:as|to|like|so)\b/i,
  new RegExp(String.raw`\b(?:change|replace|swap|drop) ["“][^"”]+["”] (?:to|with|for|and use)\b${NOT_ASKING}`, "i"),
  new RegExp(String.raw`\binstead of ["“][^"”]+["”],? (?:use|say|write|try)\b${NOT_ASKING}`, "i"),
  /\b(?:tighter|stronger|sharper|better|clearer) (?:claim|version|line|sentence) (?:is|would be)\b/i,
  /\b(?:stronger|better|sharper|clearer) (?:as|if it (?:said|read))\b/i,
  /\bwhat if (?:you (?:said|wrote|began|opened|started|claimed|argued)\b|the (?:claim|sentence|line) (?:were|was|said|read)(?: that\b|\s*[:"“]))/i,
  /\b(?:suggested|possible|better|revised|sample) (?:wording|rewrite|phrasing|sentence|version|opening)\s*:/i,
  /\bfor example,? (?:write|say)\b/i,
  // An outline: a list, numbered paragraphs, blanks to fill, or an order to put things in.
  /^\s*(?:>|[-*•]|\d+[.)])\s/m,
  /\b1[.)] .*\b2[.)] |_{3,}|\bparagraph one\b|\ban outline\b/i,
  /(?:^|[.!?]\s+)(?:begin|start|open|lead|move)\b[^?]*\bthen\b/i,
];
const A_QUESTION = /^\s*["“]?(?:(?:so|and|but) )?(?:who|whose|what|when|where|which|why|how|is|are|was|were|do|does|did|can|could|would|will|has|have|should)\b[^.!]*\?/i;

/** Dashes and commas are the same pause, and quote marks inside a quote may be of either kind. */
const pauses = (text: string): string =>
  text
    .replace(/(\d)\u2013(?=\d)/g, "$1-")
    .replace(/\s*[\u2013\u2014,]\s*|\s+-+\s+/g, ", ")
    .replace(/["“”‘’]/g, "'");

const foreign = (quote: string, own: string): boolean =>
  quote
    .split(/\s*(?:…|\.\.\.)\s*/)
    .filter((part) => part.trim())
    .some((part) => findQuote(own, pauses(part).replace(/[.,;:!?]+\s*$/, "")) === null);

const QUOTED = /"([^"]+)"|“([^”]+)”|«([^»]+)»|`([^`]+)`|(?<!\w)['‘]((?:[^'’"“”]|['’](?=\w))+)['’](?!\w)/g;
/** A question in someone else's mouth is not wording for the paper. */
const ASKED = /\b(?:ask|asks|asked|asking|wonder|wonders|question|questions)\b[^.?!]*$/i;

/**
 * True when a reply hands the writer wording: a rewrite, an outline, or quoted words they never wrote.
 * A field that is meant to ask (`asking`) and holds no question is a statement about their subject, so it goes too.
 */
export function offersWording(reply: string, own: string, asking = false): boolean {
  if (asking && !reply.includes("?")) return true;
  if (OFFERS.some((pattern) => pattern.test(reply))) return true;
  if (LEADS.some((lead) => [...reply.matchAll(lead)].some((m) => !A_QUESTION.test(reply.slice(m.index + m[0].length))))) return true;
  const words = pauses(own);
  return [...reply.matchAll(QUOTED)].some((m) => {
    const quote = m.slice(1).find(Boolean) ?? "";
    if (quote.trim().split(/\s+/).length < 2) return false;
    if (/\?\s*$/.test(quote) && ASKED.test(reply.slice(0, m.index))) return false;
    return foreign(quote, words);
  });
}
