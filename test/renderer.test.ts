// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { renderPage } from "../src/renderer";

describe("renderPage", () => {
  test("renders Markdown inside the document body", () => {
    const html = renderPage("# Hello", "report", {});
    expect(html).toContain('<div class="document-body">\n<h1>Hello</h1>');
  });

  test("links the selected template stylesheet", () => {
    expect(renderPage("x", "letter", {})).toContain("/templates/template-letter.css");
  });

  test("escapes metadata", () => {
    const html = renderPage("x", "report", { title: '<script>"x"</script>', author: "A & B" });
    expect(html).toContain("&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
    expect(html).toContain("A &amp; B");
    expect(html).not.toContain('<script>"x"');
  });

  test("adds the screen-only preview stylesheet only in preview mode", () => {
    expect(renderPage("x", "report", {})).not.toContain("preview.css");
    const html = renderPage("x", "report", {}, { preview: true });
    expect(html).toContain('media="screen" href="/sans-titre.art/tampon/ui/preview.css"');
  });

  test("uses the requested language for hyphenation", () => {
    expect(renderPage("x", "report", { lang: "fr-FR" })).toContain('<html lang="fr-FR">');
  });

  test("falls back to English for missing or invalid languages", () => {
    expect(renderPage("x", "report", {})).toContain('<html lang="en">');
    expect(renderPage("x", "report", { lang: '"><script>' })).toContain('<html lang="en">');
  });
});
