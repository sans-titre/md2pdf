// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import {
  modifiers,
  noting,
  plain,
  type Refusal,
  read,
  say,
  together,
  useMessages,
} from "../reader/index.js";
import { BASE, MESSAGES_DIR } from "./config";
import type { Printer } from "./printers";

// The reader's refusals say "this template" and "this document", and name the
// pasted text, in Tampon's own words (messages/). The reader keeps one list of
// catalogs, so this is said once, here, where the reader is used.
useMessages(MESSAGES_DIR);

export type Metadata = {
  title?: string;
  date?: string;
  author?: string;
  lang?: string;
};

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
type Image = { alt: string; src: string; caption?: string; href?: string; mods?: string };
type Block = { html: string } | { image: Image };

type Reading = {
  extensions: typeof EXTENSIONS;
  where: (at: string) => { file: string; at: string; text: string };
  noted: Refusal[];
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// An image alone on its line, an img in a paragraph with its alt and its
// caption as the title, in a link when it has one. Making the image fit paper
// is the print needs' work, not this one's. Its {…} are refused: no option is
// declared.
function imageHtml({ alt, src, caption, href, mods }: Image, reading: Reading): string {
  if (mods) {
    const written = `{${mods}}`;
    noting(reading.noted, () => modifiers(mods, NO_DECLARATION, reading.where(written), "image"));
  }
  const title = caption ? ` title="${escapeHtml(caption.replace(HTML_TAG, ""))}"` : "";
  const image = `<img src="${escapeHtml(src)}" alt="${escapeHtml(plain(alt, reading))}"${title}>`;
  return `<p>${href ? `<a href="${escapeHtml(href)}">${image}</a>` : image}</p>`;
}

// The text of the client, read: the HTML of its blocks. Every refusal it holds
// is told at once, one per line, and as data for the interface.
function readBody(markdown: string): string {
  const reading: Reading = {
    extensions: EXTENSIONS,
    where: (at) => ({ file: say("pasted-text"), at, text: markdown }),
    noted: [],
  };
  const blocks: Block[] = read(markdown, reading);
  const html = blocks.map((block) =>
    "html" in block ? block.html : imageHtml(block.image, reading),
  );
  if (reading.noted.length) throw together(reading.noted);
  return html.join("\n");
}

// Drives CSS hyphenation, so it must be a real language tag.
function languageTag(lang: string | undefined): string {
  return lang && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang) ? lang : "en";
}

// What a printer asks, over the template: its CMYK profile for the colours
// written device-cmyk(), its bleed, its crop marks.
function printerStyle(printer: Printer): string {
  return `<style>
    @color-profile device-cmyk { src: url("${BASE}/profiles/${printer.profile}.icc"); }
    @page { bleed: ${printer.bleed}; marks: ${printer.cropMarks ? "crop" : "none"}; }
  </style>`;
}

// Throws the Refusal of a text the reader does not take.
export function renderPage(
  markdown: string,
  template: string,
  meta: Metadata,
  printer: Printer | null = null,
): string {
  const body = readBody(markdown);
  const title = escapeHtml(meta.title ?? "");
  const date = escapeHtml(meta.date ?? "");
  const author = escapeHtml(meta.author ?? "");

  return `<!DOCTYPE html>
<html lang="${languageTag(meta.lang)}">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <link rel="stylesheet" href="${BASE}/templates/template-${template}.css">
  ${printer ? printerStyle(printer) : ""}
</head>
<body>
  <div class="running-title" aria-hidden="true">${title}</div>
  <div class="running-date" aria-hidden="true">${date}</div>
  <div class="running-author" aria-hidden="true">${author}</div>
  <div class="document-body">
${body}
  </div>
</body>
</html>`;
}
