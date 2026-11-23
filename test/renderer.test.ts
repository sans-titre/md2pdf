// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { speak } from "../reader/index.js";
import { Refusal } from "../src/refusals";
import { renderFile, renderPage } from "../src/renderer";
import { listTemplates, TemplateError } from "../src/template";

const PNG = Buffer.from("\x89PNG\r\n\x1a\nrest of the file", "latin1");
const HEADER = "---\ntemplate: report\ntitle: Notes\ndate: June 2026\nauthor: Jane Doe\n---\n";

// A folder of templates holding `memo`, which declares a language.
const MEMO_TEMPLATES = (() => {
  const dir = mkdtempSync(join(tmpdir(), "tampon-renderer-templates-"));
  mkdirSync(join(dir, "memo"));
  writeFileSync(
    join(dir, "memo", "brick.json"),
    JSON.stringify({ title: "text", lang: "text", subtitle: "text" }),
  );
  writeFileSync(join(dir, "memo", "memo.css"), "");
  return dir;
})();

// A folder holding the `.md` file with `text`, an image `a.png`, and one
// below. Returns the file's path.
function fileWith(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tampon-renderer-"));
  mkdirSync(join(dir, "images"));
  writeFileSync(join(dir, "a.png"), PNG);
  writeFileSync(join(dir, "my photo.png"), PNG);
  writeFileSync(join(dir, "images", "b.png"), PNG);
  const path = join(dir, "notes.md");
  writeFileSync(path, text);
  return path;
}

// The Refusal a text pasted is refused with, to read what it says and what it tells.
function refusalOf(markdown: string): Refusal {
  try {
    renderPage(markdown, "report", {});
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error("the text was not refused");
}

// The Refusal a file is refused with.
function fileRefusalOf(text: string): Refusal {
  try {
    renderFile(fileWith(text), "token");
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error("the file was not refused");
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

function bodyOf(html: string): string {
  return html.slice(html.indexOf('<div class="document-body">'), html.indexOf("  </div>\n</body>"));
}

function body(markdown: string): string {
  return bodyOf(renderPage(markdown, "report", {}));
}

// The body of a file with `markdown` under the report's header.
function fileBody(markdown: string): string {
  return bodyOf(renderFile(fileWith(`${HEADER}\n${markdown}`), "token").composition.html);
}

describe("renderPage", () => {
  test("renders Markdown inside the document body", () => {
    const html = renderPage("# Hello", "report", {});
    expect(html).toContain('<div class="document-body">\n<h1>Hello</h1>');
  });

  test("links the selected template's stylesheet, in its folder", () => {
    expect(renderPage("x", "letter", {})).toContain("/templates/letter/letter.css");
  });

  test("places the declared values as running elements, in the declaration's order", () => {
    const html = renderPage("x", "report", { title: "T", date: "D", author: "A", extra: "E" });
    const running = [
      ...html.matchAll(/<div class="running-(\w+)" aria-hidden="true">(.*?)<\/div>/g),
    ];
    expect(running.map(([, key, value]) => [key, value])).toEqual([
      ["title", "T"],
      ["date", "D"],
      ["author", "A"],
    ]);
    expect(html.indexOf("running-author")).toBeLessThan(html.indexOf("document-body"));
    expect(html).toContain("<title>T</title>");
  });

  test("leaves a declared value it was not given empty", () => {
    expect(renderPage("x", "report", { title: "T" })).toContain(
      '<div class="running-date" aria-hidden="true"></div>',
    );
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

  test("refuses an image, a pasted text has no folder to find it in", () => {
    const refusal = refusalOf("![Logo](logo.png)");
    expect(refusal.told[0]).toMatchObject({
      id: "image-in-pasted-text",
      file: "Your text",
      line: 1,
    });
    expect(refusal.message).toContain("compose that file with md2pdf");
  });

  test("throws a template's fault, said as the designer's", () => {
    expect(() => renderPage("x", "nope", {})).toThrow(TemplateError);
  });
});

describe("renderPage, the text read", () => {
  test("reads a table, a superscript, and a footnote at its call", () => {
    expect(body("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<table>");
    expect(body("m^2^")).toContain("m<sup>2</sup>");
    expect(body("Text[^1].\n\n[^1]: A note.")).toContain(
      'Text<span class="footnote">A note.</span>.',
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
    expect(refusal.told.map(({ id }) => id)).toEqual(["image-modifier", "image-in-pasted-text"]);
    expect(refusal.message).toStartWith(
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

describe("renderFile, the header's values on the page", () => {
  test("writes each declared key as a running element, before the body, in order", () => {
    const { composition, template } = renderFile(fileWith(`${HEADER}\n# Notes\n`), "token");
    const html = composition.html;
    expect(template).toBe("report");
    const running = [
      ...html.matchAll(/<div class="running-(\w+)" aria-hidden="true">(.*?)<\/div>/g),
    ];
    expect(running.map(([, key, value]) => [key, value])).toEqual([
      ["title", "Notes"],
      ["date", "June 2026"],
      ["author", "Jane Doe"],
    ]);
    expect(html.indexOf("running-author")).toBeLessThan(html.indexOf("document-body"));
    expect(html).toContain("<title>Notes</title>");
    expect(html).toContain("/templates/report/report.css");
    expect(html).toContain('<html lang="en">');
  });

  test("writes the language as the document's, not as an element", () => {
    const text =
      "---\ntemplate: memo\ntitle: Notes\nlang: fr-FR\nsubtitle: A < B\n---\n\nBonjour\n";
    const { composition } = renderFile(fileWith(text), "token", null, MEMO_TEMPLATES);
    expect(composition.html).toContain('<html lang="fr-FR">');
    expect(composition.html).not.toContain("running-lang");
    expect(composition.html).toContain(
      '<div class="running-subtitle" aria-hidden="true">A &lt; B</div>',
    );
    expect(composition.html).not.toContain("running-date");
  });

  test("places nothing of the header a template does not declare", () => {
    const html = renderFile(fileWith(`${HEADER}\ntext`), "token").composition.html;
    expect(html).not.toContain("running-template");
    expect(html).not.toContain("template: report");
  });

  test("refuses a language that is no language tag, with its line", () => {
    const text = "---\ntemplate: memo\ntitle: Notes\nlang: english\nsubtitle: x\n---\n";
    expect(() => renderFile(fileWith(text), "token", null, MEMO_TEMPLATES)).toThrow(
      /line 4: the language "english" is not a language tag/,
    );
  });

  test("reads the text under the header, from its first line", () => {
    expect(fileBody("# Hello")).toContain('<div class="document-body">\n<h1>Hello</h1>');
  });
});

describe("renderFile, the images", () => {
  test("writes an image alone on its line as an img, its src the server's address", () => {
    expect(fileBody('![A & B](a.png "A *short* caption")')).toContain(
      '<p><img src="/sans-titre.art/tampon/files/token/a.png" alt="A &amp; B" title="A short caption"></p>',
    );
  });

  test("writes an image in a link inside that link", () => {
    expect(fileBody("[![Logo](images/b.png)](https://example.org)")).toContain(
      '<p><a href="https://example.org"><img src="/sans-titre.art/tampon/files/token/images/b.png" alt="Logo"></a></p>',
    );
  });

  test("addresses a name with a space as the server decodes it", () => {
    expect(fileBody("![x](my%20photo.png)")).toContain("/files/token/my%20photo.png");
  });

  test("holds the images it checked, by their path, for the server to answer", () => {
    const { composition } = renderFile(
      fileWith(`${HEADER}\n![x](a.png)\n\n![y](images/b.png)\n\n![z](./a.png)\n`),
      "token",
    );
    expect([...composition.images.keys()]).toEqual(["a.png", "images/b.png"]);
    expect(composition.images.get("a.png")?.type).toBe("image/png");
  });

  test("refuses each image it cannot take, with its line in the file", () => {
    const refusal = fileRefusalOf(
      `${HEADER}\n![a](nope.png)\n\n![b](https://example.org/b.png)\n\n![c](../c.png)\n`,
    );
    expect(refusal.told.map(({ id, line }) => ({ id, line }))).toEqual([
      { id: "image-not-found", line: 8 },
      { id: "image-not-beside", line: 10 },
      { id: "image-outside", line: 12 },
    ]);
  });

  test("tells the file's refusals at once, in the order of the text, the whole file's first", () => {
    const text =
      "---\ntemplate: report\ntitle: Notes\nsubtitle: x\n---\n\nOne<br>two\n\n![a](nope.png)\n";
    const refusal = fileRefusalOf(text);
    expect(refusal.told.map(({ id, line }) => ({ id, line }))).toEqual([
      { id: "field-missing", line: undefined },
      { id: "field-missing", line: undefined },
      { id: "unknown-field", line: 4 },
      { id: "html-in-text", line: 7 },
      { id: "image-not-found", line: 9 },
    ]);
    expect(refusal.message.split("\n")).toHaveLength(5);
  });

  test("tells a file with no template, and still the refusals of its body", () => {
    const refusal = fileRefusalOf("# Notes\n\nOne<br>two\n");
    expect(refusal.told.map(({ id }) => id)).toEqual(["no-template", "html-in-text"]);
  });
});

describe("renderFile, the starters and the example", () => {
  test("reads the starter of each bundled template without a refusal", () => {
    for (const name of listTemplates()) {
      const { template } = renderFile(join("templates", name, `${name}.md`), "token");
      expect(template).toBe(name);
    }
  });

  test("reads the example with its SVG and its PNG, naming both for the server", () => {
    const { composition } = renderFile("examples/field-notes/field-notes.md", "token");
    expect([...composition.images.keys()]).toEqual(["images/harbour.svg", "images/tides.png"]);
    expect(composition.html).toContain("<title>Field notes from the harbour</title>");
  });
});
