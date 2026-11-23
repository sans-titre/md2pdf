// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkDoor,
  checkFonts,
  DoorError,
  missingCharacters,
  rgbColours,
  rgbColoursIn,
} from "../src/checks";
import { isCmykOutputProfile, type Printer } from "../src/printers";
import { listTemplates, TemplateError } from "../src/template";

const PRINTER: Printer = { profile: "FOGRA39", bleed: "3mm", cropMarks: false };

// A folder of templates holding one, `memo`, whose stylesheet is `css` and
// which carries the fonts of the bundled report template.
function templatesWith(css: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tampon-checks-"));
  const folder = join(dir, "memo");
  mkdirSync(folder);
  cpSync("templates/report/fonts", join(folder, "fonts"), { recursive: true });
  writeFileSync(join(folder, "memo.css"), css);
  return dir;
}

describe("checkFonts", () => {
  test("finds a bundled template's fonts sound, with the characters they draw", () => {
    const { errors, characters } = checkFonts("report");
    expect(errors).toEqual([]);
    expect(characters.has("é".codePointAt(0) as number)).toBe(true);
  });
});

describe("checkFonts, the bundled starters", () => {
  test("draws every character of each starter, the booklet's French included", () => {
    for (const name of listTemplates()) {
      const starter = readFileSync(join("templates", name, `${name}.md`), "utf-8");
      const { errors, characters } = checkFonts(name);
      expect(errors).toEqual([]);
      expect(missingCharacters(starter, characters)).toEqual([]);
    }
  });
});

describe("checkFonts, the template's folder", () => {
  test("reads a font and an import from the template's own folder", () => {
    const dir = templatesWith(
      '@import "more.css";\n@font-face { font-family: A; src: url("fonts/AtkinsonHyperlegible-Regular.ttf"); }',
    );
    writeFileSync(join(dir, "memo", "more.css"), "p { margin: 0; }");
    const { errors, characters } = checkFonts("memo", dir);
    expect(errors).toEqual([]);
    expect(characters.size).toBeGreaterThan(0);
  });

  test("refuses a font outside the folder, as the designer's fault", () => {
    const dir = templatesWith('@font-face { font-family: A; src: url("../report/fonts/a.ttf"); }');
    expect(checkFonts("memo", dir).errors).toEqual([
      "memo.css: the font ../report/fonts/a.ttf is not in the template's folder",
    ]);
  });

  test("refuses an import that leaves the folder, which no copy of the folder carries", () => {
    const dir = templatesWith('@import "../report/base.css";');
    expect(checkFonts("memo", dir).errors).toEqual([
      "memo.css: the import ../report/base.css is not in the template's folder",
    ]);
  });
});

describe("checkDoor", () => {
  const cyrillic = "# Title\n\nsome Жж";

  test("lets a text its fonts draw through, for the screen and for a printer", () => {
    expect(() => checkDoor("report", null, "# Title\n\nCafé")).not.toThrow();
    expect(() => checkDoor("report", PRINTER, "# Title\n\nCafé")).not.toThrow();
  });

  test("warns, and goes on, for a character no font draws on the screen", () => {
    expect(() => checkDoor("report", null, cyrillic)).not.toThrow();
  });

  test("refuses a character no font draws for a printer, with its line", () => {
    expect(() => checkDoor("report", PRINTER, cyrillic)).toThrow(DoorError);
    expect(() => checkDoor("report", PRINTER, cyrillic)).toThrow('"Ж" (line 3)');
  });

  test("names the values a pasted text is given beside its lines", () => {
    expect(() => checkDoor("report", PRINTER, "# Title", "Жизнь")).toThrow(
      "(title, date or author)",
    );
  });

  test("refuses a template whose font is missing, as its designer's fault", () => {
    const dir = templatesWith('@font-face { font-family: A; src: url("fonts/none.ttf"); }');
    const error = (() => {
      try {
        checkDoor("memo", null, "x", "", dir);
      } catch (thrown) {
        return thrown;
      }
    })();
    expect(error).toBeInstanceOf(TemplateError);
    expect((error as TemplateError).faults).toEqual([
      "memo.css: the font fonts/none.ttf is not in the template's folder",
    ]);
    expect((error as TemplateError).message).toStartWith(
      'The template "memo" has a fault, for its designer: ',
    );
  });

  test("refuses an RGB colour for a printer, as the template's fault, not for the screen", () => {
    const dir = templatesWith("p { color: #1a1a1a; }");
    expect(() => checkDoor("memo", null, "x", "", dir)).not.toThrow();
    expect(() => checkDoor("memo", PRINTER, "x", "", dir)).toThrow(TemplateError);
    expect(() => checkDoor("memo", PRINTER, "x", "", dir)).toThrow("#1a1a1a");
  });
});

describe("missingCharacters", () => {
  const latin = new Set(
    [..."abcdefghijklmnopqrstuvwxyz#0123456789/-"].map((c) => c.codePointAt(0) as number),
  );

  test("lists each character no font draws once, with its first line", () => {
    expect(missingCharacters("# title\n\nsome Жж\nЖ again", latin)).toEqual([
      '"Ж" (line 3)',
      '"ж" (line 3)',
    ]);
  });

  test("counts the characters the engine writes itself, page numbers and hyphen", () => {
    const noDigits = new Set([..."abc"].map((c) => c.codePointAt(0) as number));
    expect(missingCharacters("abc", noDigits)[0]).toBe('"0", which the engine writes');
  });

  test("passes a text the fonts draw whole, spaces and line breaks aside", () => {
    expect(missingCharacters("abc def\n\n\tghi", latin)).toEqual([]);
  });
});

describe("rgbColoursIn", () => {
  test("finds hex colours, colour functions and named colours, with their line", () => {
    const css = "p {\n  color: #1a1a1a;\n  background: rgb(0 0 0);\n  border: 1pt solid black;\n}";
    expect(rgbColoursIn(css, "t.css")).toEqual([
      "t.css, line 2: #1a1a1a",
      "t.css, line 3: rgb(",
      "t.css, line 4: black",
    ]);
  });

  test("takes device-cmyk(), variables and keywords as they are", () => {
    const css =
      ":root { --ink: device-cmyk(0 0 0 0.9); }\np { color: var(--ink); background: transparent; }";
    expect(rgbColoursIn(css, "t.css")).toEqual([]);
  });

  test("reads no colour in a font's name, a string or a comment", () => {
    const css = 'p { font-family: "Tan Pearl", serif; content: "red"; /* color: red */ }';
    expect(rgbColoursIn(css, "t.css")).toEqual([]);
  });

  test("finds the bundled templates in CMYK", () => {
    expect(rgbColours("report")).toEqual([]);
    expect(rgbColours("letter")).toEqual([]);
    expect(rgbColours("livret")).toEqual([]);
  });
});

describe("isCmykOutputProfile", () => {
  test("knows a printer's CMYK profile from a screen's RGB one", () => {
    expect(isCmykOutputProfile(readFileSync("profiles/FOGRA39.icc"))).toBe(true);
    expect(isCmykOutputProfile(new Uint8Array(200))).toBe(false);
  });
});
