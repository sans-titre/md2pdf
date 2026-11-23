// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composeFile, reserveOutputFile, slugify } from "../src/compose";
import { Refusal } from "../src/refusals";

describe("slugify", () => {
  test("lowercases, strips accents and joins words with dashes", () => {
    expect(slugify("Rapport d'activité — 2026")).toBe("rapport-d-activite-2026");
  });

  test("trims leading and trailing separators", () => {
    expect(slugify("  ¡Hello!  ")).toBe("hello");
  });

  test("returns an empty string for non-Latin text", () => {
    expect(slugify("Отчёт")).toBe("");
  });

  test("caps the length at 80 characters", () => {
    expect(slugify("a".repeat(200))).toHaveLength(80);
  });
});

describe("reserveOutputFile", () => {
  test("adds a numeric suffix instead of overwriting", () => {
    const dir = mkdtempSync(join(tmpdir(), "tampon-test-"));
    expect(reserveOutputFile(dir, "report").name).toBe("report.pdf");
    expect(reserveOutputFile(dir, "report").name).toBe("report-2.pdf");
    expect(reserveOutputFile(dir, "report").name).toBe("report-3.pdf");
    expect(readdirSync(dir).sort()).toEqual(["report-2.pdf", "report-3.pdf", "report.pdf"]);
  });

  test("fails instead of looping when the directory is missing", () => {
    expect(() => reserveOutputFile("/nonexistent/tampon", "report")).toThrow();
  });
});

describe("composeFile, a file refused before it is printed", () => {
  // The port is never reached: the file is read and checked before the printer is asked.
  const PORT = 1;

  function folderWith(markdown: string): { md: string; pdf: string; dir: string } {
    const dir = mkdtempSync(join(tmpdir(), "tampon-compose-"));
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
