// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { speak } from "../reader/index.js";
import { compareTexts, run, wordsOf } from "../src/same-text";

// The same invented text, written with HTML and written in Markdown.
const WITH_HTML = `<div class="cover">
<h1>The harbour walk</h1>
<p>Jane Doe, June 2026</p>
</div>

<nav class="contents"><h2>Contents</h2></nav>

<h2>First stop</h2>

<p>Walk for ten <span class="unit">min</span> along the quay.</p>

<figure><img src="images/boat.svg" alt="A small boat"><figcaption>A boat at <em>anchor</em></figcaption></figure>

<p class="boxes"><span>Open</span> <span>Closed</span></p>

<script>fill(document.querySelector("nav"))</script>
`;

const WITH_MARKDOWN = `---
template: booklet
title: The harbour walk
collection: Walks
lang: en
---

::: cover
# The harbour walk

Jane Doe, June 2026
:::

::: contents
## Contents
:::

## First stop

Walk for ten *min* along the quay.

![A small boat](images/boat.svg "A boat at *anchor*")

**Open** **Closed**
`;

describe("wordsOf", () => {
  test("keeps the words of a plain text, whatever the spaces between them", () => {
    expect(wordsOf("One  two\n\nthree\tfour five six")).toEqual([
      "One",
      "two",
      "three",
      "four",
      "five",
      "six",
    ]);
  });

  test("drops a header, a script, a style and a comment with what they hold", () => {
    const text =
      "---\ntitle: Hidden\n---\nShown<script>no()</script> <style>p{}</style>too<!-- not -->.";
    expect(wordsOf(text)).toEqual(["Shown", "too."]);
  });

  test("drops the tags of HTML and their attributes, an alt and a `>` in quotes included", () => {
    expect(
      wordsOf('<p class="a">One</p><img src="x.png" alt="Not a word > here"><p>two</p>'),
    ).toEqual(["One", "two"]);
  });

  test("parts the words a block tag separates, and joins those an inline tag sits in", () => {
    expect(wordsOf("<ul><li>one</li><li>two</li></ul>a<br>b")).toEqual(["one", "two", "a", "b"]);
    expect(wordsOf("10<span>min</span> and <b>bold</b>text")).toEqual(["10min", "and", "boldtext"]);
  });

  test("drops the fences of a box, with their options", () => {
    expect(wordsOf("::: note {wide}\nText.\n:::\n\nAfter.")).toEqual(["Text.", "After."]);
  });

  test("drops an image's alt and address, and keeps its caption", () => {
    expect(wordsOf('Before ![An alt](a.png "The *caption*"){wide} after')).toEqual([
      "Before",
      "The",
      "caption",
      "after",
    ]);
    expect(wordsOf("![Only an alt](a.png)")).toEqual([]);
    expect(wordsOf('![A](a.png "« Quoted, (with) parentheses »")')).toEqual([
      "«",
      "Quoted,",
      "(with)",
      "parentheses",
      "»",
    ]);
  });

  test("drops a link's address and keeps its text, in an image's link too", () => {
    expect(
      wordsOf('See [the site](https://example.org "Title") and <https://example.org/a>.'),
    ).toEqual(["See", "the", "site", "and", "https://example.org/a."]);
    expect(wordsOf('[![A](a.png "Caption")](https://example.org)')).toEqual(["Caption"]);
  });

  test("drops the marks of Markdown", () => {
    const text = [
      "# A heading #",
      "> A *quote* with _emphasis_ and **strong**",
      "- one",
      "  1. two `code`",
      "| a | b |",
      "|---|:-:|",
      "| c | d |",
      "Setext",
      "======",
      "***",
      "m^2^",
    ].join("\n");
    expect(wordsOf(text)).toEqual([
      "A",
      "heading",
      "A",
      "quote",
      "with",
      "emphasis",
      "and",
      "strong",
      "one",
      "two",
      "code",
      "a",
      "b",
      "c",
      "d",
      "Setext",
      "m2",
    ]);
  });

  test("keeps what an escape protects, and an underscore inside a word", () => {
    expect(wordsOf("2 \\* 3 and snake_case and \\_x\\_")).toEqual([
      "2",
      "*",
      "3",
      "and",
      "snake_case",
      "and",
      "_x_",
    ]);
  });

  test("drops the lines of a fenced code block that name its language", () => {
    expect(wordsOf("```text\nplain\n```")).toEqual(["plain"]);
  });

  test("decodes the entities, named and numeric, after the tags are gone", () => {
    expect(
      wordsOf("A&nbsp;&amp;&nbsp;B &laquo;&#160;c&#x20;d &raquo; &lt;b&gt; &unknown;"),
    ).toEqual(["A", "&", "B", "«", "c", "d", "»", "<b>", "&unknown;"]);
  });

  test("keeps a `<` that opens no tag, and the words around a lone ampersand", () => {
    expect(wordsOf("a < b & c")).toEqual(["a", "<", "b", "&", "c"]);
  });
});

describe("compareTexts", () => {
  test("finds the same text written in HTML and in Markdown the same", () => {
    expect(compareTexts(WITH_HTML, WITH_MARKDOWN)).toEqual({ same: true });
    expect(compareTexts(WITH_MARKDOWN, WITH_HTML)).toEqual({ same: true });
  });

  test("finds a text the same as itself, and two empty ones", () => {
    expect(compareTexts("Some words.", "Some words.")).toEqual({ same: true });
    expect(compareTexts("", "<div></div>")).toEqual({ same: true });
  });

  test("finds a word changed, with the words before it and from it", () => {
    const changed = WITH_MARKDOWN.replace("along the quay", "along the pier");
    expect(compareTexts(WITH_HTML, changed)).toEqual({
      same: false,
      at: 17,
      context: ["First", "stop", "Walk", "for", "ten", "min", "along", "the"],
      oldWords: ["quay.", "A", "boat", "at", "anchor", "Open", "Closed"],
      newWords: ["pier.", "A", "boat", "at", "anchor", "Open", "Closed"],
    });
  });

  test("finds a word lost, added or moved", () => {
    expect(compareTexts("a b c d", "a c d")).toMatchObject({ at: 2, oldWords: ["b", "c", "d"] });
    expect(compareTexts("a c d", "a b c d")).toMatchObject({ at: 2, newWords: ["b", "c", "d"] });
    expect(compareTexts("a b c", "a c b")).toMatchObject({ at: 2 });
  });

  test("finds a text that ends before the other", () => {
    expect(compareTexts("a b", "a b c")).toEqual({
      same: false,
      at: 3,
      context: ["a", "b"],
      oldWords: [],
      newWords: ["c"],
    });
  });

  test("finds a text that parts at its first word, with no word before it", () => {
    expect(compareTexts("x y", "z y")).toMatchObject({ at: 1, context: [] });
  });

  test("keeps eight words of context, and shows eight from the place", () => {
    const common = "one two three four five six seven eight nine ten";
    expect(compareTexts(`${common} a b c d e f g h i j`, `${common} X`)).toEqual({
      same: false,
      at: 11,
      context: "three four five six seven eight nine ten".split(" "),
      oldWords: "a b c d e f g h".split(" "),
      newWords: ["X"],
    });
  });

  test("finds a changed punctuation or accent, which is a changed word", () => {
    expect(compareTexts("l'été", "l’été")).toMatchObject({ same: false, at: 1 });
    expect(compareTexts("Hello, world", "Hello world")).toMatchObject({ same: false, at: 1 });
  });
});

describe("run", () => {
  const folder = mkdtempSync(join(tmpdir(), "tampon-same-text-"));
  const file = (name: string, text: string): string => {
    const path = join(folder, name);
    writeFileSync(path, text);
    return path;
  };
  const old = file("old.md", WITH_HTML);
  const same = file("same.md", WITH_MARKDOWN);
  const other = file("other.md", WITH_MARKDOWN.replace("quay", "pier"));

  test("says two files are the same text, and ends with status 0", () => {
    expect(run([old, same])).toEqual({
      out: [`The same text: old.md and same.md hold the same words, markup aside.`],
      err: [],
      status: 0,
    });
  });

  test("shows where two files part, what each holds from there, and ends with status 1", () => {
    const { out, err, status } = run([old, other]);
    expect(status).toBe(1);
    expect(err).toEqual([]);
    expect(out).toEqual([
      "Not the same text: the words part at word 17.",
      "  after: First stop Walk for ten min along the",
      "  old.md: quay. A boat at anchor Open Closed",
      "  other.md: pier. A boat at anchor Open Closed",
    ]);
  });

  test("says a text ends where the other goes on, and names no words before the first", () => {
    const short = file("short.md", "alpha");
    const long = file("long.md", "alpha beta");
    expect(run([short, long]).out).toEqual([
      "Not the same text: the words part at word 2.",
      "  after: alpha",
      "  short.md: (the text ends there)",
      "  long.md: beta",
    ]);
  });

  test("names two files of the same name by their paths", () => {
    const first = file("first.md", "a");
    const second = join(mkdtempSync(join(tmpdir(), "tampon-same-text-")), "first.md");
    writeFileSync(second, "b");
    expect(run([first, second]).out.slice(1)).toEqual([`  ${first}: a`, `  ${second}: b`]);
  });

  test("speaks the system's language", () => {
    speak("fr");
    try {
      expect(run([old, same]).out[0]).toStartWith("Le même texte : ");
      expect(run([old, other]).out[0]).toBe("Pas le même texte : les mots divergent au mot 17.");
    } finally {
      speak("en");
    }
  });

  test("tells the usage for the wrong number of files, and a file that is not there", () => {
    expect(run([])).toEqual({ out: [], err: ["Usage: same-text <old.md> <new.md>"], status: 2 });
    expect(run([old]).status).toBe(2);
    expect(run([old, same, other]).status).toBe(2);
    expect(run([old, join(folder, "missing.md")])).toEqual({
      out: [],
      err: [`${join(folder, "missing.md")}: there is no such file.`],
      status: 2,
    });
  });
});
