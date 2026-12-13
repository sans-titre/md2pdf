// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Refusal } from "../src/refusals";
import { type Rendered, renderFile } from "../src/renderer";
import { DEFAULT_MIN_RESOLUTION, tooCoarse } from "../src/resolution";
import { listTemplates } from "../src/template";

// What a client writes (docs/user.md) and what a designer declares
// (docs/designer.md, templates/README.md): each test is one of their cases,
// checked by what the page holds that the printer will lay out, or by the
// refusal and its line. The client's cases are written under the bundled
// templates; a designer's declaration (the keys of a header, the boxes, what
// the stylesheet names) is written in a folder of templates of the test's own.
// The PDF itself is read by scripts/dev/test-md2pdf.sh, the reader's own
// refusals by md2web's tests, the formats of an image by test/images.test.ts.

const TOKEN = "token";
const PNG = Buffer.from("\x89PNG\r\n\x1a\nrest of the file", "latin1");

// What a template declares: the keys its header gives (all text), its
// stylesheet, and the boxes of its bricks/, each by its brick.json.
type TemplateSpec = { keys: string[]; css?: string; boxes?: Record<string, object> };

const NOTE = { text: "markdown" };

// The templates of the tests' own:
// - memo declares a language and a key of its own, and styles nothing more;
// - plain styles nothing beyond the base (no h4, table, note or superscript),
//   and has one box;
// - boxed names h5, a table, a note and a superscript in its stylesheet, and
//   has a cover, a note, a contents of two levels, a plan of one, and a dark
//   box whose drawings are inverted.
const SPECS: Record<string, TemplateSpec> = {
  memo: { keys: ["title", "lang", "subtitle"] },
  plain: { keys: ["title"], css: "h1, h2, h3, p { margin: 0; }", boxes: { note: NOTE } },
  boxed: {
    keys: ["title"],
    css: "h5, table, .footnote, sup { margin: 0; }",
    boxes: {
      cover: NOTE,
      note: NOTE,
      contents: { text: "markdown", contents: [1, 2] },
      plan: { text: "markdown", contents: [1] },
      dark: { text: "markdown", drawings: "inverted" },
    },
  },
};

const TEMPLATES = (() => {
  const dir = mkdtempSync(join(tmpdir(), "md2pdf-renderer-templates-"));
  for (const [name, { keys, css = "", boxes = {} }] of Object.entries(SPECS)) {
    mkdirSync(join(dir, name));
    const declared = Object.fromEntries(keys.map((key) => [key, "text"]));
    writeFileSync(join(dir, name, "brick.json"), JSON.stringify(declared));
    writeFileSync(join(dir, name, `${name}.css`), css);
    for (const [box, brick] of Object.entries(boxes)) {
      mkdirSync(join(dir, name, "bricks", box), { recursive: true });
      writeFileSync(join(dir, name, "bricks", box, "brick.json"), JSON.stringify(brick));
    }
  }
  return dir;
})();

// The header each test writes its text under: the keys its template asks for.
const AS_REPORT =
  "---\ntemplate: report\ntitle: Notes\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n";
const HEADERS: Record<string, string> = {
  report: AS_REPORT,
  letter: AS_REPORT.replace("report", "letter"),
  plain: "---\ntemplate: plain\ntitle: Notes\n---\n",
  boxed: "---\ntemplate: boxed\ntitle: Notes\n---\n",
};

// A folder holding the `.md` file with `text`, an image `a.png`, one with a
// space in its name, and below, `images/b.png` and a drawing `images/c.svg`.
// Returns the file's path.
function fileWith(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "md2pdf-renderer-"));
  mkdirSync(join(dir, "images"));
  writeFileSync(join(dir, "a.png"), PNG);
  writeFileSync(join(dir, "my photo.png"), PNG);
  writeFileSync(join(dir, "images", "b.png"), PNG);
  writeFileSync(join(dir, "images", "c.svg"), "<svg></svg>");
  const path = join(dir, "notes.md");
  writeFileSync(path, text);
  return path;
}

// The file a client writes for `template`: its header, a blank line, the text.
// A template of the tests' own is found in their folder, a bundled one where
// md2pdf keeps them.
function compose(template: string, markdown: string): Rendered {
  const dir = template in SPECS ? TEMPLATES : undefined;
  return renderFile(fileWith(`${HEADERS[template]}\n${markdown}`), TOKEN, null, dir);
}

// The memo, with the lines of the header the test gives it.
function composeMemo(header: string, markdown: string): Rendered["composition"] {
  const text = `---\ntemplate: memo\n${header}\n---\n\n${markdown}\n`;
  return renderFile(fileWith(text), TOKEN, null, TEMPLATES).composition;
}

// The line of the file where the `n`th line of the text stands, the first being 1.
const lineOf = (template: string, n: number): number => HEADERS[template].split("\n").length + n;

// The Refusal a call ends on, or the test fails.
function refused(call: () => unknown): Refusal {
  try {
    call();
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error("the text was not refused");
}

const refusalOf = (template: string, markdown: string): Refusal =>
  refused(() => compose(template, markdown));

// What a refusal tells, as the ids and the lines it names.
const told = (refusal: Refusal) => refusal.told.map(({ id, line }) => ({ id, line }));

// What the page holds of the text, from its body's opening.
function bodyOf(template: string, markdown: string): string {
  const { html } = compose(template, markdown).composition;
  return html.slice(html.indexOf('<div class="document-body">'), html.indexOf("  </div>\n</body>"));
}

describe("a header that gives the template its keys", () => {
  test("each key reaches the page as the template's element, in its order; the title names the document", () => {
    const { composition, template } = compose("report", "# Notes");
    const html = composition.html;

    expect(template).toBe("report");
    const running = [
      ...html.matchAll(/<div class="running-(\w+)" aria-hidden="true">(.*?)<\/div>/g),
    ].map(([, key, value]) => [key, value]);
    expect(running).toEqual([
      ["title", "Notes"],
      ["date", "June 2026"],
      ["author", "Jane Doe"],
    ]);
    expect(html.indexOf("running-author")).toBeLessThan(html.indexOf("document-body"));
    expect(html).toContain("<title>Notes</title>");
    expect(html).toContain("/templates/report/report.css");
    // The template's own key, and the language, are drawn by no element.
    expect(html).not.toContain("running-template");
    expect(html).not.toContain("running-lang");
  });

  test("lang is the document's language: on the page, drawn nowhere", () => {
    const { html } = composeMemo("title: Notes\nlang: fr-FR\nsubtitle: Bilan", "Bonjour");

    expect(html).toContain('<html lang="fr-FR">');
    expect(html).not.toContain("running-lang");
    expect(html).toContain('<div class="running-subtitle" aria-hidden="true">Bilan</div>');
  });

  test("a template that declares no lang is set in English", () => {
    expect(compose("boxed", "x").composition.html).toContain('<html lang="en">');
  });
});

describe("a text every template takes", () => {
  test("paragraphs, lists, emphasis, links, images and the headings # to ###, each heading with its id", () => {
    const html = bodyOf(
      "plain",
      "# One\n\n## Two\n\n### Three\n\nA *word*, **bold**, `code` and a [link](https://example.org).\n\n" +
        "- a\n- b\n\n1. c\n\n> quoted\n\n---\n\n![A boat](a.png)\n",
    );

    for (const written of [
      '<h1 id="h-1">One</h1>',
      '<h2 id="h-2">Two</h2>',
      '<h3 id="h-3">Three</h3>',
      "<em>word</em>",
      "<strong>bold</strong>",
      "<code>code</code>",
      '<a href="https://example.org">link</a>',
      "<ul>",
      "<ol>",
      "<blockquote>",
      "<hr>",
      '<p><img src="/sans-titre.art/md2pdf/files/token/a.png" alt="A boat" data-use="0"></p>',
    ]) {
      expect(html).toContain(written);
    }
  });

  test("a column of figures is aligned right by the colon under its header, the first column not", () => {
    const html = bodyOf("report", "| Item | Amount |\n|---|---:|\n| Rent | €2,400 |");

    expect(html).toContain("<th>Item</th>");
    expect(html).toContain('<th style="text-align:right">Amount</th>');
    expect(html).toContain("<td>Rent</td>");
    expect(html).toContain('<td style="text-align:right">€2,400</td>');
  });
});

describe("what a template takes beyond the base is what its stylesheet names", () => {
  test("a template that styles h5, a table, a note and a superscript takes them, down to the deepest heading it names", () => {
    const html = bodyOf(
      "boxed",
      "##### Five\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nCalled[^1] and m^2^.\n\n[^1]: A note.",
    );

    expect(html).toContain('<h5 id="h-1">Five</h5>');
    expect(html).toContain("<table>");
    // The note's text sits where it is called, which print puts at the foot.
    expect(html).toContain('Called<span class="footnote">A note.</span> and m<sup>2</sup>.');
    const refusal = refusalOf("boxed", "###### Six");
    expect(told(refusal)).toEqual([{ id: "heading-level", line: lineOf("boxed", 1) }]);
    expect(refusal.message).toContain("go down to level 5 (#####)");
  });

  test("a template that styles none refuses a deeper heading, a table, a superscript and a note, each at its line, all at once, a box's included", () => {
    const refusal = refusalOf(
      "plain",
      [
        "# Title",
        "",
        "#### Deep",
        "",
        "::: note",
        "| a | b |",
        "|---|---|",
        "| 1 | 2 |",
        ":::",
        "",
        "m^2^",
        "",
        "Called[^1].",
        "",
        "[^1]: A note.",
      ].join("\n"),
    );

    expect(told(refusal)).toEqual([
      { id: "heading-level", line: lineOf("plain", 3) },
      { id: "table-in-text", line: lineOf("plain", 6) },
      { id: "superscript-in-text", line: lineOf("plain", 11) },
      { id: "footnote-in-text", line: lineOf("plain", 13) },
      { id: "footnote-in-text", line: lineOf("plain", 15) },
    ]);
    expect(refusal.message).toContain(
      "a heading of level 4 (####) is not in this template; its headings go down to level 3 (###)",
    );
  });
});

describe("a text with no template", () => {
  test("is refused for it, and what its text holds beyond the base is told with that", () => {
    const refusal = refused(() =>
      renderFile(fileWith("# Notes\n\n#### Deep\n\nOne<br>two\n"), TOKEN),
    );

    expect(told(refusal)).toEqual([
      { id: "no-template", line: undefined },
      { id: "heading-level", line: 3 },
      { id: "html-in-text", line: 5 },
    ]);
  });
});

describe("a letter", () => {
  test("its recipient goes in a ::: to box, a line of the address each, before the text", () => {
    const html = bodyOf(
      "letter",
      "::: to\nMs Claire Martin\\\n12 rue des Exemples\\\n69001 LYON\n:::\n\n*Lyon, 12 July 2026*",
    );

    expect(html).toContain(
      '<div class="to">\n<p>Ms Claire Martin<br>\n12 rue des Exemples<br>\n69001 LYON</p>\n</div>',
    );
    expect(html.indexOf('<div class="to">')).toBeLessThan(html.indexOf("Lyon, 12 July 2026"));
  });

  test("takes no box but the recipient's: another is refused at its line, telling which it takes", () => {
    const refusal = refusalOf("letter", "::: note\nx\n:::");

    expect(told(refusal)).toEqual([{ id: "group-unknown", line: lineOf("letter", 1) }]);
    expect(refusal.message).toContain("Possible: to.");
  });
});

describe("the boxes a template declares", () => {
  test("a box is a div of its name around its blocks, written as the text's are, in the order of the text", () => {
    const html = bodyOf(
      "boxed",
      "Before.\n\n::: note\nA *small* note.\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n:::\n\nAfter.",
    );

    expect(html).toBe(
      '<div class="document-body">\n<p>Before.</p>\n<div class="note">\n<p>A <em>small</em> note.</p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>\n' +
        "<table>\n<thead>\n<tr>\n<th>a</th>\n<th>b</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>1</td>\n<td>2</td>\n</tr>\n</tbody>\n</table>\n</div>\n<p>After.</p>\n",
    );
  });

  test("a box inside a box is refused at its line", () => {
    const refusal = refusalOf("boxed", "::: note\n::: cover\n:::\n");

    expect(told(refusal)).toEqual([{ id: "box-in-box", line: lineOf("boxed", 2) }]);
  });

  test("an option in {…}, on a box or on an image, is refused: no template declares one", () => {
    const refusal = refusalOf("boxed", "::: note {wide}\nx\n:::\n\n![Logo](a.png){narrow}");

    expect(told(refusal)).toEqual([
      { id: "fence-modifier", line: lineOf("boxed", 1) },
      { id: "image-modifier", line: lineOf("boxed", 5) },
    ]);
    expect(refusal.message).toContain(
      "does not exist for this block in this template. Possible: —.",
    );
  });

  test("known flaw: an option of an image is told at the first line that holds it, the one of a box before it", () => {
    const refusal = refusalOf("boxed", "::: note {wide}\nx\n:::\n\n![Logo](a.png){wide}");

    expect(told(refusal)).toEqual([
      { id: "fence-modifier", line: lineOf("boxed", 1) },
      { id: "image-modifier", line: lineOf("boxed", 1) },
    ]);
  });

  test("the drawings of a box declared inverted are fetched inverted, and only those", () => {
    const { composition } = renderFile(
      fileWith(
        `${HEADERS.boxed}\n![Day](images/c.svg)\n\n::: dark\n![Night](images/c.svg)\n\n![A boat](images/b.png)\n:::\n\n::: note\n![Note](images/c.svg)\n:::\n`,
      ),
      TOKEN,
      null,
      TEMPLATES,
    );
    const html = composition.html;

    expect(html).toContain('alt="Day" data-use="0"');
    expect(html).toContain(
      '<img src="/sans-titre.art/md2pdf/inverted/token/images/c.svg" alt="Night" data-use="1">',
    );
    // A photograph is never turned, and a box not declared inverted draws as the text does.
    expect(html).toContain(
      '<img src="/sans-titre.art/md2pdf/files/token/images/b.png" alt="A boat" data-use="2">',
    );
    expect(html).toContain(
      '<img src="/sans-titre.art/md2pdf/files/token/images/c.svg" alt="Note" data-use="3">',
    );
    expect([...composition.inverted.keys()]).toEqual(["images/c.svg"]);
  });
});

describe("the headings and the contents", () => {
  test("every heading has an id, h-1, h-2…, in the order of the text, a box's included", () => {
    const html = bodyOf(
      "boxed",
      "# One\n\n::: note\n## Two\n\nText\n\nThree\n=====\n:::\n\n### Four",
    );

    expect([...html.matchAll(/<h(\d) id="(h-\d+)">/g)].map(([, level, id]) => [level, id])).toEqual(
      [
        ["1", "h-1"],
        ["2", "h-2"],
        ["1", "h-3"],
        ["3", "h-4"],
      ],
    );
  });

  test("a contents box is followed by the links to the headings of its levels that come after it, the deeper ones left out", () => {
    const html = bodyOf(
      "boxed",
      "::: contents\n# Contents\n:::\n\n# One\n\n## Two\n\n### Deep\n\n# Three",
    );

    expect(html).toContain(
      '<div class="contents">\n<h1 id="h-1">Contents</h1>\n' +
        '<nav><ol>\n<li class="level-1"><a href="#h-2">One</a></li>\n' +
        '<li class="level-2"><a href="#h-3">Two</a></li>\n' +
        '<li class="level-1"><a href="#h-5">Three</a></li>\n</ol></nav>\n</div>',
    );
  });

  test("each contents box lists the levels it declares, and a second one lists what follows it", () => {
    const html = bodyOf("boxed", "::: plan\n:::\n\n::: contents\n:::\n\n# One\n\n## Two");
    const [plan, contents] = html.split('<div class="contents">');

    expect(plan).toContain('<li class="level-1"><a href="#h-1">One</a></li>');
    expect(plan).not.toContain("level-2");
    expect(contents).toContain('<li class="level-2"><a href="#h-2">Two</a></li>');
  });

  test("an entry keeps the emphasis of its heading, and leaves out its link and its note", () => {
    const html = bodyOf(
      "boxed",
      "::: contents\n:::\n\n# A *new* [site](https://example.org)[^1] & more\n\n[^1]: A note.",
    );

    expect(html).toContain(
      '<li class="level-1"><a href="#h-1">A <em>new</em> site &amp; more</a></li>',
    );
    // The heading itself keeps its link and its note.
    expect(html).toContain('<h1 id="h-1">A <em>new</em> <a href="https://example.org">site</a>');
    expect(html).toContain('<span class="footnote">A note.</span> &amp; more</h1>');
  });

  test("a contents box with no heading after it has no list", () => {
    const html = bodyOf("boxed", "# One\n\n::: contents\n# Contents\n:::\n\nText.");

    expect(html).toContain('<div class="contents">\n<h1 id="h-2">Contents</h1>\n</div>');
    expect(html).not.toContain("<nav>");
  });
});

describe("the images of a text", () => {
  test("an image alone on its line is an img in a paragraph, which the printer fetches from the server", () => {
    const { composition } = compose("report", "![A & B](a.png)");

    expect(composition.html).toContain(
      '<p><img src="/sans-titre.art/md2pdf/files/token/a.png" alt="A &amp; B" data-use="0"></p>',
    );
    expect([...composition.images.keys()]).toEqual(["a.png"]);
  });

  test("an image with a caption is a figure, its caption shown as the client wrote it", () => {
    expect(bodyOf("report", '![A boat](a.png "Figure 1 : A *short* caption")')).toContain(
      '<figure><img src="/sans-titre.art/md2pdf/files/token/a.png" alt="A boat" data-use="0">' +
        "<figcaption>Figure 1 : A <em>short</em> caption</figcaption></figure>",
    );
  });

  test("an image in a link stays inside it, in its figure when it has a caption", () => {
    expect(bodyOf("report", "[![Logo](images/b.png)](https://example.org)")).toContain(
      '<p><a href="https://example.org"><img src="/sans-titre.art/md2pdf/files/token/images/b.png" alt="Logo" data-use="0"></a></p>',
    );
    expect(bodyOf("report", '[![Logo](images/b.png "The logo")](https://example.org)')).toContain(
      '<figure><a href="https://example.org"><img src="/sans-titre.art/md2pdf/files/token/images/b.png" alt="Logo" data-use="0"></a>' +
        "<figcaption>The logo</figcaption></figure>",
    );
  });

  test("a photo whose name has a space is found, and the printer is given its address encoded", () => {
    const { composition } = compose("report", "![A boat](my%20photo.png)");

    expect(composition.html).toContain("/files/token/my%20photo.png");
    expect([...composition.images.keys()]).toEqual(["my photo.png"]);
  });

  test("a missing image is refused at its line", () => {
    const refusal = refusalOf("report", "# Notes\n\n![A boat](nope.png)");

    expect(told(refusal)).toEqual([{ id: "image-not-found", line: lineOf("report", 3) }]);
    expect(refusal.message).toContain("the image nope.png is not in");
  });

  test("an image of a box is checked as the text's are: a missing one is refused at its line", () => {
    const refusal = refusalOf("boxed", "::: note\n![A boat](nope.png)\n:::\n");

    expect(told(refusal)).toEqual([{ id: "image-not-found", line: lineOf("boxed", 2) }]);
  });

  test("a photo used twice, the second too coarse, is told at the line of the second", () => {
    const { composition, uses } = compose("report", "![Big](a.png)\n\n![Small](a.png)");
    // As the printer measures the pages (print_pdf.py): each use of an image by
    // the number the page carries, its pixels and the size of its box.
    const measured = ["Big", "Small"].map((alt, at) => ({
      src: "a.png",
      use: Number(composition.html.match(new RegExp(`alt="${alt}" data-use="(\\d+)"`))?.[1]),
      pixels: { width: 300, height: 300 },
      // 3 inches, then 6: 100 dpi, then 50.
      box: { width: 288 * (at + 1), height: 288 * (at + 1) },
    }));

    const coarse = tooCoarse(measured, uses, DEFAULT_MIN_RESOLUTION);

    expect(coarse.flatMap(told)).toEqual([
      { id: "image-resolution", line: lineOf("report", 1) },
      { id: "image-resolution", line: lineOf("report", 3) },
    ]);
  });
});

describe("a document in its language", () => {
  test("in French, the spaces are set in the text and in the header's values, typed or not", () => {
    const { html } = composeMemo(
      "title: Notes\nlang: fr\nsubtitle: Bilan : 12 kg!",
      'Bonjour! Il dit "oui".',
    );
    // The memo has no font that draws the narrow space: it is printed as a full one.
    const FULL = " ";

    expect(html).toContain(`<p>Bonjour${FULL}! Il dit «${FULL}oui${FULL}».</p>`);
    expect(html).toContain(
      `<div class="running-subtitle" aria-hidden="true">Bilan${FULL}: 12${FULL}kg${FULL}!</div>`,
    );
  });

  test("the title a PDF reader shows is set as the page's", () => {
    const { html } = composeMemo('title: L\'été "chaud"\nlang: en\nsubtitle: Notes', "Hello.");
    expect(html).toContain("<title>L’été “chaud”</title>");
  });

  test("in English, the quotes and apostrophes typed straight are printed as English's own", () => {
    expect(bodyOf("plain", 'He said "Hello" and it\'s fine.')).toContain(
      "<p>He said “Hello” and it’s fine.</p>",
    );
  });
});

describe("a template's starter", () => {
  test("the starter of each template there is is read without a refusal", () => {
    for (const name of listTemplates()) {
      const { template } = renderFile(join("templates", name, `${name}.md`), TOKEN);
      expect(template).toBe(name);
    }
  });
});

// What a text or a header could do to the page the printer lays out, or to the
// files around it: one test for each harm.
describe("a text that would do harm", () => {
  test("HTML or a script in a text is refused at its line: none reaches the page", () => {
    const refusal = refusalOf("report", "One<br>two\n\n<script>alert(1)</script>");

    expect(told(refusal)).toEqual([
      { id: "html-in-text", line: lineOf("report", 1) },
      { id: "html-in-text", line: lineOf("report", 3) },
    ]);
    expect(refusal.message).toContain('"<script>alert(1)</script>" is HTML');
  });

  test("an image from outside the text's folder (a path out of it, an absolute path, an address) is refused at its line", () => {
    const refusal = refusalOf(
      "report",
      "![a](../c.png)\n\n![b](/etc/hostname)\n\n![c](https://example.org/c.png)",
    );

    expect(told(refusal)).toEqual([
      { id: "image-outside", line: lineOf("report", 1) },
      { id: "image-not-beside", line: lineOf("report", 3) },
      { id: "image-not-beside", line: lineOf("report", 5) },
    ]);
  });

  test("a value of the header that holds HTML is written as text", () => {
    const { html } = composeMemo(
      "title: <script>alert(1)</script>\nlang: en\nsubtitle: A & B",
      "x",
    );

    expect(html).toContain("<title>&lt;script&gt;alert(1)&lt;/script&gt;</title>");
    expect(html).toContain('aria-hidden="true">&lt;script&gt;alert(1)&lt;/script&gt;</div>');
    expect(html).toContain("A &amp; B");
    expect(html).not.toContain("<script");
  });

  test("the address of the link round an image stays in its attribute", () => {
    const html = bodyOf(
      "report",
      '[![Logo](images/b.png)](https://example.org/?q=a"onmouseover="x)',
    );

    expect(html).toContain('<a href="https://example.org/?q=a&quot;onmouseover=&quot;x">');
    expect(html).not.toContain('onmouseover="x"');
  });
});
