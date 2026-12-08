# How md2pdf reads a text

`md.md` makes one Markdown for the whole ecosystem: a CommonMark base, what
each engine declares on top of it, and everything else refused with a sentence
the client understands. md2pdf reads the text a client writes with the same
code md2web reads its texts with: `reader/`. This page is md2pdf's half; the
reader itself, its interface and its edge are described in md2web's
`docs/reader.md`, where it is written.

## The reader, held as a subtree

`reader/` is md2web's, written there only and held here as a git subtree of
its `reader-split` branch. It is never edited in md2pdf: a change is made in
md2web, with md2web's rules and tests, then brought by `make subtree pull`
(`FROM=<folder>` when md2web is not next to md2pdf). `make lint`, the
license-header check and the coverage leave it out, as md2web tests it.

Its licence notices, markdown-it and the two plugins it vendors, are in
`THIRD-PARTY-NOTICES.md`.

The reader is plain JavaScript. `tsc` reads it with `allowJs`, so md2pdf's
types follow the reader's own JSDoc and no copy of its interface is kept
here; what the reader gives back that md2pdf uses (a block of HTML, an image)
is typed in `src/renderer.ts`. The other way, a declaration file of md2pdf's
own, would be a second copy to keep true.

## What md2pdf takes

Beyond CommonMark's base (paragraphs, lists, emphasis, images, the headings
`#` to `###`), which every template takes and no text is refused for, a text
holds what the template's stylesheet styles. That is `md.md`'s way: the
designer declares what exists beyond the base, the engine refuses the rest;
and the declaration is the CSS itself, so there is nothing to write beside it
that could one day disagree with it, and a template that styles `h4` has drawn
it. `src/styled.ts` reads the selectors of the template's stylesheets, its
`<name>.css` and what it imports from its folder, as the printer loads them,
and `src/renderer.ts` hands the reader what they name, in one place, each
extension borrowed from an existing flavour:

- headings down to the deepest of `h4`, `h5`, `h6` a selector names, never
  fewer than the base's three (the reader's `headings` option);
- tables, from GitHub Flavored Markdown, if a selector names `table`;
- footnotes, `[^1]` and `[^1]: …`, from PHP Markdown Extra and Pandoc, each
  note's text placed at its call, the way print places them, if a selector
  names `.footnote`;
- superscripts, `^…^`, from Pandoc, if a selector names `sup`.

The CSS is read as `src/checks.ts` reads colours and fonts, by pattern with no
parser: comments and strings blanked, the text before each `{` is a selector,
and a name counts wherever it stands in one (`.box h4`, `h4 + p`,
`h1, h2, h3, h4`) as a whole name, so `.footnote-call`, `thead`, `.table-x`
and `supply` are not it. An at-rule's own words (`@page` and its margin boxes,
`@footnote`) and declarations are no selector. A name inside a `:not()` still
counts: the selector speaks of it. The reader refuses what is left off, with
its line, in the text and inside a `:::` box alike, told with the rest. A file
that names no template, which is its own refusal, is read with the base alone,
as it is read with no box.

HTML is refused, with no exception and one sentence: the engine never guesses
which tag was meant. A template declares keys for the header (`brick.json`) and,
in its `bricks/`, the boxes a text may open with `:::`; it declares no image
option yet, so the reader refuses a box the template does not declare, and the
engine an image's `{…}`, saying the template has none. The declaration is the
template's, as md2web's is its theme's.

An image alone on its line comes back as an image block; md2pdf writes it as
an `<img>` with its alt in a `<p>`, or in a `<figure>` with its caption in a
`<figcaption>` when it has one, in a link when it has one. What the reader
gives is the text as written: making the image fit paper is the print needs'
work, not the reading's. The reader touches no file: md2pdf
finds each image beside the `.md` it reads (`src/images.ts`), refuses one that
is an address, outside the folder, missing or of another format, with its line.

## What a template declares

A template is a folder with a `brick.json`: the keys a document's header takes,
each with a type of md2web's, read from the reader (`FIELD_TYPES`). md2pdf takes
`text` and `date` (a year, or a year and a month, checked by the reader's
`readYear`). `src/template.ts` reads the declaration, then a file's header
against it with the reader's `header`: once for the `template:` line alone, as
what the header may hold depends on the template, then whole. A key missing,
unknown, or a language that is no tag is refused with its line, and all of a
file's refusals, its header's with its body's, are told at once. A declaration
that is wrong is the designer's error, not a refusal of the text. The header's
values reach the page as `running-<key>` elements, which the template places:
`templates/README.md` says how.

A template's `bricks/<box>/brick.json` declares a box: `"text": "markdown"`, and
`"contents": [1, 2]` for a table of contents, the heading levels it lists.
`src/template.ts` turns the folders into the declaration the reader takes, `{ layouts: { name: { kind: "box" } }, modifiers: {} }`: a box is read as
`{ brick, blocks, values, modifiers }`, its `blocks` as the text's are. What
else a `brick.json` of a box holds is the designer's error, as a header's
declaration is.

The renderer writes a box as a `div` of its name, its blocks written as the
text's are (an image is checked against the file's folder and served like any
other). It gives every heading an id, `h-<n>` in the order of the text, a
box's included, and follows a contents box's blocks with the links to the
headings of its levels that come after it. A heading's inline HTML is kept in
its entry, less its links and notes, which an entry cannot hold. No modifier is
declared, so a fence's `{…}` is refused.

## What a refusal says

A text is read to its end and every refusal it holds is told at once, one per
line, each naming its line, in the order of the text (what concerns the whole
file, a key missing, first): a text with a `<br>` and an unknown `::: box`
hears both. The reader collects them (`noted`, as it does for a header), and the
engine throws them together.

- **Where it points.** A file is named by its path, and the reader is handed
  the whole file, so a line is the file's.
- **md2pdf's words.** The reader's sentences speak of a theme, a site and a
  page, which are md2web's. md2pdf's catalog, `messages/<lang>.json`, gives its
  own: "this template" for the theme and the site (the template declares the
  blocks), "this document" for the page. A word carries its determiner, so a
  language whose words agree in gender writes the whole group. The folder is
  found through `src/config.ts` and copied into the `.deb` beside the other
  folders md2pdf ships.
- **The language** is the system's: the first of `LC_ALL`, `LC_MESSAGES` and
  `LANG` that is set, cut to its language (`fr_FR.UTF-8` is `fr`), handed to
  the reader once at start. English when none is set, or when no catalog has
  the language. The reader's catalogs are compiled into the command; md2pdf's
  are read from its share folder.
- **The client.** A refused text is told on stderr, the sentences one per
  line, and with `--json` as data, one line each (an id, the line, the values,
  the sentence). It is the text's refusal, not a failure of md2pdf: it stays
  out of the log.

A file is read before its PDF is made, so a refused text leaves nothing
behind. `file` is the path as the client gave it and the line is the file's
own, the header's lines counted.

## Footnotes on paper

A note is the whole text's: called anywhere, written anywhere, at the end as
is the custom, even with a `:::` block between the two (the reader takes the
notes out of each stretch and hands them to all). Each template's stylesheet
(`base.css` for `report` and `letter`) gives `.footnote` WeasyPrint's
`float: footnote`, which is also what lets a text hold a note: the note sits at
the foot of its page, numbered across the pages, its call and its number drawn
by `::footnote-call` and `::footnote-marker`. The PDF stays accessible
(PDF/UA), which veraPDF checks. A template may restyle any of it.

## A language's typography

The reader is handed the document's language, its `lang`, and sets the text in
it: its quotes and apostrophes (`“…”` and `’` in English, `«…»` in French), and
in French the non-breaking spaces before `; : ! ?`, inside « » and after a
number, whatever the client typed (md2web's `docs/reader.md`). md2pdf sets a
header's values the same way, with the reader's `typeset`. A narrow space no
font of the template draws is printed as a full one, so no other font draws it,
and the door checks the fonts for the spaces and the quotes as it does for every
character the engine writes.

## What is tested

- Unit tests (`test/renderer.test.ts`, `test/styled.test.ts`,
  `test/template.test.ts`, `test/images.test.ts`, `test/language.test.ts`):
  what the renderer writes for each extension, for an image, a figure, a box, a
  heading and a contents; what a stylesheet and its imports style, each
  element and the names that only look like one, and a text refused at its line
  for each of the four, in the text and in a box; the declaration, the boxes
  and the header read, each fault and refusal; each image format and refusal;
  the language read from the environment.
- The command (`test/cli.test.ts`) and the integration tests: the shape of a
  refusal as a person reads it, its lines, its data and its words in both
  languages.
- Integration tests (`scripts/dev/test-md2pdf.sh`): a text with a `<br>` and an
  unknown block is refused by `md2pdf` with both sentences, each with its
  line; a text with a footnote gives a PDF whose note is at the foot of its
  page, numbered across pages, and accessible; a `####` or a superscript in a
  text whose template does not style it is refused at its line.
- The package test (`make test-deb`): the compiled command tells a refusal in
  English and in French, so it carries the reader's catalogs and finds
  md2pdf's.
