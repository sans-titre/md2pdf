// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { marked } from "marked";
import { BASE } from "./config";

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

export function renderPage(
  markdown: string,
  template: string,
  meta: Metadata,
  { preview = false } = {},
): string {
  const body = marked.parse(markdown) as string;
  const title = escapeHtml(meta.title ?? "");
  const date = escapeHtml(meta.date ?? "");
  const author = escapeHtml(meta.author ?? "");
  const previewStyles = preview
    ? `<link rel="stylesheet" media="screen" href="${BASE}/ui/preview.css">`
    : "";

  return `<!DOCTYPE html>
<html lang="${languageTag(meta.lang)}">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <link rel="stylesheet" href="${BASE}/templates/template-${template}.css">
  ${previewStyles}
  <script>
    window.PagedConfig = {
      auto: true,
      after: () => {
        if (typeof window.__tamponRendered === "function") window.__tamponRendered("done");
      },
    };
  </script>
  <script src="${BASE}/ui/vendor/paged.polyfill.js"></script>
</head>
<body>
  <div class="running-brand" aria-hidden="true">Tampon</div>
  <div class="running-title" aria-hidden="true">${title}</div>
  <div class="running-date" aria-hidden="true">${date}</div>
  <div class="running-author" aria-hidden="true">${author}</div>
  <div class="document-body">
${body}
  </div>
</body>
</html>`;
}
