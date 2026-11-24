# Roadmap

Where Tampon goes, at a high level: each line gets detailed and chosen in a
work session. Tampon and md2web are run the same way: the same `make`
targets, CI, checks and way of testing.

What `00-foundations/` asks of every output: the client writes in a shared
base syntax, the designer declares what exists beyond it, the engine refuses
the rest with a message the client understands. Print does not wait on the
Markdown: a rendering engine takes HTML and CSS, wherever they come from.

## Now: we try it ourselves

For the real case: the user, as a designer then as a client, with the guide
alone, before any `.deb` is sent to anyone.

- `md2pdf --watch` makes the PDF again at each save of the text, its images
  or its template, and tells its refusals without removing the PDF before:
  the preview, as md2web's `make site watch`, in a PDF reader that reloads.
- The trial: a template made from `booklet` in the user's templates folder,
  then a text written with it. Each snag noted in this ROADMAP.

Tried with the `.deb` installed, no snag on either side: as a client, a text
written and watched with `report`; as a designer, a one-page invoice template
in a client's identity, its stylesheet changed while watched.

Snags:

- `make pdf` reads the repository's templates, never the user's folder: a
  client's template is tried with the `.deb` installed, the way a client runs
  `md2pdf`.

## Before: the booklet is Sans Titre's, it leaves the repository

For the real case: the DEV1 memo is made the same, by the same `md2pdf`
command, from a template that lives with Sans Titre, not in Tampon.

- `livret` moves out of the repository, next to Sans Titre's courses, and is
  installed in the user's templates folder, as any client's template is.
- In its place, `booklet`: the same kinds of boxes, with no name or identity
  of Sans Titre, its text and images invented. The livret's tests run on it.
- The history is not rewritten.

## Waiting: nothing undeclared, the night lighter

For the real case: the DEV1 memo still passes, its night pages lighter.

- Realign this ROADMAP, md2web's and both `CLAUDE.md` on the code, from the
  alignment review; `system-architecture.md` joins what decides.
- A heading level, a table, a note or a superscript the template does not
  declare is refused, as a `:::` box is. The engine learns what a format
  needs; the template chooses.
- The PDF profile follows where the PDF goes: screen PDF/UA, printer
  PDF/X-4, invoice PDF/A-3.
- A language's typography is the engine's; `CLAUDE.md` says so.
- The night pages' black stops at the grid's margins. The memo made again.
- Waiting: the refusal of a heading level needs an option in md2web's reader.
- Later: the client gets his templates through his own path, not this
  repository; a template names its designer and how to reach him.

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

## Next: what the booklet left

- **What stays of the reading**: each engine prepares its own files, md2web
  an image for a screen, Tampon for paper (full resolution, enough for its
  printed size); a video is refused. A page break, its form to choose. A
  language's non-breaking spaces (before `; : ! ?`, inside « », between a
  number and its unit) are the engine's, with no syntax.
- **A key described**: a line describing each key of a template, for the
  client's sheet, decided with md2web's.
- **A template's other blocks**: its `bricks/` declares boxes today; the
  other kinds of md2web's `:::` (lines, pairs, a group of images), a box's
  options (`{wide}`), and a `.html` for a designer who wants another
  structure than the plain one the engine writes. A format is a template: an
  A4 and an A5 letter are two folders.
- **Messages for the client**: the language is the writer's, not the
  document's (for md2web too).

## Open

- **The interface**: set aside, as in md2web, and realigned on the file as
  the source at the end of the whole rework. A text editor to suggest to the client, the same for
  both projects, is to choose.
- **Comments** in a text (`<!-- -->` or another form): decided for both
  engines at once.
- **A box inside a box**: refused by the reader; the memo needed none once
  its last note was put after its error sheets.
- **Invoices** (Factur-X, `00-foundations/md2pdf.md`): after the print needs.
- **A preview whose example is refused**: `/preview/<template>` answers a
  failure when the template's own example is refused; tell it as a compose does.
- **One answer for the door and the reader**: a character no font draws (for a
  printer) and a refusal of the reader are told in two answers; tell them
  together.
- **The interface and `told`**: each refusal comes with its line as data; the
  interface could point at that line in the text box.

## Later

- `md2pdf --help`, exiting 0 with the usage.
- A usage error under `--json` as a data line, if the interface wants it.
- An image the system will not let Tampon read, said as a refusal.
- A pasted text opening on a `---` header, read as the file's is.
- Symlinks in an image's folder: followed today, the policy to decide.
- `md2pdf` for a printer, once the header names the printer.
- WeasyPrint's `--allowed-protocols` refuses every `data:` (it reads a
  protocol up to `://`): to report upstream, then drop `printing/print_pdf.py`.
- `figure` and `figcaption` styled in the report and letter templates.
- A screenshot of the `booklet` in the README.
- `make same-text` in md2web too, as both are run the same way.
- The client gets his templates through his own path, not this repository;
  a template names its designer and how to reach him.

## Out of scope for now

- A text overflowing its block is not checked.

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
too old for PDF/X, and lets it fetch over HTTP and HTTPS only, and a
`data:` picture a drawing carries inside itself (`printing/print_pdf.py`
reads each address's scheme, which WeasyPrint's own option misreads). A
PDF's profile follows where it goes: for the screen PDF/UA, accessible, which
veraPDF validates in the integration tests; for a printer PDF/X-4; for an
invoice, once there are any, PDF/A-3. A document without a title is refused,
as PDF/UA needs one. A PDF for a printer is in its CMYK profile, with its
bleed and, if asked, crop marks: the client writes the printer's
requirements once in `printers/`, a `key: value` file or the `.joboptions` a
printer sends; the profile is found in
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
`{…}` the template does not declare. Every refusal of a text is told at
once, one per line, naming its line, in the order of the text, in Tampon's words (a template, a
document) and in the system's language (`messages/`, English and French); the
interface shows them as it shows any error and the answer carries them as
data. A footnote is the whole text's, written at the end or anywhere, a
`:::` block between it and its call; it is set at the foot of its page,
numbered across pages, in a PDF that stays accessible. The examples give the same pages as before the
change. `docs/reader.md` is how Tampon reads a text.

A text is a file: `md2pdf memo.md` writes `memo.pdf` beside it, with no
Tampon running, and tells its refusals as sentences in the system's language
or, with `--json`, as md2web's lines of data. `md2pdf --watch` is the
preview, for the client and the designer alike: the PDF made again at each
save of the text, its images or its template, in a PDF reader that reloads it,
a refusal told over the PDF before it. Its header names the template
and gives every key the template declares, any other refused with the list of
those it takes. A template is a folder, whole, shared by copying it: its CSS,
its fonts, a `brick.json` declaring its keys with md2web's types (`text`,
`date`, read by `reader/`), a starter `.md` a test reads against it; each key
reaches the page as a `running-<key>` the template places. Images are files of
the text's folder or below it, checked by their extension and their first
bytes against one table of formats (SVG, PNG, JPEG), and served to WeasyPrint
alone, so HTTP stays its only way in. `templates/README.md` is how a template
is made.

A booklet is a `.md` with no HTML: a `:::` box holds Markdown (paragraphs,
headings, lists, tables, figures, notes, the text's own notes among them),
read by md2web's `reader/`, and a template declares its boxes in its
`bricks/`, one of them maybe a contents, which the engine follows with the
text's headings, linked, the template numbering their pages. An image with a
caption is a figure, its caption shown. The `booklet` template is an example
of one, its text and images invented: a cover, a contents, notes, light and
dark pages (a dark page is black inside its grid only, its margins paper; a
box may have its drawings inverted, as CSS's `filter: invert(1)
hue-rotate(180deg)` would draw them, which WeasyPrint does not), sheets, a
form. A client's own templates live with the client, in the user's templates
folder, never in this repository: Sans Titre's development memo (DEV1) is
made from nothing but a `.md` and Sans Titre's `livret`, installed there, in
one `md2pdf` command. The memo and the livret are the client's and not to be
shared: they never enter this repository, and are tried by hand. `make same-text` says
whether two texts hold the same words, markup aside, for a text rewritten in
another syntax.
