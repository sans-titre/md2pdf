// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BASE, OUTPUT_DIR } from "./config";
import { log } from "./log";
import { printToPdf } from "./printer";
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
): Promise<string> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const output = reserveOutputFile(OUTPUT_DIR, baseName(filename, meta));

  const token = randomUUID();
  pendingPages.set(token, renderPage(markdown, template, meta));

  try {
    log.info(`Printing ${output.name}`);
    await printToPdf(`http://127.0.0.1:${port}${BASE}/print/${token}`, output.path);
  } catch (err) {
    rmSync(output.path, { force: true });
    throw err;
  } finally {
    pendingPages.delete(token);
  }

  return output.name;
}
