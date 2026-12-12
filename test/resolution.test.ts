// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import {
  DEFAULT_MIN_RESOLUTION,
  dpiOf,
  finestFor,
  type ImageUse,
  type Measured,
  tooCoarse,
} from "../src/resolution";

// A box of so many inches, in CSS pixels (96 to the inch).
const inches = (width: number, height: number) => ({ width: width * 96, height: height * 96 });

const image = (use: number | null, pixels: [number, number], box: [number, number]): Measured => ({
  src: "/sans-titre.art/md2pdf/files/token/photo.jpg",
  use,
  pixels: { width: pixels[0], height: pixels[1] },
  box: inches(...box),
});

const text =
  "# Notes\n\n![A harbour](images/harbour.jpg)\n\nA line.\n\n![The same](images/harbour.jpg)\n";
const where = (at: string) => ({ file: "notes.md", at, text });
const uses: ImageUse[] = [
  { src: "images/harbour.jpg", where: where("![A harbour](images/harbour.jpg)") },
  { src: "images/harbour.jpg", where: where("![The same](images/harbour.jpg)") },
];

describe("dpiOf", () => {
  test("is the pixels over the inches of the box", () => {
    expect(dpiOf(image(0, [1200, 800], [4, 2.5]))).toBe(300);
  });

  test("is the lower of the two axes: an image stretched one way is coarse that way", () => {
    expect(dpiOf(image(0, [1200, 400], [4, 4]))).toBe(100);
  });

  test("is a whole number, so an image at 150 is not under 150", () => {
    expect(dpiOf(image(0, [300, 300], [2, 2]))).toBe(150);
    expect(dpiOf(image(0, [1000, 1000], [6.67, 6.67]))).toBe(150);
  });

  test("is nothing to worry about for a box with no size", () => {
    expect(dpiOf(image(0, [100, 100], [0, 0]))).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("finestFor", () => {
  const printer = { profile: "FOGRA39", bleed: "3mm", cropMarks: false };

  test("is 150 dpi for the screen", () => {
    expect(finestFor(null)).toEqual({ dpi: 150, above: 150 });
  });

  test("is 300 dpi for a printer, or its own, past one and a half times that", () => {
    expect(finestFor(printer)).toEqual({ dpi: 300, above: 450 });
    expect(finestFor({ ...printer, maxResolution: 400 })).toEqual({ dpi: 400, above: 600 });
  });

  test("is never under the least the printer takes", () => {
    expect(finestFor({ ...printer, minResolution: 400 })).toEqual({ dpi: 400, above: 600 });
  });
});

describe("tooCoarse", () => {
  test("starts at 150 dpi", () => {
    expect(DEFAULT_MIN_RESOLUTION).toBe(150);
  });

  test("tells an image under the threshold at its line, with src, dpi and threshold", () => {
    const [told] = tooCoarse([image(0, [600, 400], [6, 4])], uses, 150);
    expect(told.told).toEqual([
      {
        id: "image-resolution",
        file: "notes.md",
        line: 3,
        values: { src: "images/harbour.jpg", dpi: 100, threshold: 150 },
        text: expect.stringContaining(
          "notes.md, line 3: the image images/harbour.jpg has only 100 dpi",
        ),
      },
    ]);
  });

  test("says what to do", () => {
    const [told] = tooCoarse([image(0, [600, 400], [6, 4])], uses, 150);
    expect(told.message).toContain(
      "under the 150 dpi a sharp print needs: give a file with more pixels.",
    );
  });

  test("leaves an image at the threshold or above it", () => {
    expect(tooCoarse([image(0, [900, 600], [6, 4])], uses, 150)).toEqual([]);
    expect(tooCoarse([image(0, [1800, 1200], [6, 4])], uses, 150)).toEqual([]);
  });

  test("takes the printer's threshold, not md2pdf's", () => {
    const measured = [image(0, [1200, 800], [6, 4])];
    expect(tooCoarse(measured, uses, 150)).toEqual([]);
    expect(tooCoarse(measured, uses, 300)[0].told[0].values).toMatchObject({
      dpi: 200,
      threshold: 300,
    });
  });

  test("tells each use of an image at its own size and line, in the order of the text", () => {
    const measured = [image(1, [600, 400], [12, 8]), image(0, [600, 400], [6, 4])];
    const told = tooCoarse(measured, uses, 150);
    expect(told.map((one) => [one.told[0].line, one.told[0].values.dpi])).toEqual([
      [3, 100],
      [7, 50],
    ]);
  });

  test("tells only the use that is too coarse when the same image is fine at another size", () => {
    const measured = [image(0, [600, 400], [2, 1.5]), image(1, [600, 400], [6, 4])];
    const told = tooCoarse(measured, uses, 150);
    expect(told.map((one) => [one.told[0].line, one.told[0].values.dpi])).toEqual([[7, 100]]);
  });

  test("keeps the coarsest of an image drawn again by the printer", () => {
    const measured = [image(0, [600, 400], [3, 2]), image(0, [600, 400], [6, 4])];
    expect(tooCoarse(measured, uses, 150).map((one) => one.told[0].values.dpi)).toEqual([100]);
  });

  test("leaves an image the text does not hold", () => {
    expect(tooCoarse([image(null, [10, 10], [6, 4])], uses, 150)).toEqual([]);
    expect(tooCoarse([image(5, [10, 10], [6, 4])], uses, 150)).toEqual([]);
  });
});
