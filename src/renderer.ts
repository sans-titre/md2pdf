// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { modifiers, plain, read } from "../reader/index.js";
import { BASE, TEMPLATES_DIR } from "./config";
import { type CheckedImage, checkImage } from "./images";
import type { Printer } from "./printers";
import { noting, type Refusal, say, together } from "./refusals";
import type { Composition } from "./routes";
import { isLanguageTag, readDeclaration, readHeader } from "./template";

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

// What Tampon turns on over CommonMark, in one place: GFM tables, a footnote
// at its call, where print puts it, and Pandoc's superscript.
const EXTENSIONS = ["table", { footnote: "call" }, "superscript"];

// Tampon's templates declare no `::: block` and no image option yet, so the
// reader refuses every one.
const NO_DECLARATION = { layouts: {}, modifiers: {} };

// A tag of the inline HTML the reader writes for a caption, which a title
// attribute cannot hold.
const HTML_TAG = /<[^>]+>/g;

// What the reader gives back that Tampon uses: what CommonMark wrote, and an
// image alone on its line, read and not prepared.
type Image = {
  alt: string;
  src: string;
  srcRaw: string;
  caption?: string;
  href?: string;
  mods?: string;
};
type Block = { html: string } | { image: Image };

type Reading = {
  extensions: typeof EXTENSIONS;
  where: (at: string) => { file: string; at: string; text: string };
  noted: Refusal[];
  // The folder of the file the text is read from, none for a pasted text.
  folder: string | null;
  // What the printer is told to fetch the images found by, once checked.
  token: string;
  images: Map<string, CheckedImage>;
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The address the printer fetches an image at: the server's, under the token
// of the composition, where only the images checked here are answered.
function imageAddress(image: Image, reading: Reading): string {
  const { alt, src, srcRaw } = image;
  const found = checkImage(src, reading.folder, reading.where(`![${alt}](${srcRaw})`));
  reading.images.set(found.relative, found);
  const path = found.relative.split("/").map(encodeURIComponent).join("/");
  return `${BASE}/files/${reading.token}/${path}`;
}

// An image alone on its line, an img in a paragraph with its alt and its
// caption as the title, in a link when it has one. Making the image fit paper
// is the print needs' work, not this one's. Its {…} are refused: no option is
// declared.
function imageHtml(image: Image, reading: Reading): string {
  const { alt, caption, href, mods } = image;
  if (mods) {
    const written = `{${mods}}`;
    noting(reading.noted, () => modifiers(mods, NO_DECLARATION, reading.where(written), "image"));
  }
  const src = noting(reading.noted, () => imageAddress(image, reading)) ?? "";
  const title = caption ? ` title="${escapeHtml(caption.replace(HTML_TAG, ""))}"` : "";
  const picture = `<img src="${escapeHtml(src)}" alt="${escapeHtml(plain(alt, reading))}"${title}>`;
  return `<p>${href ? `<a href="${escapeHtml(href)}">${picture}</a>` : picture}</p>`;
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
): { html: string; images: Map<string, CheckedImage> } {
  const reading: Reading = {
    extensions: EXTENSIONS,
    where: (at) => ({ file: source.file, at, text: source.text }),
    noted,
    folder,
    token,
    images: new Map(),
  };
  const blocks: Block[] = read(body, reading);
  const html = blocks.map((block) =>
    "html" in block ? block.html : imageHtml(block.image, reading),
  );
  return { html: html.join("\n"), images: reading.images };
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
): string {
  const keys = Object.keys(readDeclaration(template));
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
  );
  if (noted.length) throw together(noted);
  // The interface sends the browser's language whatever the template declares.
  const lang =
    typeof meta.lang === "string" && isLanguageTag(meta.lang) ? meta.lang : DEFAULT_LANGUAGE;
  return documentHtml(template, keys, values, lang, html, printer);
}

// A file composed: the template it names, its text as written (for a check
// that gives lines), and the page with the images it holds.
export type Rendered = { template: string; source: string; composition: Composition };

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
  const { html, images } = readBody(body, { file: path, text: source }, folder, token, noted);
  if (noted.length || template === undefined) throw together(noted);

  const lang = values.lang ?? DEFAULT_LANGUAGE;
  return {
    template,
    source,
    composition: { html: documentHtml(template, keys, values, lang, html, printer), images },
  };
}
