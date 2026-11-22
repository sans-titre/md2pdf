// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Refusal, speak } from "../reader/index.js";
import { renderPage } from "../src/renderer";

// The Refusal a text is refused with, to read what it says and what it tells.
function refusalOf(markdown: string): Refusal {
  try {
    renderPage(markdown, "report", {});
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error("the text was not refused");
}

// What a text is refused with, in a language, the language put back after.
function refusedIn(lang: string, markdown: string): string {
  speak(lang);
  try {
    return refusalOf(markdown).message;
  } finally {
    speak("en");
  }
}

function body(markdown: string): string {
  const html = renderPage(markdown, "report", {});
  return html.slice(html.indexOf('<div class="document-body">'), html.indexOf("  </div>\n</body>"));
}

describe("renderPage", () => {
  test("renders Markdown inside the document body", () => {
    const html = renderPage("# Hello", "report", {});
    expect(html).toContain('<div class="document-body">\n<h1>Hello</h1>');
  });

  test("links the selected template stylesheet", () => {
    expect(renderPage("x", "letter", {})).toContain("/templates/template-letter.css");
  });

  test("escapes metadata", () => {
    const html = renderPage("x", "report", { title: '<script>"x"</script>', author: "A & B" });
    expect(html).toContain("&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
    expect(html).toContain("A &amp; B");
    expect(html).not.toContain('<script>"x"');
  });

  test("carries no script, which the printer would not run", () => {
    expect(renderPage("x", "report", {})).not.toContain("<script");
  });

  test("uses the requested language for hyphenation", () => {
    expect(renderPage("x", "report", { lang: "fr-FR" })).toContain('<html lang="fr-FR">');
  });

  test("falls back to English for missing or invalid languages", () => {
    expect(renderPage("x", "report", {})).toContain('<html lang="en">');
    expect(renderPage("x", "report", { lang: '"><script>' })).toContain('<html lang="en">');
  });
});

describe("renderPage, the text read", () => {
  test("reads each example without refusing it", () => {
    for (const name of ["report", "letter"]) {
      const markdown = readFileSync(`examples/${name}.md`, "utf-8");
      expect(() => renderPage(markdown, name, {})).not.toThrow();
    }
  });

  test("reads a table, a superscript, and a footnote at its call", () => {
    expect(body("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<table>");
    expect(body("m^2^")).toContain("m<sup>2</sup>");
    expect(body("Text[^1].\n\n[^1]: A note.")).toContain(
      'Text<span class="footnote">A note.</span>.',
    );
  });

  test("writes an image alone on its line as an img, with its alt and its caption", () => {
    expect(body('![A & B](a.png "A *short* caption")')).toContain(
      '<p><img src="a.png" alt="A &amp; B" title="A short caption"></p>',
    );
  });

  test("writes an image in a link inside that link", () => {
    expect(body("[![Logo](logo.png)](https://example.org)")).toContain(
      '<p><a href="https://example.org"><img src="logo.png" alt="Logo"></a></p>',
    );
  });
});

describe("renderPage, a text refused", () => {
  test("tells every refusal at once, one per line, each with its line", () => {
    const refusal = refusalOf("# Title\n\nOne<br>two\n\n::: box\nhello\n:::\n");
    const lines = refusal.message.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toStartWith('Your text, line 3: "<br>" is HTML');
    expect(lines[1]).toStartWith('Your text, line 5: "::: box" does not exist');
    expect(refusal.told.map(({ id, line }) => ({ id, line }))).toEqual([
      { id: "html-in-text", line: 3 },
      { id: "group-none", line: 5 },
    ]);
  });

  test("tells the same refusals as data, each with its sentence", () => {
    const refusal = refusalOf("One<br>two");
    expect(refusal.told).toHaveLength(1);
    expect(refusal.told[0]).toMatchObject({ id: "html-in-text", file: "Your text", line: 1 });
    expect(refusal.told[0].text).toBe(refusal.message);
  });

  test("calls the template by Tampon's word, not md2web's", () => {
    expect(refusalOf("::: box\nhello\n:::").message).toContain("this template has no");
  });

  test("refuses an image option, no template declares one", () => {
    const refusal = refusalOf("![Logo](logo.png){wide}");
    expect(refusal.message).toBe(
      "Your text, line 1: the image option {wide} does not exist in this template. Possible: —.",
    );
  });

  test("refuses a footnote with no note, and a note no call names", () => {
    expect(refusalOf("Text[^1].").told[0].id).toBe("footnote-no-note");
    expect(refusalOf("Text.\n\n[^1]: A note.").told[0].id).toBe("footnote-no-call");
  });

  test("speaks the language it is given, in Tampon's words", () => {
    const html = refusedIn("fr", "One<br>two");
    expect(html).toContain("Votre texte, ligne 1");
    expect(html).toContain("est du HTML");
    expect(refusedIn("fr", "::: box\nhello\n:::")).toContain("ce modèle n'a aucun bloc");
  });

  test("speaks English for a language no catalog has", () => {
    expect(refusedIn("sw", "One<br>two")).toStartWith('Your text, line 1: "<br>" is HTML');
  });
});
