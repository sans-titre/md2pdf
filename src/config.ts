// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { homedir } from "node:os";
import { join } from "node:path";

export const BASE = "/sans-titre.art/tampon";

const ROOT = process.env.TAMPON_ROOT ?? ".";

// Set by the .deb launcher: bundled templates live read-only under /usr/lib/tampon
// and are seeded into the user's output folder so they can be edited.
export const USER_SPACE = process.env.TAMPON_USER_SPACE === "1";

export const UI_DIR = join(ROOT, "ui");
// Tampon's own sentences and words, for the reader's refusals and for what the
// command says: bundled only, there is nothing for a user to edit.
export const MESSAGES_DIR = join(ROOT, "messages");
export const OUTPUT_DIR = process.env.TAMPON_OUTPUT_DIR ?? join(homedir(), "Documents", "Tampon");
export const LOG_DIR = process.env.TAMPON_LOG_DIR ?? join(homedir(), ".local", "state", "tampon");

export const BUNDLED_TEMPLATES_DIR = join(ROOT, "templates");
export const BUNDLED_EXAMPLES_DIR = join(ROOT, "examples");
export const BUNDLED_PRINTERS_DIR = join(ROOT, "printers");
export const BUNDLED_PROFILES_DIR = join(ROOT, "profiles");
export const USER_TEMPLATES_DIR = join(OUTPUT_DIR, "templates");
export const USER_EXAMPLES_DIR = join(OUTPUT_DIR, "examples");
export const USER_PRINTERS_DIR = join(OUTPUT_DIR, "printers");
export const USER_PROFILES_DIR = join(OUTPUT_DIR, "profiles");

export const TEMPLATES_DIR = USER_SPACE ? USER_TEMPLATES_DIR : BUNDLED_TEMPLATES_DIR;
export const EXAMPLES_DIR = USER_SPACE ? USER_EXAMPLES_DIR : BUNDLED_EXAMPLES_DIR;
export const PRINTERS_DIR = USER_SPACE ? USER_PRINTERS_DIR : BUNDLED_PRINTERS_DIR;
export const PROFILES_DIR = USER_SPACE ? USER_PROFILES_DIR : BUNDLED_PROFILES_DIR;
