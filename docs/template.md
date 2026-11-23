# Draft — The file is the source

The design of the ROADMAP's jump "the file is the source": a client writes a
`.md` in their editor, keeps its images beside it, and runs `md2pdf memo.md`.
What decides above this page: `00-foundations/md.md`, `md2pdf.md`, `pdf.md`,
then `ROADMAP.md`. This draft becomes the docs (`templates/README.md`,
`README.md`, `docs/reader.md`) as the jump lands, then goes.

## A template is a folder

`templates/<name>/`, on md2web's recipe for a brick
(`../02-md2web/docs/bricks.md`):

| File | What it is |
| --- | --- |
| `<name>.css` | the stylesheet: the page, the colours, the running heads |
| `brick.json` | the keys its header takes, each with its type |
| `<name>.md` | the starter: a document whose header gives every key |
| `fonts/` | its fonts, with their licence |
| any other `.css` | what `<name>.css` imports, from this folder only |

A folder is whole: `tokens.css`, `base.css` and the fonts are copied into
each template, so a template is shared by copying its folder, with nothing to
register. A folder of `templates/` with a `brick.json` and a `<name>.css` is a
template; anything else there is not one and is left aside. `bricks/` (the
`:::` blocks) waits for the next jump.

### `brick.json`

```json
{ "title": "text", "date": "text", "author": "text", "lang": "text" }
```

- The types are md2web's, read from `reader/` (`FIELD_TYPES`). Tampon takes
  two of them, `text` (the value as written) and `date` (`2026`, `2026-01`,
  read by the reader's `readYear`, shown as written). Any other of md2web's
  types, or a word that is none, is the designer's error, said as such.
- `title` is required, as `text`: a PDF/UA names its document.
- `lang`, when declared, is the document's language (hyphenation, the PDF's
  language): its value is a language tag (`fr`, `en-GB`), refused otherwise.
  Not declared: `en`, as today.
- `template` is the engine's own key and is never declared.

## The header

```markdown
---
template: report
title: Field notes
date: June 2026
author: Jane Doe
---
```

- `template:` comes first in meaning: the header is read once for it alone
  (the reader's `header()` with the key `template`), then whole, with
  `template` and the declared keys. No `template:` line, or one naming no
  template, is refused, listing the templates there are.
- Every declared key is required; a missing one is refused, a key not
  declared is refused by the reader with the list of those the template
  takes (`unknown-field`, which already lists `known`). All of a file's
  refusals are told at once, its body's with its header's.
- Sentences are Tampon's, in `messages/<lang>.json`, through the reader's
  `refuse` (it finds an id in the engine's catalogs after its own): ids
  `no-template`, `template-unknown`, `field-missing`, `lang-format`, and the
  images' below. English and French.

## The header's values on the page

Each declared key but `lang` becomes, in the declaration's order,
`<div class="running-<key>" aria-hidden="true">value</div>` before
`.document-body`, as `running-title`, `running-date` and `running-author` are
today: the template places each where it wants (a running head with
`position: running()`, a footer, a cover in the flow). `<title>` is the
title. Nothing else is written: a key the template does not place shows
nowhere.

## Images

Read from the `.md`'s folder or below it. `src/images.ts` holds the formats
as one table, the only place a format is named:

```ts
// The formats an image may have: what WeasyPrint reads and a printer takes.
// A new one is a line: TIFF would be
//   { extensions: [".tif", ".tiff"], type: "image/tiff", signatures: ["II*\0", "MM\0*"] }
const IMAGE_FORMATS = [
  { extensions: [".svg"], type: "image/svg+xml", ... },
  { extensions: [".png"], type: "image/png", ... },
  { extensions: [".jpg", ".jpeg"], type: "image/jpeg", ... },
];
```

A format is told by its extension and checked by its first bytes (an SVG by
an `<svg` element near its start), so a renamed file is refused, not printed
blank. Each image named by the text is refused, with its line, when it is:

- an address (`https://…`, `//…`) or an absolute path: an image is a file
  beside the text, so what is printed is what was checked;
- outside the folder once resolved (`../`);
- missing;
- of a format not in the table, or whose bytes are not its format's.

A `src` is read as written, then URL-decoded (`my%20photo.png`). A pasted
text (the server's `/compose`) has no folder: an image in it is refused,
saying to compose the file with `md2pdf`. The interface is realigned on the
file at the end of the rework (ROADMAP, "Open").

**How WeasyPrint gets them.** It fetches over HTTP only, so a text can never
put a file of the disk into the PDF; that stays. A composition holds the set
of images it checked, under a token, and the server answers
`/files/<token>/<path>` with those files only, with their format's type. The
renderer writes each `src` as that address.

## The command: `md2pdf`

```
md2pdf <file.md> [--json]
```

- Writes `<file>.pdf` beside the `.md`. An existing one is replaced, as
  pandoc's `-o` does; the PDF is written aside and moved in place, so a
  failure leaves the old one untouched.
- Needs no Tampon running: it starts the routes WeasyPrint fetches (the page,
  the template's files, the images, the profiles) on `127.0.0.1`, on a port
  the system picks, for the time of the print. The routes are one module
  both the server and the command use; the server keeps the interface's.
- The door's checks are the server's: the template's fonts (the designer's
  error), every character drawn by them (logged for a PDF for the screen).
  A PDF for a printer from the command waits on naming the printer in the
  header (ROADMAP, "Print needs").
- Tells, in the system's language:
  - a refusal of the text: its sentences on stderr, one per line, exit 1;
  - a broken template: "The template … has a fault, for its designer: …",
    exit 1;
  - no file, or a wrong use: a usage sentence, exit 2;
  - done: the PDF's path on stdout, exit 0.
- `--json`: the same as md2web's `--json` (`../02-md2web/docs/interface-output.md`),
  one object per line on stdout, `format: 0`, `type` `refusal` for each
  refusal (`id`, `file`, `line`, `values`, `text`, from the reader's
  `told`), `done` with id `pdf-ready` and `values.file` at the end; nothing
  else on stdout.
- The `.deb` carries it compiled, as the server is (`bun build --compile`),
  with `/usr/bin/md2pdf` launching it with the same environment as
  `/usr/bin/tampon`.

## The starters replace the examples

`examples/letter.md` and `examples/report.md` become each template's starter,
with a header. A unit test reads each bundled template's starter against its
declaration: it gives every key, and is read without a refusal. The preview
(`/preview/<name>`) composes the starter as a file. `examples/` keeps an
invented document with an SVG and a PNG beside it, which the integration
tests compose with `md2pdf`.

## Tests

- Unit, input and output only: a template's declaration read (each fault), a
  header read against it (missing, unknown, `lang`), the values on the page,
  each image refusal and each format of the table, the command's arguments
  and its two outputs.
- Integration, as a person reads the PDF: `md2pdf` on the example in the app
  container, its PDF named after the file, the header's values in its text
  (`pdftotext`), its PNG in it (`pdfimages`), veraPDF's PDF/UA; a refused
  file's sentences and exit status, and its `--json` lines; the `.deb`'s
  `md2pdf` on clean Debian and Ubuntu.
- By hand, never in this repository: the memo's chapters without HTML.
