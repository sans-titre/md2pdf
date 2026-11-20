# Roadmap

Where Tampon goes, at a high level: each line gets detailed and chosen in a
work session. Tampon and md2web are run the same way: the same `make`
targets, CI, checks and way of testing.

What `00-Foundations/` asks of every output: the client writes in a shared
base syntax, the designer declares what exists beyond it, the engine refuses
the rest with a message the client understands. Print does not wait on the
Markdown: a rendering engine takes HTML and CSS, wherever they come from.

## Now

- **Tests where they matter**: the unit tests pin what the code does today,
  input and output only, so a rework does not break them, as in md2web. Test
  what a person would see break, not lines for the figure: the PDF a text
  gives, not how Chromium is driven, so the tests outlive the switch to
  WeasyPrint. `make unit` counts only the files a test loads: `src/printer.ts`
  (the PDF Chromium prints) and `src/compose.ts` are barely covered,
  `src/bootstrap.ts` not at all; `src/server.ts` is the integration tests'.

## Next: print, while md2web splits its Markdown out

- **WeasyPrint in place of Chromium and Paged.js**: a trial on both
  templates found it renders them nearly alike, and gives natively what
  Chromium cannot: PDF/X-4 with a CMYK output intent, bleed and crop marks
  boxed as a printer reads them, `device-cmyk()` colours, a PDF/UA veraPDF
  passes where Chromium's tagged PDF fails. Debian and Ubuntu package it:
  the `.deb` no longer carries a browser. A template's colours written in
  `device-cmyk()` leave no RGB in the page; the `--srgb` option does not tag
  the RGB ones. Left to check before the switch: a PDF/X-4 against a
  printer's preflight; an RGB photo in it; footnotes; what the templates
  lose (a border in a margin box, an uppercase running header).
- **Print needs**: the designer sets the page format (one format, one style
  sheet). The client gives their printer's requirements in a printer file,
  `key: value`, written once and named in the header
  (`printer: offset-lyon`); an Adobe `.joboptions` a printer sends is read as
  it is, for what print needs of it (the PDF/X version, the output profile,
  the bleed, the marks, the images' resolution). A PDF with no printer is
  for the screen, PDF/UA; with one, PDF/X-4 in the printer's CMYK profile.
  Tampon carries the most common profiles and reads others from a folder of
  `~/Documents/Tampon/`, found by the name a printer gives (`FOGRA39`); each
  carried profile's licence is checked first.
- **Checking a PDF/X**: no free validator reads PDF/X, and Tampon writes no
  general one. It keeps its own perimeter: what comes in is checked at the
  door, so what goes out stays within what it can check.
  - At the door: a template's fonts (a format it reads, a licence that
    allows embedding, every character of the text present), its colours
    (CMYK for print; RGB is the designer's error), a client's images (a
    format it reads, enough resolution for the printed size), a printer's
    colour profile (a CMYK output profile).
  - Out, in the tests and the CI, not in the `.deb`: veraPDF, open and
    already the reference, validates the PDF/UA and PDF/A as they are, and
    reads the few PDF/X rules Tampon could break (an output intent, the trim
    and bleed boxes, no colour outside the profile, fonts embedded), written
    as a validation profile or a policy of its own, on veraPDF's reading of
    the PDF.
- **Warned or refused**: a print check (an image too coarse for its printed
  size, a character the template's font lacks) warns in a PDF for the
  screen and refuses in one for a printer, as md2web's preview warns and its
  send refuses. Kept light: no mode of its own, a PDF is for a printer when
  the client gives a printer's requirements.

## After md2web: the Markdown is the whole document

- **One Markdown with md2web, read by the same code**: waits on md2web, and
  nothing of it is coded here before. md2web first splits out of its engine
  a module that both read with: CommonMark through markdown-it, the header's
  `key: value`, the `:::` and `{…}` layer, an image's line, the refusals and
  their messages. Tampon holds it as a git subtree, never edited here, as
  md2web's sites hold its engine; `marked` goes.
  - Each engine prepares its own files: md2web an image for a screen, Tampon
    for paper (full resolution, enough for its printed size).
  - On top of the base, each engine turns on extensions borrowed from an
    existing flavour, never invented, listed in one place per engine: the
    module offers them as options. What an engine does not turn on, it
    refuses, never reads another way. Print turns on GFM tables, `[^1]`
    footnotes, `^…^` superscripts and a page break (its form to choose); a
    video is refused.
  - HTML is refused, with no exception and one message: the engine never
    guesses which tag was meant.
  - A language's non-breaking spaces (before `; : ! ?`, inside « », between
    a number and its unit) are the engine's, with no syntax.
- **The `.md` is the source, whole**: the client writes a `.md` file in the
  text editor of their system, as in md2web, and Tampon composes it. The
  header names the template and gives what it asks for (`template: letter`,
  `title`, `date`, `author`, `lang`…): the template declares its keys, all
  required, any other refused, as a brick of md2web does. The PDF is named
  after the file. Running headers and footers show the header's values,
  where the template wants them. The client learns a template's keys from a
  starter `.md` it comes with, which a test checks against its declaration,
  and from a refusal of a key, which lists every key the template takes. A
  line describing each key, for the client's sheet, is decided with md2web's.
- **A template is a folder**, on md2web's recipe for a brick: its CSS (the
  page format, CMYK colours), a `brick.json` saying what its header takes,
  with md2web's types, its starter `.md`, its fonts, and a `bricks/` folder
  for the `:::` blocks it accepts, each with its own `brick.json`. The HTML
  is optional: the engine writes a plain one for each kind of block (lines,
  pairs, images) and the designer styles it, as `md2pdf.md` has them write
  a style sheet; a designer who wants another structure brings a `.html`. A
  format is a template: an A4 and an A5 letter are two folders. A template
  is shared by copying its folder, with nothing to register. Its files can
  be laid out before; reading its declaration waits on the shared module.
- **Messages for the client**: Tampon is a command, as md2web's engine is
  (`tampon letter.md`), its refusals sentences or, with `--json`, md2web's
  lines of data. What is wrong in a text is said to whoever wrote it, naming
  the line, every refusal at once, from the shared module's catalogs, in the
  system's language: the writer's, not the document's (for md2web too). A
  broken template is the designer's error, said as such to the client; the
  log stays the developer's.

## Open

- **The interface**: set aside, as in md2web, and realigned later on the
  file as the source. A text editor to suggest to the client, the same for
  both projects, is to choose.
- **Comments** in a text (`<!-- -->` or another form): decided for both
  engines at once.
- **A box holding a list or several paragraphs**: a `:::` block of md2web
  takes inline Markdown only; to lift in the shared module, for both.
- **Invoices** (Factur-X, `00-Foundations/pdf.md`): after the print needs.

## Out of scope for now

- A text overflowing its block (`00-Foundations/pdf.md`) is not checked.

## Already in place

Strict typing, Biome, license headers checked by `make lint`; unit tests with
coverage, integration tests against the development server; the Debian
package built and tested on clean Debian and Ubuntu by the CI; images and
actions pinned; `make docker list` and `remove`. Nothing in a document
comes from the engine.
