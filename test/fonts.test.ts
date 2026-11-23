// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { FontError, readFont } from "../src/fonts";

const ATKINSON = readFileSync("templates/report/fonts/AtkinsonHyperlegible-Regular.ttf");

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

  test("reads whether the licence lets a PDF embed the font", () => {
    expect(readFont(ATKINSON).embeddable).toBe(true);
    expect(readFont(restricted(ATKINSON)).embeddable).toBe(false);
  });

  test("refuses a file that is no TrueType or OpenType font", () => {
    expect(() => readFont(new TextEncoder().encode("wOF2 not a font"))).toThrow(FontError);
  });
});
