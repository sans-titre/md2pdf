// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { speak } from "../reader/index.js";
import { fontCommand, type Outcome, run, watchFile } from "../src/cli";
import { API, fakeAsk, fakeFontsource, INTER, inVersion, templatesFolder } from "./fontsource";

// What a person meets with `md2pdf` (docs/user.md) and with `md2pdf font add`
// (docs/designer.md): each test is a case of the guides, checked by what the
// command tells (stdout, stderr, the status) and by what it leaves on the disk.
// What scripts/dev/test-md2pdf.sh proves on a real PDF is not proved again here:
// a refused text told as sentences and as data, the PDF beside the text, where
// -o sends it, a printer that is not there, the rounds of --watch.

const CLI = resolve(import.meta.dir, "../src/cli.ts");
const MESSAGES = resolve(import.meta.dir, "../messages");
const USAGE = "Usage: md2pdf [options] <file.md>…";
const FONT_USAGE = "Usage: md2pdf font add <name or address> --template <template>";

const HEADER = "---\ntemplate: report\ntitle: Notes\ndate: June 2026\nauthor: Jane Doe\nlang: en\n";
// A text the report takes.
const TEXT = `${HEADER}---\n\n# Notes\n\nA paragraph.\n`;
// The same, with a key the report does not have: refused at line 7.
const REFUSED = `${HEADER}colour: blue\n---\n\n# Notes\n`;

// A folder of its own, with these files in it.
function folderWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "md2pdf-cli-"));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

describe("md2pdf, asked how it is used", () => {
  test("-h or --help, wherever it is, tells the usage, the options and the font command on stdout, status 0", async () => {
    const { out, err, status } = await run(["notes.md", "--help"]);
    expect([err, status]).toEqual([[], 0]);
    expect(out[0]).toBe(USAGE);
    const help = out.join("\n");
    for (const told of [
      "-o, --output",
      "--printer",
      "--watch",
      "--json",
      "--verbose",
      "-h, --help",
      "--version",
      "md2pdf font add <name> --template <template>",
      "--weights",
      "--no-italic",
      "Templates: ",
    ])
      expect(help).toContain(told);
  });

  test("--version tells its name and its version on stdout, status 0", async () => {
    const { out, err, status } = await run(["--version"]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^md2pdf \S+$/);
    expect([err, status]).toEqual([[], 0]);
  });
});

describe("md2pdf, a file it cannot take", () => {
  test("a file that is not there is told, and nothing is made", async () => {
    const dir = folderWith({});
    const md = join(dir, "none.md");
    expect(await run([md])).toEqual({ out: [], err: [`${md}: there is no such file.`], status: 1 });
    expect(readdirSync(dir)).toEqual([]);
  });

  test("a folder -o names that is not there is told, and the text is not even read", async () => {
    const dir = folderWith({ "notes.md": REFUSED });
    const missing = join(dir, "nowhere");
    const { out, err, status } = await run([
      "-o",
      join(missing, "notes.pdf"),
      join(dir, "notes.md"),
    ]);
    expect([out, status]).toEqual([[], 1]);
    expect(err).toEqual([
      `${missing}: there is no such folder to write the PDF in; make it first, or give -o another place.`,
    ]);
    expect(readdirSync(dir)).toEqual(["notes.md"]);
  });

  test("a file that is not a .md, a PDF say, is refused and left as it was", async () => {
    const dir = folderWith({ "notes.pdf": "the PDF I made last week" });
    const pdf = join(dir, "notes.pdf");
    const { out, err, status } = await run([pdf]);
    expect([out, status]).toEqual([[], 2]);
    expect(err[0]).toBe(`${pdf}: md2pdf reads a Markdown file, whose name ends in .md.`);
    expect(readFileSync(pdf, "utf8")).toBe("the PDF I made last week");
  });

  test("-o naming the text itself is refused, and the text is left as it was", async () => {
    const dir = folderWith({ "notes.md": TEXT });
    const md = join(dir, "notes.md");
    const { out, err, status } = await run(["-o", md, md]);
    expect([out, status]).toEqual([[], 2]);
    expect(err[0]).toBe(
      `${md}: md2pdf never writes a PDF over a Markdown file; give a name ending in .pdf.`,
    );
    expect(readFileSync(md, "utf8")).toBe(TEXT);
  });

  test("a printer named as a path out of the printers' folder is a printer that is not there", async () => {
    const dir = folderWith({ "notes.md": TEXT });
    const { out, err, status } = await run([
      join(dir, "notes.md"),
      "--printer",
      "../profiles/FOGRA39",
    ]);
    expect([out, status]).toEqual([[], 1]);
    expect(err).toHaveLength(1);
    expect(err[0]).toStartWith('There is no printer "../profiles/FOGRA39"; the printers are: ');
    expect(readdirSync(dir)).toEqual(["notes.md"]);
  });
});

describe("md2pdf, a wrong use", () => {
  const WRONG_USES: [args: string[], sentence: string][] = [
    [[], "No file given: md2pdf composes each Markdown file into the PDF beside it."],
    [["notes.md", "--pdf"], '"--pdf" is not an option of md2pdf.'],
    [["notes.md", "--printer"], '"--printer" needs the name of a printer after it.'],
    [
      ["-o", "memo.pdf", "a.md", "b.md"],
      '-o names the PDF of one file, and "b.md" is a second one: without -o, each PDF goes beside its file.',
    ],
    [["--watch", "a.md", "b.md"], '--watch follows one file, and "b.md" is a second one.'],
    [
      ["-o", "-", "--json", "notes.md"],
      "-o - sends the PDF itself to the output, which then holds nothing else: not with --json.",
    ],
  ];

  for (const [args, sentence] of WRONG_USES) {
    test(`${["md2pdf", ...args].join(" ")} says what is wrong, then the usage, status 2, nothing on stdout`, async () => {
      expect(await run(args)).toEqual({ out: [], err: [sentence, USAGE], status: 2 });
    });
  }

  test("on a system in French, it is told in French", async () => {
    speak("fr");
    try {
      const { out, err, status } = await run([]);
      expect([out, status]).toEqual([[], 2]);
      expect(err[0]).toStartWith("Aucun fichier donné : ");
      expect(err[1]).toBe("Usage : md2pdf [options] <fichier.md>…");
    } finally {
      speak("en");
    }
  });
});

// md2pdf as a process, as a person runs it, with a WeasyPrint that is a script:
// it says its warning, then writes what the command reads back (the PDF, and the
// list of images measured, empty), or fails.
describe("md2pdf, run as a person runs it", () => {
  const WARNING = "WARNING: Ignored `size: invented` at 3:5, unknown property.";

  function weasyprintThat(dir: string, exitCode: number): string {
    const path = join(dir, "weasyprint");
    const script = [
      "#!/bin/sh",
      // The arguments end with the page's address and the PDF's path; --images names the list.
      'while [ $# -gt 2 ]; do [ "$1" = --images ] && list="$2"; shift; done',
      `echo '${WARNING}' >&2`,
      `[ ${exitCode} -eq 0 ] || exit ${exitCode}`,
      'echo "[]" > "$list"',
      "printf '%%PDF-fake' > \"$2\"",
    ];
    writeFileSync(path, `${script.join("\n")}\n`, { mode: 0o755 });
    return path;
  }

  // The command run with args, its WeasyPrint and its log in `dir`, `env` added.
  function md2pdf(dir: string, args: string[], exitCode = 0, env: Record<string, string> = {}) {
    const ran = Bun.spawnSync([process.execPath, CLI, ...args], {
      env: {
        ...process.env,
        MD2PDF_WEASYPRINT: weasyprintThat(dir, exitCode),
        MD2PDF_LOG_DIR: join(dir, "log"),
        ...env,
      },
    });
    const log = join(dir, "log", "md2pdf.log");
    return {
      out: ran.stdout.toString(),
      err: ran.stderr.toString(),
      status: ran.exitCode,
      log: existsSync(log) ? readFileSync(log, "utf8") : "",
    };
  }

  test("md2pdf *.md: a file refused is told, the others are made, its old PDF stays, the status is 1", () => {
    const dir = folderWith({
      "a-refused.md": REFUSED,
      "a-refused.pdf": "the old PDF",
      "b-good.md": TEXT,
    });
    const refused = join(dir, "a-refused.md");

    const { out, err, status } = md2pdf(dir, [refused, join(dir, "b-good.md")]);

    expect(out).toBe(`${join(dir, "b-good.pdf")}\n`);
    expect(err.split("\n").filter(Boolean)).toHaveLength(1);
    expect(err).toStartWith(`${refused}, line 7: `);
    expect(status).toBe(1);
    expect(readFileSync(join(dir, "b-good.pdf"), "utf8")).toBe("%PDF-fake");
    expect(readFileSync(join(dir, "a-refused.pdf"), "utf8")).toBe("the old PDF");
  });

  test("what WeasyPrint says is in the log and not on the terminal, unless --verbose: stdout is the answer either way", () => {
    const quiet = folderWith({ "notes.md": TEXT });
    const without = md2pdf(quiet, [join(quiet, "notes.md")]);
    expect([without.out, without.err, without.status]).toEqual([
      `${join(quiet, "notes.pdf")}\n`,
      "",
      0,
    ]);
    expect(without.log).toContain(WARNING);

    const loud = folderWith({ "notes.md": TEXT });
    const verbose = md2pdf(loud, ["--verbose", join(loud, "notes.md")]);
    expect([verbose.out, verbose.status]).toEqual([`${join(loud, "notes.pdf")}\n`, 0]);
    expect(verbose.err.split("\n")).toContain(WARNING);
    expect(verbose.log).toContain(WARNING);
  });

  test("a print that fails is told with where the log is, which keeps why; --verbose says it on the terminal too", () => {
    const dir = folderWith({ "notes.md": TEXT });
    const md = join(dir, "notes.md");

    const quiet = md2pdf(dir, [md], 1);
    expect([quiet.out, quiet.status]).toEqual(["", 1]);
    expect(quiet.err).toBe(
      `${md}: the PDF could not be made (WeasyPrint failed with exit code 1); the log, ${join(dir, "log", "md2pdf.log")}, may say more.\n`,
    );
    expect(quiet.log).toContain(WARNING);
    expect(quiet.log).toContain("WeasyPrint failed with exit code 1");
    expect(existsSync(join(dir, "notes.pdf"))).toBe(false);

    const verbose = md2pdf(dir, ["--verbose", md], 1);
    expect(verbose.err.split("\n")).toContain(WARNING);
    expect(verbose.err).toContain("Compose failed: Error: WeasyPrint failed with exit code 1");
  });

  // What a designer got wrong is told on stderr as its own sentence, as data or
  // not: it is no refusal of the text. md2pdf reads its templates and printers
  // from a folder of the test's, holding a copy of the report and these files.
  function installedWith(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), "md2pdf-root-"));
    symlinkSync(MESSAGES, join(root, "messages"));
    cpSync(resolve(import.meta.dir, "../templates/report"), join(root, "templates", "report"), {
      recursive: true,
    });
    mkdirSync(join(root, "printers"));
    for (const [name, content] of Object.entries(files)) writeFileSync(join(root, name), content);
    return root;
  }

  test("a template that has a fault is told for its designer on stderr, even with --json, and no PDF is made", () => {
    const root = installedWith({ "templates/report/brick.json": "{ not json" });
    const dir = folderWith({ "notes.md": TEXT });

    const { out, err, status } = md2pdf(dir, ["--json", join(dir, "notes.md")], 0, {
      MD2PDF_ROOT: root,
    });

    expect([out, status]).toEqual(["", 1]);
    expect(err).toStartWith('The template "report" has a fault, for its designer: brick.json');
    expect(existsSync(join(dir, "notes.pdf"))).toBe(false);
  });

  test("a printer file that is wrong is told by its own sentence on stderr, even with --json, and no PDF is made", () => {
    const root = installedWith({
      "printers/offset.txt": "profile: FOGRA39\nbleed: wide\nmarks: none\n",
    });
    const dir = folderWith({ "notes.md": TEXT });

    const { out, err, status } = md2pdf(
      dir,
      ["--json", "--printer", "offset", join(dir, "notes.md")],
      0,
      { MD2PDF_ROOT: root },
    );

    expect([out, status]).toEqual(["", 1]);
    expect(err).toBe('offset.txt: the bleed "wide" is not a length, such as 3mm\n');
    expect(existsSync(join(dir, "notes.pdf"))).toBe(false);
  });
});

describe("md2pdf --watch", () => {
  // A refused text: each round tells its refusal, with no PDF to make.
  const refusedText = () => join(folderWith({ "notes.md": REFUSED }), "notes.md");

  test("says what it follows before its first round, the printer too, then tells each round", async () => {
    const cases = [
      { job: { file: refusedText(), json: false }, follows: "its images and its template" },
      {
        job: { file: refusedText(), json: false, printer: "sample" },
        follows: "its images, its template and the printer sample",
      },
    ];
    for (const { job, follows } of cases) {
      const rounds: Outcome[] = [];
      const stop = await watchFile(job, (outcome) => rounds.push(outcome), 20);
      stop();
      expect(rounds[0]).toEqual({
        out: [],
        err: [
          `Watching ${job.file}, ${follows}: the PDF is made again at each save. Ctrl+C stops.`,
        ],
        status: 0,
      });
      expect(rounds[1].err).toHaveLength(1);
      expect(rounds[1].err[0]).toStartWith(`${job.file}, line 7: `);
    }
  });

  test("a save made as soon as the first round is told is followed, not lost", async () => {
    const file = refusedText();
    const rounds: Outcome[] = [];
    const stop = await watchFile(
      { file, json: false },
      (outcome) => {
        if (rounds.push(outcome) === 2) writeFileSync(file, REFUSED.replace("colour", "size"));
      },
      20,
    );
    for (let tries = 0; tries < 100 && rounds.length < 3; tries++) await Bun.sleep(20);
    stop();
    expect(rounds).toHaveLength(3);
    expect(rounds[2].err[0]).toContain("size");
  });

  test("with --json, tells the rounds' lines of data alone", async () => {
    const rounds: Outcome[] = [];
    const job = { file: refusedText(), json: true };
    const stop = await watchFile(job, (outcome) => rounds.push(outcome), 20);
    stop();
    expect(rounds[0]).toEqual({ out: [], err: [], status: 0 });
    expect(rounds[1].out.map((line) => JSON.parse(line).type)).toEqual(["refusal"]);
    expect(rounds[1].err).toEqual([]);
  });
});

describe("md2pdf font add, as a designer types it", () => {
  const ADD = ["add", "Inter", "--template", "poster"];

  test("Inter in a template: one line on stdout says the variants, the folder and the file of rules to paste, status 0", async () => {
    const templates = templatesFolder();
    const folder = join(templates, "poster", "fonts");

    const { out, err, status } = await fontCommand(ADD, fakeFontsource(), templates);

    expect([err, status]).toEqual([[], 0]);
    expect(out).toEqual([
      `The font Inter is added to the template poster (400, 700, 400 italic, 700 italic), in ${folder}; paste the rules in ${join(folder, "inter.css")} into the template's stylesheet.`,
    ]);
    expect(readdirSync(folder)).toContain("inter.css");
  });

  test("with --json, it is one line of data, the variants as data, nothing on stderr", async () => {
    const templates = templatesFolder();
    const folder = join(templates, "poster", "fonts");

    const { out, err, status } = await fontCommand([...ADD, "--json"], fakeFontsource(), templates);

    expect([err, status]).toEqual([[], 0]);
    expect(out.map((line) => JSON.parse(line))).toEqual([
      {
        format: 0,
        type: "done",
        id: "font-added",
        values: {
          family: "Inter",
          template: "poster",
          variants: [
            { weight: 400, style: "normal" },
            { weight: 700, style: "normal" },
            { weight: 400, style: "italic" },
            { weight: 700, style: "italic" },
          ],
          folder,
          rules: join(folder, "inter.css"),
          version: "5.3.0",
        },
        text: expect.stringContaining("The font Inter is added to the template poster"),
      },
    ]);
  });

  test("added again, it says it replaces the files that were there, and the version they were", async () => {
    const templates = templatesFolder();
    await fontCommand(ADD, fakeFontsource(), templates);

    const again = await fontCommand(ADD, fakeFontsource(), templates);
    expect(again.out[0]).toContain("replacing its files that were there");

    const newer = fakeFontsource({ inter: inVersion(INTER, "5.4.0") });
    const updated = await fontCommand([...ADD, "--json"], newer, templates);
    const line = JSON.parse(updated.out[0]);
    expect([line.id, line.values.version, line.values.was]).toEqual([
      "font-updated",
      "5.4.0",
      "5.3.0",
    ]);
    expect(line.text).toContain("in version 5.4.0 in place of version 5.3.0");
  });

  test("a name Fontsource does not know is told with the name as typed, status 1; as data with --json", async () => {
    const typo = ["add", "Intr", "--template", "poster"];

    const refused = await fontCommand(typo, fakeFontsource(), templatesFolder());
    expect(refused).toEqual({
      out: [],
      err: [
        'Fontsource has no font named "Intr"; write its name as Google Fonts does: Inter, Source Serif 4.',
      ],
      status: 1,
    });

    const data = await fontCommand([...typo, "--json"], fakeFontsource(), templatesFolder());
    expect([data.err, data.status]).toEqual([[], 1]);
    expect(data.out.map((line) => JSON.parse(line))).toEqual([
      {
        format: 0,
        type: "refusal",
        id: "font-unknown",
        values: { name: "Intr" },
        text: refused.err[0],
      },
    ]);
  });

  test("with no network, it says so at the first request, and nothing is written", async () => {
    const templates = templatesFolder();
    const offline = fakeFontsource({ inter: INTER }, { [`${API}inter`]: null });

    const { out, err, status } = await fontCommand(ADD, offline, templates);

    expect([out, status]).toEqual([[], 1]);
    expect(err).toHaveLength(1);
    expect(err[0]).toStartWith(`${API}inter could not be fetched (`);
    expect(err[0]).toEndWith("is there a network? Nothing was written.");
    expect(existsSync(join(templates, "poster", "fonts"))).toBe(false);
  });

  test("--weights and --no-italic keep the variants they name, and nothing is asked", async () => {
    const wide = { ...INTER, variants: { ...INTER.variants, "300": INTER.variants["400"] } };
    const ask = fakeAsk("1");

    const { out, status } = await fontCommand(
      [...ADD, "--weights", "300,700", "--no-italic"],
      fakeFontsource({ inter: wide }),
      templatesFolder(),
      ask,
    );

    expect(status).toBe(0);
    expect(out[0]).toStartWith("The font Inter is added to the template poster (300, 700),");
    expect(ask.questions).toEqual([]);
  });

  test("an address of several fonts: each is told by itself, and the status is 1 when one is refused", async () => {
    const address = "https://fonts.googleapis.com/css2?family=Inter:wght@400&family=Intr";

    const { out, err, status } = await fontCommand(
      ["add", address, "--template", "poster", "--json"],
      fakeFontsource(),
      templatesFolder(),
    );

    expect(err).toEqual([]);
    expect(status).toBe(1);
    expect(out.map((line) => JSON.parse(line)).map(({ type, id }) => [type, id])).toEqual([
      ["done", "font-added"],
      ["refusal", "font-unknown"],
    ]);
  });

  test("a name alone asks which variants to keep, at a terminal; an interface, with --json, is never asked", async () => {
    const ask = fakeAsk("1");

    await fontCommand([...ADD, "--json"], fakeFontsource(), templatesFolder(), ask);
    expect(ask.questions).toEqual([]);

    const asked = await fontCommand(ADD, fakeFontsource(), templatesFolder(), ask);
    expect(ask.questions).toHaveLength(1);
    expect(asked.out[0]).toStartWith("The font Inter is added to the template poster (400)");
  });

  const WRONG_USES: [args: string[], sentence: string][] = [
    [
      ["add", "Inter"],
      "md2pdf font add needs the template it puts the font in: --template <template>.",
    ],
    [
      ["add", "Source", "Serif", "4", "--template", "poster"],
      'A name of several words goes in quotes: md2pdf font add "Source Serif 4" --template <template>.',
    ],
    [
      ["add", "Inter", "--template", "poster", "--weights", "bold"],
      '"bold" is not a list of weights for --weights: write whole numbers from 1 to 1000 separated by commas, such as 400,700.',
    ],
    [
      ["add", "Inter", "--template", "poster", "--italic", "--no-italic"],
      "--italic and --no-italic cannot be given together: choose one.",
    ],
    [
      ["remove", "Inter", "--template", "poster"],
      '"remove" is not something md2pdf font does; it adds a font: md2pdf font add Inter --template report.',
    ],
  ];

  for (const [args, sentence] of WRONG_USES) {
    test(`${["md2pdf", "font", ...args].join(" ")} says what is wrong, then the usage of font add, status 2, and fetches nothing`, async () => {
      const fakes = fakeFontsource();
      const templates = templatesFolder();

      const { out, err, status } = await fontCommand(args, fakes, templates);

      expect([out, status]).toEqual([[], 2]);
      expect(err[0]).toBe(sentence);
      expect(err[1]).toStartWith(FONT_USAGE);
      expect(fakes.asked).toEqual([]);
      expect(readdirSync(join(templates, "poster"))).not.toContain("fonts");
    });
  }

  test("as a command: a template that is not there is told with those that are, status 1, before any network", () => {
    const dir = folderWith({});

    const ran = Bun.spawnSync(
      [process.execPath, CLI, "font", "add", "Inter", "--template", "nowhere"],
      { env: { ...process.env, MD2PDF_LOG_DIR: join(dir, "log") } },
    );

    expect(ran.stdout.toString()).toBe("");
    expect(ran.stderr.toString()).toMatch(
      /^There is no template "nowhere"; the templates are: .*\breport\b.*\.\n$/,
    );
    expect(ran.exitCode).toBe(1);
  });
});
