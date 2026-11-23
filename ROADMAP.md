# Roadmap

Where Tampon goes, at a high level: each line gets detailed and chosen in a
work session. Tampon and md2web are run the same way: the same `make`
targets, CI, checks and way of testing.

What `00-foundations/` asks of every output: the client writes in a shared
base syntax, the designer declares what exists beyond it, the engine refuses
the rest with a message the client understands. Print does not wait on the
Markdown: a rendering engine takes HTML and CSS, wherever they come from.

## Print, left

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
- **Checking a PDF/X, left**: a client's images at the door (a format it
  reads, enough resolution for the printed size, the one a `.joboptions`
  gives), which come with the file as the source, after md2web; a photo
  converted to the printer's CMYK before printing, with lcms (which
  WeasyPrint brings through Pillow), as an RGB one stays RGB, which PDF/X
  refuses. A link in a text is an annotation in the print area, which the
  rules veraPDF reads leave aside: a printer's preflight says.
- **Warned or refused**: a print check (an image too coarse for its printed
  size, a character the template's font lacks) warns in a PDF for the
  screen and refuses in one for a printer, as md2web's preview warns and its
  send refuses. Kept light: no mode of its own, a PDF is for a printer when
  the client gives a printer's requirements.

## Next: the Markdown is the whole document

The header in the text and the template as a folder go together: the
folder declares the keys the header gives.

**The finish line**: Sans Titre's development memo (DEV1) made again from
nothing but a `.md` and a template, in one command, with no script around
Tampon. The memo leans on HTML today (a cover, a table of contents filled by
a script, figures with captions, notes, the light and dark pages, the error
sheets, a form), which the reader refuses: it takes three jumps, this one,
then `:::` blocks holding paragraphs, headings, tables and images, declared
by the template, then the memo's own template (contents, light and dark
pages). The memo is the client's and not to be shared: it never enters this
repository, and each jump is tried on it by hand.

**The jump: the file is the source.** For a client who writes a `.md` in
their editor, keeps its images beside it, and runs `tampon memo.md` instead
of a script that inlines the images and posts the text to the server.

- The header names the template and gives its keys (`template:`, then what
  the template declares, all required, any other refused with the list of
  those it takes). The template is a folder: its CSS, its fonts, a
  `brick.json` declaring its keys with md2web's types, a starter `.md` a test
  checks against it; `bricks/` waits for the next jump. Reading the
  declaration moves from md2web's engine to `reader/`, written in md2web.
- The header's values reach the page where the template places them: a
  running head, a footer, the cover.
- Images are read from the file's folder or below it, SVG, PNG and JPEG; one
  missing, outside the folder or of another kind is refused with its line.
  The formats are one table, so a new one (TIFF) is a line in it.
- `md2pdf file.md` writes `file.pdf` beside it, tells refusals as sentences
  in the system's language, or as data with `--json`; it needs no server,
  which stays for the interface.
- Tested on invented examples with an SVG and a PNG; on the memo's chapters
  without HTML, by hand, as the real case.

- **What stays of the reading**: each engine prepares its own files, md2web
  an image for a screen, Tampon for paper (full resolution, enough for its
  printed size); a video is refused. A page break, its form to choose. A
  language's non-breaking spaces (before `; : ! ?`, inside « », between a
  number and its unit) are the engine's, with no syntax.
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
- **Messages for the client**: the interface already tells a refused text's
  refusals, each with its line. Left: Tampon as a command, as md2web's engine
  is (`tampon letter.md`), telling them as sentences or, with `--json`, as the
  lines of data the interface gets (`told`); the language is the writer's, not
  the document's (for md2web too). A broken template is the designer's error,
  said as such to the client; the log stays the developer's.

## Open

- **The interface**: set aside, as in md2web, and realigned on the file as
  the source at the end of the whole rework. A text editor to suggest to the client, the same for
  both projects, is to choose.
- **Comments** in a text (`<!-- -->` or another form): decided for both
  engines at once.
- **A box holding a list or several paragraphs**: a `:::` block of md2web
  takes inline Markdown only; to lift in the shared module, for both.
- **Invoices** (Factur-X, `00-foundations/pdf.md`): after the print needs.
- **A preview whose example is refused**: `/preview/<template>` answers a
  failure when the template's own example is refused; tell it as a compose does.
- **One answer for the door and the reader**: a character no font draws (for a
  printer) and a refusal of the reader are told in two answers; tell them
  together.
- **The interface and `told`**: each refusal comes with its line as data; the
  interface could point at that line in the text box.

## Out of scope for now

- A text overflowing its block (`00-foundations/pdf.md`) is not checked.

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
write their colours in CMYK. No free validator reads PDF/X, and Tampon writes
no general one: it keeps its own perimeter, checking what comes in so what
goes out stays within what it can check. Its PDF/X-4 is read by veraPDF in
the integration tests, on the rules of the standard as the Library of
Congress sums up ISO 15930
(<https://www.loc.gov/preservation/digital/formats/fdd/fdd000124.shtml>):
`test/pdfx/profile.xml`, a validation profile, for what veraPDF sees of the
content (no colour outside the CMYK output intent, fonts embedded, no
encryption or embedded file); `test/pdfx/policy.sch`, a policy, for the
features it reports (the output intent's embedded profile, the trim box
inside the bleed box, the trapping key, the XMP naming PDF/X-4 with its
dates, title and ids). The thresholds a press adds (images' resolution,
total ink, the thinnest line, the smallest text) are the Ghent Workgroup's,
for members only: they come from the printer's file. At the door, before
composing: a template's
fonts (TrueType or OpenType, in its folder, a licence that lets a PDF embed
them), every character of the text drawn by them (logged for the screen,
refused for a printer), its colours in CMYK for a printer (an RGB one is the
designer's error), a printer's profile a CMYK output one; read by Tampon
itself, from the OpenType and ICC specifications, with no dependency.

The text a client pastes is read by md2web's reader, which Tampon holds as a
git subtree (`reader/`, brought by `make subtree pull`, never edited here):
CommonMark through markdown-it, with tables, footnotes and superscripts, each
borrowed from an existing flavour and turned on in one place. HTML is refused,
with no exception and one message, and so is a `:::` block or an image's
`{…}`, as no template declares any yet. Every refusal of a text is told at
once, one per line, naming its line, in Tampon's words (a template, a
document) and in the system's language (`messages/`, English and French); the
interface shows them as it shows any error and the answer carries them as
data. A footnote is set at the foot of its page, numbered across pages, in a
PDF that stays accessible. The examples give the same pages as before the
change. `docs/reader.md` is how Tampon reads a text.
