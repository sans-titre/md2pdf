// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { NOTHING_STYLED, styledBy, styledIn } from "../src/styled";

describe("styledIn, the base", () => {
  test("styles nothing beyond the base when no selector names more", () => {
    const css = `
      h1, h2, h3 { font-weight: bold; }
      p, ul, ol, li, em, strong, a, img, blockquote, pre, code, hr { margin: 0; }
    `;
    expect(styledIn(css)).toEqual(NOTHING_STYLED);
    expect(styledIn("")).toEqual(NOTHING_STYLED);
  });

  test("takes three levels of heading at least, named or not", () => {
    expect(NOTHING_STYLED.headings).toBe(3);
    expect(styledIn("h1 { margin: 0; }").headings).toBe(3);
  });
});

describe("styledIn, what a selector names", () => {
  test("names a heading of level 4, 5 or 6, the deepest one giving the level", () => {
    expect(styledIn("h4 { margin: 0; }").headings).toBe(4);
    expect(styledIn("h5 { margin: 0; }").headings).toBe(5);
    expect(styledIn("h6 { margin: 0; }").headings).toBe(6);
    expect(styledIn("h6 { margin: 0; } h4 { margin: 0; }").headings).toBe(6);
  });

  test("takes a level named alone, without the ones above it", () => {
    expect(styledIn("h5 { margin: 0; }").headings).toBe(5);
  });

  test("names a table, a note, a superscript", () => {
    expect(styledIn("table { margin: 0; }")).toEqual({ ...NOTHING_STYLED, table: true });
    expect(styledIn(".footnote { margin: 0; }")).toEqual({ ...NOTHING_STYLED, footnote: true });
    expect(styledIn("sup { margin: 0; }")).toEqual({ ...NOTHING_STYLED, superscript: true });
  });

  test("tells each one apart from the others", () => {
    expect(styledIn("h4 { margin: 0; } table { margin: 0; }")).toEqual({
      headings: 4,
      table: true,
      footnote: false,
      superscript: false,
    });
  });

  // A name counts whatever the rest of the selector is.
  const named: [string, string][] = [
    ["a descendant", ".box h4"],
    ["a following sibling", "h4 + p"],
    ["a list", "h1, h2, h3, h4"],
    ["a child", "section > h4"],
    ["a class on it", "h4.label"],
    ["an id on it", "h4#intro"],
    ["a pseudo-class", "h4:first-child"],
    ["a pseudo-element", "h4::before"],
    ["a function that lists it", ":is(h3, h4)"],
    ["capitals, as HTML has no case", "H4"],
    ["a line break after it", "h4\n"],
    ["a comment after it", "h4/* the label */"],
  ];
  test.each(named)("counts h4 in %s", (_, selector) => {
    expect(styledIn(`${selector} { margin: 0; }`).headings).toBe(4);
  });

  test("counts a table, a note and a superscript the same way", () => {
    expect(styledIn(".report table { margin: 0; }").table).toBe(true);
    expect(styledIn("table.wide, table.narrow { margin: 0; }").table).toBe(true);
    expect(styledIn("p + table { margin: 0; }").table).toBe(true);
    expect(styledIn("span.footnote { margin: 0; }").footnote).toBe(true);
    expect(styledIn(".footnote::footnote-call { margin: 0; }").footnote).toBe(true);
    expect(styledIn(".footnote::footnote-marker { margin: 0; }").footnote).toBe(true);
    expect(styledIn("p sup, a sup { margin: 0; }").superscript).toBe(true);
  });

  test("counts a name that a :not() mentions: the selector is about it, whatever it keeps out", () => {
    expect(styledIn("p:not(table) { margin: 0; }").table).toBe(true);
  });

  test("reads a rule inside @media, and the next one after an @import or an @page", () => {
    expect(styledIn("@media print { h4 { margin: 0; } }").headings).toBe(4);
    expect(styledIn('@import "tokens.css"; table { margin: 0; }').table).toBe(true);
    expect(styledIn("@page { size: A4 } sup { margin: 0; }").superscript).toBe(true);
    expect(styledIn("p { margin: 0 } .footnote { margin: 0; }").footnote).toBe(true);
  });
});

describe("styledIn, what is not a name", () => {
  // Each looks like a name and is not: it would take what the designer never drew.
  const notNames: [string, string][] = [
    ["a class that starts with the note's", ".footnote-call"],
    ["a longer class", ".footnotes"],
    ["a class with an underscore after it", ".footnote_x"],
    ["a class that ends with it", ".my-footnote"],
    ["a part of a table", "thead"],
    ["a cell", "tbody td"],
    ["a header cell", "table-header th"],
    ["a class named as the table", ".table"],
    ["a class that starts with it", ".table-x"],
    ["an id", "#table"],
    ["an element whose name starts with it", "table-x"],
    ["an element whose name ends with it", "x-table"],
    ["a longer word", "supply"],
    ["a class named sup", ".sup"],
    ["an id named sup", "#sup"],
    ["a class named h4", ".h4"],
    ["a level that is none", "h7"],
    ["a longer number", "h40"],
    ["a longer name", "h4x"],
    ["a pseudo-element of that name", "p::sup"],
    ["an attribute named so", "a[table]"],
    ["an attribute's value", 'a[title="sup"]'],
    ["an attribute's value, unquoted", "a[data-kind=h4]"],
    ["a class written with an escape", String.raw`.a\.footnote`],
  ];
  test.each(notNames)("does not count %s", (_, selector) => {
    expect(styledIn(`${selector} { margin: 0; }`)).toEqual(NOTHING_STYLED);
  });

  test("does not count a comment", () => {
    const css = "/* h4 { margin: 0; } table, sup, .footnote {} */ p { margin: 0; }";
    expect(styledIn(css)).toEqual(NOTHING_STYLED);
    expect(styledIn("h4 /* table */ { margin: 0; }")).toEqual({ ...NOTHING_STYLED, headings: 4 });
  });

  test("does not count a string, nor a rule in it", () => {
    expect(styledIn('p::after { content: "h5 { } table, sup, .footnote {"; }')).toEqual(
      NOTHING_STYLED,
    );
  });

  test("does not count an @page, its margin boxes, nor @footnote, which are no selector", () => {
    const css = `
      @page { size: A4; @footnote { margin-top: 1em; } }
      @page :first { @top-left { content: element(running-table); } }
      @page sup { margin: 0; }
      @font-face { font-family: "h4"; src: url("table.ttf"); }
    `;
    expect(styledIn(css)).toEqual(NOTHING_STYLED);
  });

  test("does not count a declaration, a property or a variable", () => {
    const css = `
      :root { --table: 1pt; --sup-size: 70%; }
      p {
        counter-reset: table h4;
        font-variant-position: super;
        content: counter(sup) " " counter(footnote);
        string-set: h5 content();
      }
    `;
    expect(styledIn(css)).toEqual(NOTHING_STYLED);
  });
});

// A folder of templates holding `memo`, its files as given.
function memoWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "md2pdf-styled-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, "memo", name)), { recursive: true });
    writeFileSync(join(dir, "memo", name), text);
  }
  return dir;
}

describe("styledBy, the template's stylesheets", () => {
  test("reads the template's own stylesheet", () => {
    const dir = memoWith({ "memo.css": "h6 { margin: 0; } .footnote { margin: 0; }" });
    expect(styledBy("memo", dir)).toEqual({ ...NOTHING_STYLED, headings: 6, footnote: true });
  });

  test("reads what it imports, with url() or without, and what they import in turn", () => {
    const dir = memoWith({
      "memo.css": '@import "base.css"; @import url("parts/more.css"); p { margin: 0; }',
      "base.css": "table { margin: 0; }",
      "parts/more.css": '@import "deeper.css"; h5 { margin: 0; }',
      "parts/deeper.css": "sup { margin: 0; }",
    });
    expect(styledBy("memo", dir)).toEqual({
      headings: 5,
      table: true,
      footnote: false,
      superscript: true,
    });
  });

  test("reads each file once, an import that loops included", () => {
    const dir = memoWith({
      "memo.css": '@import "a.css";',
      "a.css": '@import "memo.css"; h4 { margin: 0; }',
    });
    expect(styledBy("memo", dir).headings).toBe(4);
  });

  test("leaves aside a file the stylesheet does not import", () => {
    const dir = memoWith({
      "memo.css": "p { margin: 0; }",
      "unused.css": "table, sup { margin: 0; }",
    });
    expect(styledBy("memo", dir)).toEqual(NOTHING_STYLED);
  });

  test("leaves aside an import that is missing or leaves the folder", () => {
    const dir = memoWith({ "memo.css": '@import "gone.css"; @import "../other/base.css"; p {}' });
    mkdirSync(join(dir, "other"));
    writeFileSync(join(dir, "other", "base.css"), "table { margin: 0; }");
    expect(styledBy("memo", dir)).toEqual(NOTHING_STYLED);
  });

  test("keeps what each file names when another names none", () => {
    const dir = memoWith({
      "memo.css": '@import "tokens.css"; table { margin: 0; }',
      "tokens.css": ":root { --size: 10pt; }",
    });
    expect(styledBy("memo", dir)).toEqual({ ...NOTHING_STYLED, table: true });
  });
});
