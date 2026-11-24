// SPDX-License-Identifier: GPL-3.0-or-later

// What a template's stylesheets draw beyond the base of md.md. A client may
// write a heading of level 4 to 6, a table, a note or a superscript only if
// the template's CSS has a selector for it: the stylesheet is the designer's
// declaration, with nothing to write beside it. The base (paragraphs, lists,
// emphasis, images, `#` to `###`) needs no selector and is never refused.

import { blank, COMMENT, STRING, templateFiles } from "./checks";
import { TEMPLATES_DIR } from "./config";

export type Styled = {
  // The deepest heading level, 3 at least.
  headings: number;
  table: boolean;
  footnote: boolean;
  superscript: boolean;
};

// The deepest level md.md's base holds, which no stylesheet has to name.
const BASE_HEADINGS = 3;

// A template read with no stylesheet, as a file naming no template: the base.
export const NOTHING_STYLED: Styled = {
  headings: BASE_HEADINGS,
  table: false,
  footnote: false,
  superscript: false,
};

// Where an element's name stops: a character a name goes on with (a letter, a
// digit, a dash, an underscore, an accented letter), or a backslash, which
// escapes the next one. So `supply` is no `sup`, `table-x` no `table`.
//   NAME_END      what may not follow a name
//   TYPE_START    what may not come before a type selector: `.table` is a
//                 class, `#sup` an id, `:h4` nothing, `my-table` another name
//   H4_TO_H6      a heading of level 4 to 6, by its level
//   TABLE, SUP    those two elements
//   FOOTNOTE      the class the reader writes a note in
const NAME_END = String.raw`(?![\w\u0080-￿\\-])`;
const TYPE_START = String.raw`(?<![\w\u0080-￿\\.#:-])`;
const H4_TO_H6 = new RegExp(`${TYPE_START}h([4-6])${NAME_END}`, "gi");
const TABLE = new RegExp(`${TYPE_START}table${NAME_END}`, "i");
const SUP = new RegExp(`${TYPE_START}sup${NAME_END}`, "i");
const FOOTNOTE = new RegExp(String.raw`(?<!\\)\.footnote${NAME_END}`);
// An attribute selector, `[data-sup]` or `[title=table]`: what it holds is
// no element.
const ATTRIBUTE = /\[[^\]]*\]/g;

// The selectors of a stylesheet, as written: what stands before each `{`, back
// to the last `{`, `}` or `;`. That reads a rule inside a `@media` too. What
// an at-rule says before its `{` (`@page`, `@media`, a margin box such as
// `@top-left`, `@footnote`) is no selector, and neither is a declaration.
function selectorsOf(css: string): string[] {
  const selectors: string[] = [];
  let start = 0;
  for (let at = 0; at < css.length; at++) {
    const char = css[at];
    if (char === "{") {
      const prelude = css.slice(start, at).trim();
      if (!prelude.startsWith("@")) selectors.push(prelude.replace(ATTRIBUTE, ""));
    }
    if (char === "{" || char === "}" || char === ";") start = at + 1;
  }
  return selectors;
}

// What one stylesheet's text styles: a selector counts for each element it
// names, whatever the rest of it is (`.box h4`, `h4 + p`, `h1, h2, h4`).
export function styledIn(css: string): Styled {
  const selectors = selectorsOf(blank(blank(css, COMMENT), STRING));
  const levels = selectors.flatMap((selector) =>
    [...selector.matchAll(H4_TO_H6)].map(([, level]) => Number(level)),
  );
  return {
    headings: Math.max(BASE_HEADINGS, ...levels),
    table: selectors.some((selector) => TABLE.test(selector)),
    footnote: selectors.some((selector) => FOOTNOTE.test(selector)),
    superscript: selectors.some((selector) => SUP.test(selector)),
  };
}

// What a template's stylesheets style together: its own, `<name>.css`, and
// every file it imports from its folder, as the printer loads them.
export function styledBy(template: string, dir = TEMPLATES_DIR): Styled {
  const found = templateFiles(template, dir).files.map((file) => styledIn(file.text));
  return {
    headings: Math.max(BASE_HEADINGS, ...found.map((styled) => styled.headings)),
    table: found.some((styled) => styled.table),
    footnote: found.some((styled) => styled.footnote),
    superscript: found.some((styled) => styled.superscript),
  };
}
