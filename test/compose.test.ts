// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reserveOutputFile, slugify } from "../src/compose";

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
