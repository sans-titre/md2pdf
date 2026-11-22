# Templates

Templates are the stylesheets that decide how a PDF looks. The files in this
folder are yours to edit: changes apply to the next document you compose.

## How templates are discovered

Every file named `template-<name>.css` shows up in the template menu as
`<name>`. There is nothing else to register.

- `template-report.css` appears as "Report"
- `template-letter.css` appears as "Letter"

## Creating a template

1. Copy an existing template, for example `template-report.css`, and rename the
   copy `template-<your-name>.css`.
2. Edit it. It appears in the menu without restarting Tampon.
3. Write your document in Markdown (see the `examples/` folder next to this one)
   and pick your template.

Templates are written in [CSS Paged Media](https://www.w3.org/TR/css-page-3/)
and rendered by [WeasyPrint](https://doc.courtbouillon.org/weasyprint/stable/),
whose documentation lists the CSS it supports.

## Previewing

Add `/preview/<name>` to Tampon's address to see a template's PDF in the
browser, for example <http://localhost:3000/sans-titre.art/tampon/preview/report>.
Reload after each edit. The preview uses `examples/<name>.md` when it exists,
so add one to see your template with representative content.

## The HTML your styles receive

Every document has the same structure, whatever the template:

```html
<body>
  <div class="running-title">Document title</div>
  <div class="running-date">Date</div>
  <div class="running-author">Author</div>
  <div class="document-body">
    <!-- the rendered Markdown: h1-h6, p, ul, ol, table, blockquote, pre, hr,
         sup, and a span.footnote inside the paragraph that calls a note... -->
  </div>
</body>
```

The three `running-*` elements are not drawn in the page. `base.css` turns them
into running headers and footers with `position: running(...)` and places them
in the page margins with `content: element(...)` inside `@page`. Override those
rules after the imports to move or restyle them.

## Footnotes

A note's text sits where it is called, in a `span.footnote`. `base.css` gives
it `float: footnote`, so WeasyPrint sets it at the foot of its page, numbered
across the document. To restyle it, override `.footnote`,
`.footnote::footnote-call` (the number in the text), `.footnote::footnote-marker`
(the number before the note) and `@page { @footnote { … } }` (the area the notes
sit in) after the imports.

## Shared files

- **`tokens.css`**: fonts, sizes, colors and margins as CSS variables
  (`--size-body`, `--margin-x`…). Changing a value here updates every template
  that imports it.
- **`base.css`**: page setup, running headers and footers, tables, lists, code,
  footnotes and rules.
- **`fonts/`**: font files. Add one, then declare it with `@font-face` (see
  `tokens.css`). Paths are relative to this folder: `url("fonts/MyFont.ttf")`.

Start your templates with `@import "tokens.css";` and `@import "base.css";` to
inherit the shared settings.

## What Tampon checks

Before composing, Tampon reads your template and refuses it, naming the file,
when something would break the PDF:

- **Fonts**: each `@font-face` file is TrueType or OpenType (`.ttf`, `.otf`),
  in this folder, and its licence lets a PDF embed it. Convert a WOFF or WOFF2
  font back with any font tool.
- **Characters**: every character of the text is drawn by one of the
  template's fonts. On screen another font stands in, and Tampon logs it; a
  PDF for a printer refuses the text.
- **Colours, for a printer**: written in CMYK, `device-cmyk(c m y k)`, never
  `#hex`, `rgb()` or a colour name. The printer's profile gives them their
  meaning. On screen, CMYK colours show as well.

## Good to know

- PDFs are saved to `~/Documents/Tampon/`, the parent folder.
- Uninstalling Tampon does not delete this folder.
