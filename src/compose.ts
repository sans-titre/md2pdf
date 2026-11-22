// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, OUTPUT_DIR } from "./config";
import { log } from "./log";
import { printToPdf } from "./printer";
import type { Printer } from "./printers";
import { type Metadata, renderPage } from "./renderer";

const pendingPages = new Map<string, string>();

export function getPrintPage(token: string): string | undefined {
  return pendingPages.get(token);
}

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

export async function compose(
  markdown: string,
  template: string,
  meta: Metadata,
  filename: string | null,
  port: number,
  printer: Printer | null = null,
): Promise<string> {
  // A text the reader refuses throws here, before a file is reserved.
  const page = renderPage(markdown, template, meta, printer);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const output = reserveOutputFile(OUTPUT_DIR, baseName(filename, meta));

  try {
    log.info(`Printing ${output.name}`);
    await printPage(page, output.path, port, printer);
  } catch (err) {
    rmSync(output.path, { force: true });
    throw err;
  }

  return output.name;
}

// A template's PDF for its designer, kept nowhere.
export async function preview(
  markdown: string,
  template: string,
  meta: Metadata,
  port: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const dir = mkdtempSync(join(tmpdir(), "tampon-preview-"));
  try {
    const path = join(dir, "preview.pdf");
    await printPage(renderPage(markdown, template, meta), path, port);
    return new Uint8Array(readFileSync(path));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The printer fetches the page from the server, so it is held until printed.
async function printPage(
  html: string,
  path: string,
  port: number,
  printer: Printer | null = null,
): Promise<void> {
  const token = randomUUID();
  pendingPages.set(token, html);
  try {
    const variant = printer ? "pdf/x-4" : "pdf/ua-1";
    await printToPdf(`http://127.0.0.1:${port}${BASE}/print/${token}`, path, variant);
  } finally {
    pendingPages.delete(token);
  }
}
