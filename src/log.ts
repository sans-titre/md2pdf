// SPDX-License-Identifier: GPL-3.0-or-later

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LOG_DIR } from "./config";

export const LOG_FILE = join(LOG_DIR, "md2pdf.log");
mkdirSync(LOG_DIR, { recursive: true });

function timestamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

let toStdout = true;
let toStderr = false;

// The command's stdout holds its result and nothing else, so its log goes to
// the file alone.
export function logToFileOnly(): void {
  toStdout = false;
}

// With --verbose, what the log gets is also on stderr, for a developer.
export function logAlsoToStderr(): void {
  toStderr = true;
}

// The log is read by a person: a tool that prints much leaves only its end.
const TOOL_TAIL = 2000;

function write(level: string, args: unknown[], echo = true) {
  const line = `[${timestamp()}] ${level} ${args.map(String).join(" ")}\n`;
  if (toStdout) process.stdout.write(line);
  if (toStderr && echo) process.stderr.write(line);
  appendFileSync(LOG_FILE, line);
}

export const log = {
  info: (...args: unknown[]) => write("INFO ", args),
  error: (...args: unknown[]) => write("ERROR", args),
  // What a tool prints (WeasyPrint's warnings) is the developer's: the log gets
  // its end under the tool's name, and with --verbose stderr gets all of it as
  // the tool wrote it, not as a line of ours.
  tool: (name: string, output: string) => {
    const text = output.trim();
    if (!text) return;
    if (toStderr) process.stderr.write(`${text}\n`);
    write("ERROR", [`${name}:`, text.slice(-TOOL_TAIL)], false);
  },
};
