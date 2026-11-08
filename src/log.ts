// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { LOG_DIR } from "./config";

const LOG_FILE = join(LOG_DIR, "tampon.log");
mkdirSync(LOG_DIR, { recursive: true });

function timestamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

function write(level: string, ...args: unknown[]) {
  const line = `[${timestamp()}] ${level} ${args.map(String).join(" ")}\n`;
  process.stdout.write(line);
  appendFileSync(LOG_FILE, line);
}

export const log = {
  info: (...args: unknown[]) => write("INFO ", ...args),
  error: (...args: unknown[]) => write("ERROR", ...args),
};
