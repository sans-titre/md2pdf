// SPDX-License-Identifier: GPL-3.0-or-later

// What comes in is checked at the door, so what goes out stays within what
// md2pdf can check: a template's fonts and colours, against the text. A
// template's fault is the designer's; a character no font of the template
// draws is the text's, and a printer's PDF refuses it where a screen's warns.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { typeset } from "../reader/index.js";
import { TEMPLATES_DIR } from "./config";
import { colourValues } from "./drawings";
import { FontError, readFont } from "./fonts";
import { log } from "./log";
import type { Printer } from "./printers";
import { TemplateError } from "./template";

type CssFile = { name: string; text: string };

// `@import "tokens.css";` or `@import url("tokens.css");`
const IMPORT = /@import\s+(?:url\(\s*)?["']([^"']+)["']/g;
// An `@font-face { … }` block, which holds no nested braces.
const FONT_FACE = /@font-face\s*\{([^}]*)\}/g;
// `url("fonts/Font.ttf")`, quoted or not.
const URL = /url\(\s*["']?([^"')]+)["']?\s*\)/g;
export const COMMENT = /\/\*[\s\S]*?\*\//g;
export const STRING = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
// A declaration `property: value` up to `;` or `}`.
const DECLARATION = /([a-z-]+)\s*:\s*([^;{}]+)/g;
// RGB in CSS: a hex colour, or a colour function other than device-cmyk().
const RGB_SYNTAX = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;
// Characters md2pdf itself writes into a page: page numbers, their slash, a
// hyphen where a word is cut.
const ENGINE_TEXT = "0123456789 /-";
// A sample of every mark the reader may set a space before or inside (« »
// being the quotes French sets), and of every quote and apostrophe it may
// set, so what a language's typography writes is the engine's too.
const TYPESET = `a; a! a? a: 1 kg "a 'a' a's"`;

// The characters the engine writes into a page of this language.
function engineText(lang: string): string {
  const written = [...typeset(TYPESET, lang)].filter((char) => !TYPESET.includes(char));
  return ENGINE_TEXT + [...new Set(written)].join("");
}

// The narrow non-breaking space French typography writes, which a font may not
// draw: set as a full one then, as SPIP sets them by default, so no other font
// than the template's draws it. A template whose fonts draw it gets it.
const NARROW = "\u202f";
const FULL = "\u00a0";

export function withSpacesDrawn(text: string, characters: Set<number>): string {
  return characters.has(NARROW.codePointAt(0) as number) ? text : text.replaceAll(NARROW, FULL);
}

// A space a keyboard types, which every font draws, or a control character.
const unprinted = (code: number): boolean => code === 0x20 || code < 0x20;

// The colours CSS names: every one of them is RGB.
const NAMED_COLOURS = new Set(
  (
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue " +
    "blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk " +
    "crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki " +
    "darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
    "darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue " +
    "dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite " +
    "gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
    "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
    "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen " +
    "lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen " +
    "magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen " +
    "mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream " +
    "mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid " +
    "palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum " +
    "powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
    "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen " +
    "steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen"
  ).split(" "),
);
// Properties whose words are names, never colours.
const NOT_COLOURS = new Set(["font-family", "content", "font", "quotes", "string-set"]);

// Whether a path is inside the template's folder: a template is shared by
// copying its folder, so what it reads is there and nowhere else.
function inFolder(folder: string, path: string): boolean {
  return normalize(path).startsWith(`${normalize(folder)}${sep}`);
}

// The template's own file and every file it imports, named from its folder,
// and the imports that leave the folder, which no copy of the folder carries.
export function templateFiles(
  template: string,
  dir: string,
): { files: CssFile[]; faults: string[] } {
  const folder = join(dir, template);
  const files: CssFile[] = [];
  const faults: string[] = [];
  const visit = (name: string) => {
    if (files.some((f) => f.name === name)) return;
    const path = join(folder, name);
    if (!existsSync(path)) return;
    const text = readFileSync(path, "utf-8");
    files.push({ name, text });
    for (const [, imported] of text.replace(COMMENT, "").matchAll(IMPORT)) {
      const importedName = normalize(join(dirname(name), imported));
      if (inFolder(folder, join(folder, importedName))) visit(importedName);
      else faults.push(`${name}: the import ${imported} is not in the template's folder`);
    }
  };
  visit(`${template}.css`);
  return { files, faults };
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

// Comments and strings blanked, so their words count as nothing, and the
// lines stay where they were.
export function blank(text: string, pattern: RegExp): string {
  return text.replace(pattern, (match) => match.replace(/[^\n]/g, " "));
}

export type FontCheck = { errors: string[]; characters: Set<number> };

// The template's fonts: each a font md2pdf reads, its licence letting a PDF
// embed it; together, the characters they draw.
export function checkFonts(template: string, dir = TEMPLATES_DIR): FontCheck {
  const folder = join(dir, template);
  const { files, faults } = templateFiles(template, dir);
  const errors = [...faults];
  const characters = new Set<number>();
  for (const file of files) {
    const css = blank(file.text, COMMENT);
    for (const [, block] of css.matchAll(FONT_FACE)) {
      for (const [, url] of block.matchAll(URL)) {
        const name = normalize(join(dirname(file.name), url));
        const path = join(folder, name);
        if (!inFolder(folder, path) || !existsSync(path)) {
          errors.push(`${file.name}: the font ${url} is not in the template's folder`);
          continue;
        }
        try {
          const font = readFont(readFileSync(path));
          if (!font.embeddable) {
            errors.push(`${name}: its licence does not let a PDF embed it`);
          }
          for (const c of font.characters) characters.add(c);
        } catch (err) {
          if (!(err instanceof FontError)) throw err;
          errors.push(`${name} ${err.message}`);
        }
      }
    }
  }
  return { errors, characters };
}

// The characters of a text in its language no font of the template draws, as
// they are printed, each with the first line it is on.
export function missingCharacters(text: string, characters: Set<number>, lang = ""): string[] {
  if (characters.size === 0) return [];
  const missing = new Map<string, number>();
  const printed = withSpacesDrawn(`${engineText(lang)}\n${text}`, characters);
  for (const [index, line] of printed.split("\n").entries()) {
    for (const char of line) {
      const code = char.codePointAt(0) as number;
      if (unprinted(code) || characters.has(code) || missing.has(char)) continue;
      missing.set(char, index);
    }
  }
  return [...missing].map(([char, line]) =>
    line === 0 ? `"${char}", which the engine writes` : `"${char}" (line ${line})`,
  );
}

// The SVG files the stylesheets draw (`url("nuit.svg")`), named from the
// template's folder: its own drawings, the designer's. A drawing beside the
// starter, in the text's folder, is the text's, which the engine converts to
// the printer's colours.
const SVG_NAME = /\.svg$/i;

function drawnBy(files: CssFile[], folder: string): CssFile[] {
  const drawings = new Map<string, CssFile>();
  for (const file of files) {
    for (const [, url] of blank(file.text, COMMENT).matchAll(URL)) {
      const address = url.split(/[?#]/)[0];
      if (!SVG_NAME.test(address)) continue;
      const name = normalize(join(dirname(file.name), address));
      const path = join(folder, name);
      if (!inFolder(folder, path) || !existsSync(path)) continue;
      drawings.set(name, { name, text: readFileSync(path, "utf-8") });
    }
  }
  return [...drawings.values()];
}

// The colours of the template written in RGB, which a PDF for a printer
// refuses: print colours are written device-cmyk(). Its stylesheets' and its
// drawings'.
export function rgbColours(template: string, dir = TEMPLATES_DIR): string[] {
  const { files } = templateFiles(template, dir);
  const drawings = drawnBy(files, join(dir, template));
  return [
    ...files.flatMap((file) => rgbColoursIn(file.text, file.name)),
    ...drawings.flatMap((svg) => rgbColoursInDrawing(svg.text, svg.name)),
  ];
}

// The RGB colours written in a value (of a declaration, an attribute): a hex
// colour, a colour function other than device-cmyk(), a colour's name.
function rgbIn(value: string): string[] {
  const plain = value.replace(URL, "");
  const syntaxes = [...plain.matchAll(RGB_SYNTAX)].map(([syntax]) => syntax);
  const names = (plain.toLowerCase().match(/[a-z]+/g) ?? []).filter((word) =>
    NAMED_COLOURS.has(word),
  );
  return [...syntaxes, ...names];
}

export function rgbColoursIn(text: string, name: string): string[] {
  const found: string[] = [];
  const css = blank(blank(text, COMMENT), STRING);
  for (const declaration of css.matchAll(DECLARATION)) {
    const [, property, value] = declaration;
    if (NOT_COLOURS.has(property) || declaration.index === undefined) continue;
    const at = `${name}, line ${lineOf(css, declaration.index)}`;
    for (const colour of rgbIn(value)) found.push(`${at}: ${colour}`);
  }
  return found;
}

// The RGB colours of a drawing, each with its line.
export function rgbColoursInDrawing(svg: string, name: string): string[] {
  return colourValues(svg).flatMap(({ value, index }) =>
    rgbIn(value).map((colour) => `${name}, line ${lineOf(svg, index)}: ${colour}`),
  );
}

// A character no font of the template draws, in a text for a printer, which
// refuses it where a screen's PDF warns: the text's fault, not the template's.
export class DoorError extends Error {}

// What a text has to pass before it is printed with a template: the template's
// fonts, then the text in its language against them, then, for a printer, the
// template's colours. `text` is the whole file, its header too, read for its
// lines. Throws a TemplateError for the designer's fault and a DoorError for a
// character a printer's PDF cannot have.
export function checkDoor(
  template: string,
  printer: Printer | null,
  text: string,
  lang = "",
  dir = TEMPLATES_DIR,
): void {
  const fonts = checkFonts(template, dir);
  if (fonts.errors.length) throw new TemplateError(template, fonts.errors);
  const missing = missingCharacters(text, fonts.characters, lang);
  if (missing.length) {
    const message = `No font of the template "${template}" draws ${missing.join(", ")}`;
    if (printer) throw new DoorError(message);
    log.error(`${message}: another font draws them`);
  }
  if (printer) {
    const colours = rgbColours(template, dir);
    if (colours.length) {
      throw new TemplateError(template, [
        `a PDF for a printer takes colours in CMYK, device-cmyk(), not ${colours.join("; ")}`,
      ]);
    }
  }
}
