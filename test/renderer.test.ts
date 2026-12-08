// SPDX-License-Identifier: GPL-3.0-or-later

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

// A stylesheet that names everything a text may hold beyond the base.
const EVERYTHING_STYLED = "h4, h5, h6, table, sup, .footnote { margin: 0; }";

// A folder of templates holding `boxed`, which declares a cover, a note, a
// contents of the first two heading levels and another of the first.
const BOXED_TEMPLATES = (() => {
  const dir = mkdtempSync(join(tmpdir(), "tampon-renderer-boxes-"));
  const boxes: Record<string, object> = {
    cover: { text: "markdown" },
    note: { text: "markdown" },
    contents: { text: "markdown", contents: [1, 2] },
    plan: { text: "markdown", contents: [1] },
    dark: { text: "markdown", drawings: "inverted" },
  };
  mkdirSync(join(dir, "boxed"));
  writeFileSync(join(dir, "boxed", "brick.json"), JSON.stringify({ title: "text" }));
  writeFileSync(join(dir, "boxed", "boxed.css"), EVERYTHING_STYLED);
  for (const [name, brick] of Object.entries(boxes)) {
    mkdirSync(join(dir, "boxed", "bricks", name), { recursive: true });
    writeFileSync(join(dir, "boxed", "bricks", name, "brick.json"), JSON.stringify(brick));
  }
  return dir;
})();
const BOXED_HEADER = "---\ntemplate: boxed\ntitle: Notes\n---\n";

// A folder of templates, each with a `note` box and a stylesheet of its own:
// `plain` draws nothing beyond the base, `upto5` names h5, a table, a note and
// a superscript, and `imports` names a table in a file it imports.
const STYLED_TEMPLATES = (() => {
  const dir = mkdtempSync(join(tmpdir(), "tampon-renderer-styled-"));
  const stylesheets: Record<string, Record<string, string>> = {
    plain: { "plain.css": "h1, h2, h3, p { margin: 0; }" },
    upto5: { "upto5.css": "h5, table, .footnote, sup { margin: 0; }" },
    imports: { "imports.css": '@import "tables.css";', "tables.css": "table { margin: 0; }" },
  };
  for (const [name, files] of Object.entries(stylesheets)) {
    mkdirSync(join(dir, name, "bricks", "note"), { recursive: true });
    writeFileSync(join(dir, name, "brick.json"), JSON.stringify({ title: "text" }));
    writeFileSync(
      join(dir, name, "bricks", "note", "brick.json"),
      JSON.stringify({ text: "markdown" }),
    );
    for (const [file, css] of Object.entries(files)) writeFileSync(join(dir, name, file), css);
  }
  return dir;
})();

// The Refusal `text` is refused with as a file of the template `name`, or as a
// text pasted when `pasted`.
function styledRefusal(name: string, text: string, pasted = false): Refusal {
  try {
    if (pasted) renderPage(text, name, {}, null, STYLED_TEMPLATES);
    else {
      const path = fileWith(`---\ntemplate: ${name}\ntitle: Notes\n---\n${text}`);
      renderFile(path, "token", null, STYLED_TEMPLATES);
    }
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error("the text was not refused");
}

// A folder holding the `.md` file with `text`, an image `a.png`, and one
// below. Returns the file's path.
function fileWith(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tampon-renderer-"));
  mkdirSync(join(dir, "images"));
  writeFileSync(join(dir, "a.png"), PNG);
  writeFileSync(join(dir, "my photo.png"), PNG);
  writeFileSync(join(dir, "images", "b.png"), PNG);
  writeFileSync(join(dir, "images", "c.svg"), "<svg></svg>");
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

// The Refusal a file is refused with, under the templates of `dir`.
function fileRefusalOf(text: string, dir?: string): Refusal {
  try {
    renderFile(fileWith(text), "token", null, dir);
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

// The body of a file with `markdown` under the header of the `boxed` template.
function boxedBody(markdown: string): string {
  const path = fileWith(`${BOXED_HEADER}\n${markdown}`);
  return bodyOf(renderFile(path, "token", null, BOXED_TEMPLATES).composition.html);
}

// The body of a file with `markdown` under the report's header.
function fileBody(markdown: string): string {
  return bodyOf(renderFile(fileWith(`${HEADER}\n${markdown}`), "token").composition.html);
}

describe("renderPage", () => {
  test("renders Markdown inside the document body", () => {
    const html = renderPage("# Hello", "report", {});
    expect(html).toContain('<div class="document-body">\n<h1 id="h-1">Hello</h1>');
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
  test("reads a table, a superscript, and a footnote at its call, where the stylesheet names them", () => {
    const html = (text: string) => bodyOf(renderPage(text, "boxed", {}, null, BOXED_TEMPLATES));
    expect(html("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<table>");
    expect(html("m^2^")).toContain("m<sup>2</sup>");
    expect(html("Text[^1].\n\n[^1]: A note.")).toContain(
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

describe("a text refused for what the stylesheet does not style", () => {
  // The file's lines: its header takes four, so the text starts on line 5.
  const DEEP = "#### Deep";
  const TABLE = "| a | b |\n|---|---|\n| 1 | 2 |";
  const NOTE = "Called[^1].\n\n[^1]: A note.";
  const SUPERSCRIPT = "m^2^";
  const told = (refusal: Refusal) => refusal.told.map(({ id, line }) => ({ id, line }));

  test("refuses a heading deeper than the base, at its line, in this template's words", () => {
    const refusal = styledRefusal("plain", `# Title\n\n${DEEP}\n`);
    expect(told(refusal)).toEqual([{ id: "heading-level", line: 7 }]);
    expect(refusal.message).toContain(
      "a heading of level 4 (####) is not in this template; its headings go down to level 3 (###)",
    );
  });

  test("refuses a table, a note and a superscript, each at its line", () => {
    expect(told(styledRefusal("plain", `# Title\n\n${TABLE}\n`))).toEqual([
      { id: "table-in-text", line: 7 },
    ]);
    expect(told(styledRefusal("plain", `# Title\n\n${NOTE}\n`))).toEqual([
      { id: "footnote-in-text", line: 7 },
      { id: "footnote-in-text", line: 9 },
    ]);
    expect(told(styledRefusal("plain", `# Title\n\n${SUPERSCRIPT}\n`))).toEqual([
      { id: "superscript-in-text", line: 7 },
    ]);
  });

  test("tells all four at once, in the order of the text, whether a file or a pasted text", () => {
    const text = `# Title\n\n${DEEP}\n\n${TABLE}\n\n${SUPERSCRIPT}\n\n${NOTE}\n`;
    expect(told(styledRefusal("plain", text))).toEqual([
      { id: "heading-level", line: 7 },
      { id: "table-in-text", line: 9 },
      { id: "superscript-in-text", line: 13 },
      { id: "footnote-in-text", line: 15 },
      { id: "footnote-in-text", line: 17 },
    ]);
    const pasted = styledRefusal("plain", text, true);
    expect(told(pasted)).toEqual([
      { id: "heading-level", line: 3 },
      { id: "table-in-text", line: 5 },
      { id: "superscript-in-text", line: 9 },
      { id: "footnote-in-text", line: 11 },
      { id: "footnote-in-text", line: 13 },
    ]);
    expect(pasted.message).toStartWith("Your text, line 3: ");
  });

  test("refuses them inside a ::: box as in the text", () => {
    const refusal = styledRefusal(
      "plain",
      `::: note\n${DEEP}\n\n${TABLE}\n\n${SUPERSCRIPT}\n:::\n`,
    );
    expect(told(refusal)).toEqual([
      { id: "heading-level", line: 6 },
      { id: "table-in-text", line: 8 },
      { id: "superscript-in-text", line: 12 },
    ]);
    expect(told(styledRefusal("plain", `::: note\n${DEEP}\n:::\n`, true))).toEqual([
      { id: "heading-level", line: 2 },
    ]);
  });

  test("never refuses the base: paragraphs, lists, emphasis, images, #, ## and ###", () => {
    const base =
      "# One\n\n## Two\n\n### Three\n\nA *word*, **bold**, `code` and a [link](https://example.org).\n\n" +
      "- a\n- b\n\n1. c\n\n> quoted\n\n---\n\n![A boat](a.png)\n\n::: note\n### In a box\n:::\n";
    const header = "---\ntemplate: plain\ntitle: Notes\n---\n";
    const { template } = renderFile(fileWith(header + base), "token", null, STYLED_TEMPLATES);
    expect(template).toBe("plain");
    expect(() =>
      renderPage(base.replace("![A boat](a.png)", "A boat."), "plain", {}, null, STYLED_TEMPLATES),
    ).not.toThrow();
  });

  test("takes what the stylesheet names, down to the deepest level it names", () => {
    const text = `##### Five\n\n${TABLE}\n\n${NOTE}\n\n${SUPERSCRIPT}\n`;
    const path = fileWith(`---\ntemplate: upto5\ntitle: Notes\n---\n${text}`);
    const html = bodyOf(renderFile(path, "token", null, STYLED_TEMPLATES).composition.html);
    expect(html).toContain('<h5 id="h-1">Five</h5>');
    expect(html).toContain("<table>");
    expect(html).toContain('<span class="footnote">A note.</span>');
    expect(html).toContain("m<sup>2</sup>");
    const refusal = styledRefusal("upto5", "###### Six\n");
    expect(told(refusal)).toEqual([{ id: "heading-level", line: 5 }]);
    expect(refusal.message).toContain("go down to level 5 (#####)");
  });

  test("takes what a stylesheet imported names, and refuses what no file names", () => {
    const path = fileWith(`---\ntemplate: imports\ntitle: Notes\n---\n${TABLE}\n`);
    expect(() => renderFile(path, "token", null, STYLED_TEMPLATES)).not.toThrow();
    expect(told(styledRefusal("imports", `${SUPERSCRIPT}\n`))).toEqual([
      { id: "superscript-in-text", line: 5 },
    ]);
  });

  test("reads a file that names no template with the base only, and still tells it", () => {
    expect(told(fileRefusalOf("# Notes\n\n#### Deep\n")).map(({ id }) => id)).toEqual([
      "no-template",
      "heading-level",
    ]);
  });

  test("speaks the language it is given", () => {
    speak("fr");
    try {
      expect(styledRefusal("plain", `${DEEP}\n`, true).message).toContain(
        "n'existe pas dans ce modèle",
      );
    } finally {
      speak("en");
    }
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
    expect(fileBody("# Hello")).toContain('<div class="document-body">\n<h1 id="h-1">Hello</h1>');
  });
});

describe("renderFile, the images", () => {
  test("writes an image alone on its line as an img in a paragraph, its src the server's address", () => {
    expect(fileBody("![A & B](a.png)")).toContain(
      '<p><img src="/sans-titre.art/tampon/files/token/a.png" alt="A &amp; B" data-use="0"></p>',
    );
  });

  test("writes an image with a caption as a figure, its caption shown as the client wrote it", () => {
    expect(fileBody('![A boat](a.png "Figure 1 : A *short* caption")')).toContain(
      '<figure><img src="/sans-titre.art/tampon/files/token/a.png" alt="A boat" data-use="0">' +
        "<figcaption>Figure 1 : A <em>short</em> caption</figcaption></figure>",
    );
  });

  test("writes an image in a link inside that link, in its figure when it has a caption", () => {
    expect(fileBody("[![Logo](images/b.png)](https://example.org)")).toContain(
      '<p><a href="https://example.org"><img src="/sans-titre.art/tampon/files/token/images/b.png" alt="Logo" data-use="0"></a></p>',
    );
    expect(fileBody('[![Logo](images/b.png "The logo")](https://example.org)')).toContain(
      '<figure><a href="https://example.org"><img src="/sans-titre.art/tampon/files/token/images/b.png" alt="Logo" data-use="0"></a>' +
        "<figcaption>The logo</figcaption></figure>",
    );
  });

  test("numbers each use of an image in the order of the text, and says where it is written", () => {
    const path = fileWith(
      `${HEADER}\n![Big](a.png)\n\n![Small](images/b.png)\n\n![Big again](a.png)\n`,
    );
    const { composition, uses } = renderFile(path, "token");
    expect(
      [...composition.html.matchAll(/alt="([^"]*)" data-use="(\d+)"/g)].map((m) => m.slice(1)),
    ).toEqual([
      ["Big", "0"],
      ["Small", "1"],
      ["Big again", "2"],
    ]);
    expect(uses.map((use) => use.src)).toEqual(["a.png", "images/b.png", "a.png"]);
    expect(uses.map((use) => use.where.at)).toEqual([
      "![Big](a.png)",
      "![Small](images/b.png)",
      "![Big again](a.png)",
    ]);
    expect(uses[0].where.file).toBe(path);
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

describe("renderFile, the boxes", () => {
  test("writes a box as a div of its name, its blocks written as the text's are", () => {
    const html = boxedBody(
      "::: note\nA *small* note.\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n:::",
    );
    expect(html).toStartWith(
      '<div class="document-body">\n<div class="note">\n<p>A <em>small</em> note.</p>\n<ul>',
    );
    expect(html).toContain("</ul>\n<table>");
    expect(html).toContain("</table>\n</div>\n");
  });

  test("writes the text around a box in its order, a box with no line as an empty div", () => {
    expect(boxedBody("Before.\n\n::: note\n:::\n\nAfter.")).toBe(
      '<div class="document-body">\n<p>Before.</p>\n<div class="note">\n</div>\n<p>After.</p>\n',
    );
  });

  test("calls a note inside a box, written in the box or outside it", () => {
    expect(boxedBody("::: note\nCalled[^1] here.\n:::\n\n[^1]: The note.")).toContain(
      '<p>Called<span class="footnote">The note.</span> here.</p>',
    );
    expect(boxedBody("::: note\nCalled[^1] here.\n\n[^1]: The note.\n:::")).toContain(
      '<p>Called<span class="footnote">The note.</span> here.</p>',
    );
  });

  test("has the drawings of a box the template inverts fetched inverted, and only those", () => {
    const path = fileWith(
      `${BOXED_HEADER}\n![Day](images/c.svg)\n\n::: dark\n![Night](images/c.svg)\n\n![A boat](images/b.png)\n:::\n\n::: note\n![Note](images/c.svg)\n:::\n`,
    );
    const { composition } = renderFile(path, "token", null, BOXED_TEMPLATES);
    expect(composition.html).toContain(
      `<img src="/sans-titre.art/tampon/files/token/images/c.svg" alt="Day" data-use="0">`,
    );
    expect(composition.html).toContain(
      `<img src="/sans-titre.art/tampon/inverted/token/images/c.svg" alt="Night" data-use="1">`,
    );
    expect(composition.html).toContain(
      `<img src="/sans-titre.art/tampon/files/token/images/b.png" alt="A boat" data-use="2">`,
    );
    expect(composition.html).toContain(
      `<img src="/sans-titre.art/tampon/files/token/images/c.svg" alt="Note" data-use="3">`,
    );
    expect([...composition.images.keys()].sort()).toEqual(["images/b.png", "images/c.svg"]);
    expect([...composition.inverted.keys()]).toEqual(["images/c.svg"]);
  });

  test("writes the images of a box as the text's, checked and held for the server", () => {
    const path = fileWith(
      `${BOXED_HEADER}\n::: note\n![A boat](images/b.png "Its caption")\n:::\n`,
    );
    const { composition } = renderFile(path, "token", null, BOXED_TEMPLATES);
    expect(composition.html).toContain(
      '<div class="note">\n<figure><img src="/sans-titre.art/tampon/files/token/images/b.png" alt="A boat" data-use="0">',
    );
    expect([...composition.images.keys()]).toEqual(["images/b.png"]);
  });

  test("refuses the image of a box that is missing, with its line", () => {
    const refusal = fileRefusalOf(
      `${BOXED_HEADER}\n::: note\n![A boat](nope.png)\n:::\n`,
      BOXED_TEMPLATES,
    );
    expect(refusal.told.map(({ id, line }) => ({ id, line }))).toEqual([
      { id: "image-not-found", line: 7 },
    ]);
  });

  test("refuses a box the template does not declare, naming those it does", () => {
    const refusal = fileRefusalOf(`${BOXED_HEADER}\n::: night\nx\n:::\n`, BOXED_TEMPLATES);
    expect(refusal.told[0]).toMatchObject({ id: "group-unknown", line: 6 });
    expect(refusal.message).toContain("Possible: contents, cover, dark, note, plan.");
  });

  test("refuses a box in a box, an option the template does not declare, a box never closed", () => {
    const refusal = fileRefusalOf(
      `${BOXED_HEADER}\n::: note\n::: cover\n:::\n\n::: contents {wide}\nx\n:::\n\n::: plan\nx\n`,
      BOXED_TEMPLATES,
    );
    expect(refusal.told.map(({ id }) => id).sort()).toEqual([
      "box-in-box",
      "fence-modifier",
      "group-not-closed",
    ]);
    expect(refusal.message).toContain(
      "does not exist for this block in this template. Possible: —.",
    );
  });

  test("keeps refusing every box where the template has no bricks", () => {
    expect(fileRefusalOf(`${HEADER}\n::: note\nx\n:::\n`).told[0].id).toBe("group-none");
  });

  test("tells a template whose bricks are wrong as the designer's fault, not the text's", () => {
    const dir = mkdtempSync(join(tmpdir(), "tampon-renderer-wrong-"));
    mkdirSync(join(dir, "wrong", "bricks", "note"), { recursive: true });
    writeFileSync(join(dir, "wrong", "brick.json"), JSON.stringify({ title: "text" }));
    writeFileSync(join(dir, "wrong", "wrong.css"), "");
    writeFileSync(join(dir, "wrong", "bricks", "note", "brick.json"), "{}");
    expect(() => renderPage("x", "wrong", {}, null)).not.toThrow(Refusal);
    expect(() =>
      renderFile(fileWith("---\ntemplate: wrong\ntitle: x\n---\n"), "token", null, dir),
    ).toThrow(TemplateError);
  });
});

describe("renderFile, the headings and the contents", () => {
  test("gives every heading an id, in the order of the text, the headings of a box included", () => {
    const html = boxedBody("# One\n\n::: note\n## Two\n\nText\n\nThree\n=====\n:::\n\n### Four");
    expect([...html.matchAll(/<h(\d) id="(h-\d+)">/g)].map(([, level, id]) => [level, id])).toEqual(
      [
        ["1", "h-1"],
        ["2", "h-2"],
        ["1", "h-3"],
        ["3", "h-4"],
      ],
    );
  });

  test("follows a contents box with the links to the headings of its levels, in its div", () => {
    const html = boxedBody(
      "::: contents\n# Contents\n:::\n\n# One\n\n## Two\n\n### Deep\n\n# Three",
    );
    expect(html).toContain(
      '<div class="contents">\n<h1 id="h-1">Contents</h1>\n' +
        '<nav><ol>\n<li class="level-1"><a href="#h-2">One</a></li>\n' +
        '<li class="level-2"><a href="#h-3">Two</a></li>\n' +
        '<li class="level-1"><a href="#h-5">Three</a></li>\n</ol></nav>\n</div>',
    );
  });

  test("lists what comes after the box only, so a cover before it is left out", () => {
    const html = boxedBody(
      "::: cover\n# The title\n:::\n\n::: contents\n# Contents\n:::\n\n# One\n\n::: note\n## In a box\n:::",
    );
    expect(html).not.toContain('href="#h-1"');
    expect(html).not.toContain('href="#h-2"');
    expect(html).toContain('<a href="#h-3">One</a>');
    expect(html).toContain('<li class="level-2"><a href="#h-4">In a box</a></li>');
  });

  test("lists the levels each contents box declares, and two boxes list each their own", () => {
    const html = boxedBody("::: plan\n:::\n\n::: contents\n:::\n\n# One\n\n## Two");
    const [plan, contents] = html.split('<div class="contents">');
    expect(plan).toContain('<li class="level-1"><a href="#h-1">One</a></li>');
    expect(plan).not.toContain("level-2");
    expect(contents).toContain('<li class="level-2"><a href="#h-2">Two</a></li>');
  });

  test("keeps the inline HTML of a heading, and leaves out its links and notes", () => {
    const html = boxedBody(
      "::: contents\n:::\n\n# A *new* [site](https://example.org)[^1] & more\n\n[^1]: A note.",
    );
    expect(html).toContain(
      '<li class="level-1"><a href="#h-1">A <em>new</em> site &amp; more</a></li>',
    );
    // The heading itself keeps its link and its note.
    expect(html).toContain('<h1 id="h-1">A <em>new</em> <a href="https://example.org">site</a>');
    expect(html).toContain('<span class="footnote">A note.</span> &amp; more</h1>');
  });

  test("writes no list when no heading follows the box", () => {
    const html = boxedBody("# One\n\n::: contents\n# Contents\n:::\n\nText.");
    expect(html).toContain('<div class="contents">\n<h1 id="h-2">Contents</h1>\n</div>');
    expect(html).not.toContain("<nav>");
  });

  test("writes no contents where the template declares none", () => {
    expect(boxedBody("::: note\n# Aside\n:::\n\n# One")).not.toContain("<nav>");
    expect(fileBody("# One\n\n## Two")).not.toContain("<nav>");
  });
});

describe("renderFile, the booklet starter", () => {
  const { composition } = renderFile("templates/booklet/booklet.md", "token");
  const html = composition.html;

  test("opens each of the booklet's boxes as a div of its name", () => {
    for (const box of ["cover", "contents", "note", "dark", "light", "sheets", "form"]) {
      expect(html).toContain(`<div class="${box}">`);
    }
    // The cover first, then the contents.
    expect(html.indexOf('<div class="cover">')).toBeLessThan(
      html.indexOf('<div class="contents">'),
    );
  });

  test("lists the headings after its contents, each linked, its cover left out", () => {
    const contents = html.slice(html.indexOf("<nav>"), html.indexOf("</nav>"));
    expect(contents).toContain('<li class="level-1"><a href="#h-3">1. The idea</a></li>');
    expect(contents).toContain('<li class="level-2"><a href="#h-4">What a seed needs</a>');
    expect(contents).not.toContain("Seedlings on a windowsill");
    expect(contents).not.toContain("Contents");
  });

  test("writes its figures with their captions and serves its three images", () => {
    expect(html.match(/<figcaption>Figure \d: /g)).toHaveLength(3);
    expect([...composition.images.keys()].sort()).toEqual([
      "images/growth-strip.png",
      "images/windowsill.svg",
    ]);
    expect([...composition.inverted.keys()]).toEqual(["images/sowing.svg"]);
  });

  test("calls a note inside a box, and another in the text", () => {
    expect(html.match(/<span class="footnote">/g)).toHaveLength(2);
    const dark = html.slice(
      html.indexOf('<div class="dark">'),
      html.indexOf('<div class="light">'),
    );
    expect(dark).toContain('<span class="footnote">A towel laid flat');
  });
});
