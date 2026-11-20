# Roadmap

Where Tampon goes, at a high level: each line gets detailed and chosen in a
work session. Tampon and md2web are run the same way: the same `make`
targets, CI, checks and way of testing.

What `00-Foundations/` asks of every output: the client writes in a shared
base syntax, the designer declares what exists beyond it, the engine refuses
the rest with a message the client understands. Print does not wait on the
Markdown: a rendering engine takes HTML and CSS, wherever they come from.

## Now: print, while md2web splits its Markdown out

- **Print needs, left**: a printer file and the PDF/X-4 it asks are in
  place. Left: naming the printer in the header (`printer: offset-lyon`),
  after md2web; the images' resolution a
  `.joboptions` gives, with the checks at the door; a printer's preflight,
  later, on test PDFs with invented content only (a report, a letter, a page
  with a photo, a bleed and a link), through a printer's online check.
  WeasyPrint names the output condition after the profile's description
  ("ISO Coated v2 (basICColor)"), not the printer's (`FOGRA39`): valid with
  the profile embedded, which it is, and a note in its code to let it be
  chosen, to contribute upstream if a preflight minds.
- **Checking a PDF/X**: no free validator reads PDF/X, and Tampon writes no
  general one. It keeps its own perimeter: what comes in is checked at the
  door, so what goes out stays within what it can check.
  - At the door, left: a client's images (a format it reads, enough
    resolution for the printed size, the one a `.joboptions` gives),
    which come with the file as the source, after md2web.
  - A photo goes into the PDF as it is: an RGB one stays RGB, its sRGB
    profile dropped, which a PDF/X with a CMYK profile refuses. Tampon
    converts it to the printer's CMYK before printing, with lcms (which
    WeasyPrint already brings through Pillow): it then lands right.
  - Out, in the tests and the CI, not in the `.deb`: veraPDF, open and
    already the reference, which validates every PDF/UA already, reads the
    PDF/X rules as a validation profile or a policy of its own, on its
    reading of the PDF.
  - The rules come from the standard, as the Library of Congress sums up
    ISO 15930 (<https://www.loc.gov/preservation/digital/formats/fdd/fdd000124.shtml>):
    an output intent with its ICC profile embedded; a trim box, and a bleed
    box around it; every font and image embedded; the trapping status
    stated; XMP naming PDF/X-4, with its dates, title and document and
    version ids, the Info dictionary agreeing with it; no colour outside the
    output intent; no encryption, form, JavaScript, embedded file or
    external content; no annotation in the print area. WeasyPrint's PDF/X-4
    meets each one; a link in a text is an annotation, to check.
  - The thresholds a press adds on top (images' resolution, total ink, the
    thinnest line, the smallest text) are the Ghent Workgroup's, which
    printers' preflights apply, and its specifications are for members
    only: they come from the printer's file instead (a `.joboptions` gives
    the images' resolution).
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
    video is refused. A `[^1]` list at the end becomes WeasyPrint's
    `float: footnote` at its call's place: at the foot of its page, numbered
    across pages.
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

- **The interface**: set aside, as in md2web, and realigned on the file as
  the source at the end of the whole rework. A text editor to suggest to the client, the same for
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
coverage, input and output only; integration tests against the development
server, reading the PDF each example gives as a person would; the Debian
package built and tested on clean Debian and Ubuntu by the CI; images and
actions pinned; `make docker list` and `remove`. Nothing in a document
comes from the engine. PDFs are printed by WeasyPrint, chosen over Paged.js
in Chromium for what print asks natively (PDF/X with a CMYK output intent,
`device-cmyk()`, bleed and crop marks, a PDF/UA veraPDF passes); the `.deb`
carries it with a Python of its own, as Debian and Ubuntu package versions
too old for PDF/X, and lets it fetch over HTTP and HTTPS only. Every PDF is
accessible, PDF/UA, which veraPDF validates in the integration tests; it
needs a title, so a document without one is refused. A PDF for a printer is
PDF/X-4 in its CMYK profile, with its bleed and, if asked, crop marks: the
client writes the printer's requirements once in `printers/`, a `key: value`
file or the `.joboptions` a printer sends; the profile is found in
`profiles/` by its printing condition (`FOGRA39.icc`). Tampon carries only
profiles free to redistribute, basICColor's under Zlib: no ECI or US profile
was found free, so the client adds those, by dropping a file. The templates
write their colours in CMYK. At the door, before composing: a template's
fonts (TrueType or OpenType, in its folder, a licence that lets a PDF embed
them), every character of the text drawn by them (logged for the screen,
refused for a printer), its colours in CMYK for a printer (an RGB one is the
designer's error), a printer's profile a CMYK output one; read by Tampon
itself, from the OpenType and ICC specifications, with no dependency.
