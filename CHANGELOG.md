# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

A PDF full of photos is light enough to send, and Tab completes `md2pdf` in
bash and in zsh.

### Added

- Tab gives the texts, the options, your printers after `--printer` and your
  templates after `font add … --template`; in zsh, with a line on each option.
  The package installs it, nothing to set up.
- A printer's file takes `max-resolution`, the resolution a finer photo is
  brought down to; `/ColorImageResolution` is read in a `.joboptions`.

### Changed

- A PDF with photos is light enough to send: a photo finer than the size it is
  printed at asks goes in at 150 dpi for the screen, at 300 for a printer (or
  the printer's own), the client's file untouched.

### Fixed

- The title in the PDF's properties is set in the text's language, as the page's
  is: it kept its straight quotes and apostrophes.
- `md2pdf --watch` follows a save made while, or just after, it makes its first
  PDF, which it could miss.

## [0.5.0] - 2026-12-08

md2pdf turns a plain text into a PDF ready to read or to print. The designer
makes a template, the client writes plain text, and `md2pdf text.md` gives the
PDF beside it; whatever the template does not take is refused, at its line, in
a sentence the client understands.

- **A command alone**: `md2pdf text.md`, several files at once, `--watch` to
  make the PDF again at each save, `--printer` for a printer's PDF.
- **Three templates**: `report` and `letter` in Source Serif 4, the
  `booklet` an A5 in facing pages; the `letter` fits a window envelope.
- **A language's typography**: curly quotes and apostrophes, and in French
  the non-breaking spaces, set by md2pdf whatever was typed.
- **A free font by its name**: `md2pdf font add Inter --template report`
  fetches it once into the template, with its licence.
- **Each PDF checked**: accessible for the screen, PDF/X-4 in the printer's
  colours for print.

### Added

- `md2pdf` answers `-h`, `--help` and `--version`, and has a `man` page.
- `md2pdf` composes several files at once (`md2pdf *.md`), writes the PDF where
  `-o` / `--output` says, or on the output with `-o -`; reads `--name=value` and
  ends its options at `--`, as GNU commands do.
- `md2pdf --verbose` shows on stderr what WeasyPrint prints, which only the log
  file kept, as md2web's `--verbose` does; stdout stays the answer.
- A text in French is set in its typography: non-breaking spaces before
  `; : ! ?`, inside « » and between a number and its unit, whatever was typed.
- Quotes and apostrophes typed straight are printed as the document's
  language sets them: `“…”` and `’` in English, `«…»` in French, Italian and
  Spanish, `„…“` in German; the door checks that the fonts draw them.

- `letter`: a `::: to` box for the recipient, placed in the window of a DL
  envelope with its window at the right, the A4 folded in three; the sender (the
  `author`) at the top left of the first page, which has no running head and no
  folio, as the pages after it have.
- `report` and `letter`: small capitals in the running head and foot and in a
  table's header row, old-style figures in the text and lining tabular figures
  in tables; the `report` starter aligns its money columns right, and its
  column holds some seventy characters a line.
- `booklet`: an A5 in facing pages, as an A4 sheet folded is. The margins are
  mirrored on a book's canon, the running head and the folio stand on the outer
  side of each page and the collection on the inner one, and a chapter opens a
  right page; the page it leaves blank has no head and no folio. The sizes are
  those of a book read in the hand, and the folio is the page's number alone,
  no longer "page / pages". A table's figures are tabular; the starter aligns
  its table's figures right.
- `md2pdf font add <name> --template <template>` fetches a free font by its name,
  once, from Fontsource into the template's `fonts/`: its regular and bold,
  upright and italic, the files of its subsets merged into one for each variant
  (WeasyPrint prints the second file of a split family's letters as other
  glyphs), with its licence and the `@font-face` rules to paste. A font whose
  licence is none of OFL, Apache 2.0 or MIT, or that Fontsource does not know,
  is refused. `MD2PDF_PYTHON` names the Python that merges them. The argument
  may be, in place of a name, the address fonts.google.com gives: its families
  and the variants it chose are taken. In a terminal a name alone lists the
  font's variants and asks which to keep; `--weights` and `--italic` /
  `--no-italic` say so instead, with no question. It says, as md2web's
  `font add` does, whether files already there are replaced by the same version
  or by another.

### Changed

- `report` and `letter` are set in Source Serif 4, their code in Source Code
  Pro, both bundled (SIL OFL), in place of Atkinson Hyperlegible, which the
  `booklet` keeps, and of the system's Courier New. They draw the narrow
  non-breaking space French sets, and Greek and Cyrillic.
- `booklet`: a `light` box is in the flow, kept whole where it fits, and draws
  its own circle, no longer a page of its own that left it half empty; only the
  `dark` box keeps its page. Its code is set in Source Code Pro, bundled (SIL
  OFL), in place of the system's Courier New. Its starter's PNG is drawn again,
  sharp enough for print: composing it says nothing, for the screen and for
  `--printer sample`.
- A `letter`'s `author` is drawn once, as the sender, no longer in the foot of
  each page.
- `report` and `letter` ask for `lang` in the header, as `booklet` does.
- One name, md2pdf: the package (`apt remove md2pdf`), `/usr/lib/md2pdf/`,
  the user's folder `~/Documents/md2pdf/`, the log
  `~/.local/state/md2pdf/md2pdf.log` and the `MD2PDF_*` variables. A folder
  of the former name is not read: move it by hand.

### Removed

- The interface: the `md2pdf` command with its server and its page, the
  desktop menu entry and its icon, the pasted text and its messages, and
  `/preview`. md2pdf is its command alone; the interface will be made
  again, on the file as the source.
- `make up`, `make down`, `make dev` and `make debug`.

## [0.4.0] - 2026-12-01

First release from this repository. Earlier pre-releases, up to 0.3.0-rc.1,
were published from the previous repository with a French interface.

### Added

- Self-contained Debian package (amd64) bundling the server, WeasyPrint and
  a Python of its own, with a desktop menu entry.
- `report` and `letter` templates, editable from `~/Documents/md2pdf/templates/`.
- `booklet` template, an example with a plain look: a cover, a contents whose
  entries carry their page numbers, chapters opening a page, a running head
  (the title) and a foot (collection, page and number of pages), and boxes for
  notes (`note`), pages of light (`light`) and of darkness (`dark`, black
  inside the grid, its drawings inverted), sheets (`sheets`) and a form
  (`form`). Its starter is an invented booklet using every box, with SVGs and
  a PNG beside it. A client's own templates live in their templates folder,
  not in md2pdf.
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
  `~/Documents/md2pdf/printers/`, or the `.joboptions` a printer sends. Four
  free profiles come with md2pdf (FOGRA39, FOGRA30, FOGRA43, FOGRA47); others
  go in `~/Documents/md2pdf/profiles/`, named after their condition.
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
- A text md2pdf does not take is refused with a sentence that names its line,
  every refusal told at once, in the language of the system (English or
  French). The interface shows them one per line.
- Images beside a document written in a file (SVG, PNG, JPEG), refused with
  their line when missing, outside the document's folder, remote or of another
  format. A pasted text refuses them.
- `md2pdf <file.md>`: composes a file into the PDF beside it, named after it,
  with no md2pdf running. Its header names the template and gives what it asks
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
- Environment variables are prefixed with `MD2PDF_`.
- `make pdf` composes through `md2pdf`, the PDF beside the file instead of in
  `output/`.
- Markdown is read by the reader md2pdf shares with md2web (CommonMark, through
  markdown-it) instead of marked. HTML in a text is refused, with no
  exception.
- A PDF no longer carries the name "md2pdf" in its header and footer: nothing
  in a document comes from the engine.
- PDFs are printed by WeasyPrint instead of Paged.js in Chromium. The `.deb`
  is lighter and needs Pango only from the system. WeasyPrint fetches over
  HTTP and HTTPS only, so a text cannot put a file of the disk into a PDF.
  `CHROMIUM_PATH` is replaced by
  `MD2PDF_WEASYPRINT`.

### Security

- The server now rejects requests whose `Host` or `Origin` is not local, and
  `POST` requests that are not JSON, so a website open in your browser cannot
  drive md2pdf on `localhost`.

### Fixed

- Composing no longer loops forever when the output folder is not writable.

### Known limitations

- The interface is available in English only. Internationalisation is planned.
