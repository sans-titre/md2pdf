// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// same-text <old.md> <new.md>: whether two texts hold the same words once their
// markup is removed, and else the first place they part. A text rewritten from
// one syntax into another (a box written in HTML, then with ":::") must keep
// every word, which a person cannot check by eye over a long text.

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { FENCE_LINE, QUOTED, speak, unquote } from "../reader/index.js";
import { systemLanguage } from "./language";
import { say } from "./refusals";

// How many words are shown on each side of the place the texts part.
const SHOWN = 8;

// The text under a header starts after the second `---` line.
const HEADER = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/;
// What holds no word of the text, with all it holds: a script and a style, which
// part the words around them, and a comment, which does not.
const NOT_TEXT = /<(script|style)\b[\s\S]*?<\/\1\s*>|(<!--[\s\S]*?-->)/gi;
// A fenced code block's opening and closing lines, with their language.
const CODE_FENCE = /^[ \t]*(?:`{3,}|~{3,}).*$/gm;

// ![alt](address "caption"){options}: the caption is a word of the text, the
// rest is not. The quotes are the reader's own.
const IMAGE = new RegExp(
  String.raw`!\[[^\]]*\]\(\s*[^\s"“«„)]+(?:\s+(${QUOTED}))?\s*\)(?:[ \t]*\{[^}]*\})?`,
  "g",
);
// [text](address "title"): the text stays.
const LINK = new RegExp(String.raw`\[([^\]]*)\]\(\s*[^\s)]*(?:\s+(?:${QUOTED}))?\s*\)`, "g");
// <https://example.org>: its address is its text.
const AUTOLINK = /<((?:https?|mailto):[^>\s]+)>/g;

// A tag, its attributes dropped, whatever they hold (an alt, a `>` in quotes).
const TAG = /<\/?([a-zA-Z][\w:-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/g;
// The tags that sit inside a word's line: `10<span>min</span>` is `10min`, as
// `10*min*` is. Any other tag, a block or a break, parts the words it separates.
const INLINE_TAGS = new Set(
  (
    "a abbr b bdi bdo cite code data del dfn em font i ins kbd mark q s samp small span " +
    "strike strong sub sup time tt u var wbr"
  ).split(" "),
);

// The marks of a Markdown block, at the start of a line: a heading's `#`, a
// quote's `>`, a list's marker, and the lines that are only a rule (a table's,
// a setext heading's underline, a thematic break).
const HEADING_MARK = /^[ \t]{0,3}#{1,6}(?=[ \t]|$)|[ \t]+#+[ \t]*$/gm;
const QUOTE_MARK = /^[ \t]{0,3}(?:>[ \t]?)+/gm;
const LIST_MARK = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+/gm;
const RULE_LINE = /^[ \t]*[|:]*[-=*_][-=*_|: \t]*$/gm;

// Pandoc's superscript, m^2^.
const SUPERSCRIPT = /\^([^\s^]+)\^/g;

// What is left of a line's marks: a backslash before a punctuation mark keeps
// that mark (`\*` is an asterisk), one at the end of a line is a break, an
// underscore is a mark unless a letter or a digit holds it on both sides
// (`snake_case`), and so are `*` and a code span's backquote; a table's `|`
// parts two cells.
const MARKS = /\\([!-/:-@[-`{-~])|\\$|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])|[*`]+|\|/gmu;

// The named entities a text of ours holds; a numeric one is decoded whatever it
// is, and one named here or not is left as written.
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  thinsp: " ",
  laquo: "«",
  raquo: "»",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};
const ENTITY = /&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi;

function decoded(entity: string, decimal?: string, hex?: string, name?: string): string {
  if (name !== undefined) return ENTITIES[name.toLowerCase()] ?? entity;
  const code = decimal !== undefined ? Number(decimal) : Number.parseInt(hex ?? "", 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
}

// The words of a text, in order, its markup removed: what a reader sees, in
// the order they see it.
export function wordsOf(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(HEADER, "")
    .replace(NOT_TEXT, (_dropped, _tag, comment?: string) => (comment ? "" : " "))
    .replace(FENCE_LINE, "")
    .replace(CODE_FENCE, "")
    .replace(IMAGE, (_image, caption?: string) => (caption ? ` ${unquote(caption)} ` : " "))
    .replace(LINK, "$1")
    .replace(AUTOLINK, "$1")
    .replace(TAG, (_tag, name: string) => (INLINE_TAGS.has(name.toLowerCase()) ? "" : " "))
    .replace(HEADING_MARK, "")
    .replace(QUOTE_MARK, "")
    .replace(LIST_MARK, "")
    .replace(RULE_LINE, "")
    .replace(SUPERSCRIPT, "$1")
    .replace(MARKS, (mark, escaped?: string) => escaped ?? (mark === "|" ? " " : ""))
    .replace(ENTITY, decoded)
    .split(/\s+/)
    .filter(Boolean);
}

export type Comparison =
  | { same: true }
  | {
      same: false;
      // The word they part at, from 1.
      at: number;
      // The words both texts have just before it, and the words each has from it.
      context: string[];
      oldWords: string[];
      newWords: string[];
    };

export function compareTexts(oldText: string, newText: string): Comparison {
  const oldWords = wordsOf(oldText);
  const newWords = wordsOf(newText);
  let at = 0;
  while (at < oldWords.length && at < newWords.length && oldWords[at] === newWords[at]) at++;
  if (at === oldWords.length && at === newWords.length) return { same: true };
  return {
    same: false,
    at: at + 1,
    context: oldWords.slice(Math.max(0, at - SHOWN), at),
    oldWords: oldWords.slice(at, at + SHOWN),
    newWords: newWords.slice(at, at + SHOWN),
  };
}

// What the command says and how it ends: its lines on stdout and on stderr,
// and its exit status (0 the same text, 1 not the same, 2 wrong use or a file
// that is not there), as diff's are.
export type Outcome = { out: string[]; err: string[]; status: 0 | 1 | 2 };

// What one side holds from the place the texts part: its words, or that it
// ends there.
const shown = (words: string[]): string => (words.length ? words.join(" ") : say("same-text-ends"));

// How the two files are named in what is said: by their names, or by their
// paths when their names are the same.
function labels(oldFile: string, newFile: string): { oldLabel: string; newLabel: string } {
  const [oldLabel, newLabel] = [basename(oldFile), basename(newFile)];
  return oldLabel === newLabel ? { oldLabel: oldFile, newLabel: newFile } : { oldLabel, newLabel };
}

export function run(args: string[]): Outcome {
  const [oldFile, newFile, ...more] = args;
  if (oldFile === undefined || newFile === undefined || more.length) {
    return { out: [], err: [say("same-text-usage")], status: 2 };
  }
  const texts: string[] = [];
  for (const file of [oldFile, newFile]) {
    try {
      texts.push(readFileSync(file, "utf-8"));
    } catch (error) {
      if ((error as { code?: unknown }).code !== "ENOENT") throw error;
      return { out: [], err: [say("file-not-found", { file })], status: 2 };
    }
  }
  const comparison = compareTexts(texts[0], texts[1]);
  const { oldLabel, newLabel } = labels(oldFile, newFile);
  if (comparison.same) {
    return { out: [say("same-text-same", { oldLabel, newLabel })], err: [], status: 0 };
  }
  const sentence = say("same-text-differ", {
    at: comparison.at,
    context: comparison.context.length ? comparison.context.join(" ") : null,
    oldLabel,
    newLabel,
    oldWords: shown(comparison.oldWords),
    newWords: shown(comparison.newWords),
  });
  return { out: sentence.split("\n"), err: [], status: 1 };
}

if (import.meta.main) {
  speak(systemLanguage());
  const { out, err, status } = run(process.argv.slice(2));
  if (out.length) process.stdout.write(`${out.join("\n")}\n`);
  if (err.length) process.stderr.write(`${err.join("\n")}\n`);
  process.exitCode = status;
}
