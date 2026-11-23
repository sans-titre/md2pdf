// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Refusal } from "../src/refusals";
import {
  isLanguageTag,
  listTemplates,
  readDeclaration,
  readHeader,
  TemplateError,
} from "../src/template";

// A folder of templates: each name with what its brick.json holds (a string is
// written as it is, to be wrong), and whether its stylesheet is there.
function templatesWith(
  templates: Record<string, { brick?: object | string; css?: boolean }>,
): string {
  const dir = mkdtempSync(join(tmpdir(), "tampon-template-"));
  for (const [name, { brick, css = true }] of Object.entries(templates)) {
    mkdirSync(join(dir, name));
    if (brick !== undefined) {
      const text = typeof brick === "string" ? brick : JSON.stringify(brick);
      writeFileSync(join(dir, name, "brick.json"), text);
    }
    if (css) writeFileSync(join(dir, name, `${name}.css`), "");
  }
  return dir;
}

// What a template's declaration is refused with.
function faultsOf(brick: object | string): string[] {
  const dir = templatesWith({ memo: { brick } });
  try {
    readDeclaration("memo", dir);
  } catch (error) {
    if (error instanceof TemplateError) return error.faults;
    throw error;
  }
  throw new Error("the declaration was not refused");
}

const MEMO = {
  memo: { brick: { title: "text", date: "date", author: "text", lang: "text" } },
};

// A file holding `text`, as a header is found again in it for its line.
function fileWith(text: string): string {
  const path = join(mkdtempSync(join(tmpdir(), "tampon-header-")), "memo.md");
  writeFileSync(path, text);
  return path;
}

// What a file's header is refused with, as [id, line].
function refusedWith(text: string, dir: string): [string, number | undefined][] {
  const { noted } = readHeader(text, fileWith(text), dir);
  return noted.flatMap((refusal) => refusal.told.map(({ id, line }) => [id, line]));
}

const FULL =
  "---\ntemplate: memo\ntitle: Notes\ndate: 2026-06\nauthor: Jane Doe\nlang: en-GB\n---\n";

describe("listTemplates", () => {
  test("lists the bundled templates, each a folder", () => {
    expect(listTemplates()).toEqual(["letter", "report"]);
  });

  test("takes a folder with a brick.json and its stylesheet, and leaves the rest aside", () => {
    const dir = templatesWith({
      memo: { brick: { title: "text" } },
      "no-css": { brick: { title: "text" }, css: false },
      "no-brick": {},
    });
    writeFileSync(join(dir, "README.md"), "not a template");
    expect(listTemplates(dir)).toEqual(["memo"]);
  });
});

describe("readDeclaration", () => {
  test("reads the keys of a bundled template, with their types", () => {
    expect(readDeclaration("report")).toEqual({ title: "text", date: "text", author: "text" });
  });

  test("keeps the order the template declares its keys in, and takes dates and a language", () => {
    const dir = templatesWith(MEMO);
    expect(Object.entries(readDeclaration("memo", dir))).toEqual([
      ["title", "text"],
      ["date", "date"],
      ["author", "text"],
      ["lang", "text"],
    ]);
  });

  test("tells a fault as the designer's, naming the template", () => {
    const dir = templatesWith({ memo: { brick: { date: "text" } } });
    expect(() => readDeclaration("memo", dir)).toThrow(
      'The template "memo" has a fault, for its designer: "title" is required, as text',
    );
  });

  test("refuses a brick.json that is no JSON, or no object", () => {
    expect(faultsOf("{ title: text")[0]).toStartWith("brick.json cannot be read");
    expect(faultsOf("[]")).toEqual(["brick.json is not an object of keys and their types"]);
  });

  test("refuses a template that declares no title, or a title that is no text", () => {
    expect(faultsOf({ author: "text" })).toEqual(['"title" is required, as text']);
    expect(faultsOf({ title: "date" })).toEqual(['"title" is required, as text']);
  });

  test("refuses a type that is none of md2web's, and one Tampon does not take", () => {
    expect(faultsOf({ title: "text", cover: "colour" })).toEqual([
      '"cover" has the type "colour", which is none of md2web\'s: ' +
        "text, date, image, markdown, entries, inverse, folder, computed, images, lines, pairs",
    ]);
    expect(faultsOf({ title: "text", cover: "image" })).toEqual([
      '"cover" has the type "image", which Tampon does not take: text, date',
    ]);
    expect(faultsOf({ title: "text", cover: 3 })[0]).toStartWith('"cover" has the type 3,');
  });

  test("refuses the engine's own key, declared", () => {
    expect(faultsOf({ title: "text", template: "text" })).toEqual([
      '"template" is the engine\'s own key and is never declared',
    ]);
  });

  test("refuses a key a header cannot hold", () => {
    expect(faultsOf({ title: "text", "Cover Page": "text" })).toEqual([
      '"Cover Page" is not a key a header can hold: lowercase letters, digits and dashes',
    ]);
  });

  test("refuses a language that is no text", () => {
    expect(faultsOf({ title: "text", lang: "date" })).toEqual([
      '"lang" is the document\'s language, a text',
    ]);
  });

  test("tells every fault at once", () => {
    expect(faultsOf({ template: "text", cover: "image" })).toHaveLength(3);
  });
});

describe("readHeader", () => {
  const dir = templatesWith(MEMO);

  test("reads the template, the declared keys and the text under the header", () => {
    const header = readHeader(`${FULL}\n# Notes\n`, fileWith(FULL), dir);
    expect(header.noted).toEqual([]);
    expect(header.template).toBe("memo");
    expect(header.keys).toEqual(["title", "date", "author", "lang"]);
    expect(header.values).toEqual({
      title: "Notes",
      date: "2026-06",
      author: "Jane Doe",
      lang: "en-GB",
    });
    expect(header.body).toBe("\n# Notes\n");
  });

  test("refuses a file with no header, or none naming a template, listing the templates", () => {
    const noHeader = readHeader("# Notes\n", fileWith("# Notes\n"), dir);
    expect(noHeader.body).toBe("# Notes\n");
    expect(noHeader.noted[0].told[0].id).toBe("no-template");
    expect(noHeader.noted[0].message).toEndWith(
      'the header names no template; add a line "template: …" with one of: memo.',
    );
    expect(refusedWith("---\ntitle: Notes\n---\n", dir)).toEqual([["no-template", undefined]]);
  });

  test("refuses a template that is none, with its line and the templates there are", () => {
    const text = "---\ntitle: Notes\ntemplate: poster\n---\n";
    const { noted } = readHeader(text, fileWith(text), dir);
    expect(noted).toHaveLength(1);
    expect(noted[0].told[0]).toMatchObject({ id: "template-unknown", line: 3 });
    expect(noted[0].message).toContain('there is no template "poster"; the templates are: memo.');
  });

  test("refuses a key the template does not declare, listing those it takes", () => {
    const text = FULL.replace("lang:", "subtitle: x\nlang:");
    const { noted } = readHeader(text, fileWith(text), dir);
    expect(noted[0].told[0]).toMatchObject({ id: "unknown-field", line: 6 });
    expect(noted[0].message).toContain("template, title, date, author, lang");
  });

  test("refuses each declared key that is missing", () => {
    const text = "---\ntemplate: memo\ntitle: Notes\n---\n";
    const { noted } = readHeader(text, fileWith(text), dir);
    expect(noted.flatMap((r) => r.told.map((told) => told.values))).toEqual([
      { field: "date" },
      { field: "author" },
      { field: "lang" },
    ]);
    expect(noted[0].message).toContain('no "date", which this template asks for');
  });

  test("refuses a language that is no language tag, and a date that is no date", () => {
    const text = FULL.replace("en-GB", "english please").replace("2026-06", "June");
    expect(refusedWith(text, dir)).toEqual([
      ["year-format", 4],
      ["lang-format", 6],
    ]);
  });

  test("tells every refusal of the header at once", () => {
    const text = "---\ntemplate: memo\ntitle: Notes\nsubtitle: x\nlang: nope nope\n---\n";
    expect(refusedWith(text, dir).map(([id]) => id)).toEqual([
      "unknown-field",
      "field-missing",
      "field-missing",
      "lang-format",
    ]);
  });

  test("keeps a key written twice or empty to the reader's refusals", () => {
    const text = FULL.replace("title: Notes", "title: Notes\ntitle: Again\nauthor:");
    expect(refusedWith(text, dir).map(([id]) => id)).toEqual(["field-twice", "field-empty"]);
  });

  test("throws the refusal of a header that never closes", () => {
    expect(() => readHeader("---\ntemplate: memo\n", fileWith(""), dir)).toThrow(Refusal);
  });

  test("throws a template's fault, said as the designer's, for the template it names", () => {
    const broken = templatesWith({ memo: { brick: { author: "text" } } });
    const text = "---\ntemplate: memo\n---\n";
    expect(() => readHeader(text, fileWith(text), broken)).toThrow(TemplateError);
  });

  test("reads the starter of each bundled template against its declaration, with no refusal", () => {
    for (const name of listTemplates()) {
      const path = join("templates", name, `${name}.md`);
      const header = readHeader(readFileSync(path, "utf-8"), path);
      expect(header.noted).toEqual([]);
      expect(header.template).toBe(name);
      expect(Object.keys(header.values)).toEqual(header.keys);
    }
  });
});

describe("isLanguageTag", () => {
  test("takes a language, with its region, and no other word", () => {
    expect(isLanguageTag("fr")).toBe(true);
    expect(isLanguageTag("en-GB")).toBe(true);
    expect(isLanguageTag("zh-Hant-TW")).toBe(true);
    expect(isLanguageTag("english")).toBe(false);
    expect(isLanguageTag('"><script>')).toBe(false);
    expect(isLanguageTag("")).toBe(false);
  });
});
