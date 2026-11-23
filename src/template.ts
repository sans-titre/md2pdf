// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// A template is a folder, templates/<name>/ (templates/README.md): its
// stylesheet, <name>.css, its brick.json, which says what a header gives for
// it, and its bricks/, which declare the boxes a text may open with
// "::: name". This reads those declarations, and a file's header against the
// first.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
// A key is a CSS class (running-<key>) and a line of a header; a box's name is
// a CSS class too, and what a text writes after ":::".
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

const BRICKS_FOLDER = "bricks";
// A box's text is Markdown: md2web's type for the text under a header.
const BOX_TEXT = "markdown";
// The key that makes a box a table of contents, with the heading levels it lists.
const CONTENTS_KEY = "contents";
const HEADING_LEVELS = [1, 2, 3, 4, 5, 6];
// The key that has a box's drawings printed in inverted colours, for a dark
// page, and the one value it takes.
const DRAWINGS_KEY = "drawings";
const INVERTED = "inverted";
const BOX_KEYS = ["text", CONTENTS_KEY, DRAWINGS_KEY];

// What a template's bricks/ declare, ready for the reader and for the renderer.
export type Boxes = {
  // The reader's declaration: each box a layout of the kind "box", and no
  // modifier, which a template cannot declare yet.
  declaration: { layouts: Record<string, { kind: "box" }>; modifiers: Record<string, never> };
  // The heading levels each contents box lists, by the box's name.
  contents: Map<string, number[]>;
  // The boxes whose drawings are printed in inverted colours.
  inverted: Set<string>;
};

// A template with no bricks/ has no box, and a text may open none.
export const NO_BOXES: Boxes = {
  declaration: { layouts: {}, modifiers: {} },
  contents: new Map(),
  inverted: new Set(),
};

// What one box's brick.json declares: its levels when it lists any, whether
// its drawings are inverted, and what is wrong in it.
type Box = { contents?: number[]; inverted?: boolean; faults: string[] };

function readBox(name: string, file: string): Box {
  const where = `${BRICKS_FOLDER}/${name}/brick.json`;
  let declared: unknown;
  try {
    declared = JSON.parse(readFileSync(file, "utf-8"));
  } catch (error) {
    return { faults: [`${where} cannot be read: ${(error as Error).message}`] };
  }
  if (typeof declared !== "object" || declared === null || Array.isArray(declared)) {
    return { faults: [`${where} is not an object of what the box declares`] };
  }

  const faults: string[] = [];
  const fields = declared as Record<string, unknown>;
  if (fields.text !== BOX_TEXT) {
    faults.push(`${where} must declare "text": "${BOX_TEXT}", the only text a box holds`);
  }
  for (const key of Object.keys(fields).filter((key) => !BOX_KEYS.includes(key))) {
    faults.push(`${where} has "${key}", which a box does not take: ${BOX_KEYS.join(", ")}`);
  }
  const drawings = fields[DRAWINGS_KEY];
  if (drawings !== undefined && drawings !== INVERTED) {
    faults.push(`${where}: "${DRAWINGS_KEY}" takes "${INVERTED}", for a dark page, or is left out`);
  }
  const inverted = drawings === INVERTED;
  const levels = fields[CONTENTS_KEY];
  if (levels === undefined) return { inverted, faults };
  const valid =
    Array.isArray(levels) &&
    levels.length > 0 &&
    new Set(levels).size === levels.length &&
    levels.every((level) => HEADING_LEVELS.includes(level));
  if (!valid) {
    faults.push(
      `${where}: "${CONTENTS_KEY}" lists heading levels, each once, from 1 to 6, as [1, 2]`,
    );
    return { inverted, faults };
  }
  return { contents: levels as number[], inverted, faults };
}

// The boxes a template declares: one folder of its bricks/ each, named as the
// text names it. A template with no bricks/ has none. Throws a TemplateError,
// every fault told at once, when a declaration is wrong.
export function readBoxes(template: string, dir = TEMPLATES_DIR): Boxes {
  const folder = join(dir, template, BRICKS_FOLDER);
  if (!existsSync(folder)) return NO_BOXES;

  const boxes: Boxes = {
    declaration: { layouts: {}, modifiers: {} },
    contents: new Map(),
    inverted: new Set(),
  };
  const faults: string[] = [];
  const names = readdirSync(folder)
    .filter((name) => statSync(join(folder, name)).isDirectory())
    .sort();
  for (const name of names) {
    if (!KEY_FORMAT.test(name)) {
      faults.push(
        `${BRICKS_FOLDER}/${name} is not a name a box can have: lowercase letters, digits and dashes`,
      );
      continue;
    }
    const box = readBox(name, join(folder, name, "brick.json"));
    faults.push(...box.faults);
    boxes.declaration.layouts[name] = { kind: "box" };
    if (box.contents) boxes.contents.set(name, box.contents);
    if (box.inverted) boxes.inverted.add(name);
  }
  if (faults.length) throw new TemplateError(template, faults);
  return boxes;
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
