# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0-alpha.1] - 2026-12-01

First release from this repository. Earlier pre-releases, up to 0.3.0-rc.1,
were published from the previous repository with a French interface.

### Added

- Self-contained Debian package (amd64) bundling the server, WeasyPrint and
  a Python of its own, with a desktop menu entry.
- `report` and `letter` templates, editable from `~/Documents/Tampon/templates/`.
- `booklet` template, an example with a plain look: a cover, a contents whose
  entries carry their page numbers, chapters opening a page, a running head
  (the title) and a foot (collection, page and number of pages), and boxes for
  notes (`note`), pages of light (`light`) and of darkness (`dark`, black
  inside the grid, its drawings inverted), sheets (`sheets`) and a form
  (`form`). Its starter is an invented booklet using every box, with SVGs and
  a PNG beside it. A client's own templates live in their templates folder,
  not in Tampon.
- Language-aware hyphenation based on the browser language.
- An About screen with the copyright and license, SPDX license headers in every
  source file (checked by `make lint`), and `THIRD-PARTY-NOTICES.md`. The
  package ships a Debian `copyright` file covering the bundled components.
- Unit tests and a TypeScript type check, run by `make lint`.
- Template preview at `/preview/<name>`: the template's PDF, printed from its
  starter.
- Every PDF is accessible (PDF/UA-1): tagged, with its language and title, so
  a screen reader can read it. A document needs a title.
- A PDF for a printer: PDF/X-4 in the printer's CMYK profile, with its bleed
  and, if asked, crop marks. A printer is a small file in
  `~/Documents/Tampon/printers/`, or the `.joboptions` a printer sends. Four
  free profiles come with Tampon (FOGRA39, FOGRA30, FOGRA43, FOGRA47); others
  go in `~/Documents/Tampon/profiles/`, named after their condition.
- The templates write their colours in CMYK, and a link takes the text's colour.
- Checks before composing: a template's fonts must be TrueType or OpenType,
  in its folder, with a licence that allows embedding; a printer's PDF refuses
  a character the template's fonts lack, and an RGB colour in its template; a
  printer's profile must be a CMYK output profile.
- Live reload in development: source, UI and templates are mounted into the
  container and the server restarts on change.
- Tables, footnotes (`[^1]`) and superscripts (`^2^`) in a text. A footnote is
  printed at the foot of its page, numbered across pages, in an accessible PDF.
- What a template's stylesheet styles is what a text may hold beyond
  CommonMark's base: a heading of level 4 to 6, a table, a footnote or a
  superscript is taken only if a selector of the template's CSS, its imports
  included, names `h4` to `h6`, `table`, `.footnote` or `sup`, and refused at
  its line otherwise, inside a `:::` box too. There is nothing to declare
  beside the CSS. The `report` template styles `h4`, which its starter uses.
- A text Tampon does not take is refused with a sentence that names its line,
  every refusal told at once, in the language of the system (English or
  French). The interface shows them one per line.
- Images beside a document written in a file (SVG, PNG, JPEG), refused with
  their line when missing, outside the document's folder, remote or of another
  format. A pasted text refuses them.
- `md2pdf <file.md>`: composes a file into the PDF beside it, named after it,
  with no Tampon running. Its header names the template and gives what it asks
  for, and its images are files beside it. A refusal is told as sentences on
  stderr, in the language of the system (exit status 1), or with `--json` as one
  line each on stdout, as md2web's `--json` does. The package installs it as
  `md2pdf`, and `make pdf MD=<file.md>` runs it in development.
- `md2pdf --watch <file.md>`: the PDF made again at each save of the text, its
  images or its template, for a PDF reader that reloads it; a refusal is told
  and the PDF before it stays. `make pdf watch MD=<file.md>` in development.
- `md2pdf --printer <name> <file.md>`: the file's PDF for a printer, PDF/X-4 in
  its colour profile with its bleed, as `POST /compose` makes one. A printer
  that is not there or is wrong is told as a sentence on stderr (exit status
  1). With `--watch`, a save in the printers' folder makes the PDF again.
  `make pdf MD=<file.md> PRINTER=<name>` in development.
- A photo too coarse for the size it is printed at is told at its line, with
  the id `image-resolution`: under 150 dpi, a warning in a PDF for the screen
  (the PDF is made, status 0) and a refusal in one for a printer (the PDF
  before it stays). A printer gives its own threshold: `min-resolution: 200`
  in its file, `/ColorImageMinResolution` in its `.joboptions`. Told as a
  sentence, or with `--json` as a `warning` or `refusal` line, at each round
  of `--watch`, and in the interface's log.
- A photo in a PDF for a printer is printed in the printer's CMYK profile: each
  PNG or JPEG of the text is converted as it is fetched, from its own profile
  or else sRGB, by relative colorimetric intent with black point compensation,
  with its pixels and its transparency kept. A PNG stays lossless, a JPEG a
  JPEG of high quality. The client's file is never touched, an image already
  in CMYK is left as it is, and a PDF for the screen keeps its RGB. WeasyPrint
  embeds CMYK as a JPEG only and with no transparency, so `printing/print_pdf.py`
  patches its raster image; WeasyPrint is pinned, and the integration tests
  fail if an update breaks the patch.
- A drawing (SVG) in a PDF for a printer is printed in the printer's CMYK
  profile, as a photo is: each colour it writes (a fill, a stroke, the stops of
  a gradient, the black of a shape that sets none) is converted as WeasyPrint
  reads it, by relative colorimetric intent with black point compensation, its
  opacity kept, and so is a picture it holds inside itself. A grey, black
  included, goes to black ink alone. The client's file is never touched, and a
  PDF for the screen keeps its RGB. WeasyPrint drops a gradient whose stops are
  CMYK, and writes its transparency groups in RGB, which PDF/X-4 refuses under
  a CMYK output intent: `printing/print_pdf.py` patches both.
- A drawing of a template (an SVG its stylesheets draw) written in RGB is
  refused for a printer, naming its file, line and colour, as a colour of its
  CSS is.
- Boxes: a template's `bricks/` declare the boxes a text opens with
  `::: name` … `:::`, which hold Markdown (paragraphs, headings, lists, tables,
  images, notes) and are written as a `div` of their name for the template to
  style. A box that lists heading levels (`"contents": [1, 2]`) is followed by
  the links to the headings after it, which the template numbers by page.
- An image with a caption is a figure, its caption shown in a `figcaption`;
  every heading has an id.
- `make same-text OLD=<a.md> NEW=<b.md>`: whether two texts hold the same words
  once their markup is removed, and else where they part.

### Changed

- Interface, code, templates and documentation are now in English.
- A template is a folder, `templates/<name>/`: its stylesheet, `<name>.css`, its
  fonts, a `brick.json` declaring the keys its header takes, and a starter
  document. Folders are shared by copying them, with nothing to register. The
  header's values reach the page as `running-<key>` elements, which the template
  places.
- Environment variables are prefixed with `TAMPON_`.
- `make pdf` composes through `md2pdf`, the PDF beside the file instead of in
  `output/`.
- Markdown is read by the reader Tampon shares with md2web (CommonMark, through
  markdown-it) instead of marked. HTML in a text is refused, with no
  exception.
- A PDF no longer carries the name "Tampon" in its header and footer: nothing
  in a document comes from the engine.
- PDFs are printed by WeasyPrint instead of Paged.js in Chromium. The `.deb`
  is lighter and needs Pango only from the system. WeasyPrint fetches over
  HTTP and HTTPS only, so a text cannot put a file of the disk into a PDF.
  `CHROMIUM_PATH` is replaced by
  `TAMPON_WEASYPRINT`.

### Security

- The server now rejects requests whose `Host` or `Origin` is not local, and
  `POST` requests that are not JSON, so a website open in your browser cannot
  drive Tampon on `localhost`.

### Fixed

- Composing no longer loops forever when the output folder is not writable.

### Known limitations

- The interface is available in English only. Internationalisation is planned.
