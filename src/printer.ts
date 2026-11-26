// SPDX-License-Identifier: GPL-3.0-or-later

// Prints a page served by Tampon to PDF with WeasyPrint, which fetches the page
// and its stylesheets over HTTP. Each job is a WeasyPrint process of its own,
// killed when the deadline passes.

import { log } from "./log";

const WEASYPRINT = process.env.TAMPON_WEASYPRINT ?? "weasyprint";
const JOB_TIMEOUT = (() => {
  const value = Number(process.env.TAMPON_RENDER_TIMEOUT ?? 60_000);
  return Number.isFinite(value) && value > 0 ? value : 60_000;
})();

// A PDF for the screen is accessible, PDF/UA, tagged; one for a printer is
// PDF/X-4, in the printer's profile.
export type Variant = "pdf/ua-1" | "pdf/x-4";

// What a PDF for a printer needs to have its images and its drawings in the
// printer's CMYK: the address of its profile, and the one the text's images are
// fetched under.
export type Cmyk = { profile: string; images: string };

// With `imagesPath`, the command also writes there the size each image is
// printed at (printing/print_pdf.py), measured from the one layout the PDF is
// made from. With `cmyk`, each image of the text, and each colour and picture of
// a drawing, is printed in the printer's profile.
export async function printToPdf(
  url: string,
  pdfPath: string,
  variant: Variant,
  imagesPath?: string,
  cmyk?: Cmyk,
): Promise<void> {
  // The page, its stylesheets and its profile come over HTTP: a file:// in a
  // text would put a file of the disk into the PDF. A data: address carries
  // its own bytes and reads nothing of the disk: a drawing (an SVG) may hold
  // its pictures that way.
  const measuring = imagesPath === undefined ? [] : ["--images", imagesPath];
  const converting = cmyk === undefined ? [] : ["--cmyk", cmyk.profile, cmyk.images];
  const weasyprint = Bun.spawn(
    [
      WEASYPRINT,
      "--allowed-protocols",
      "http,https,data",
      "--pdf-variant",
      variant,
      ...measuring,
      ...converting,
      url,
      pdfPath,
    ],
    {
      stdout: "ignore",
      stderr: "pipe",
    },
  );

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    weasyprint.kill();
  }, JOB_TIMEOUT);

  try {
    const [exitCode, stderr] = await Promise.all([
      weasyprint.exited,
      new Response(weasyprint.stderr).text(),
    ]);
    // What WeasyPrint warns about (a CSS property it ignores, a file it cannot
    // load) is the developer's: it goes to the log, the PDF is still made.
    const detail = stderr.trim().slice(-2000);
    if (detail) log.error("weasyprint:", detail);
    if (timedOut) throw new Error(`Print job timed out after ${JOB_TIMEOUT} ms`);
    if (exitCode !== 0) throw new Error(`WeasyPrint failed with exit code ${exitCode}`);
  } finally {
    clearTimeout(timer);
  }
}
