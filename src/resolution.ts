// SPDX-License-Identifier: GPL-3.0-or-later

// The resolution an image is printed at: its pixels over the size of its box
// on the page, which only the layout knows (docs/image-resolution.md).
// printing/print_pdf.py measures each image once the pages are laid out; this
// tells which of them are too coarse, each at its own line of the text.

import { noting, type Refusal, refuse } from "./refusals";

// What a print needs to stay sharp when a printer says nothing.
export const DEFAULT_MIN_RESOLUTION = 150;

const CSS_PIXELS_PER_INCH = 96;

type Size = { width: number; height: number };

// What print_pdf.py writes for each raster image a page draws: the address its
// page gives it, the number the text gave this use of it (none for an image
// the text does not hold), its size in the pixels of its file and the size of
// its box in CSS pixels.
export type Measured = { src: string; use: number | null; pixels: Size; box: Size };

// One image of the text, as the text writes it and where: what a refusal names.
export type ImageUse = { src: string; where: { file: string; at: string; text: string } };

// The lower of the two axes counts: an image stretched one way is coarse that
// way. Whole dpi, so the number told is the one compared, and a float's noise
// never puts an image at 150 below 150.
export function dpiOf({ pixels, box }: Pick<Measured, "pixels" | "box">): number {
  const inches = (cssPixels: number): number => cssPixels / CSS_PIXELS_PER_INCH;
  return Math.round(Math.min(pixels.width / inches(box.width), pixels.height / inches(box.height)));
}

// The uses of an image whose resolution is under `threshold`, each told at its
// line, in the order of the text. An image drawn twice at two sizes has two
// uses; one drawn again by the printer (a repeated table header) counts at its
// coarsest.
export function tooCoarse(measured: Measured[], uses: ImageUse[], threshold: number): Refusal[] {
  const lowest = new Map<number, number>();
  for (const image of measured) {
    if (image.use === null || uses[image.use] === undefined) continue;
    lowest.set(
      image.use,
      Math.min(dpiOf(image), lowest.get(image.use) ?? Number.POSITIVE_INFINITY),
    );
  }
  const told: Refusal[] = [];
  for (const [use, dpi] of [...lowest].sort(([a], [b]) => a - b)) {
    if (dpi >= threshold) continue;
    const { src, where } = uses[use];
    noting(told, () => refuse("image-resolution", { ...where, src, dpi, threshold }));
  }
  return told;
}
