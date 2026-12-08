// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { concerns, onSaves } from "../src/watch";

// What the text's folder takes, as md2pdf watches it: the text and images.
const TEXT_FOLDER = (name: string) => name === "notes.md" || /\.(png|svg)$/.test(name);

describe("concerns", () => {
  test("takes what a folder takes: the text, its images, a template's files", () => {
    expect(concerns("notes.md", TEXT_FOLDER)).toBe(true);
    expect(concerns("images/boat.png", TEXT_FOLDER)).toBe(true);
    expect(concerns("booklet/booklet.css")).toBe(true);
  });

  test("leaves the rest: the PDF, a log, another text", () => {
    expect(concerns("notes.pdf", TEXT_FOLDER)).toBe(false);
    expect(concerns("watch.log", TEXT_FOLDER)).toBe(false);
    expect(concerns("other.md", TEXT_FOLDER)).toBe(false);
  });

  test("leaves the hidden folder the PDF is written through, and an editor's own files", () => {
    expect(concerns(".md2pdf-a1b2c3/notes.pdf")).toBe(false);
    expect(concerns(".notes.md.swp")).toBe(false);
    expect(concerns("notes.md~")).toBe(false);
    expect(concerns(".git/index")).toBe(false);
  });
});

describe("onSaves", () => {
  const QUIET = 30;
  const settle = () => Bun.sleep(QUIET * 6);

  function watching(): { folder: string; rounds: () => number; stop: () => void } {
    const folder = mkdtempSync(join(tmpdir(), "md2pdf-watch-"));
    let rounds = 0;
    const stop = onSaves(
      [{ folder, takes: TEXT_FOLDER }],
      async () => {
        rounds++;
      },
      QUIET,
    );
    return { folder, rounds: () => rounds, stop };
  }

  test("makes one round of a burst of saves, in the folder or below it", async () => {
    const { folder, rounds, stop } = watching();
    try {
      mkdirSync(join(folder, "images"));
      await settle();
      const before = rounds();
      writeFileSync(join(folder, "notes.md"), "one");
      writeFileSync(join(folder, "notes.md"), "two");
      writeFileSync(join(folder, "images", "boat.png"), "png");
      await settle();
      expect(rounds() - before).toBe(1);
    } finally {
      stop();
    }
  });

  test("makes none for what the folder does not take, or an editor's own files", async () => {
    const { folder, rounds, stop } = watching();
    try {
      writeFileSync(join(folder, "notes.pdf"), "pdf");
      writeFileSync(join(folder, "watch.log"), "a round told");
      writeFileSync(join(folder, ".notes.md.swp"), "swap");
      writeFileSync(join(folder, "notes.md~"), "backup");
      await settle();
      expect(rounds()).toBe(0);
    } finally {
      stop();
    }
  });

  test("makes one more round for a save during a round, never two at once", async () => {
    const folder = mkdtempSync(join(tmpdir(), "md2pdf-watch-"));
    let running = 0;
    let most = 0;
    let rounds = 0;
    const stop = onSaves(
      [{ folder }],
      async () => {
        running++;
        most = Math.max(most, running);
        rounds++;
        if (rounds === 1) writeFileSync(join(folder, "notes.md"), "saved during the round");
        await Bun.sleep(QUIET * 3);
        running--;
      },
      QUIET,
    );
    try {
      writeFileSync(join(folder, "notes.md"), "first");
      await Bun.sleep(QUIET * 15);
      expect([rounds, most]).toEqual([2, 1]);
    } finally {
      stop();
    }
  });
});
