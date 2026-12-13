# Roadmap

Where md2pdf goes, at a high level: each line gets detailed and chosen in a
work session. md2pdf and md2web are run the same way: the same `make`
targets, CI, checks and way of testing.

What `00-foundations/` asks of every output: the client writes in a shared
base syntax, the designer declares what exists beyond it, the engine refuses
the rest with a message the client understands. Print does not wait on the
Markdown: a rendering engine takes HTML and CSS, wherever they come from.

## Now: one name, its typography, installed and understood

For whoever installs md2pdf and reads its PDFs with a typographer's eye.
With md2web's (its ROADMAP, "Now"), in this order, each on its branch:

1. **One name**, delivered: md2pdf everywhere, the package
   (`md2pdf_….deb`, `apt remove md2pdf`), `/usr/lib/md2pdf/`,
   `~/Documents/md2pdf/`, the log, the `MD2PDF_*` variables, the containers
   and images, the README, the docs, and md2web's mentions of it; no
   compatibility with a former name, nothing being public yet.
2. **The typography a reader sees first**, delivered: quotes and apostrophes
   curly, set by md2web's reader in the text's language as its non-breaking
   spaces are; `report` and `letter` in Source Serif 4, `booklet` in Atkinson
   Hyperlegible (OFL), a monospace font (Source Code Pro) bundled in each,
   old-style figures where the face has them, tabular ones aligned right in a
   table, small capitals and the narrow non-breaking space; the booklet an A5
   in facing pages, its margins mirrored and its folios outside, chapters on
   right pages, no page left half empty by a forced break (but the one before
   its dark page), its example image sharp for print; the letter with an
   address block placed for a window envelope, and no running head or folio on
   its first page.
3. **How it is built**, delivered: `docs/architecture.md`, the ideas md2pdf
   rests on, the bricks a text goes through, and what lives on an installed
   machine.

## Jump: the docs, from a stranger's first text

For whoever meets md2pdf with no one to ask. Tried from outside, a plain
`hello.md` reached its PDF in three runs, the refusals leading (a template,
then the keys it asks, then the PDF); the README promises a plain `.md` is
enough, and speaks to the client, the designer, the printer and the
developer at once.

1. **The README, our way of working first**, delivered, as md2web's: short,
   in words a stranger to technology follows; the promise, the three roles,
   one refusal as the client reads it, one text for print and the web, a PDF
   checked before it leaves, how to try it; what every converter says goes
   to the developers' section at the end.
2. **The client's guide opens on that path**, delivered: `docs/user.md`, a
   plain text, the answers it gets, the PDF.
3. **Every guide read again from outside**, delivered: `designer.md`,
   `architecture.md`, `templates/README.md`, `printers/README.md` and
   `CONTRIBUTING.md` each open on whom they are for and what they do first.
4. **The path pinned**, delivered: `make integration` runs the guide's texts
   and the README's example, read from the files, through their answers.

## Jump: a font by its name

For the designer who wants a free font, Inter say, and does not know what a
`woff2` is: today they find the files, in the format each engine reads,
write the `@font-face` and keep the licence, by hand. One command, the same
in md2web and md2pdf, fetches it once from
[Fontsource](https://fontsource.org/docs/api/font-id) (Google Fonts and
other open fonts, each file pinned to a version) and puts it in the theme's
or the template's folder, which keeps it for good: no network afterwards,
the folder copied carries it, and a visitor never asks Google for it. The
engine chooses the format (`woff2` for md2web, `ttf` for md2pdf); the
designer never does. Every subset the font has is taken: a page loads only
those it needs, a PDF embeds only the characters it prints. Each engine
writes its command in its own language, the two alike by one spec
([docs/font-add.md](https://github.com/sans-titre/md2web/blob/main/docs/font-add.md)):
past the font found, md2web keeps a file per subset, md2pdf merges them into
one, as WeasyPrint mixes up the glyphs of a font split in two. In this order,
each on its branch:

1. **By its name**, delivered: `md2web font add Inter`, `md2pdf font add Inter
   --template poster`: the regular and the bold, upright and italic, in
   the folder's `fonts/`, with the licence and the `@font-face` to paste; a
   name Fontsource does not know, or a font whose licence does not let it
   be embedded, refused in plain words.
2. **From an address**, delivered: the address fonts.google.com gives
   (`…/css2?family=Inter:wght@400;700`) is read for the family and the
   variants it chose, several `family=` being several fonts, each added; the
   address itself is kept nowhere, and one of another host is refused.
3. **The variants chosen in a list**, delivered: in a terminal, for a name
   alone, the family's variants listed, numbered, upright then italic, to pick
   by their numbers (Enter alone keeps the regular and the bold); `--weights
   300,700` and `--italic` / `--no-italic`, or an interface (never asked, with
   `--json`), give them instead.

Shared out: the main agent writes the spec, in md2web's `docs/` (Draft);
then one subagent on Sonnet per engine and per step, from that spec; the
main agent reviews.

## Jump: tests a laptop runs

For the developer on a laptop with little memory, as md2web's. `make unit`
takes seconds; `make integration` took minutes, its checks for a printer the
longest. Measured: veraPDF, a Java program in its own container, takes seconds
to start before it reads anything, and was started for each PDF it checks.
The rules: [docs/tests.md](docs/tests.md) (Draft).

1. **veraPDF started once per profile**, delivered: a check queues its PDF
   with its profile, and one run per profile reads them all at the end, a
   failure naming its check's sentence.
2. **A PDF composed once**, delivered: one pair of checks read the same PDF,
   the starter letter's, and share it; no other pair does.
3. **Which suite when**, delivered, in `.github/CONTRIBUTING.md`: `TESTS=`
   while working, `make test` before a merge, the package in CI.

Shared out: one subagent on Sonnet, after md2web's, never at once; the main
agent measures before and after.

## Jump: tests from real cases

For whoever reads or changes a test, as md2web's: a test says what a
person does, not every path of the code. The largest test files hold many
variations of one rule. The angle: [docs/tests.md](docs/tests.md), "The
angle of a test".

1. **The largest test files rewritten from that angle**, delivered: `cli`,
   `renderer`, `font-add`; the cases a person meets and the guards against
   harm kept, each named in a person's words.
2. **The angle in `.github/CONTRIBUTING.md`**, delivered, and the coverage told as a
   report, with no floor, as `bunfig.toml` already has it.

Shared out: one subagent on Sonnet, after md2web's, one test file at a
time; the main agent reviews what it removed.

## Jump: a first public release

For whoever gets the link of a release page and installs md2pdf from it, with
no one to ask: the page says in a few lines what md2pdf is and does, then how
to install it; the trials that led there stay in git.

1. **The CI green**, delivered: a test read a folder in the order the disk
   gives.
2. **A release note read in a minute**, delivered: each version
   of `CHANGELOG.md` opens on a short summary for whoever installs it; the
   release page shows that summary and the install, never a list of
   commits. A tag with no section of its own in the changelog is refused
   before anything is built.
3. **v0.5.0**, delivered: md2pdf since 0.4.0 told as a new start: a name
   of its own, a command alone, its templates set again.
4. **Public**, delivered, then tagged.

Shared out: the main agent alone, a small jump in both repositories.

## Jump: a photo's weight

For the client whose report holds photos from a phone: each goes into the PDF
with every pixel it has, and the PDF is too heavy to send. md2pdf measures a
photo at its printed size to tell one too coarse; the same measure tells one
too heavy, which is resampled as the PDF is made, the client's file untouched.

1. **For the screen**, delivered: 150 dpi at most at the size the layout
   gives the photo; whoever needs more needs another file than a PDF.
2. **For a printer**, delivered: 300 dpi at most, or the printer's own
   (`/ColorImageResolution` in a `.joboptions`, `max-resolution: 300` in its
   file), resampled only above 1.5 times that, as Acrobat's presets do; its
   CMYK and its transparency kept.
3. **What holds for both**, delivered: a photo used twice keeps the pixels
   its largest size needs; a photo under the limit goes in as it is, never
   enlarged, as does an image resampling makes heavier (a screenshot); the
   warning and the refusal of a photo too coarse still read the client's file.
4. **Proved on a real case**, delivered: a report of phone-sized photos, its
   PDF weighed before and after, its pages looked at, its PDF/UA and PDF/X-4 still valid.

Shared out: the main agent alone: little code, most of it in WeasyPrint's
internals.

## Jump: completion in the shell

For whoever types `md2pdf` in a terminal and does not know its options, nor the
names of their printers, by heart: Tab says what can follow, in bash and in
zsh, as md2web's does.

1. **What Tab gives**, delivered: the `.md` files, the options, the printers
   after `--printer`, the PDFs and folders after `--output`; `font`, then `add`,
   its own options and no other, the templates after `--template`. The printers
   and the templates are the person's own. In zsh, a line says what each option
   does.
2. **Installed with the command**, delivered: by the package, in the system's
   folders both shells read by themselves; nothing in the person's own folder,
   nor in their `.zshrc`.
3. **Never behind the command**, delivered: one file per shell, written by hand
   as the `man` page is; a test holds both to the options the command reads and
   runs bash's, and the package's test presses Tab in a real zsh.
4. **The PDF's title, set as the page's**, delivered: `title: L'été` kept its
   straight apostrophe in the PDF's properties, which a reader shows in its
   window; it goes through the shared reader's typography, as the page's title
   does.

Shared out: the main agent alone, two short files and their tests.

## Print, left

- **Print needs, left**: a printer file and the PDF/X-4 it asks are in
  place. Left: a printer's preflight, later, on test PDFs with invented
  content only (a report, a letter, a page with a photo, a bleed and a
  link), through a printer's online check. WeasyPrint names the output
  condition after the profile's description ("ISO Coated v2 (basICColor)"),
  not the printer's (`FOGRA39`): valid with
  the profile embedded, which it is, and a note in its code to let it be
  chosen, to contribute upstream if a preflight minds.
- **Checking a PDF/X, left**: a link in a text is an annotation in the
  print area, which the rules veraPDF reads leave aside: a printer's
  preflight says.
- **Warned or refused**: a character no font draws is told as a photo too
  coarse is: at each line, in the system's language, a warning for the
  screen, a refusal for a printer.
- **The printer in the header** (`printer: offset-lyon`), after md2web: a
  finish, once `--printer` is in use.

## Next: what the booklet left

- **What stays of the reading**: each engine prepares its own files, md2web
  an image for a screen, md2pdf for paper (the resolution its printed size
  asks); a video is refused. A page break, its form to choose.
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

- **The interface**: gone from md2pdf, as it is set aside in md2web; made again
  with md2web's, on the file as the source, at the end of the whole rework. A
  text editor to suggest to the client, the same for both projects, is to
  choose.
- **Comments** in a text (`<!-- -->` or another form): decided for both
  engines at once.
- **A box inside a box**: refused by the reader; the memo needed none once
  its last note was put after its error sheets.
- **Invoices** (Factur-X, `00-foundations/md2pdf.md`): after the print needs.
- **One answer for the door and the reader**: a character no font draws (for a
  printer) and a refusal of the reader are told in two answers; tell them
  together.

## Later

- An image that is a symbolic link in the text's folder is followed, even
  out of it: a shared folder of images, kept, or a door to close.
- An image's `{wide}` is told at the first line holding that text, a fence's
  included (`known flaw:` in `test/renderer.test.ts`).
- Two font files of one family split by `unicode-range` (a font's subsets)
  print the second one's letters as other glyphs, WeasyPrint mixing them up,
  and the check of the characters drawn passes: refuse a family split in
  files, or merge it.
- `make font NAME=Inter TEMPLATE=report`, as `make pdf` runs md2pdf, for a
  developer who has Docker and no Bun.
- A release under the name md2pdf: the latest is still Tampon's, which the
  README's install line does not find.
- The measure of `letter` is long (about ninety characters a line), as a
  letter's margins set it: a larger size, or the margins of NF Z 11-001.
- A number's thousands (`1 000 €`) kept on one line, with a narrow
  non-breaking space between its groups.
- `make pdf V=1` passing `--verbose`, as md2web's targets do with `V=1`.
- `overflow-x: auto` in the report and letter stylesheets (`base.css`) is a
  property WeasyPrint ignores and says so at each print, as `--verbose` shows:
  drop it, or keep it for a browser's sake.
- The `man` pages in French too.
- A text read from the input (`md2pdf -`), its images beside the folder it
  is run in; `-q` to say nothing but the refusals.
- A photo placed by the order of its paragraph and a measured offset
  (Arnaud's CV): a template's way to name a place instead.
- A usage error under `--json` as a data line, if the interface wants it.
- One check of `make integration` alone, as `make unit` has `TESTS=`, for a
  developer working on a printer or a template.
- `MD2PDF_OUTPUT_DIR` holds the user's templates, examples and printers, no
  longer where a PDF goes: a name that says what it holds.
- An image the system will not let md2pdf read, said as a refusal.
- Symlinks in an image's folder: followed today, the policy to decide.
- WeasyPrint's CMYK image with transparency, and lossless: to contribute
  upstream, then drop the patch in `printing/print_pdf.py`.
- WeasyPrint drops an SVG gradient whose stops are CMYK and writes its
  transparency groups in DeviceRGB: to contribute upstream, then drop the
  patches in `printing/print_pdf.py`.
- A CSS gradient whose stops are `device-cmyk()` makes WeasyPrint fail the whole
  PDF: drawn in CMYK as an SVG's are, or refused at the door.
- WeasyPrint reads the default radius of an SVG radial gradient (`50%`) against
  the diagonal of its box, not its side: a client's gradient is wider than in a
  browser, to report upstream.
- Lines aligned on a baseline grid, which CSS has only as drafts
  (`line-snap: baseline`, `block-step-size`): an attempt to contribute to
  WeasyPrint, claiming nothing.
- An SVG a template's stylesheet holds as a `data:` address is not read by the
  door's check for RGB.
- WeasyPrint's `--allowed-protocols` refuses every `data:` (it reads a
  protocol up to `://`): to report upstream, then drop `printing/print_pdf.py`.
- `figure` and `figcaption` styled in the report and letter templates.
- Creep for a saddle-stitched booklet: pdfimpose (AGPL-3.0) to take in, or
  written in md2pdf; its licence and how it computes creep to read first.
- A photo cropped by `object-fit` is measured by its box, not by what it shows.
- A 16-bit grey PNG prints black in a PDF for the screen (WeasyPrint reads no such
  mode): converted as the printer's is, or refused.
- `md2pdf --watch` for a printer watches `profiles/` too: a profile dropped
  there makes the PDF again.
- `make same-text` in md2web too, as both are run the same way.
- A refusal for a printer says no PDF was made, and that the one beside the
  text, if any, is the one before.
- The user's copies of the bundled templates never get a fix of them (an
  upgrade never overwrites): say it, or offer the new version beside.
- A character no font draws is told at each line it is on, not its first only.
- `make pdf` reads the repository's templates, never the user's folder: a
  client's template is tried with the `.deb` installed.
- The client gets his templates through his own path, not this repository;
  a template names its designer and how to reach him.

## Out of scope for now

- A text overflowing its block is not checked.

## Already in place

Strict typing, Biome, license headers checked by `make lint`; unit tests with
coverage, input and output only; integration tests running `md2pdf` on files in
the app container, reading the PDF each example gives as a person would; the
Debian package built and tested on clean Debian and Ubuntu by the CI, and published
as a release at each `v*` tag (a pre-release when its version has a dash); images and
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
`profiles/` by its printing condition (`FOGRA39.icc`). md2pdf carries only
profiles free to redistribute, basICColor's under Zlib: no ECI or US profile
was found free, so the client adds those, by dropping a file. The templates
write their colours in CMYK. No free validator reads PDF/X, and md2pdf writes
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
designer's error), a printer's profile a CMYK output one; read by md2pdf
itself, from the OpenType and ICC specifications, with no dependency.

The text a client writes is read by md2web's reader, which md2pdf holds as a
git subtree (`reader/`, brought by `make subtree pull`, never edited here):
CommonMark through markdown-it, with tables, footnotes and superscripts, each
borrowed from an existing flavour and turned on in one place. Beyond the base
of `md.md`, a heading of level 4 to 6, a table, a note and a superscript are
taken only if a selector of the template's stylesheets names `h4`…`h6`,
`table`, `.footnote`, `sup`, and refused at their line otherwise, so the CSS is
the declaration. HTML is refused,
with no exception and one message, and so is a `:::` block or an image's
`{…}` the template does not declare. Every refusal of a text is told at
once, one per line, naming its line, in the order of the text, in md2pdf's words (a template, a
document) and in the system's language (`messages/`, English and French);
`md2pdf` tells them as sentences or, with `--json`, as data. A footnote is the
whole text's, written at the end or anywhere, a `:::` block between it and its
call; it is set at the foot of its page,
numbered across pages, in a PDF that stays accessible. The examples give the same pages as before the
change. `docs/reader.md` is how md2pdf reads a text.

A text is a file: `md2pdf memo.md` writes `memo.pdf` beside it and tells its
refusals as sentences in the system's language
or, with `--json`, as md2web's lines of data; `md2pdf *.md` makes each
file's, `-o` writes where it is told (`-o -` on the output, for a pipe),
`--verbose` shows on stderr what WeasyPrint prints, and `--help`,
`--version` and `man md2pdf` say the rest. `md2pdf --watch` is the
preview, for the client and the designer alike: the PDF made again at each
save of the text, its images or its template, in a PDF reader that reloads it,
a refusal told over the PDF before it. A PDF for a printer is made from a file
too, `md2pdf --printer <name>`, the printer read from its file and watched with
the rest. A photo printed under 150 dpi (a printer's file or
`.joboptions` gives its own) is told at its line, measured at the size the
layout gives it: a warning for the screen, a refusal for a printer. One finer
than that size asks is resampled in the PDF, to 150 dpi for the screen, 300 or
the printer's own for a printer, unless it would weigh more. A photo for a
printer is in its CMYK profile: each PNG or JPEG of the text is converted as
WeasyPrint reads it (its own profile, else sRGB; relative colorimetric with
black point compensation), its transparency kept, the client's
file never touched, a PDF for the screen keeping its RGB, and an image already
in CMYK left alone. WeasyPrint embeds CMYK only as a JPEG with no
transparency, so `printing/print_pdf.py` patches its raster image: a PNG stays
lossless, a JPEG stays a high-quality JPEG, an alpha becomes a soft mask.
WeasyPrint is pinned and the integration tests fail if an update breaks the
patch. A drawing (SVG) is printed in the printer's colours too: each colour
WeasyPrint reads in it is the printer's CMYK, a grey going to black ink alone,
a gradient in CMYK is drawn (WeasyPrint drops it) and a picture a drawing
holds inside itself is converted as a photo is; a drawing of the template
written in RGB is refused at the door, as its CSS is. Its header names the
template and gives every key the template declares, any other refused with the
list of those it takes. A template is a folder, whole, shared by copying it:
its CSS, its fonts, a `brick.json` declaring its keys with md2web's types
(`text`, `date`, read by `reader/`), a starter `.md` a test reads against it;
each key reaches the page as a `running-<key>` the template places. Images are
files of the text's folder or below it, checked by their extension and their
first bytes against one table of formats (SVG, PNG, JPEG), and served to
WeasyPrint alone, so HTTP stays its only way in. `templates/README.md` is how a
template is made; `docs/user.md` and `docs/designer.md` are the client's and
the designer's guides, each step with what happens behind it. A text is set
in its language's typography, the engine's and never the client's: in French
(its `lang`, which `report` and `letter` ask for as `booklet` does), md2web's
reader sets the non-breaking spaces before `; : ! ?`, inside « » and between a
number and its unit, whatever the client typed, and md2pdf a header's values;
a narrow space no font of the template draws is printed as a full one, and the
door checks the fonts for the spaces the engine writes.

A booklet is a `.md` with no HTML: a `:::` box holds Markdown (paragraphs,
headings, lists, tables, figures, notes, the text's own notes among them),
read by md2web's `reader/`, and a template declares its boxes in its
`bricks/`, one of them maybe a contents, which the engine follows with the
text's headings, linked, the template numbering their pages. An image with a
caption is a figure, its caption shown. The `booklet` template is an example
of one, its text and images invented, an A5 in facing pages: a cover, a
contents, notes, light boxes and dark pages (a dark page is black inside its
grid only, its margins paper; a box may have its drawings inverted, as CSS's
`filter: invert(1) hue-rotate(180deg)` would draw them, which WeasyPrint does
not), sheets, a form. A client's own templates live with the client, in the
user's templates
folder, never in this repository: Sans Titre's development memo (DEV1) is
made from nothing but a `.md` and Sans Titre's `livret`, installed there, in
one `md2pdf` command. The memo and the livret are the client's and not to be
shared: they never enter this repository, and are tried by hand. `make same-text` says
whether two texts hold the same words, markup aside, for a text rewritten in
another syntax.
