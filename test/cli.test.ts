// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { speak } from "../reader/index.js";
import { DoorError } from "../src/checks";
import {
  doneOutcome,
  failedOutcome,
  type Outcome,
  parseArguments,
  pdfPathOf,
  run,
  watchFile,
  watchingOutcome,
  wrongUseOutcome,
} from "../src/cli";
import { PrinterError } from "../src/printers";
import { Refusal } from "../src/refusals";
import { TemplateError } from "../src/template";

describe("parseArguments", () => {
  test("takes a file", () => {
    expect(parseArguments(["notes.md"])).toEqual({ file: "notes.md", json: false, watch: false });
  });

  test("takes --json before or after the file", () => {
    expect(parseArguments(["notes.md", "--json"])).toEqual({
      file: "notes.md",
      json: true,
      watch: false,
    });
    expect(parseArguments(["--json", "notes.md"])).toEqual({
      file: "notes.md",
      json: true,
      watch: false,
    });
  });

  test("takes --watch, with --json or without", () => {
    expect(parseArguments(["--watch", "notes.md"])).toEqual({
      file: "notes.md",
      json: false,
      watch: true,
    });
    expect(parseArguments(["notes.md", "--json", "--watch"])).toEqual({
      file: "notes.md",
      json: true,
      watch: true,
    });
  });

  test("takes a printer's name after --printer, before or after the file", () => {
    expect(parseArguments(["--printer", "sample", "notes.md"])).toEqual({
      file: "notes.md",
      json: false,
      watch: false,
      printer: "sample",
    });
    expect(parseArguments(["notes.md", "--json", "--printer", "sample", "--watch"])).toEqual({
      file: "notes.md",
      json: true,
      watch: true,
      printer: "sample",
    });
  });

  test("is wrong for --printer with no name after it, or one that is an option", () => {
    expect(parseArguments(["notes.md", "--printer"])).toEqual({
      wrong: "no-printer-name",
      argument: "--printer",
    });
    expect(parseArguments(["--printer", "--json", "notes.md"])).toEqual({
      wrong: "no-printer-name",
      argument: "--printer",
    });
  });

  test("is wrong for a second printer", () => {
    expect(parseArguments(["--printer", "a", "--printer", "b", "notes.md"])).toEqual({
      wrong: "two-printers",
      argument: "b",
    });
  });

  test("takes a .md file of any case, in any folder", () => {
    expect(parseArguments(["memo/Notes.MD"])).toEqual({
      file: "memo/Notes.MD",
      json: false,
      watch: false,
    });
  });

  test("is wrong when there is no file", () => {
    expect(parseArguments([])).toEqual({ wrong: "no-file", argument: "" });
    expect(parseArguments(["--json"])).toEqual({ wrong: "no-file", argument: "" });
  });

  test("is wrong for an option it does not know", () => {
    expect(parseArguments(["notes.md", "--pdf"])).toEqual({
      wrong: "unknown-option",
      argument: "--pdf",
    });
    expect(parseArguments(["-j", "notes.md"])).toEqual({ wrong: "unknown-option", argument: "-j" });
  });

  test("is wrong for a second file", () => {
    expect(parseArguments(["a.md", "b.md"])).toEqual({ wrong: "two-files", argument: "b.md" });
  });

  test("is wrong for a file that is not a .md", () => {
    expect(parseArguments(["notes.txt"])).toEqual({ wrong: "not-markdown", argument: "notes.txt" });
    expect(parseArguments(["notes.pdf"])).toEqual({ wrong: "not-markdown", argument: "notes.pdf" });
    expect(parseArguments(["notes"])).toEqual({ wrong: "not-markdown", argument: "notes" });
  });
});

describe("pdfPathOf", () => {
  test("is the file's name with .pdf, in the file's folder", () => {
    expect(pdfPathOf("notes.md")).toBe("notes.pdf");
    expect(pdfPathOf("memo/chapter 1.md")).toBe("memo/chapter 1.pdf");
    expect(pdfPathOf("/home/jane/Notes.MD")).toBe("/home/jane/Notes.pdf");
  });

  test("changes only the last extension", () => {
    expect(pdfPathOf("notes.md.md")).toBe("notes.md.pdf");
  });
});

describe("what the command says", () => {
  const told = [
    {
      id: "unknown-field",
      file: "notes.md",
      line: 6,
      values: { line: "colour: blue" },
      text: "notes.md, line 6: the header line is not a field",
    },
    {
      id: "image-not-found",
      file: "notes.md",
      line: 10,
      values: { src: "boat.png" },
      text: "notes.md, line 10: the image boat.png is not there",
    },
  ];
  const refusal = new Refusal(told.map((one) => one.text).join("\n"), told);

  test("done gives the PDF's path alone", () => {
    expect(doneOutcome("memo/notes.pdf", false)).toEqual({
      out: ["memo/notes.pdf"],
      err: [],
      status: 0,
    });
  });

  test("done with --json gives one line, that md2web's interface reads", () => {
    const { out, err, status } = doneOutcome("memo/notes.pdf", true);
    expect(out.map((line) => JSON.parse(line))).toEqual([
      {
        format: 0,
        type: "done",
        id: "pdf-ready",
        values: { file: "memo/notes.pdf" },
        text: "The PDF is ready: memo/notes.pdf",
      },
    ]);
    expect([err, status]).toEqual([[], 0]);
  });

  const warning = {
    id: "image-resolution",
    file: "notes.md",
    line: 8,
    values: { src: "images/boat.png", dpi: 40, threshold: 150 },
    text: "notes.md, line 8: the image images/boat.png has only 40 dpi",
  };

  test("done with a warning is the PDF's path on stdout and the sentence on stderr, status 0", () => {
    expect(doneOutcome("memo/notes.pdf", false, [warning])).toEqual({
      out: ["memo/notes.pdf"],
      err: [warning.text],
      status: 0,
    });
  });

  test("done with a warning and --json is its line before the done line, nothing on stderr", () => {
    const { out, err, status } = doneOutcome("memo/notes.pdf", true, [warning]);
    expect(out.map((line) => JSON.parse(line))).toEqual([
      { format: 0, type: "warning", ...warning },
      expect.objectContaining({ format: 0, type: "done", id: "pdf-ready" }),
    ]);
    expect([err, status]).toEqual([[], 0]);
  });

  test("a refusal is its sentences on stderr, one per line", () => {
    expect(failedOutcome(refusal, "notes.md", false)).toEqual({
      out: [],
      err: told.map((one) => one.text),
      status: 1,
    });
  });

  test("a refusal with --json is one line for each thing told, and nothing else", () => {
    const { out, err, status } = failedOutcome(refusal, "notes.md", true);
    expect(out.map((line) => JSON.parse(line))).toEqual(
      told.map((one) => ({ format: 0, type: "refusal", ...one })),
    );
    expect(Object.keys(JSON.parse(out[0]))).toEqual([
      "format",
      "type",
      "id",
      "file",
      "line",
      "values",
      "text",
    ]);
    expect([err, status]).toEqual([[], 1]);
  });

  test("a template's fault is its designer's sentence on stderr, with --json too", () => {
    const fault = new TemplateError("memo", ["no memo.css"]);
    for (const json of [false, true]) {
      expect(failedOutcome(fault, "notes.md", json)).toEqual({
        out: [],
        err: [fault.message],
        status: 1,
      });
    }
    const door = new DoorError("a character the fonts lack");
    expect(failedOutcome(door, "notes.md", true)).toEqual({
      out: [],
      err: ["a character the fonts lack"],
      status: 1,
    });
  });

  test("a printer that is wrong is its sentence on stderr, with --json too", () => {
    const wrong = new PrinterError('offset.txt: no "bleed"; add a line "bleed: …"');
    for (const json of [false, true]) {
      expect(failedOutcome(wrong, "notes.md", json)).toEqual({
        out: [],
        err: [wrong.message],
        status: 1,
      });
    }
  });

  test("a file that is not there is told so", () => {
    const missing = Object.assign(new Error("ENOENT: no such file"), {
      code: "ENOENT",
      path: "notes.md",
    });
    expect(failedOutcome(missing, "notes.md", false)).toEqual({
      out: [],
      err: ["notes.md: there is no such file."],
      status: 1,
    });
  });

  test("a print that fails says why, and where the log is", () => {
    const { out, err, status } = failedOutcome(
      new Error("WeasyPrint failed with exit code 1"),
      "notes.md",
      true,
    );
    expect(out).toEqual([]);
    expect(status).toBe(1);
    expect(err).toHaveLength(1);
    expect(err[0]).toStartWith(
      "notes.md: the PDF could not be made (WeasyPrint failed with exit code 1); the log, ",
    );
  });

  test("a printer that cannot be started is not a file that is missing", () => {
    const unstartable = Object.assign(new Error("Executable not found"), {
      code: "ENOENT",
      path: "weasyprint",
    });
    expect(failedOutcome(unstartable, "notes.md", false).err[0]).toContain("could not be made");
  });

  test("a wrong use is a sentence and the usage, on stderr, with status 2", () => {
    expect(wrongUseOutcome("no-file", "")).toEqual({
      out: [],
      err: [
        "No file given: md2pdf composes a Markdown file into the PDF beside it.",
        "Usage: md2pdf <file.md> [--printer <name>] [--json] [--watch]",
      ],
      status: 2,
    });
    expect(wrongUseOutcome("two-files", "b.md").err[0]).toBe(
      'md2pdf composes one file at a time, and "b.md" is a second one.',
    );
  });

  test("speaks the language it is given", () => {
    speak("fr");
    try {
      expect(doneOutcome("notes.pdf", true).out[0]).toContain("Le PDF est prêt : notes.pdf");
      expect(wrongUseOutcome("no-file", "").err[1]).toBe(
        "Usage : md2pdf <fichier.md> [--printer <nom>] [--json] [--watch]",
      );
    } finally {
      speak("en");
    }
  });
});

describe("run, on a file that is refused before it is printed", () => {
  const HEADER = "---\ntemplate: report\ntitle: Notes\ndate: June 2026\nauthor: Jane Doe\n";

  // A folder with a file that has an unknown key in its header and an image
  // that is not there; its PDF, the old one, is already beside it.
  function refusedFile(): { md: string; dir: string } {
    const dir = mkdtempSync(join(tmpdir(), "tampon-cli-"));
    const md = join(dir, "notes.md");
    writeFileSync(md, `${HEADER}colour: blue\n---\n\n# Notes\n\n![A boat](boat.png)\n`);
    writeFileSync(join(dir, "notes.pdf"), "the old PDF");
    return { md, dir };
  }

  test("tells each refusal as a sentence on stderr, with its line", async () => {
    const { md, dir } = refusedFile();
    const { out, err, status } = await run([md]);
    expect(out).toEqual([]);
    expect(status).toBe(1);
    expect(err).toHaveLength(2);
    expect(err[0]).toStartWith(`${md}, line 6: `);
    expect(err[0]).toContain("colour: blue");
    expect(err[1]).toStartWith(`${md}, line 11: `);
    expect(err[1]).toContain("boat.png");
    expect(readdirSync(dir).sort()).toEqual(["notes.md", "notes.pdf"]);
  });

  test("tells them as data with --json, and nothing else on stdout", async () => {
    const { md } = refusedFile();
    const { out, err, status } = await run([md, "--json"]);
    expect([err, status]).toEqual([[], 1]);
    const lines = out.map((line) => JSON.parse(line));
    expect(lines.map((one) => [one.format, one.type, one.file, one.line])).toEqual([
      [0, "refusal", md, 6],
      [0, "refusal", md, 11],
    ]);
    expect(lines[1].values).toMatchObject({ src: "boat.png" });
  });

  test("tells a printer that is not there, in a sentence, and makes no PDF", async () => {
    const { md, dir } = refusedFile();
    const { out, err, status } = await run([md, "--printer", "nowhere"]);
    expect([out, status]).toEqual([[], 1]);
    expect(err).toHaveLength(1);
    expect(err[0]).toStartWith('There is no printer "nowhere"; the printers are: ');
    expect(err[0]).toContain("sample");
    expect(readFileSync(join(dir, "notes.pdf"), "utf8")).toBe("the old PDF");
  });

  test("tells a printer's name that would leave the printers' folder as one that is not there", async () => {
    const { md } = refusedFile();
    const { err, status } = await run([md, "--printer", "../profiles/FOGRA39"]);
    expect(status).toBe(1);
    expect(err[0]).toStartWith('There is no printer "../profiles/FOGRA39"');
  });

  test("tells a printer not there as data on stderr with --json, nothing on stdout", async () => {
    const { md } = refusedFile();
    const { out, err, status } = await run([md, "--printer", "nowhere", "--json"]);
    expect([out, status]).toEqual([[], 1]);
    expect(err[0]).toStartWith('There is no printer "nowhere"');
  });

  test("tells the text's refusals for a printer as it does for the screen", async () => {
    const { md } = refusedFile();
    const { out, err, status } = await run([md, "--printer", "sample"]);
    expect([out, status]).toEqual([[], 1]);
    expect(err).toHaveLength(2);
    expect(err[0]).toStartWith(`${md}, line 6: `);
  });

  test("tells a file that is not there", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tampon-cli-"));
    const md = join(dir, "none.md");
    expect(await run([md])).toEqual({
      out: [],
      err: [`${md}: there is no such file.`],
      status: 1,
    });
  });

  test("tells a wrong use before it reads anything", async () => {
    expect((await run([])).status).toBe(2);
    expect((await run(["notes.txt"])).err[0]).toStartWith(
      "notes.txt: md2pdf reads a Markdown file",
    );
  });

  // Waits for what a watch tells, for a second at most.
  async function until(done: () => boolean): Promise<void> {
    for (let waited = 0; !done() && waited < 1000; waited += 10) await Bun.sleep(10);
  }

  test("with --watch, tells a round at each save, and a refusal leaves the PDF before it", async () => {
    const { md, dir } = refusedFile();
    const rounds: Outcome[] = [];
    const stop = await watchFile({ file: md, json: false }, (outcome) => rounds.push(outcome), 20);
    try {
      expect(rounds[0].err[0]).toStartWith(`Watching ${md}, its images and its template`);
      expect(rounds[1].err).toHaveLength(2);
      writeFileSync(md, `${HEADER}---\n\n# Notes\n\n![A boat](boat.png)\n`);
      await until(() => rounds.length > 2);
      expect(rounds).toHaveLength(3);
      expect(rounds[2].err).toHaveLength(1);
      expect(rounds[2].err[0]).toContain("boat.png");
      expect(readFileSync(join(dir, "notes.pdf"), "utf8")).toBe("the old PDF");
    } finally {
      stop();
    }
  });

  test("with --watch for a printer, says it watches it, and tells a printer that is not there each round", async () => {
    const { md } = refusedFile();
    const job = { file: md, json: false, printer: "nowhere" };
    expect(watchingOutcome(job).err[0]).toBe(
      `Watching ${md}, its images, its template and the printer nowhere: the PDF is made again at each save. Ctrl+C stops.`,
    );
    const rounds: Outcome[] = [];
    const stop = await watchFile(job, (outcome) => rounds.push(outcome), 20);
    stop();
    expect(rounds[1].err[0]).toStartWith('There is no printer "nowhere"');
  });

  test("with --watch and --json, tells the rounds' lines alone", async () => {
    const { md } = refusedFile();
    const rounds: Outcome[] = [];
    const stop = await watchFile({ file: md, json: true }, (outcome) => rounds.push(outcome), 20);
    stop();
    expect(rounds[0]).toEqual({ out: [], err: [], status: 0 });
    expect(rounds[1].out.map((line) => JSON.parse(line).type)).toEqual(["refusal", "refusal"]);
  });
});
