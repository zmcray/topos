import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Markdown } from "../../studio/src/ui/Markdown";
import { htmlToMarkdown } from "../../studio/src/paste";

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />).replace(/ dir="auto"/g, "").replace(/ target="_blank" rel="noreferrer"/g, "");

test("blocks", () => {
  expect(html("# T\n\n## H\none\ntwo\n\n> q\n> r")).toBe("<h1>T</h1><h2>H</h2><p>one</p><p>two</p><blockquote><p>q</p><p>r</p></blockquote>");
  expect(html("- a\n    1. b\n    2. c\n- d\n\n3. e")).toBe('<ul><li>a<ol><li>b</li><li>c</li></ol></li><li>d</li></ul><ol start="3"><li>e</li></ol>');
});

test("marks", () => {
  expect(html("**a *b*** and ***c*** and _d_")).toBe("<p><strong>a <em>b</em></strong> and <strong><em>c</em></strong> and <em>d</em></p>");
  expect(html("[a **b**](https://x.org/a_b_c)")).toBe('<p><a href="https://x.org/a_b_c">a <strong>b</strong></a></p>');
  for (const plain of ["5 * 3 * 2", "snake_case_name", "**open", "#hashtag", "[1] (see)"]) expect(html(plain)).toBe(`<p>${plain}</p>`);
});

test("safe", () => {
  expect(html("<img src=x onerror=bad()>")).toBe("<p>&lt;img src=x onerror=bad()&gt;</p>");
  for (const url of ["javascript:bad", "http://x.org", "data:text/html,x", "/here"]) expect(html(`[text](${url})`)).toBe("<p>text</p>");
});

test("hostile input stays quick", () => {
  const start = performance.now();
  for (const bit of ["**a ", "*a ", "[a", "_a "]) html(bit.repeat(2000));
  expect(performance.now() - start).toBeLessThan(1000);
});

test("what is pasted is what is shown", () => {
  const source = '<h2>H</h2><p>a <strong>b</strong> <em>c</em> <a href="https://x.org/">d</a></p><ul><li>e<ul><li>f</li></ul></li></ul><blockquote><p>g</p></blockquote>';
  expect(html(htmlToMarkdown(source))).toBe(source);
});
