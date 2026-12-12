// SPDX-License-Identifier: GPL-3.0-or-later

import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { checkDoor } from "./checks";
import { BASE } from "./config";
import { printToPdf } from "./printer";
import { type Printer, profileRoute } from "./printers";
import { type Told, together } from "./refusals";
import { renderFile } from "./renderer";
import { DEFAULT_MIN_RESOLUTION, finestFor, type Measured, tooCoarse } from "./resolution";
import { type Composition, hold, imagesRoute, release } from "./routes";

// Where a PDF goes, as every Unix tool spells it: a path, or "-", the
// command's own output, for a pipe.
export const STANDARD_OUTPUT = "-";

// What a composition gives back: what the PDF made is warned about and, when
// it goes to the output, the PDF itself, for the caller to write there.
export type Composed = { warnings: Told[]; bytes?: Uint8Array };

// A `.md` file composed into a PDF at `pdfPath`, through the server answering
// on `port` (the one the command starts for the time of the print). The PDF is
// written aside and moved in place, so a failure leaves the PDF that was there
// untouched; the folder of `pdfPath` must exist. For the output, written aside
// in the system's temporary folder and read back instead of moved.
// Returns what the PDF made is warned about: each image printed under the
// resolution a sharp print needs, told at its line. For a printer that is a
// refusal instead, and the PDF is not delivered.
// Throws what a header and a body refused, all at once, as one Refusal; a
// TemplateError for a template that is wrong; a DoorError for a character a
// printer's PDF cannot have; an Error when the print fails; and the system's
// own error when the file cannot be read.
export async function composeFile(
  markdownPath: string,
  pdfPath: string,
  port: number,
  printer: Printer | null = null,
): Promise<Composed> {
  const token = randomUUID();
  const { template, source, lang, composition, uses } = renderFile(markdownPath, token, printer);
  checkDoor(template, printer, source, lang);

  const toOutput = pdfPath === STANDARD_OUTPUT;
  const aside = mkdtempSync(join(toOutput ? tmpdir() : dirname(pdfPath), ".md2pdf-"));
  try {
    const written = join(aside, toOutput ? "output.pdf" : basename(pdfPath));
    const measures = join(aside, "images.json");
    await printPage(composition, written, port, printer, token, measures);
    const measured: Measured[] = JSON.parse(readFileSync(measures, "utf-8"));
    const coarse = tooCoarse(measured, uses, printer?.minResolution ?? DEFAULT_MIN_RESOLUTION);
    if (printer && coarse.length) throw together(coarse);
    const warnings = coarse.flatMap((refusal) => refusal.told);
    if (toOutput) return { warnings, bytes: readFileSync(written) };
    renameSync(written, pdfPath);
    return { warnings };
  } finally {
    rmSync(aside, { recursive: true, force: true });
  }
}

// The printer fetches the page and its images from the server, so they are held
// until printed.
async function printPage(
  composition: Composition,
  path: string,
  port: number,
  printer: Printer | null,
  token: string,
  measuresPath: string,
): Promise<void> {
  hold(token, composition);
  try {
    const origin = `http://127.0.0.1:${port}`;
    const variant = printer ? "pdf/x-4" : "pdf/ua-1";
    await printToPdf(`${origin}${BASE}/print/${token}`, path, variant, {
      address: `${origin}${imagesRoute(token)}`,
      finest: finestFor(printer),
      measures: measuresPath,
      ...(printer && { profile: `${origin}${profileRoute(printer.profile)}` }),
    });
  } finally {
    release(token);
  }
}
