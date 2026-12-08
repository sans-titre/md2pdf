// SPDX-License-Identifier: GPL-3.0-or-later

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
  rgbColoursInDrawing,
  withSpacesDrawn,
} from "../src/checks";
import { isCmykOutputProfile, type Printer } from "../src/printers";
import { listTemplates, TemplateError } from "../src/template";

const PRINTER: Printer = { profile: "FOGRA39", bleed: "3mm", cropMarks: false };

// A folder of templates holding one, `memo`, whose stylesheet is `css` and
// which carries the fonts of the bundled report template.
function templatesWith(css: string): string {
  const dir = mkdtempSync(join(tmpdir(), "md2pdf-checks-"));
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
  test("draws every character of each starter", () => {
    for (const name of listTemplates()) {
      const starter = readFileSync(join("templates", name, `${name}.md`), "utf-8");
      const { errors, characters } = checkFonts(name);
      expect(errors).toEqual([]);
      expect(missingCharacters(starter, characters)).toEqual([]);
    }
  });

  test("draws the spaces French typography writes, as they are printed", () => {
    for (const name of listTemplates()) {
      expect(missingCharacters("", checkFonts(name).characters, "fr")).toEqual([]);
    }
  });
});

describe("checkFonts, the template's folder", () => {
  test("reads a font and an import from the template's own folder", () => {
    const dir = templatesWith(
      '@import "more.css";\n@font-face { font-family: A; src: url("fonts/SourceSerif4-Regular.ttf"); }',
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
  // Han characters, which neither of the report's fonts draws.
  const han = "# Title\n\nsome 漢字";

  test("lets a text its fonts draw through, for the screen and for a printer", () => {
    expect(() => checkDoor("report", null, "# Title\n\nCafé")).not.toThrow();
    expect(() => checkDoor("report", PRINTER, "# Title\n\nCafé")).not.toThrow();
  });

  test("warns, and goes on, for a character no font draws on the screen", () => {
    expect(() => checkDoor("report", null, han)).not.toThrow();
  });

  test("refuses a character no font draws for a printer, with its line", () => {
    expect(() => checkDoor("report", PRINTER, han)).toThrow(DoorError);
    expect(() => checkDoor("report", PRINTER, han)).toThrow('"漢" (line 3)');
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

  test("refuses an RGB colour in a drawing of the template for a printer, with its file and line", () => {
    const dir = templatesWith('@page { background: url("art/night.svg"); }');
    mkdirSync(join(dir, "memo", "art"));
    writeFileSync(
      join(dir, "memo", "art", "night.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg">\n  <rect width="1" height="1" fill="#ff0000"/>\n</svg>',
    );
    expect(() => checkDoor("memo", null, "x", "", dir)).not.toThrow();
    expect(() => checkDoor("memo", PRINTER, "x", "", dir)).toThrow(TemplateError);
    expect(() => checkDoor("memo", PRINTER, "x", "", dir)).toThrow(
      "art/night.svg, line 2: #ff0000",
    );
  });
});

describe("withSpacesDrawn", () => {
  test("keeps a narrow space a font draws, sets it as a full one otherwise", () => {
    const text = "Oui\u202f!";
    expect(withSpacesDrawn(text, new Set([0x202f]))).toBe(text);
    expect(withSpacesDrawn(text, new Set([0xa0]))).toBe("Oui\u00a0!");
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

  test("counts the spaces a language's typography writes as the engine's", () => {
    expect(missingCharacters("abc", latin, "fr")).toContain('"\u00a0", which the engine writes');
    expect(missingCharacters("abc", latin, "en")).not.toContain(
      '"\u00a0", which the engine writes',
    );
  });

  test("counts the quotes and the apostrophe a language's typography writes as the engine's", () => {
    const written = (lang: string) => missingCharacters("abc", latin, lang);
    for (const quote of ["“", "”", "‘", "’"])
      expect(written("en")).toContain(`"${quote}", which the engine writes`);
    for (const quote of ["«", "»", "’"])
      expect(written("fr")).toContain(`"${quote}", which the engine writes`);
    expect(written("nl")).toEqual([]);
  });

  test("counts a narrow space as the full one it is printed as, unless a font draws it", () => {
    const narrow = new Set([...latin, 0x202f]);
    expect(missingCharacters("a\u202fb", latin)).toEqual(['"\u00a0" (line 1)']);
    expect(missingCharacters("a\u202fb", narrow)).toEqual([]);
    expect(missingCharacters("abc", narrow, "fr")).toContain('"\u00a0", which the engine writes');
    expect(missingCharacters("abc", narrow, "fr")).not.toContain(
      '"\u202f", which the engine writes',
    );
  });

  test("counts a non-breaking space the client typed", () => {
    expect(missingCharacters("a\u00a0b", latin)).toEqual(['"\u00a0" (line 1)']);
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
    expect(rgbColours("booklet")).toEqual([]);
  });
});

describe("rgbColoursInDrawing", () => {
  test("finds the colours of attributes, style attributes and style elements, with their line", () => {
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" fill="#fff">',
      "<style>",
      "  .a { stroke: rgb(0 0 0); stroke-width: 2 }",
      "</style>",
      '<rect style="fill: red; opacity: 0.5"/>',
      '<stop stop-color="hsl(0 0% 50%)"/>',
      "</svg>",
    ].join("\n");
    expect(rgbColoursInDrawing(svg, "d.svg")).toEqual([
      "d.svg, line 1: #fff",
      "d.svg, line 3: rgb(",
      "d.svg, line 5: red",
      "d.svg, line 6: hsl(",
    ]);
  });

  test("takes device-cmyk(), no paint, a paint server and keywords as they are", () => {
    const svg = [
      '<svg fill="device-cmyk(0 0 0 1)" color="currentColor">',
      '<rect fill="none" stroke="url(#g)"/>',
      '<rect style="fill: device-cmyk(0 1 1 0 / 0.5)"/>',
      "</svg>",
    ].join("\n");
    expect(rgbColoursInDrawing(svg, "d.svg")).toEqual([]);
  });

  test("reads no colour in the other attributes of a drawing", () => {
    expect(
      rgbColoursInDrawing('<svg><namedview bordercolor="#ff0000" id="red"/></svg>', "d.svg"),
    ).toEqual([]);
  });
});

describe("rgbColours, the drawings of a template", () => {
  const rgb = '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#ff0000"/></svg>';

  test("reads the drawings its stylesheets draw, an import's too, and none other", () => {
    const dir = templatesWith('@import "more.css";\n@page { background: url(night.svg) }');
    writeFileSync(join(dir, "memo", "more.css"), "p { background: url('stars.svg?v=2#a'); }");
    writeFileSync(join(dir, "memo", "night.svg"), rgb);
    writeFileSync(join(dir, "memo", "stars.svg"), rgb);
    // The starter's own image is the text's, which the engine converts.
    mkdirSync(join(dir, "memo", "images"));
    writeFileSync(join(dir, "memo", "images", "boat.svg"), rgb);
    expect(rgbColours("memo", dir)).toEqual([
      "night.svg, line 1: #ff0000",
      "stars.svg, line 1: #ff0000",
    ]);
  });

  test("passes a drawing in device-cmyk()", () => {
    const dir = templatesWith('@page { background: url("night.svg") }');
    writeFileSync(
      join(dir, "memo", "night.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill: device-cmyk(0 0 0 1)"/></svg>',
    );
    expect(rgbColours("memo", dir)).toEqual([]);
  });

  test("leaves aside a drawing that is missing, outside the folder or not a file name", () => {
    const dir = templatesWith(
      '@page { background: url("none.svg"); }\np { background: url("../report/a.svg"), url(data:image/svg+xml;utf8,x); }',
    );
    expect(rgbColours("memo", dir)).toEqual([]);
  });
});

describe("isCmykOutputProfile", () => {
  test("knows a printer's CMYK profile from a screen's RGB one", () => {
    expect(isCmykOutputProfile(readFileSync("profiles/FOGRA39.icc"))).toBe(true);
    expect(isCmykOutputProfile(new Uint8Array(200))).toBe(false);
  });
});
