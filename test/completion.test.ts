// SPDX-License-Identifier: GPL-3.0-or-later

import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { FONT_OPTIONS, OPTIONS } from "../src/cli";

// What Tab gives after md2pdf, held to the options the command reads. bash's is
// run by a real bash; zsh's only runs at a prompt, which the package's test
// opens (scripts/deb/tab.zsh), so it is read here: an option added to the command
// and forgotten there is told at once.
const COMPLETION = resolve(import.meta.dir, "../scripts/deb/completion");
const named = (options: object): string[] =>
  Object.keys(options)
    .map((name) => `--${name}`)
    .sort();

// A person's folder: their texts, and their own templates and printers.
const folder = mkdtempSync(join(tmpdir(), "md2pdf-completion-"));
const space = join(folder, "my space");
for (const dir of [
  "old notes",
  "my space/templates/poster",
  "my space/templates/half",
  "my space/printers",
])
  mkdirSync(join(folder, dir), { recursive: true });
for (const file of [
  "notes.md",
  "My letter.md",
  "notes.pdf",
  "photo.png",
  "my space/templates/poster/brick.json",
  "my space/printers/offset.txt",
  "my space/printers/Chez Paul.joboptions",
  "my space/printers/README.md",
])
  writeFileSync(join(folder, file), "");
afterAll(() => rmSync(folder, { recursive: true, force: true }));

// What bash offers for the last of the words typed after md2pdf.
function offered(...typed: string[]): string[] {
  const script = `source "$1"; shift
COMP_WORDS=(md2pdf "$@"); COMP_CWORD=$#; _md2pdf
((\${#COMPREPLY[@]})) && printf '%s\\n' "\${COMPREPLY[@]}"; exit 0`;
  const bash = spawnSync(
    "bash",
    ["-c", script, "bash", join(COMPLETION, "md2pdf.bash"), ...typed],
    { cwd: folder, encoding: "utf8", env: { ...process.env, MD2PDF_OUTPUT_DIR: space } },
  );
  expect(bash.stderr).toBe("");
  return bash.stdout.split("\n").filter(Boolean).sort();
}

describe("Tab in bash", () => {
  test("a text to compose, or the folder it is in, as many as wanted", () => {
    const texts = ["My letter.md", "my space", "notes.md", "old notes"];
    expect(offered("")).toEqual(texts);
    expect(offered("notes.md", "")).toEqual(texts);
    expect(offered("--watch", '"My')).toEqual(["My letter.md"]);
  });

  test("a dash: the options, those of font add after it", () => {
    expect(offered("-")).toEqual(named(OPTIONS));
    expect(offered("notes.md", "--pr")).toEqual(["--printer"]);
    expect(offered("font", "add", "Inter", "-")).toEqual(named(FONT_OPTIONS));
  });

  test("the person's printers, after a space or an =, a space in a name kept", () => {
    expect(offered("--printer", "")).toEqual(["Chez\\ Paul", "offset"]);
    expect(offered("--printer", "=", "of")).toEqual(["offset"]);
    expect(offered("--printer", '"Ch')).toEqual(["Chez Paul"]);
  });

  test("the PDF to write, or its folder", () => {
    for (const option of ["-o", "--output"])
      expect(offered(option, "")).toEqual(["my space", "notes.pdf", "old notes"]);
  });

  test("font, then add, then the person's templates", () => {
    expect(offered("fo")).toEqual(["font"]);
    expect(offered("font", "")).toEqual(["add"]);
    expect(offered("font", "add", "")).toEqual([]);
    expect(offered("font", "add", "Inter", "--template", "")).toEqual(["poster"]);
  });
});

describe("Tab in zsh", () => {
  test("the command and font add have each their options, and no other", () => {
    const source = readFileSync(join(COMPLETION, "_md2pdf"), "utf8");
    const [, everywhere, font, command] =
      /everywhere=\(([\s\S]*?)\n {2}\)[\s\S]*?_arguments([\s\S]*?)\n {4}return[\s\S]*?_arguments([\s\S]*)/.exec(
        source,
      ) ?? [];
    // An option is followed by what it does, in brackets, what it excludes before.
    const read = (part: string): string[] =>
      [...`${everywhere}${part}`.matchAll(/(--[a-z-]+)=?\}?'?\[/g)].map(([, name]) => name).sort();
    expect(read(command)).toEqual(named(OPTIONS));
    expect(read(font)).toEqual(named(FONT_OPTIONS));
  });
});
