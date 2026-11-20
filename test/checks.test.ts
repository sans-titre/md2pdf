// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { checkFonts, missingCharacters, rgbColours, rgbColoursIn } from "../src/checks";
import { isCmykOutputProfile } from "../src/printers";

describe("checkFonts", () => {
  test("finds a bundled template's fonts sound, with the characters they draw", () => {
    const { errors, characters } = checkFonts("report");
    expect(errors).toEqual([]);
    expect(characters.has("é".codePointAt(0) as number)).toBe(true);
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
  });
});

describe("isCmykOutputProfile", () => {
  test("knows a printer's CMYK profile from a screen's RGB one", () => {
    expect(isCmykOutputProfile(readFileSync("profiles/FOGRA39.icc"))).toBe(true);
    expect(isCmykOutputProfile(new Uint8Array(200))).toBe(false);
  });
});
