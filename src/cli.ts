// SPDX-License-Identifier: GPL-3.0-or-later

// md2pdf <file.md> [--json] [--watch]: a Markdown file composed into the PDF
// beside it, with no Tampon running; with --watch, composed again at each save
// of the text, its images or its template, until Ctrl+C. The routes WeasyPrint fetches are served on a port
// the system picks, for the time of the print. What the client must read is
// said as sentences (stderr for what is wrong, the PDF's path on stdout), or
// as the lines md2web's --json gives an interface (md2web's
// docs/interface-output.md).

import { basename, dirname } from "node:path";
import { serve } from "bun";
import { speak } from "../reader/index.js";
import { seedUserSpace } from "./bootstrap";
import { DoorError } from "./checks";
import { composeFile } from "./compose";
import { TEMPLATES_DIR } from "./config";
import { isImageName } from "./images";
import { systemLanguage } from "./language";
import { LOG_FILE, log, logToFileOnly } from "./log";
import { Refusal, say } from "./refusals";
import { answerFetch, routeOf } from "./routes";
import { TemplateError } from "./template";
import { onSaves, QUIET_MS } from "./watch";

const JSON_OPTION = "--json";
const WATCH_OPTION = "--watch";
// The line format of md2web's --json: 0 promises nothing yet.
const LINE_FORMAT = 0;

// A Markdown file is named .md, whatever the case; its PDF takes the same name
// with .pdf, so a file that is not one never gets its own name overwritten.
const MARKDOWN_EXTENSION = /\.md$/i;

export type Wrong = "no-file" | "unknown-option" | "two-files" | "not-markdown";
export type Arguments =
  | { file: string; json: boolean; watch: boolean }
  | { wrong: Wrong; argument: string };

export function parseArguments(args: string[]): Arguments {
  let file: string | undefined;
  let json = false;
  let watch = false;
  for (const argument of args) {
    if (argument === JSON_OPTION) json = true;
    else if (argument === WATCH_OPTION) watch = true;
    else if (argument.startsWith("-")) return { wrong: "unknown-option", argument };
    else if (file !== undefined) return { wrong: "two-files", argument };
    else file = argument;
  }
  if (file === undefined) return { wrong: "no-file", argument: "" };
  if (!MARKDOWN_EXTENSION.test(file)) return { wrong: "not-markdown", argument: file };
  return { file, json, watch };
}

// Beside the file, named after it, written as the file was: a path given
// relative stays relative.
export function pdfPathOf(file: string): string {
  return file.replace(MARKDOWN_EXTENSION, ".pdf");
}

// What the command says and how it ends: its lines on stdout and on stderr,
// and its exit status (0 done, 1 the file is not composed, 2 wrong use).
export type Outcome = { out: string[]; err: string[]; status: 0 | 1 | 2 };

const line = (event: Record<string, unknown>): string =>
  JSON.stringify({ format: LINE_FORMAT, ...event });

export function wrongUseOutcome(wrong: Wrong, argument: string): Outcome {
  return { out: [], err: [say(wrong, { argument }), say("usage")], status: 2 };
}

export function doneOutcome(pdf: string, json: boolean): Outcome {
  const out = json
    ? [
        line({
          type: "done",
          id: "pdf-ready",
          values: { file: pdf },
          text: say("pdf-ready", { file: pdf }),
        }),
      ]
    : [pdf];
  return { out, err: [], status: 0 };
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
  // A designer's sentence already: the template or the printer's door.
  if (error instanceof TemplateError || error instanceof DoorError) {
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

// The file composed beside itself, through a server that is up.
async function compose(file: string, json: boolean, port: number): Promise<Outcome> {
  const pdf = pdfPathOf(file);
  try {
    await composeFile(file, pdf, port);
    return doneOutcome(pdf, json);
  } catch (error) {
    // What the text, the template and the door refuse is told, not a failure
    // of the command: only the rest is for the log.
    const expected =
      [Refusal, TemplateError, DoorError].some((kind) => error instanceof kind) ||
      isMissing(error, file);
    if (!expected) log.error("Compose failed:", error);
    return failedOutcome(error, file, json);
  }
}

// The file composed beside itself, with a server that lives for the print.
export async function run(args: string[]): Promise<Outcome> {
  const parsed = parseArguments(args);
  if ("wrong" in parsed) return wrongUseOutcome(parsed.wrong, parsed.argument);
  const server = startServer();
  try {
    return await compose(parsed.file, parsed.json, server.port);
  } finally {
    server.stop(true);
  }
}

// What --watch says before its first round: on stderr, as it is no outcome;
// nothing with --json, whose lines are the rounds' alone.
export function watchingOutcome(file: string, json: boolean): Outcome {
  return { out: [], err: json ? [] : [say("watching", { file })], status: 0 };
}

// md2pdf --watch: the file composed, then again at each save of its folder
// (the text and its images) or of the templates' folder, each round told by
// tell(). A refused round leaves the PDF before it in place. The server lives
// until stop(), which the command never calls: Ctrl+C ends it.
export async function watchFile(
  file: string,
  json: boolean,
  tell: (outcome: Outcome) => void,
  quiet = QUIET_MS,
): Promise<() => void> {
  const server = startServer();
  const round = async (): Promise<void> => tell(await compose(file, json, server.port));
  tell(watchingOutcome(file, json));
  await round();
  let stopWatching: () => void;
  try {
    stopWatching = onSaves(
      [
        { folder: dirname(file), takes: (name) => name === basename(file) || isImageName(name) },
        { folder: TEMPLATES_DIR },
      ],
      round,
      quiet,
    );
  } catch (error) {
    server.stop(true);
    throw error;
  }
  return () => {
    stopWatching();
    server.stop(true);
  };
}

async function main(args: string[]): Promise<void> {
  logToFileOnly();
  speak(systemLanguage());
  seedUserSpace();
  const parsed = parseArguments(args);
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
    try {
      stop = await watchFile(parsed.file, parsed.json, write);
    } catch (error) {
      // A folder that is not there: its file was told missing by the first
      // round. Anything else (the system's limit on watched folders) is said.
      if ((error as { code?: unknown }).code !== "ENOENT")
        write(failedOutcome(error, parsed.file, false));
      process.exitCode = 1;
    }
    return;
  }
  const outcome = await run(args);
  write(outcome);
  process.exitCode = outcome.status;
}

function write({ out, err }: Outcome): void {
  if (out.length) process.stdout.write(`${out.join("\n")}\n`);
  if (err.length) process.stderr.write(`${err.join("\n")}\n`);
}

if (import.meta.main) await main(process.argv.slice(2));
