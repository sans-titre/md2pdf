// SPDX-License-Identifier: GPL-3.0-or-later

import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { checkDoor } from "./checks";
import { BASE, OUTPUT_DIR, TEMPLATES_DIR } from "./config";
import { log } from "./log";
import { printToPdf } from "./printer";
import { type Printer, profileRoute } from "./printers";
import { type Told, together } from "./refusals";
import { type Metadata, renderFile, renderPage } from "./renderer";
import { DEFAULT_MIN_RESOLUTION, type Measured, tooCoarse } from "./resolution";
import { type Composition, hold, imagesRoute, release } from "./routes";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function baseName(filename: string | null, meta: Metadata): string {
  // A fully non-Latin title slugifies to "", which would produce a hidden ".pdf".
  return slugify(filename ?? meta.title ?? "") || `document-${Date.now()}`;
}

// The "wx" flag makes creation atomic, so concurrent jobs never claim the same name.
export function reserveOutputFile(dir: string, base: string): { name: string; path: string } {
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${base}.pdf` : `${base}-${n}.pdf`;
    const path = join(dir, name);
    try {
      writeFileSync(path, "", { flag: "wx" });
      return { name, path };
    } catch (err) {
      if ((err as { code?: string }).code !== "EEXIST") throw err;
    }
  }
}

// A text pasted into the interface, composed into the output folder under a
// name its title or filename gives. Returns that name. Throws the Refusal of a
// text the reader does not take, a TemplateError for a template that is wrong,
// and a DoorError for a character a printer's PDF cannot have.
export async function compose(
  markdown: string,
  template: string,
  meta: Metadata,
  filename: string | null,
  port: number,
  printer: Printer | null = null,
): Promise<string> {
  // A text the reader refuses throws here, before a file is reserved.
  const html = renderPage(markdown, template, meta, printer);
  checkDoor(template, printer, markdown, [meta.title, meta.date, meta.author].join(" "));
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const output = reserveOutputFile(OUTPUT_DIR, baseName(filename, meta));

  try {
    log.info(`Printing ${output.name}`);
    await printPage({ html, images: new Map(), inverted: new Map() }, output.path, port, printer);
  } catch (err) {
    rmSync(output.path, { force: true });
    throw err;
  }

  return output.name;
}

// A `.md` file composed into a PDF at `pdfPath`, through the server answering
// on `port` (the interface's, or one the command starts for the time of the
// print). The PDF is written aside and moved in place, so a failure leaves the
// PDF that was there untouched. The folder of `pdfPath` must exist.
// Returns what the PDF made is warned about: each image printed under the
// resolution a sharp print needs, told at its line. For a printer that is a
// refusal instead, and the PDF is not moved in place.
// Throws what a header and a body refused, all at once, as one Refusal; a
// TemplateError for a template that is wrong; a DoorError for a character a
// printer's PDF cannot have; an Error when the print fails; and the system's
// own error when the file cannot be read.
export async function composeFile(
  markdownPath: string,
  pdfPath: string,
  port: number,
  printer: Printer | null = null,
): Promise<Told[]> {
  const token = randomUUID();
  const { template, source, composition, uses } = renderFile(markdownPath, token, printer);
  checkDoor(template, printer, source);

  const aside = mkdtempSync(join(dirname(pdfPath), ".tampon-"));
  try {
    const written = join(aside, basename(pdfPath));
    const measures = join(aside, "images.json");
    await printPage(composition, written, port, printer, token, measures);
    const measured: Measured[] = JSON.parse(readFileSync(measures, "utf-8"));
    const coarse = tooCoarse(measured, uses, printer?.minResolution ?? DEFAULT_MIN_RESOLUTION);
    if (printer && coarse.length) throw together(coarse);
    renameSync(written, pdfPath);
    return coarse.flatMap((refusal) => refusal.told);
  } finally {
    rmSync(aside, { recursive: true, force: true });
  }
}

// A template's PDF for its designer, printed from its starter composed as a
// file, and kept nowhere. Returns undefined when the template has no starter.
// What the PDF is warned about is for the log.
export async function preview(
  template: string,
  port: number,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const starter = join(TEMPLATES_DIR, template, `${template}.md`);
  if (!existsSync(starter)) return undefined;
  const dir = mkdtempSync(join(tmpdir(), "tampon-preview-"));
  try {
    const path = join(dir, "preview.pdf");
    for (const warning of await composeFile(starter, path, port)) log.error(warning.text);
    return new Uint8Array(readFileSync(path));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The printer fetches the page and its images from the server, so they are held
// until printed.
async function printPage(
  composition: Composition,
  path: string,
  port: number,
  printer: Printer | null,
  token = randomUUID(),
  measuresPath?: string,
): Promise<void> {
  hold(token, composition);
  try {
    const origin = `http://127.0.0.1:${port}`;
    const variant = printer ? "pdf/x-4" : "pdf/ua-1";
    const cmyk = printer
      ? {
          profile: `${origin}${profileRoute(printer.profile)}`,
          images: `${origin}${imagesRoute(token)}`,
        }
      : undefined;
    await printToPdf(`${origin}${BASE}/print/${token}`, path, variant, measuresPath, cmyk);
  } finally {
    release(token);
  }
}
