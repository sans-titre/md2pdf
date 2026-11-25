// SPDX-License-Identifier: GPL-3.0-or-later

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { modifiers, plain, read } from "../reader/index.js";
import { BASE, TEMPLATES_DIR } from "./config";
import { type CheckedImage, checkImage, SVG_TYPE } from "./images";
import type { Printer } from "./printers";
import { noting, type Refusal, say, together } from "./refusals";
import type { ImageUse } from "./resolution";
import type { Composition } from "./routes";
import { NOTHING_STYLED, type Styled, styledBy } from "./styled";
import {
  type Boxes,
  isLanguageTag,
  NO_BOXES,
  readBoxes,
  readDeclaration,
  readHeader,
} from "./template";

// What a pasted text is given with it, by key, for the keys its template
// declares: the interface's title, date and author, and a language.
export type Metadata = {
  title?: string;
  date?: string;
  author?: string;
  lang?: string;
  [key: string]: string | undefined;
};

// The language of a document that gives none.
const DEFAULT_LANGUAGE = "en";

// What a text may hold over CommonMark's base: what the template's stylesheet
// styles, and nothing else, as the designer's CSS is the declaration. Each
// extension is borrowed from an existing flavour: GFM tables, a footnote at
// its call, where print puts it, and Pandoc's superscript. This is the one
// place that says so; the reader refuses, with its line, what is left off.
type Taken = {
  // The deepest level of heading, 1 to 6.
  headings: number;
  extensions: (string | { footnote: string })[];
};

function takenBy(styled: Styled): Taken {
  const extensions: Taken["extensions"] = [];
  if (styled.table) extensions.push("table");
  if (styled.footnote) extensions.push({ footnote: "call" });
  if (styled.superscript) extensions.push("superscript");
  return { headings: styled.headings, extensions };
}

// A text read with no template to say what it takes: the base alone.
const NOTHING_TAKEN = takenBy(NOTHING_STYLED);

// A heading as the reader writes it, which no other HTML of a text can be:
// HTML in a text is refused and the text between tags is escaped.
const HEADING = /<h([1-6])>([\s\S]*?)<\/h\1>/g;
const HEADING_OPEN = /<h([1-6])>/g;

// A contents entry is itself a link, and a note called there would be printed
// twice: its heading's links and notes are left out of it.
const NOTE = /<span class="footnote">[\s\S]*?<\/span>/g;
const LINK_TAG = /<\/?a\b[^>]*>/g;

// What the reader gives back that Tampon uses: what CommonMark wrote, an
// image alone on its line, read and not prepared, and a box's blocks.
type Image = {
  alt: string;
  src: string;
  srcRaw: string;
  caption?: string;
  href?: string;
  mods?: string;
};
type Box = {
  brick: string;
  blocks: Block[];
  values: { class?: string };
};
type Block = { html: string } | { image: Image } | Box;

// A heading of the text, in the order of the text.
type Heading = { level: number; html: string };

// The reader is handed all of it as its options, and the writing of the
// blocks keeps the rest.
type Reading = {
  // What the template's stylesheet takes, in the reader's own options.
  headings: Taken["headings"];
  extensions: Taken["extensions"];
  // The boxes the template declares, which is what the reader reads of "::: …".
  declaration: Boxes["declaration"];
  contents: Boxes["contents"];
  invertedBoxes: Boxes["inverted"];
  // Every heading of the text, and how many of them are written so far, so a
  // contents lists those that come after it.
  outline: Heading[];
  identified: number;
  where: (at: string) => { file: string; at: string; text: string };
  noted: Refusal[];
  // The folder of the file the text is read from, none for a pasted text.
  folder: string | null;
  // What the printer is told to fetch the images found by, once checked, and
  // the drawings of a box the template has inverted, while one is written.
  token: string;
  images: Map<string, CheckedImage>;
  inverted: Map<string, CheckedImage>;
  inverting: boolean;
  // Each image of the text, in the order it is written: what its resolution
  // is told by, once the printer has laid the pages out.
  uses: ImageUse[];
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The address the printer fetches an image at: the server's, under the token
// of the composition, where only the images checked here are answered. A
// drawing in a box the template inverts is fetched inverted; a picture (PNG,
// JPEG) is a photograph's, never turned. `use` is the image's number among
// the text's, which the printed page carries back.
function imageAddress(image: Image, reading: Reading): { address: string; use: number } {
  const { alt, src, srcRaw } = image;
  const where = reading.where(`![${alt}](${srcRaw})`);
  const found = checkImage(src, reading.folder, where);
  const inverted = reading.inverting && found.type === SVG_TYPE;
  (inverted ? reading.inverted : reading.images).set(found.relative, found);
  const path = found.relative.split("/").map(encodeURIComponent).join("/");
  const address = `${BASE}/${inverted ? "inverted" : "files"}/${reading.token}/${path}`;
  return { address, use: reading.uses.push({ src, where }) - 1 };
}

// An image alone on its line: an img with its alt, in a paragraph, or in a
// figure when it has a caption, which is shown. In a link when it has one.
// Making the image fit paper is the print needs' work, not this one's. Its
// {…} are refused unless the template declares them.
function imageHtml(image: Image, reading: Reading): string {
  const { alt, caption, href, mods } = image;
  if (mods) {
    const written = `{${mods}}`;
    noting(reading.noted, () =>
      modifiers(mods, reading.declaration, reading.where(written), "image"),
    );
  }
  const placed = noting(reading.noted, () => imageAddress(image, reading));
  const src = escapeHtml(placed?.address ?? "");
  const use = placed ? ` data-use="${placed.use}"` : "";
  const picture = `<img src="${src}" alt="${escapeHtml(plain(alt, reading))}"${use}>`;
  const shown = href ? `<a href="${escapeHtml(href)}">${picture}</a>` : picture;
  return caption
    ? `<figure>${shown}<figcaption>${caption}</figcaption></figure>`
    : `<p>${shown}</p>`;
}

// Each heading's id, h-1, h-2… in the order of the text, a box's included, so
// a link can lead to it.
function withIds(html: string, reading: Reading): string {
  return html.replace(HEADING_OPEN, (_open, level) => `<h${level} id="h-${++reading.identified}">`);
}

// The headings of blocks, in the order withIds numbers them.
function headingsOf(blocks: Block[]): Heading[] {
  return blocks.flatMap((block) => {
    if ("image" in block) return [];
    if ("html" in block) {
      return [...block.html.matchAll(HEADING)].map(([, level, html]) => ({
        level: Number(level),
        html,
      }));
    }
    return headingsOf(block.blocks);
  });
}

// The links to the headings of these levels that come after what is written so
// far: a contents box lists what follows it, so a cover before it is left out.
// None when there is none, as an empty list is no list.
function contentsHtml(levels: number[], reading: Reading): string {
  const items = reading.outline
    .map((heading, index) => ({ ...heading, id: `h-${index + 1}` }))
    .slice(reading.identified)
    .filter(({ level }) => levels.includes(level))
    .map(({ level, id, html }) => {
      const entry = html.replace(NOTE, "").replace(LINK_TAG, "");
      return `<li class="level-${level}"><a href="#${id}">${entry}</a></li>`;
    });
  return items.length ? `<nav><ol>\n${items.join("\n")}\n</ol></nav>` : "";
}

// "::: name" … ":::": a div of that name, then of the fence's own classes, its
// blocks written as the text's are, and its contents when the template makes
// the box one.
function boxHtml(box: Box, reading: Reading): string {
  const classes = [box.brick, box.values.class].filter(Boolean).join(" ");
  reading.inverting = reading.invertedBoxes.has(box.brick);
  const inner = box.blocks.map((block) => blockHtml(block, reading));
  reading.inverting = false;
  const levels = reading.contents.get(box.brick);
  const contents = levels ? contentsHtml(levels, reading) : "";
  return [`<div class="${escapeHtml(classes)}">`, ...inner, contents, "</div>"]
    .filter(Boolean)
    .join("\n");
}

function blockHtml(block: Block, reading: Reading): string {
  if ("html" in block) return withIds(block.html, reading);
  if ("image" in block) return imageHtml(block.image, reading);
  return boxHtml(block, reading);
}

// Where a text is read from, for a refusal to name: the file as its client
// knows it, and the text as written, which the line is found in.
type Source = { file: string; text: string };

// The text of the client, read: the HTML of its blocks, and the images it
// names, checked. Every refusal it holds is added to `noted`, to be told at
// once, one per line, and as data for the interface.
function readBody(
  body: string,
  source: Source,
  folder: string | null,
  token: string,
  noted: Refusal[],
  boxes: Boxes,
  taken: Taken,
): Pick<Composition, "images" | "inverted"> & { html: string; uses: ImageUse[] } {
  const reading: Reading = {
    ...taken,
    declaration: boxes.declaration,
    contents: boxes.contents,
    invertedBoxes: boxes.inverted,
    outline: [],
    identified: 0,
    where: (at) => ({ file: source.file, at, text: source.text }),
    noted,
    folder,
    token,
    images: new Map(),
    inverted: new Map(),
    inverting: false,
    uses: [],
  };
  const blocks: Block[] = read(body, reading);
  reading.outline = headingsOf(blocks);
  const html = blocks.map((block) => blockHtml(block, reading));
  return {
    html: html.join("\n"),
    images: reading.images,
    inverted: reading.inverted,
    uses: reading.uses,
  };
}

// What a printer asks, over the template: its CMYK profile for the colours
// written device-cmyk(), its bleed, its crop marks.
function printerStyle(printer: Printer): string {
  return `<style>
    @color-profile device-cmyk { src: url("${BASE}/profiles/${printer.profile}.icc"); }
    @page { bleed: ${printer.bleed}; marks: ${printer.cropMarks ? "crop" : "none"}; }
  </style>`;
}

// Each declared key but the language, in the order the template declares them,
// is a div the template places where it wants (a running head, a footer, a
// cover) or leaves undrawn: nothing else of the header is written.
function runningElements(keys: string[], values: Record<string, string>): string {
  return keys
    .filter((key) => key !== "lang")
    .map(
      (key) =>
        `  <div class="running-${key}" aria-hidden="true">${escapeHtml(values[key] ?? "")}</div>`,
    )
    .join("\n");
}

// The page the printer fetches: the template's stylesheet, the header's values
// and the body.
function documentHtml(
  template: string,
  keys: string[],
  values: Record<string, string>,
  lang: string,
  body: string,
  printer: Printer | null,
): string {
  const name = encodeURIComponent(template);
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(values.title ?? "")}</title>
  <link rel="stylesheet" href="${BASE}/templates/${name}/${name}.css">
  ${printer ? printerStyle(printer) : ""}
</head>
<body>
${runningElements(keys, values)}
  <div class="document-body">
${body}
  </div>
</body>
</html>`;
}

// A text pasted into the interface, with its values given beside it as JSON.
// It has no folder, so an image in it is refused. The language is the one
// given when it is a language tag, English otherwise. Throws the Refusal of a
// text the reader does not take, and a TemplateError for a template that is
// wrong.
export function renderPage(
  markdown: string,
  template: string,
  meta: Metadata,
  printer: Printer | null = null,
  dir = TEMPLATES_DIR,
): string {
  const keys = Object.keys(readDeclaration(template, dir));
  const values: Record<string, string> = {};
  for (const key of keys) {
    const value = meta[key];
    values[key] = typeof value === "string" ? value : "";
  }
  const noted: Refusal[] = [];
  const { html } = readBody(
    markdown,
    { file: say("pasted-text"), text: markdown },
    null,
    "",
    noted,
    readBoxes(template, dir),
    takenBy(styledBy(template, dir)),
  );
  if (noted.length) throw together(noted);
  // The interface sends the browser's language whatever the template declares.
  const lang =
    typeof meta.lang === "string" && isLanguageTag(meta.lang) ? meta.lang : DEFAULT_LANGUAGE;
  return documentHtml(template, keys, values, lang, html, printer);
}

// A file composed: the template it names, its text as written (for a check
// that gives lines), the page with the images it holds, and where the text
// writes each of them.
export type Rendered = {
  template: string;
  source: string;
  composition: Composition;
  uses: ImageUse[];
};

// A `.md` file read whole: its header against the template it names, its body,
// and the images beside it, which the printer will fetch under `token`.
// Every refusal of the header and of the body is told at once. Throws that
// Refusal, and a TemplateError for a template that is wrong; a file that
// cannot be read throws as the system says.
export function renderFile(
  path: string,
  token: string,
  printer: Printer | null = null,
  dir = TEMPLATES_DIR,
): Rendered {
  const source = readFileSync(path, "utf-8");
  const { template, keys, values, body, noted } = readHeader(source, path, dir);
  const folder = dirname(resolve(path));
  const boxes = template === undefined ? NO_BOXES : readBoxes(template, dir);
  const taken = template === undefined ? NOTHING_TAKEN : takenBy(styledBy(template, dir));
  const { html, images, inverted, uses } = readBody(
    body,
    { file: path, text: source },
    folder,
    token,
    noted,
    boxes,
    taken,
  );
  if (noted.length || template === undefined) throw together(noted);

  const lang = values.lang ?? DEFAULT_LANGUAGE;
  return {
    template,
    source,
    composition: {
      html: documentHtml(template, keys, values, lang, html, printer),
      images,
      inverted,
    },
    uses,
  };
}
