// SPDX-License-Identifier: GPL-3.0-or-later

import { homedir } from "node:os";
import { join } from "node:path";

export const BASE = "/sans-titre.art/md2pdf";

const ROOT = process.env.MD2PDF_ROOT ?? ".";

// Set by the .deb launcher: bundled templates live read-only under /usr/lib/md2pdf
// and are seeded into the user's output folder so they can be edited.
export const USER_SPACE = process.env.MD2PDF_USER_SPACE === "1";

// md2pdf's own sentences and words, for the reader's refusals and for what the
// command says: bundled only, there is nothing for a user to edit.
export const MESSAGES_DIR = join(ROOT, "messages");
// The scripts md2pdf runs with the Python that carries WeasyPrint.
export const PRINTING_DIR = join(ROOT, "printing");
export const OUTPUT_DIR = process.env.MD2PDF_OUTPUT_DIR ?? join(homedir(), "Documents", "md2pdf");
export const LOG_DIR = process.env.MD2PDF_LOG_DIR ?? join(homedir(), ".local", "state", "md2pdf");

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
