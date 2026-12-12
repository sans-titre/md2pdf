// SPDX-License-Identifier: GPL-3.0-or-later

// A printer's requirements, written once by the client in printers/: a
// `key: value` file of md2pdf's (`<name>.txt`), or the Adobe `.joboptions` a
// printer sends, read for what print needs of it. A PDF for a printer is
// PDF/X-4 in the printer's CMYK profile, found in profiles/ by the name of
// its printing condition (`FOGRA39.icc`).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BASE, PRINTERS_DIR, PROFILES_DIR } from "./config";

export type Printer = {
  // The printing condition, which names the profile file: FOGRA39.
  profile: string;
  // A CSS length, as `@page { bleed }` takes it: one, for every side.
  bleed: string;
  cropMarks: boolean;
  // The least resolution, in dpi, an image may be printed at; absent when the
  // printer gives none and md2pdf's own applies.
  minResolution?: number;
  // The resolution, in dpi, a finer image is brought down to; absent likewise.
  maxResolution?: number;
};

const EXTENSIONS = [".txt", ".joboptions"];

// A condition's name becomes a file name and a URL: letters, digits, dots,
// dashes and underscores only (FOGRA39, JC200103, PSO_Coated_v3).
const CONDITION = /^[A-Za-z0-9._-]+$/;

// A bleed in a printer file: a number and its unit, `3mm`, `0.125in`, `8.5pt`.
const LENGTH = /^\d+(\.\d+)?(mm|cm|in|pt)$/;

const KEYS = ["profile", "bleed", "marks"];
const RESOLUTION_KEYS = ["min-resolution", "max-resolution"];

// A resolution in a printer file: a whole number of dpi, `200`.
const RESOLUTION = /^[1-9]\d*$/;

export class PrinterError extends Error {}

export function listPrinters(): string[] {
  if (!existsSync(PRINTERS_DIR)) return [];
  return readdirSync(PRINTERS_DIR)
    .flatMap((file) =>
      EXTENSIONS.filter((ext) => file.endsWith(ext)).map((ext) => file.slice(0, -ext.length)),
    )
    .sort();
}

export function profilePath(condition: string): string {
  return join(PROFILES_DIR, `${condition}.icc`);
}

// Where the printer fetches a profile, for the page that names it as its
// colour profile and for the conversion of the images to it.
export function profileRoute(condition: string): string {
  return `${BASE}/profiles/${condition}.icc`;
}

export function readPrinter(name: string): Printer {
  const file = EXTENSIONS.map((ext) => `${name}${ext}`).find((f) =>
    existsSync(join(PRINTERS_DIR, f)),
  );
  if (!file) throw new PrinterError(`No printer "${name}" in ${PRINTERS_DIR}`);
  const text = readFileSync(join(PRINTERS_DIR, file), "utf-8");
  const printer = file.endsWith(".joboptions")
    ? parseJoboptions(text, file)
    : parsePrinterFile(text, file);
  if (!existsSync(profilePath(printer.profile))) {
    throw new PrinterError(
      `${file}: no colour profile ${printer.profile}.icc in ${PROFILES_DIR}; add the one your printer gives, named so`,
    );
  }
  if (!isCmykOutputProfile(readFileSync(profilePath(printer.profile)))) {
    throw new PrinterError(
      `${printer.profile}.icc is not a printer's CMYK profile; ask your printer for theirs`,
    );
  }
  return printer;
}

// An ICC profile's header says what it is (ICC.1, 7.2): its class at byte 12,
// "prtr" for an output device, its colour space at byte 16, "CMYK".
export function isCmykOutputProfile(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 128) return false;
  const text = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  return text(36) === "acsp" && text(12) === "prtr" && text(16) === "CMYK";
}

// One `key: value` per line, as md2web's header: every key required but the
// resolutions, any other refused, nothing guessed.
export function parsePrinterFile(text: string, file: string): Printer {
  const values = new Map<string, string>();
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if (!line) continue;
    const at = `${file}, line ${index + 1}`;
    const colon = line.indexOf(":");
    const key = colon > 0 ? line.slice(0, colon).trim() : "";
    const value = colon > 0 ? line.slice(colon + 1).trim() : "";
    if (!KEYS.includes(key) && !RESOLUTION_KEYS.includes(key)) {
      throw new PrinterError(
        `${at}: "${line}" is not a line of a printer file; it takes ${[...KEYS, ...RESOLUTION_KEYS].join(", ")}`,
      );
    }
    if (values.has(key)) throw new PrinterError(`${at}: "${key}" is written twice`);
    if (!value) throw new PrinterError(`${at}: "${key}" is empty`);
    values.set(key, value);
  }
  for (const key of KEYS) {
    if (!values.has(key)) throw new PrinterError(`${file}: no "${key}"; add a line "${key}: …"`);
  }

  const profile = values.get("profile") as string;
  const bleed = values.get("bleed") as string;
  const marks = values.get("marks") as string;
  if (!CONDITION.test(profile)) {
    throw new PrinterError(
      `${file}: the profile "${profile}" is not the name of a printing condition, such as FOGRA39`,
    );
  }
  if (!LENGTH.test(bleed)) {
    throw new PrinterError(`${file}: the bleed "${bleed}" is not a length, such as 3mm`);
  }
  if (marks !== "crop" && marks !== "none") {
    throw new PrinterError(`${file}: marks are "crop" or "none", not "${marks}"`);
  }
  const [minResolution, maxResolution] = RESOLUTION_KEYS.map((key) => {
    const resolution = values.get(key);
    if (resolution !== undefined && !RESOLUTION.test(resolution)) {
      throw new PrinterError(
        `${file}: the ${key} "${resolution}" is not a whole number of dpi, such as 200`,
      );
    }
    return resolution === undefined ? undefined : Number(resolution);
  });
  if (minResolution && maxResolution && maxResolution < minResolution) {
    throw new PrinterError(
      `${file}: the max-resolution ${maxResolution} is under the min-resolution ${minResolution}`,
    );
  }
  return {
    profile,
    bleed,
    cropMarks: marks === "crop",
    ...(minResolution && { minResolution }),
    ...(maxResolution && { maxResolution }),
  };
}

// A .joboptions is a PostScript dictionary of `/Key value` pairs. Only the
// entries print needs are read, the resolutions when there are some; the rest
// of the file is the printer's, its policy for an image under that
// resolution included, which md2pdf decides itself.
export function parseJoboptions(text: string, file: string): Printer {
  // `/PDFXOutputConditionIdentifier (FOGRA39)`: the condition, in parentheses.
  const condition = /\/PDFXOutputConditionIdentifier\s*\(([^)]*)\)/.exec(text)?.[1]?.trim();
  if (!condition || !CONDITION.test(condition)) {
    throw new PrinterError(`${file}: names no printing condition (PDFXOutputConditionIdentifier)`);
  }
  // `/BleedOffset [ 8.5 8.5 8.5 8.5 ]`: one per side, in points.
  const offsets = /\/BleedOffset\s*\[([^\]]*)\]/.exec(text)?.[1]?.trim().split(/\s+/).map(Number);
  if (offsets?.length !== 4 || offsets.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new PrinterError(`${file}: gives no bleed (BleedOffset)`);
  }
  // `/AddCropMarks true`
  const cropMarks = /\/AddCropMarks\s+true\b/.test(text);
  // `/ColorImageMinResolution 150`, in dpi. A zero asks for nothing.
  const minResolution = Number(/\/ColorImageMinResolution\s+(\d+(?:\.\d+)?)/.exec(text)?.[1]);
  // `/ColorImageResolution 300`, which counts unless the file says it brings no
  // image down to it, `/DownsampleColorImages false`.
  const downsamples = !/\/DownsampleColorImages\s+false\b/.test(text);
  const maxResolution = Number(/\/ColorImageResolution\s+(\d+(?:\.\d+)?)/.exec(text)?.[1]);
  // CSS takes one bleed: the widest side's covers them all.
  return {
    profile: condition,
    bleed: `${Math.max(...offsets)}pt`,
    cropMarks,
    ...(minResolution > 0 && { minResolution }),
    ...(downsamples && maxResolution > 0 && { maxResolution }),
  };
}
