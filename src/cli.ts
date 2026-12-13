// SPDX-License-Identifier: GPL-3.0-or-later

// md2pdf [options] <file.md>…: each Markdown file composed into the PDF
// beside it, or into the one -o names (- the output itself); for a printer
// when one is named; with --watch, one file composed again at each save of
// the text, its images, its template or the printers' folder, until Ctrl+C.
// Its options as every GNU command reads them: --name=value as --name value,
// and -- ending the options, a file named -x.md after it. The routes WeasyPrint fetches are
// served on a port the system picks, for the time of the print. What the
// client must read is said as sentences (stderr for what is wrong, the PDF's
// path on stdout), or as the lines md2web's --json gives an interface (md2web's
// docs/interface-output.md).
// With --verbose, what WeasyPrint prints and what the log gets are also on
// stderr, for a developer; stdout is not touched.
// md2pdf font add <name or address> --template <template>: a free font fetched
// by its name, or the fonts of the address Google Fonts gives, into the
// template's fonts/ folder (src/font-add.ts), told the same way. At a terminal
// a name alone lists the font's variants and asks which to keep (src/ask.ts).

import { existsSync } from "node:fs";
import { basename, dirname } from "node:path";
import { parseArgs } from "node:util";
import { serve } from "bun";
import { speak } from "../reader/index.js";
import { terminalAsk } from "./ask";
import { seedUserSpace } from "./bootstrap";
import { DoorError } from "./checks";
import { composeFile, STANDARD_OUTPUT } from "./compose";
import { PRINTERS_DIR, TEMPLATES_DIR } from "./config";
import { type Added, type Ask, addFonts, type FontTools, variantWords } from "./font-add";
import { isImageName } from "./images";
import { systemLanguage } from "./language";
import { LOG_FILE, log, logAlsoToStderr, logToFileOnly } from "./log";
import { listPrinters, type Printer, PrinterError, readPrinter } from "./printers";
import { Refusal, say, type Told } from "./refusals";
import { answerFetch, routeOf } from "./routes";
import { TemplateError } from "./template";
import { VERSION } from "./version";
import { onSaves, QUIET_MS } from "./watch";

// md2pdf's options, read by node:util's parseArgs as every GNU command reads
// them: -o x and -ox, --output x and --output=x, -- ending the options.
export const OPTIONS = {
  help: { type: "boolean", short: "h" },
  version: { type: "boolean" },
  json: { type: "boolean" },
  watch: { type: "boolean" },
  verbose: { type: "boolean" },
  printer: { type: "string" },
  output: { type: "string", short: "o" },
} as const;
type Name = keyof typeof OPTIONS;

// What is wrong with an option that takes a value: none given, or a second.
const VALUE_WRONGS: Record<"printer" | "output", { missing: Wrong; twice: Wrong }> = {
  printer: { missing: "no-printer-name", twice: "two-printers" },
  output: { missing: "no-output-name", twice: "two-outputs" },
};

// The line format of md2web's --json: 0 promises nothing yet.
const LINE_FORMAT = 0;

// A Markdown file is named .md, whatever the case; its PDF takes the same name
// with .pdf, so a file that is not one never gets its own name overwritten.
const MARKDOWN_EXTENSION = /\.md$/i;

export type Wrong =
  | "no-file"
  | "unknown-option"
  | "not-markdown"
  | "no-printer-name"
  | "two-printers"
  | "no-output-name"
  | "two-outputs"
  | "output-markdown"
  | "output-many-files"
  | "watch-many-files"
  | "output-alone"
  | FontWrong;

// What a run is asked for: the file, how it tells, the name of the printer
// the PDF is for (none for a PDF for the screen), and where the PDF goes when
// it is not beside the file.
export type Job = { file: string; json: boolean; printer?: string; output?: string };
export type Asked = "help" | "version";
export type Arguments =
  | {
      files: string[];
      json: boolean;
      watch: boolean;
      verbose: boolean;
      printer?: string;
      output?: string;
    }
  | { wrong: Wrong; argument: string }
  | { asked: Asked };

// Read loose (strict: false), so that each wrong use is told in md2pdf's
// words, not parseArgs's, and -h or --version answers wherever it is.
export function parseArguments(args: string[]): Arguments {
  const { tokens } = parseArgs({
    args,
    options: OPTIONS,
    allowPositionals: true,
    strict: false,
    tokens: true,
  });
  const options = tokens.filter((token) => token.kind === "option");
  if (options.some(({ name }) => name === "help")) return { asked: "help" };
  if (options.some(({ name }) => name === "version")) return { asked: "version" };
  const files = tokens.flatMap((token) => (token.kind === "positional" ? [token.value] : []));
  const given: { printer?: string; output?: string } = {};
  const flags = { json: false, watch: false, verbose: false };
  for (const { name, rawName, value, inlineValue } of options) {
    const type = Object.hasOwn(OPTIONS, name) ? OPTIONS[name as Name].type : undefined;
    // An option it does not know, or a switch given a value (--json=yes).
    if (type === undefined || (type === "boolean" && inlineValue))
      return { wrong: "unknown-option", argument: inlineValue ? `${rawName}=${value}` : rawName };
    if (type === "boolean") {
      flags[name as keyof typeof flags] = true;
      continue;
    }
    const valued = name as "printer" | "output";
    // Loose, parseArgs takes the next argument whatever it is: an option
    // there is no value, - alone is the output.
    if (value === undefined || (value.startsWith("-") && value !== STANDARD_OUTPUT))
      return { wrong: VALUE_WRONGS[valued].missing, argument: rawName };
    if (given[valued] !== undefined) return { wrong: VALUE_WRONGS[valued].twice, argument: value };
    // A Markdown file is never written over, the one composed or another.
    if (valued === "output" && MARKDOWN_EXTENSION.test(value))
      return { wrong: "output-markdown", argument: value };
    given[valued] = value;
  }
  const { json, watch, verbose } = flags;
  const { printer, output } = given;
  if (!files.length) return { wrong: "no-file", argument: "" };
  const notMarkdown = files.find((file) => !MARKDOWN_EXTENSION.test(file));
  if (notMarkdown !== undefined) return { wrong: "not-markdown", argument: notMarkdown };
  if (output !== undefined && files.length > 1)
    return { wrong: "output-many-files", argument: files[1] };
  if (watch && files.length > 1) return { wrong: "watch-many-files", argument: files[1] };
  // The PDF itself on the output leaves room for nothing else there.
  if (output === STANDARD_OUTPUT && (json || watch))
    return { wrong: "output-alone", argument: json ? "--json" : "--watch" };
  return { files, json, watch, verbose, printer, output };
}

// Beside the file, named after it, written as the file was: a path given
// relative stays relative.
export function pdfPathOf(file: string): string {
  return file.replace(MARKDOWN_EXTENSION, ".pdf");
}

// What the command says and how it ends: its lines on stdout and on stderr,
// and its exit status (0 done, 1 a file is not composed, 2 wrong use); with
// -o -, the PDF's bytes in place of the lines on stdout.
export type Outcome = { out: string[]; err: string[]; status: 0 | 1 | 2; bytes?: Uint8Array };

const line = (event: Record<string, unknown>): string =>
  JSON.stringify({ format: LINE_FORMAT, ...event });

export function wrongUseOutcome(
  wrong: Wrong,
  argument: string,
  usage: "usage" | "font-usage" = "usage",
): Outcome {
  return { out: [], err: [say(wrong, { argument }), say(usage)], status: 2 };
}

// What the command says when it is asked how it is used, or which it is: on
// stdout, as it is the answer.
export function askedOutcome(asked: Asked): Outcome {
  if (asked === "version") return { out: [`md2pdf ${VERSION}`], err: [], status: 0 };
  const help = say("help", { templates: TEMPLATES_DIR, printers: PRINTERS_DIR });
  return { out: [say("usage"), "", help], err: [], status: 0 };
}

// The PDF made, and what it is warned about: each warning a sentence on stderr,
// or a `warning` line before the `done` one. The exit status stays 0.
export function doneOutcome(pdf: string, json: boolean, warnings: Told[] = []): Outcome {
  if (!json) return { out: [pdf], err: warnings.map((told) => told.text), status: 0 };
  const done = line({
    type: "done",
    id: "pdf-ready",
    values: { file: pdf },
    text: say("pdf-ready", { file: pdf }),
  });
  return {
    out: [...warnings.map((told) => line({ type: "warning", ...told })), done],
    err: [],
    status: 0,
  };
}

// The file itself is not there, not the printer (whose own ENOENT names the
// program it could not start).
const isMissing = (error: unknown, file: string): boolean =>
  (error as { code?: unknown }).code === "ENOENT" && (error as { path?: unknown }).path === file;

// What stops a file from being composed: a refusal of its text, which the
// client fixes (told to them, or to an interface as data), and what breaks
// beyond it, which is told on stderr whatever the format, as md2web does for
// what breaks.
export function failedOutcome(error: unknown, file: string, json: boolean): Outcome {
  if (error instanceof Refusal) {
    return json
      ? { out: error.told.map((told) => line({ type: "refusal", ...told })), err: [], status: 1 }
      : { out: [], err: error.message.split("\n"), status: 1 };
  }
  // A sentence already: the designer's template, the printer's door, or the
  // printer named, which is not there or is wrong.
  if (
    error instanceof TemplateError ||
    error instanceof DoorError ||
    error instanceof PrinterError
  ) {
    return { out: [], err: [error.message], status: 1 };
  }
  if (isMissing(error, file)) return { out: [], err: [say("file-not-found", { file })], status: 1 };
  const reason = String((error as { message?: unknown }).message ?? error);
  return { out: [], err: [say("print-failed", { file, reason, log: LOG_FILE })], status: 1 };
}

// The server WeasyPrint fetches the page, its template and its images from,
// on a port the system picks.
function startServer(): ReturnType<typeof serve> & { port: number } {
  const server = serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (req) =>
      answerFetch(routeOf(new URL(req.url).pathname)) ?? new Response("Not found", { status: 404 }),
  });
  // Only a server on a socket file has no port; this one is on TCP.
  if (server.port === undefined) {
    server.stop(true);
    throw new Error("The server has no port");
  }
  return server as ReturnType<typeof serve> & { port: number };
}

// The printer a client names, read each time it is wanted so a round of --watch
// follows a change to its file. A name that is not a file of the printers'
// folder is told in the system's language, which also keeps it from being a
// path out of that folder.
function printerNamed(name: string): Printer {
  const known = listPrinters();
  if (!known.includes(name)) {
    throw new PrinterError(
      known.length
        ? say("printer-unknown", { printer: name, known: known.join(", ") })
        : say("no-printers", { printer: name, folder: PRINTERS_DIR }),
    );
  }
  return readPrinter(name);
}

// The file composed beside itself, or where -o says, through a server that is
// up. An output that is the file itself is refused by its name (.md), and one
// that is another file's PDF is the client's to choose.
async function compose(
  { file, json, printer: printerName, output }: Job,
  port: number,
): Promise<Outcome> {
  const pdf = output ?? pdfPathOf(file);
  // A folder -o names that is not there is the client's to make: said, as a
  // file that is missing is, before anything is read.
  if (output !== undefined && output !== STANDARD_OUTPUT && !existsSync(dirname(output)))
    return { out: [], err: [say("output-folder-missing", { folder: dirname(output) })], status: 1 };
  try {
    const printer = printerName === undefined ? null : printerNamed(printerName);
    const { warnings, bytes } = await composeFile(file, pdf, port, printer);
    // On the output, the PDF itself is the answer: its warnings stay on stderr.
    if (bytes) return { out: [], err: warnings.map((told) => told.text), status: 0, bytes };
    return doneOutcome(pdf, json, warnings);
  } catch (error) {
    // What the text, the template, the door and the printer's file refuse is
    // told, not a failure of the command: only the rest is for the log.
    const expected =
      [Refusal, TemplateError, DoorError, PrinterError].some((kind) => error instanceof kind) ||
      isMissing(error, file);
    if (!expected) log.error("Compose failed:", error);
    return failedOutcome(error, file, json);
  }
}

// The outcomes of several files as one: their lines in order, and the worst
// status, so that a script knows one of them is not composed.
export function together(outcomes: Outcome[]): Outcome {
  return {
    out: outcomes.flatMap((outcome) => outcome.out),
    err: outcomes.flatMap((outcome) => outcome.err),
    status: Math.max(0, ...outcomes.map(({ status }) => status)) as Outcome["status"],
    bytes: outcomes.find((outcome) => outcome.bytes)?.bytes,
  };
}

// Each file composed in turn, a refused one not stopping the next, with one
// server that lives for the prints.
export async function run(args: string[]): Promise<Outcome> {
  const parsed = parseArguments(args);
  if ("asked" in parsed) return askedOutcome(parsed.asked);
  if ("wrong" in parsed) return wrongUseOutcome(parsed.wrong, parsed.argument);
  const { files, json, printer, output } = parsed;
  const server = startServer();
  try {
    const outcomes: Outcome[] = [];
    for (const file of files)
      outcomes.push(await compose({ file, json, printer, output }, server.port));
    return together(outcomes);
  } finally {
    server.stop(true);
  }
}

// What --watch says before its first round: on stderr, as it is no outcome;
// nothing with --json, whose lines are the rounds' alone.
export function watchingOutcome({ file, json, printer }: Job): Outcome {
  if (json) return { out: [], err: [], status: 0 };
  const sentence =
    printer === undefined ? say("watching", { file }) : say("watching-printer", { file, printer });
  return { out: [], err: [sentence], status: 0 };
}

// md2pdf --watch: the file composed, then again at each save of its folder
// (the text and its images), of the templates' folder or, for a printer, of
// the printers' folder, each round told by tell(). A refused round leaves the
// PDF before it in place. The server lives until stop(), which the command
// never calls: Ctrl+C ends it.
export async function watchFile(
  job: Job,
  tell: (outcome: Outcome) => void,
  quiet = QUIET_MS,
): Promise<() => void> {
  const { file, printer } = job;
  const server = startServer();
  const round = async (): Promise<void> => tell(await compose(job, server.port));
  tell(watchingOutcome(job));
  // Watched before the first round, so that no save is lost: one made during it
  // waits for its end.
  let first: Promise<void> | undefined;
  let stopWatching: () => void;
  try {
    stopWatching = onSaves(
      [
        { folder: dirname(file), takes: (name) => name === basename(file) || isImageName(name) },
        { folder: TEMPLATES_DIR },
        ...(printer === undefined ? [] : [{ folder: PRINTERS_DIR }]),
      ],
      async () => {
        await first;
        await round();
      },
      quiet,
    );
  } catch (error) {
    // What cannot be watched is still composed once, and told.
    await round();
    server.stop(true);
    throw error;
  }
  first = round();
  await first;
  return () => {
    stopWatching();
    server.stop(true);
  };
}

// The font command: md2pdf font add <name or address> --template <template>.
const FONT_COMMAND = "font";
const FONT_ACTION = "add";

export const FONT_OPTIONS = {
  help: { type: "boolean", short: "h" },
  version: { type: "boolean" },
  json: { type: "boolean" },
  template: { type: "string" },
  weights: { type: "string" },
  italic: { type: "boolean" },
  "no-italic": { type: "boolean" },
} as const;

export type FontWrong =
  | "font-no-action"
  | "font-unknown-action"
  | "font-no-name"
  | "font-unquoted"
  | "font-no-template"
  | "font-two-templates"
  | "option-bad-weights"
  | "options-italic-both";

// What a font is asked for: its name as typed, or an address, the template it
// goes in, how the answer is told, and the variants to keep when given.
export type FontJob = {
  name: string;
  template: string;
  json: boolean;
  weights?: number[];
  italic?: boolean;
};
export type FontArguments = FontJob | { wrong: Wrong; argument: string } | { asked: Asked };

// The weights of --weights: whole numbers from 1 to 1000, the range CSS reads,
// separated by commas (300,700). Undefined for anything else.
const WEIGHT_LIST = /^\d+(?:,\d+)*$/;
function weightsOf(value: string | undefined): number[] | undefined {
  if (value === undefined || !WEIGHT_LIST.test(value)) return undefined;
  const weights = value.split(",").map(Number);
  return weights.every((weight) => weight >= 1 && weight <= 1000) ? weights : undefined;
}

// The arguments after "font", read as the command's own are: loose, so each
// wrong use is told in md2pdf's words. A name with spaces is one argument, in
// quotes: words left apart are told, not joined into a name.
export function parseFontArguments(args: string[]): FontArguments {
  const { tokens } = parseArgs({
    args,
    options: FONT_OPTIONS,
    allowPositionals: true,
    strict: false,
    tokens: true,
  });
  const options = tokens.filter((token) => token.kind === "option");
  if (options.some(({ name }) => name === "help")) return { asked: "help" };
  if (options.some(({ name }) => name === "version")) return { asked: "version" };
  let json = false;
  let italic: boolean | undefined;
  const templates: string[] = [];
  const weights: number[] = [];
  for (const { name, rawName, value, inlineValue } of options) {
    if (name === "json" && !inlineValue) {
      json = true;
    } else if (name === "template") {
      // Loose, parseArgs takes the next argument whatever it is.
      if (value === undefined || value.startsWith("-"))
        return { wrong: "font-no-template", argument: rawName };
      templates.push(value);
    } else if (name === "weights") {
      const given = weightsOf(value);
      if (!given) return { wrong: "option-bad-weights", argument: value ?? "" };
      weights.push(...given);
    } else if ((name === "italic" || name === "no-italic") && !inlineValue) {
      // The two together are a wrong use.
      if (italic !== undefined && italic !== (name === "italic"))
        return { wrong: "options-italic-both", argument: "" };
      italic = name === "italic";
    } else {
      return { wrong: "unknown-option", argument: inlineValue ? `${rawName}=${value}` : rawName };
    }
  }
  const [action, ...names] = tokens.flatMap((token) =>
    token.kind === "positional" ? [token.value] : [],
  );
  if (action === undefined) return { wrong: "font-no-action", argument: "" };
  if (action !== FONT_ACTION) return { wrong: "font-unknown-action", argument: action };
  if (!names.length) return { wrong: "font-no-name", argument: "" };
  if (names.length > 1) return { wrong: "font-unquoted", argument: names.join(" ") };
  if (!templates.length) return { wrong: "font-no-template", argument: "--template" };
  if (templates.length > 1) return { wrong: "font-two-templates", argument: templates[1] };
  return {
    name: names[0],
    template: templates[0],
    json,
    ...(weights.length && { weights }),
    ...(italic !== undefined && { italic }),
  };
}

// The font added, its files replaced by the same version or by another: one
// line, with the folder and the file of rules to paste. With --json, the
// variants are data.
export function addedOutcome(added: Added, json: boolean): Outcome {
  const { family, template, variants, folder, rules, version, replaced, was } = added;
  const id = !replaced ? "font-added" : was !== undefined ? "font-updated" : "font-replaced";
  const values = { family, template, variants, folder, rules, version, ...(was && { was }) };
  const text = say(id, { ...values, variants: variants.map(variantWords).join(", ") });
  if (!json) return { out: [text], err: [], status: 0 };
  return { out: [line({ type: "done", id, values, text })], err: [], status: 0 };
}

// What md2pdf font add does and how it ends, told as the other commands are: 0
// done, 1 not done and why (a refusal, as data with --json; with several
// fonts, 1 when any is not done, each told by itself), 2 a wrong use. The
// fetch, the merge and the question put at a terminal are handed over, so a
// test fetches nothing and types nothing. A question is for a person: an
// interface gives its answers as options, and is never asked with --json.
export async function fontCommand(
  args: string[],
  tools?: FontTools,
  templatesDir?: string,
  ask?: Ask,
): Promise<Outcome> {
  const parsed = parseFontArguments(args);
  if ("asked" in parsed) return askedOutcome(parsed.asked);
  if ("wrong" in parsed) return wrongUseOutcome(parsed.wrong, parsed.argument, "font-usage");
  const { name, template, json, weights, italic } = parsed;
  const results = await addFonts(name, template, tools, templatesDir, {
    weights,
    italic,
    ask: json ? undefined : ask,
  });
  return together(
    results.map((result) =>
      result instanceof Refusal ? failedOutcome(result, name, json) : addedOutcome(result, json),
    ),
  );
}

async function main(args: string[]): Promise<void> {
  logToFileOnly();
  speak(systemLanguage());
  if (args[0] === FONT_COMMAND) {
    const font = args.slice(1);
    // As for the files: asked how it is used, it touches nothing, not even the
    // client's folder, where the templates are.
    if (!("asked" in parseFontArguments(font))) seedUserSpace();
    // A person at a terminal is asked which variants to keep.
    const outcome = await fontCommand(
      font,
      undefined,
      undefined,
      process.stdin.isTTY ? terminalAsk : undefined,
    );
    write(outcome);
    process.exitCode = outcome.status;
    return;
  }
  const parsed = parseArguments(args);
  // Asked for help or the version, the command answers and touches nothing,
  // not even the client's folder.
  if ("asked" in parsed) return write(askedOutcome(parsed.asked));
  // For a developer: what the log gets, WeasyPrint's output with it, also on
  // stderr, whatever the format and where the PDF goes.
  if (!("wrong" in parsed) && parsed.verbose) logAlsoToStderr();
  seedUserSpace();
  if (!("wrong" in parsed) && parsed.watch) {
    // Ctrl+C, or a container stopped, ends the watch, from its first round on.
    // Said here, as the first process of a container (make pdf watch) ignores
    // a signal it does not handle.
    let stop = (): void => {};
    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      process.on(signal, () => {
        stop();
        process.exit(0);
      });
    }
    const [file] = parsed.files;
    const { json, printer, output } = parsed;
    try {
      stop = await watchFile({ file, json, printer, output }, write);
    } catch (error) {
      // A folder that is not there: its file was told missing by the first
      // round. Anything else (the system's limit on watched folders) is said.
      if ((error as { code?: unknown }).code !== "ENOENT") write(failedOutcome(error, file, false));
      process.exitCode = 1;
    }
    return;
  }
  const outcome = await run(args);
  write(outcome);
  process.exitCode = outcome.status;
}

function write({ out, err, bytes }: Outcome): void {
  if (bytes) process.stdout.write(bytes);
  if (out.length) process.stdout.write(`${out.join("\n")}\n`);
  if (err.length) process.stderr.write(`${err.join("\n")}\n`);
}

if (import.meta.main) await main(process.argv.slice(2));
