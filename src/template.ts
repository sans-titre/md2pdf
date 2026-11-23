// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// A template is a folder, templates/<name>/ (templates/README.md): its
// stylesheet, <name>.css, and its brick.json, which says what a header gives
// for it. This reads that declaration, and a file's header against it.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FIELD_TYPES, header, readYear } from "../reader/index.js";
import { TEMPLATES_DIR } from "./config";
import { noting, type Refusal, refuse, say } from "./refusals";

// The types of md2web that Tampon takes: a value as written, and a date.
const TAKEN_TYPES = ["text", "date"];
export type Declaration = Record<string, string>;

// The engine's own key, which names the template: never declared.
export const TEMPLATE_KEY = "template";
// The key whose value is the document's language, and the one a PDF names its
// document by.
const LANG_KEY = "lang";
const TITLE_KEY = "title";
// A key is a CSS class (running-<key>) and a line of a header.
const KEY_FORMAT = /^[a-z][a-z0-9-]*$/;
// A language tag as hyphenation and the PDF's language take it: fr, en-GB.
const LANGUAGE_TAG = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/;

export const isLanguageTag = (value: string): boolean => LANGUAGE_TAG.test(value);

// What is wrong in a template is its designer's to fix, not the client's: it
// is told as such, and is no refusal of a text.
export class TemplateError extends Error {
  constructor(
    readonly template: string,
    readonly faults: string[],
  ) {
    super(say("template-fault", { template, faults: faults.join("; ") }));
  }
}

// The templates there are: a folder with a brick.json and a <name>.css.
// Anything else in the folder of templates is left aside.
export function listTemplates(dir = TEMPLATES_DIR): string[] {
  return readdirSync(dir)
    .filter(
      (name) =>
        existsSync(join(dir, name, "brick.json")) && existsSync(join(dir, name, `${name}.css`)),
    )
    .sort();
}

// The keys a template's header takes, in the order it declares them, each with
// its type. Throws a TemplateError when the declaration is wrong.
export function readDeclaration(template: string, dir = TEMPLATES_DIR): Declaration {
  let declared: unknown;
  try {
    declared = JSON.parse(readFileSync(join(dir, template, "brick.json"), "utf-8"));
  } catch (error) {
    throw new TemplateError(template, [`brick.json cannot be read: ${(error as Error).message}`]);
  }
  if (typeof declared !== "object" || declared === null || Array.isArray(declared)) {
    throw new TemplateError(template, ["brick.json is not an object of keys and their types"]);
  }

  const faults: string[] = [];
  for (const [key, type] of Object.entries(declared)) {
    if (key === TEMPLATE_KEY) {
      faults.push(`"${TEMPLATE_KEY}" is the engine's own key and is never declared`);
    } else if (!KEY_FORMAT.test(key)) {
      faults.push(`"${key}" is not a key a header can hold: lowercase letters, digits and dashes`);
    }
    if (typeof type !== "string" || !FIELD_TYPES.includes(type)) {
      faults.push(
        `"${key}" has the type ${JSON.stringify(type)}, which is none of md2web's: ${FIELD_TYPES.join(", ")}`,
      );
    } else if (!TAKEN_TYPES.includes(type)) {
      faults.push(
        `"${key}" has the type "${type}", which Tampon does not take: ${TAKEN_TYPES.join(", ")}`,
      );
    }
  }
  const types = declared as Record<string, unknown>;
  // A PDF/UA names its document.
  if (types[TITLE_KEY] !== "text") faults.push(`"${TITLE_KEY}" is required, as text`);
  if (LANG_KEY in types && types[LANG_KEY] !== "text") {
    faults.push(`"${LANG_KEY}" is the document's language, a text`);
  }
  if (faults.length) throw new TemplateError(template, faults);
  return types as Declaration;
}

export type Header = {
  // The template the header names, when it names one that exists.
  template?: string;
  // The keys the template declares, in its order.
  keys: string[];
  // What each declared key was given.
  values: Record<string, string>;
  // The text under the header.
  body: string;
  // What is wrong in the header, to be told with what is wrong in the body.
  noted: Refusal[];
};

// A file's header: the template it names, then the keys that template takes.
// The header is read twice because what it may hold depends on the template:
// once for that line alone, then whole. Throws the Refusal of a header that
// never closes, and a TemplateError when the named template's declaration is
// wrong.
export function readHeader(text: string, file: string, dir = TEMPLATES_DIR): Header {
  const noted: Refusal[] = [];
  const tell = (id: string, values: Record<string, unknown>) =>
    noting(noted, () => refuse(id, { file, text, ...values }));
  const first: { meta: Record<string, string>; body: string } = header(
    text,
    file,
    new Set([TEMPLATE_KEY]),
    [],
  );
  const templates = listTemplates(dir);
  const known = templates.join(", ");
  const template = first.meta[TEMPLATE_KEY];

  if (template === undefined) {
    tell("no-template", { known });
    return { keys: [], values: {}, body: first.body, noted };
  }
  if (!templates.includes(template)) {
    tell("template-unknown", { at: `${TEMPLATE_KEY}:`, template, known });
    return { keys: [], values: {}, body: first.body, noted };
  }

  const declaration = readDeclaration(template, dir);
  const keys = new Set([TEMPLATE_KEY, ...Object.keys(declaration)]);
  const read: { meta: Record<string, string>; body: string; written: Set<string> } = header(
    text,
    file,
    keys,
    noted,
  );
  const values: Record<string, string> = {};
  for (const [key, type] of Object.entries(declaration)) {
    const value = read.meta[key];
    if (!read.written.has(key)) tell("field-missing", { field: key });
    if (value === undefined) continue;
    values[key] = value;
    if (type === "date") noting(noted, () => readYear(value, file));
    if (key === LANG_KEY && !isLanguageTag(value)) tell("lang-format", { at: `${key}:`, value });
  }
  return { template, keys: Object.keys(declaration), values, body: read.body, noted };
}
