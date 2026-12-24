import { expect, test } from "vitest";
import { htmlToMarkdown as md } from "../../studio/src/paste";

test("Google Docs: wrapper ignored, styled bold and italic kept, nested list beside its item", () => {
  const html = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><h1 dir="ltr"><span style="font-size:20pt;font-weight:400;">What parking costs</span></h1>
<p dir="ltr"><span style="font-weight:400;">Plain, </span><span style="font-weight:700;">bo</span><span style="font-weight:700;color:#f00">ld </span><span style="font-weight:400;font-style:italic;">and slanted</span><span style="font-weight:400"> with </span><a href="https://a.org/x_(y)" style="text-decoration:none"><span style="font-weight:400;color:#1155cc">a link</span></a><span>.</span></p><br>
<ul><li dir="ltr" style="font-weight:400" aria-level="1"><p role="presentation"><span style="font-weight:400">One</span></p></li><ul><li aria-level="2"><p><span>Under one</span></p></li></ul><li><p><span>Two</span></p></li></ul><ol start="3"><li><p>Three</p></li><li><p>Four</p></li></ol><p>End</p></b><br class="Apple-interchange-newline">`;
  expect(md(html)).toBe(`# What parking costs

Plain, **bold** *and slanted* with [a link](https://a.org/x_%28y%29).

- One
    - Under one
- Two
3. Three
4. Four

End`);
});

test("Word: list paragraphs, line-wrapped source, title, empty paragraphs", () => {
  const li = (sign: string, text: string, level = 1) =>
    `<p class=MsoListParagraph style='text-indent:-.25in;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>${sign}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span></span><![endif]>${text}<o:p></o:p></p>`;
  const html = `<html xmlns:o="urn:x"><head><style>p{color:red}</style><!--[if gte mso 9]><xml>junk</xml><![endif]--></head><body><!--StartFragment--><p class=MsoTitle>My\r\npaper</p><h2>Part <b>one</b></h2><p class=MsoNormal>A line\r\nthat wraps with <b><i>both</i></b>.<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p>${li("·", "Dot")}${li("o", "Under", 2)}${li("1.", "First")}${li("2.", "Second")}<!--EndFragment--></body></html>`;
  expect(md(html)).toBe("# My paper\n\n## Part one\n\nA line that wraps with ***both***.\n\n- Dot\n    - Under\n1. First\n2. Second");
});

test("web page: quotes, nested lists, line breaks, marks that meet, tables", () => {
  expect(md("<blockquote><p>One</p><p>Two<br>lines</p></blockquote><p>After</p>")).toBe("> One\n\n> Two\n> lines\n\nAfter");
  expect(md("<ul><li>A<ol><li>B</li></ol></li><li><p>C</p><p>more</p></li></ul>")).toBe("- A\n    1. B\n- C more");
  expect(md("<p><strong>a <em>b</em></strong> c</p>")).toBe("**a *b*** c");
  expect(md("<table><tr><td>x</td><td>y</td></tr></table>")).toBe("x y");
  expect(md("loose <b>words</b><div>next</div>")).toBe("loose **words**\n\nnext");
});

test("tables become tables, struck words stay struck, and Word's own bold survives", () => {
  expect(md("<table><tr><th>Day</th><th>Visits</th></tr><tr><td><p>Monday</p></td><td>1|2</td></tr></table>")).toBe("| Day | Visits |\n| --- | --- |\n| Monday | 1\\|2 |");
  expect(md('<p>It cost <s>$90</s> <span style="text-decoration:line-through">or 80</span> $70</p>')).toBe("It cost ~~$90~~ ~~or 80~~ $70");
  expect(md("<p><b style='mso-bidi-font-weight:normal'>four short</b></p>")).toBe("**four short**");
  expect(md("<ul>loose<li>One</li></ul>")).toBe("loose\n\n- One");
});

test("nothing dangerous or empty comes through", () => {
  expect(md('<script>bad()</script><a href="javascript:bad()">text</a><img src=x onerror=bad()>')).toBe("text");
  expect(md("<p> </p><b> </b>")).toBe("");
});
