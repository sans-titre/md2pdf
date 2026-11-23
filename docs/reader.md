# How Tampon reads a text

`md.md` makes one Markdown for the whole ecosystem: a CommonMark base, what
each engine declares on top of it, and everything else refused with a sentence
the client understands. Tampon reads the text a client pastes with the same
code md2web reads its texts with: `reader/`. This page is Tampon's half; the
reader itself, its interface and its edge are described in md2web's
`docs/reader.md`, where it is written.

## The reader, held as a subtree

`reader/` is md2web's, written there only and held here as a git subtree of
its `reader-split` branch. It is never edited in Tampon: a change is made in
md2web, with md2web's rules and tests, then brought by `make subtree pull`
(`FROM=<folder>` when md2web is not next to Tampon). `make lint`, the
license-header check and the coverage leave it out, as md2web tests it.

Its licence notices, markdown-it and the two plugins it vendors, are in
`THIRD-PARTY-NOTICES.md`.

The reader is plain JavaScript. `tsc` reads it with `allowJs`, so Tampon's
types follow the reader's own JSDoc and no copy of its interface is kept
here; what the reader gives back that Tampon uses (a block of HTML, an image)
is typed in `src/renderer.ts`. The other way, a declaration file of Tampon's
own, would be a second copy to keep true.

## What Tampon takes

`src/renderer.ts` reads the body with the reader and joins its blocks' HTML.
What Tampon turns on over CommonMark is named in one place there, each
extension borrowed from an existing flavour:

- tables, from GitHub Flavored Markdown;
- footnotes, `[^1]` and `[^1]: …`, from PHP Markdown Extra and Pandoc, each
  note's text placed at its call, the way print places them;
- superscripts, `^…^`, from Pandoc.

HTML is refused, with no exception and one sentence: the engine never guesses
which tag was meant. A template declares keys for the header (`brick.json`) and,
in its `bricks/`, the boxes a text may open with `:::`; it declares no image
option yet, so the reader refuses a box the template does not declare, and the
engine an image's `{…}`, saying the template has none. The declaration is the
template's, as md2web's is its theme's.

An image alone on its line comes back as an image block; Tampon writes it as
an `<img>` with its alt in a `<p>`, or in a `<figure>` with its caption in a
`<figcaption>` when it has one, in a link when it has one. What the reader
gives is the text as written: making the image fit paper is the print needs'
work, not the reading's. The reader touches no file: Tampon
finds each image beside the `.md` it reads (`src/images.ts`), refuses one that
is an address, outside the folder, missing or of another format, with its line,
and refuses every image in a pasted text, which has no folder.

## What a template declares

A template is a folder with a `brick.json`: the keys a document's header takes,
each with a type of md2web's, read from the reader (`FIELD_TYPES`). Tampon takes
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

- **Where it points.** A pasted text has no file: the reader is handed the
  text itself to find the line in, and `file` is Tampon's word for it,
  « Votre texte », "Your text", from its own catalog. A file is named by its
  path, and the reader is handed the whole file, so a line is the file's.
- **Tampon's words.** The reader's sentences speak of a theme, a site and a
  page, which are md2web's. Tampon's catalog, `messages/<lang>.json`, gives its
  own: "this template" for the theme and the site (the template declares the
  blocks), "this document" for the page. A word carries its determiner, so a
  language whose words agree in gender writes the whole group. The folder is
  found through `src/config.ts` and copied into the `.deb` beside the other
  folders Tampon ships.
- **The language** is the system's: the first of `LC_ALL`, `LC_MESSAGES` and
  `LANG` that is set, cut to its language (`fr_FR.UTF-8` is `fr`), handed to
  the reader once at start. English when none is set, or when no catalog has
  the language. The reader's catalogs are compiled into the server; Tampon's
  are read from its share folder.
- **The client.** A refused text is answered `400` with `error`, the
  sentences one per line, and `told`, the same refusals as data (an id, the
  line, the values, the sentence). It is the text's refusal, not a failure of
  Tampon: it stays out of the log. The interface shows `error` as it shows any
  error, its lines kept.

A text is read before a file is reserved for its PDF, so a refused text leaves
nothing behind. A file is read the same way; there, `file` is the path as the
client gave it and the line is the file's own, the header's lines counted.

## Footnotes on paper

A note is the whole text's: called anywhere, written anywhere, at the end as
is the custom, even with a `:::` block between the two (the reader takes the
notes out of each stretch and hands them to all). Each template's stylesheet
(`base.css` for `report` and `letter`) gives `.footnote` WeasyPrint's `float: footnote`: the note
sits at the foot of its page, numbered across the pages, its call and its
number drawn by `::footnote-call` and `::footnote-marker`. The PDF stays
accessible (PDF/UA), which veraPDF checks. A template may restyle any of it.

## What is tested

- Unit tests (`test/renderer.test.ts`, `test/template.test.ts`,
  `test/images.test.ts`, `test/language.test.ts`): what the renderer writes for
  each extension, for an image, a figure, a box, a heading and a contents; the
  declaration, the boxes and the header read, each fault and refusal; each
  image format and refusal; the shape of a refusal, its lines, its data and its
  words in both languages; the language read from the environment.
- Integration tests (`scripts/dev/test-server.sh`): a text with a `<br>` and an
  unknown block is answered with both sentences, each with its line; a text
  with a footnote gives a PDF whose note is at the foot of its page, numbered
  across pages, and accessible.
- The package test (`make test-deb`): the compiled server tells a refusal in
  English and in French, so it carries the reader's catalogs and finds
  Tampon's.
