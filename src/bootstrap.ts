// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { cpSync, existsSync, mkdirSync } from "node:fs";
import {
  BUNDLED_EXAMPLES_DIR,
  BUNDLED_PRINTERS_DIR,
  BUNDLED_PROFILES_DIR,
  BUNDLED_TEMPLATES_DIR,
  OUTPUT_DIR,
  USER_EXAMPLES_DIR,
  USER_PRINTERS_DIR,
  USER_PROFILES_DIR,
  USER_SPACE,
  USER_TEMPLATES_DIR,
} from "./config";
import { log } from "./log";

// Never overwrites: files added by an upgrade are copied in, files the user
// has edited are left untouched.
function seed(source: string, target: string): void {
  if (!existsSync(source)) return;
  cpSync(source, target, { recursive: true, force: false, errorOnExist: false });
}

export function seedUserSpace(): void {
  if (!USER_SPACE) return;

  mkdirSync(OUTPUT_DIR, { recursive: true });
  seed(BUNDLED_TEMPLATES_DIR, USER_TEMPLATES_DIR);
  seed(BUNDLED_EXAMPLES_DIR, USER_EXAMPLES_DIR);
  seed(BUNDLED_PRINTERS_DIR, USER_PRINTERS_DIR);
  seed(BUNDLED_PROFILES_DIR, USER_PROFILES_DIR);

  log.info(`Templates, examples, printers and profiles available in ${OUTPUT_DIR}`);
}
