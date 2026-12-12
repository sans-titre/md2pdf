// SPDX-License-Identifier: GPL-3.0-or-later

// Prints a page served by md2pdf to PDF with WeasyPrint, which fetches the page
// and its stylesheets over HTTP. Each job is a WeasyPrint process of its own,
// killed when the deadline passes.

import { log } from "./log";
import type { Finest } from "./resolution";

const WEASYPRINT = process.env.MD2PDF_WEASYPRINT ?? "weasyprint";
const JOB_TIMEOUT = (() => {
  const value = Number(process.env.MD2PDF_RENDER_TIMEOUT ?? 60_000);
  return Number.isFinite(value) && value > 0 ? value : 60_000;
})();

// A PDF for the screen is accessible, PDF/UA, tagged; one for a printer is
// PDF/X-4, in the printer's profile.
export type Variant = "pdf/ua-1" | "pdf/x-4";

// The images of the text, for the command (printing/print_pdf.py): the address
// they are fetched under, the resolution they go in at at most, and the file
// where the size each is printed at is written, measured from the one layout the
// PDF is made from. With `profile`, the address of a printer's, they and each
// colour and picture of a drawing are printed in its CMYK.
export type Images = { address: string; finest: Finest; measures: string; profile?: string };

export async function printToPdf(
  url: string,
  pdfPath: string,
  variant: Variant,
  images: Images,
): Promise<void> {
  // The page, its stylesheets and its profile come over HTTP: a file:// in a
  // text would put a file of the disk into the PDF. A data: address carries
  // its own bytes and reads nothing of the disk: a drawing (an SVG) may hold
  // its pictures that way.
  const converting = images.profile === undefined ? [] : ["--cmyk", images.profile];
  const weasyprint = Bun.spawn(
    [
      WEASYPRINT,
      "--allowed-protocols",
      "http,https,data",
      "--pdf-variant",
      variant,
      "--images",
      images.measures,
      "--text-images",
      images.address,
      "--max-resolution",
      String(images.finest.dpi),
      String(images.finest.above),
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
    // load) is the developer's: it goes to the log, and with --verbose to stderr;
    // the PDF is still made.
    log.tool("weasyprint", stderr);
    if (timedOut) throw new Error(`Print job timed out after ${JOB_TIMEOUT} ms`);
    if (exitCode !== 0) throw new Error(`WeasyPrint failed with exit code ${exitCode}`);
  } finally {
    clearTimeout(timer);
  }
}
