// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { marked } from "marked";
import { BASE } from "./config";
import type { Printer } from "./printers";

export type Metadata = {
  title?: string;
  date?: string;
  author?: string;
  lang?: string;
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

export function renderPage(
  markdown: string,
  template: string,
  meta: Metadata,
  printer: Printer | null = null,
): string {
  const body = marked.parse(markdown) as string;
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
