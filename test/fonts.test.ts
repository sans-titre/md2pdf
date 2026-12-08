// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FontError, readFont } from "../src/fonts";

const ATKINSON = readFileSync("templates/booklet/fonts/AtkinsonHyperlegible-Regular.ttf");
const SOURCE_SERIF = readFileSync("templates/report/fonts/SourceSerif4-Regular.ttf");
const SOURCE_CODE = readFileSync("templates/report/fonts/SourceCodePro-Regular.ttf");

// The OS/2 table's fsType, set to "Restricted License embedding".
function restricted(font: Uint8Array): Uint8Array {
  const copy = new Uint8Array(font);
  const view = new DataView(copy.buffer);
  for (let i = 0; i < view.getUint16(4); i++) {
    const record = 12 + i * 16;
    if (String.fromCharCode(...copy.subarray(record, record + 4)) === "OS/2") {
      view.setUint16(view.getUint32(record + 8) + 8, 0x0002);
    }
  }
  return copy;
}

describe("readFont", () => {
  test("reads the characters a font draws, as fontTools does", () => {
    const { characters } = readFont(ATKINSON);
    expect(characters.size).toBe(342);
    for (const char of "Aé€•") expect(characters.has(char.codePointAt(0) as number)).toBe(true);
  });

  test("knows what a font lacks: the U+2010 hyphen and Cyrillic, in Atkinson", () => {
    const { characters } = readFont(ATKINSON);
    expect(characters.has(0x2010)).toBe(false);
    expect(characters.has("Ж".codePointAt(0) as number)).toBe(false);
  });

  test("knows what the report and the letter's fonts draw: the narrow no-break space, the hyphen and the quotes", () => {
    for (const font of [SOURCE_SERIF, SOURCE_CODE]) {
      const { characters } = readFont(font);
      for (const char of "\u202f\u2010\u2019\u201c\u201d«»") {
        expect(characters.has(char.codePointAt(0) as number)).toBe(true);
      }
    }
  });

  test("reads whether the licence lets a PDF embed the font", () => {
    expect(readFont(ATKINSON).embeddable).toBe(true);
    expect(readFont(SOURCE_SERIF).embeddable).toBe(true);
    expect(readFont(restricted(ATKINSON)).embeddable).toBe(false);
  });

  test("refuses a file that is no TrueType or OpenType font", () => {
    expect(() => readFont(new TextEncoder().encode("wOF2 not a font"))).toThrow(FontError);
  });
});

describe("the fonts bundled in each template", () => {
  // The family each file name belongs to, as the template's licence names it.
  const FAMILIES: Record<string, string> = {
    AtkinsonHyperlegible: "Atkinson Hyperlegible",
    SourceCodePro: "Source Code Pro",
    SourceSerif4: "Source Serif 4",
  };
  const BUNDLED: Record<string, string[]> = {
    booklet: ["Atkinson Hyperlegible", "Source Code Pro"],
    letter: ["Source Code Pro", "Source Serif 4"],
    report: ["Source Code Pro", "Source Serif 4"],
  };

  test("are a text face and a monospace font, each of a family the template's licence names", () => {
    for (const [template, expected] of Object.entries(BUNDLED)) {
      const folder = join("templates", template, "fonts");
      const licence = readFileSync(join(folder, "OFL.txt"), "utf-8");
      const families = new Set(
        readdirSync(folder)
          .filter((name) => name.endsWith(".ttf"))
          .map((name) => FAMILIES[name.split("-")[0]]),
      );
      expect([...families].sort()).toEqual(expected);
      for (const family of families) expect(licence).toContain(family);
    }
  });

  test("are fonts a PDF may embed", () => {
    for (const template of Object.keys(BUNDLED)) {
      const folder = join("templates", template, "fonts");
      for (const name of readdirSync(folder).filter((file) => file.endsWith(".ttf"))) {
        expect(readFont(readFileSync(join(folder, name))).embeddable).toBe(true);
      }
    }
  });
});
