// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composeFile } from "../src/compose";
import { Refusal } from "../src/refusals";

describe("composeFile, a file refused before it is printed", () => {
  // The port is never reached: the file is read and checked before the printer is asked.
  const PORT = 1;

  function folderWith(markdown: string): { md: string; pdf: string; dir: string } {
    const dir = mkdtempSync(join(tmpdir(), "md2pdf-compose-"));
    const md = join(dir, "notes.md");
    writeFileSync(md, markdown);
    return { md, pdf: join(dir, "notes.pdf"), dir };
  }

  test("throws what the file is refused with, and leaves the PDF that was there untouched", async () => {
    const { md, pdf, dir } = folderWith("# No header\n\nOne<br>two\n");
    writeFileSync(pdf, "the old PDF");
    await expect(composeFile(md, pdf, PORT)).rejects.toBeInstanceOf(Refusal);
    expect(readFileSync(pdf, "utf-8")).toBe("the old PDF");
    expect(readdirSync(dir).sort()).toEqual(["notes.md", "notes.pdf"]);
  });

  test("throws the system's error for a file that is not there", async () => {
    const { dir } = folderWith("x");
    await expect(composeFile(join(dir, "none.md"), join(dir, "none.pdf"), PORT)).rejects.toThrow(
      /ENOENT/,
    );
  });
});
