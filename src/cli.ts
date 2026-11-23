// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// md2pdf <file.md> [--json]: a Markdown file composed into the PDF beside it,
// with no Tampon running. The routes WeasyPrint fetches are served on a port
// the system picks, for the time of the print. What the client must read is
// said as sentences (stderr for what is wrong, the PDF's path on stdout), or
// as the lines md2web's --json gives an interface (md2web's
// docs/interface-output.md).

import { serve } from "bun";
import { speak } from "../reader/index.js";
import { seedUserSpace } from "./bootstrap";
import { DoorError } from "./checks";
import { composeFile } from "./compose";
import { systemLanguage } from "./language";
import { LOG_FILE, log, logToFileOnly } from "./log";
import { Refusal, say } from "./refusals";
import { answerFetch, routeOf } from "./routes";
import { TemplateError } from "./template";

const JSON_OPTION = "--json";
// The line format of md2web's --json: 0 promises nothing yet.
const LINE_FORMAT = 0;

// A Markdown file is named .md, whatever the case; its PDF takes the same name
// with .pdf, so a file that is not one never gets its own name overwritten.
const MARKDOWN_EXTENSION = /\.md$/i;

export type Wrong = "no-file" | "unknown-option" | "two-files" | "not-markdown";
export type Arguments = { file: string; json: boolean } | { wrong: Wrong; argument: string };

export function parseArguments(args: string[]): Arguments {
  let file: string | undefined;
  let json = false;
  for (const argument of args) {
    if (argument === JSON_OPTION) json = true;
    else if (argument.startsWith("-")) return { wrong: "unknown-option", argument };
    else if (file !== undefined) return { wrong: "two-files", argument };
    else file = argument;
  }
  if (file === undefined) return { wrong: "no-file", argument: "" };
  if (!MARKDOWN_EXTENSION.test(file)) return { wrong: "not-markdown", argument: file };
  return { file, json };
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

// The file composed beside itself, WeasyPrint fetching its page, its template
// and its images from a server that lives for the print.
export async function run(args: string[]): Promise<Outcome> {
  const parsed = parseArguments(args);
  if ("wrong" in parsed) return wrongUseOutcome(parsed.wrong, parsed.argument);

  const { file, json } = parsed;
  const pdf = pdfPathOf(file);
  const server = serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (req) =>
      answerFetch(routeOf(new URL(req.url).pathname)) ?? new Response("Not found", { status: 404 }),
  });
  try {
    // Only a server on a socket file has no port; this one is on TCP.
    if (server.port === undefined) throw new Error("The server has no port");
    await composeFile(file, pdf, server.port);
    return doneOutcome(pdf, json);
  } catch (error) {
    // What the text, the template and the door refuse is told, not a failure
    // of the command: only the rest is for the log.
    const expected =
      [Refusal, TemplateError, DoorError].some((kind) => error instanceof kind) ||
      isMissing(error, file);
    if (!expected) log.error("Compose failed:", error);
    return failedOutcome(error, file, json);
  } finally {
    server.stop(true);
  }
}

async function main(args: string[]): Promise<void> {
  logToFileOnly();
  speak(systemLanguage());
  seedUserSpace();
  const { out, err, status } = await run(args);
  if (out.length) process.stdout.write(`${out.join("\n")}\n`);
  if (err.length) process.stderr.write(`${err.join("\n")}\n`);
  process.exitCode = status;
}

if (import.meta.main) await main(process.argv.slice(2));
