// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { colourValues, invertColor, invertDrawing } from "../src/drawings";

describe("invertColor", () => {
  test("turns black white and white black, and a grey its opposite", () => {
    expect(invertColor("#000")).toBe("#ffffff");
    expect(invertColor("black")).toBe("#ffffff");
    expect(invertColor("rgb(255 255 255)")).toBe("#000000");
    expect(invertColor("#808080")).toBe("#7f7f7f");
  });

  test("keeps a hue: a red stays a red, a blue a blue", () => {
    const [r, g, b] = [1, 3, 5].map((at) =>
      Number.parseInt((invertColor("#ff0000") as string).slice(at, at + 2), 16),
    );
    expect(r).toBeGreaterThan(g as number);
    expect(r).toBeGreaterThan(b as number);
    const blue = invertColor("#0000ff") as string;
    expect(Number.parseInt(blue.slice(5, 7), 16)).toBeGreaterThan(
      Number.parseInt(blue.slice(1, 3), 16),
    );
  });

  test("keeps the transparency of a colour", () => {
    expect(invertColor("rgba(0, 0, 0, 0.5)")).toBe("#ffffff80");
  });

  test("is null for what is no colour", () => {
    for (const written of ["none", "inherit", "currentColor", "url(#a)"]) {
      expect(invertColor(written)).toBeNull();
    }
  });
});

describe("colourValues", () => {
  test("gives each colour value of attributes, style attributes and style elements, where it starts", () => {
    const svg = [
      '<svg fill="#fff">',
      "<style>.a { stroke: black; fill-opacity: 0.5 }</style>",
      '<rect style="fill:#000000;stroke-width:2"/>',
      '<stop stop-color="white"/>',
      "</svg>",
    ].join("");
    const found = colourValues(svg);
    expect(found.map(({ value }) => value)).toEqual(["#fff", "black", "#000000", "white"]);
    for (const { value, index } of found)
      expect(svg.slice(index, index + value.length)).toBe(value);
  });

  test("keeps the whole value, a paint server and its fallback colour", () => {
    expect(
      colourValues('<path fill="url(#g) #000" stroke="none"/>').map(({ value }) => value),
    ).toEqual(["url(#g) #000", "none"]);
  });

  test("reads no colour in the other attributes of a drawing", () => {
    expect(colourValues('<namedview bordercolor="#000" id="fill"/>')).toEqual([]);
  });
});

describe("invertDrawing", () => {
  test("turns the colours of attributes, of style attributes and of a style element", () => {
    const svg = [
      '<svg fill="#fff">',
      "<style>.a { stroke: black; fill-opacity: 0.5 }</style>",
      '<rect class="a" style="fill:#000000;stroke-width:2"/>',
      '<stop offset="0" stop-color="white"/>',
      "</svg>",
    ].join("");
    expect(invertDrawing(svg)).toBe(
      [
        '<svg color="#ffffff" fill="#000000">',
        "<style>.a { stroke: #ffffff; fill-opacity: 0.5 }</style>",
        '<rect class="a" style="fill:#ffffff;stroke-width:2"/>',
        '<stop offset="0" stop-color="#000000"/>',
        "</svg>",
      ].join(""),
    );
  });

  test("keeps what is no colour: a paint server, none, and the names of other attributes", () => {
    const svg =
      '<svg color="red"><namedview bordercolor="#000"/><path fill="url(#g) #000" stroke="none"/></svg>';
    expect(invertDrawing(svg)).toBe(
      `<svg fill="#ffffff" color="${invertColor("red")}"><namedview bordercolor="#000"/><path fill="url(#g) #ffffff" stroke="none"/></svg>`,
    );
  });

  test("draws in white what the drawing leaves in the default black", () => {
    expect(
      invertDrawing('<?xml version="1.0"?>\n<svg viewBox="0 0 1 1"><text>a</text></svg>'),
    ).toBe(
      '<?xml version="1.0"?>\n<svg fill="#ffffff" color="#ffffff" viewBox="0 0 1 1"><text>a</text></svg>',
    );
  });

  test("leaves a text that holds no svg as it is", () => {
    expect(invertDrawing("not a drawing")).toBe("not a drawing");
  });
});
