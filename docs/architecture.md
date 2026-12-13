# How md2pdf is built

For whoever wants to know how md2pdf works inside, a developer first: what
it rests on, the bricks a text goes through to become a PDF, and what lives
on a machine where it is installed. Start with "The ideas". The client's
guide is [user.md](user.md), the designer's [designer.md](designer.md); how
a text is read is [reader.md](reader.md).

## The ideas

- **Three roles.** The client writes the text, in Markdown. The designer
  draws the template, in CSS. The engine guarantees the result: it checks the
  text against the template, and the template against what a PDF owes its
  reader and its printer.
- **Declared, not allowed.** Beyond the base every template takes (CommonMark:
  paragraphs, lists, emphasis, images, headings `#` to `###`), a text may hold
  only what the template's stylesheet styles: a selector naming `table` lets a
  text hold a table, a box of `bricks/` a `::: box`. The CSS is the
  declaration; nothing else is to write.
- **Refused at its line.** What the template does not declare is not printed
  another way: it is refused, every refusal of a text at once, each with its
  line, in the system's language. A PDF is made whole or not at all.
- **Nothing in a PDF comes from the engine.** Every word, mark and colour is
  the client's or the template's. A language's typography is the exception
  that proves it: its quotes and its non-breaking spaces are set by the
  engine, so that neither the client nor the template has to write them.
- **A profile follows where the PDF goes.** For a screen, PDF/UA:
  accessible, tagged, titled. For a printer, PDF/X-4: in the printer's CMYK
  profile, with its bleed and its marks. For an invoice, PDF/A-3, later.
- **Checked at the door.** What can be known before printing is checked
  before printing: the template's fonts (a licence that lets a PDF embed
  them, every character of the text drawn), its colours (CMYK for a printer),
  each image (its format by its first bytes, its resolution at its printed
  size). What comes in stays inside what md2pdf can check, so what goes out
  does too.

## The path of a text

```mermaid
flowchart LR
    Shell -->|md2pdf file.md| Command[cli.ts]
    Command --> Compose[compose.ts]
    Compose --> Renderer["renderer.ts<br>Markdown → HTML"]
    Reader["reader/<br>markdown-it"] --> Renderer
    Template["template.ts<br>CSS, fonts, keys"] --> Renderer
    Compose --> Printer[printer.ts]
    Printer --> Print["printing/print_pdf.py"]
    Print --> WeasyPrint["WeasyPrint<br>HTML + CSS → PDF"]
    Routes["routes.ts<br>page, template, images"] -.->|HTTP| WeasyPrint
    WeasyPrint --> Output[(the PDF)]
```

| Brick | What it does | Why this one |
|---|---|---|
| `reader/` | Reads the Markdown: CommonMark through markdown-it, its tables, notes and superscripts, the `:::` boxes; refuses HTML and what the template does not declare; sets the language's typography. | Shared with md2web, written there and held here as a git subtree: one Markdown for the site and the PDF. markdown-it follows the CommonMark spec. |
| `template.ts`, `styled.ts` | Read a template's folder: its stylesheets, the selectors they name, its keys (`brick.json`), its boxes (`bricks/`). | A template is a folder, whole, shared by copying it. |
| `checks.ts`, `fonts.ts`, `images.ts` | The door: fonts, characters, colours, images, read from the OpenType, ICC and image formats' own specifications. | No dependency for what a few hundred lines can read. |
| `renderer.ts` | Writes the page as HTML: the text, and each value of the header as a running element the template places. | HTML and CSS are what every Paged Media engine reads. |
| `compose.ts`, `routes.ts` | Holds the page and its checked images in memory, and serves them to WeasyPrint for the time of a print. | WeasyPrint fetches over HTTP only: it never reads a path of the disk. |
| `printer.ts`, `printing/print_pdf.py` | Runs WeasyPrint with the PDF's profile; patches it where print asks more than it does (photos and drawings in the printer's CMYK, gradients kept, the protocols it may fetch read right), measures each photo's printed size, and lightens one finer than it asks. | The patches are small and pinned by the integration tests; each is noted in the ROADMAP to be contributed upstream. |
| WeasyPrint | Lays the HTML out in pages and writes the PDF. | Chosen over Paged.js in Chromium for what print asks natively: PDF/X with a CMYK output intent, `device-cmyk()`, bleed and crop marks, a PDF/UA veraPDF passes. |
| `font-add.ts`, `printing/merge_fonts.py` | `md2pdf font add`: fetches a free font by its name, or the fonts of the address Google Fonts gives, from Fontsource, merges the files of its subsets into one for each variant (fontTools, run by the Python that carries WeasyPrint), and keeps them with the licence and the `@font-face` rules in the template's `fonts/`. | WeasyPrint embeds two files of one family as one font and prints the second one's letters as other glyphs. The designer fetches once; after it the folder carries the font and a print needs no network. |
| `cli.ts`, `ask.ts` | The command: its options, its answers as sentences or `--json` lines, `--watch`; the question `font add` puts at a terminal. | A Linux command as Linux has them: several files, `-o`, `--`, a `man` page. |

## What lives on the machine

The `.deb` carries everything it runs: nothing else to install.

| Where | What | Whose |
|---|---|---|
| `/usr/bin/md2pdf` | A small script that starts the command with its paths. | The package's |
| `/usr/share/bash-completion/`, `/usr/share/zsh/` | What Tab gives after `md2pdf`, a file per shell: the options, the texts, the user's printers and templates. | The package's |
| `/usr/lib/md2pdf/bin/` | The command, compiled with `bun build --compile` into one file, and the script that runs WeasyPrint. | The package's |
| `/usr/lib/md2pdf/python/` | A Python of its own with WeasyPrint and fontTools, as Debian's and Ubuntu's are too old for PDF/X. | The package's |
| `/usr/lib/md2pdf/share/` | The bundled templates, examples, printers, colour profiles and messages. | The package's |
| `~/Documents/md2pdf/` | The user's copies of the templates, examples and printers, made at the first run; an upgrade adds new files and never overwrites one. | The user's |
| `~/.local/state/md2pdf/md2pdf.log` | The log: each print, and what WeasyPrint said. | The user's |
| beside the text | The PDF. | The user's |

While a PDF is made, and only then, md2pdf answers HTTP on `127.0.0.1`, on a
port the system picks, under an address no one can guess: WeasyPrint fetches
the page, the template's files and the checked images there, and nothing
else is answered. md2pdf itself opens no other connection, but for `md2pdf font
add`, which a designer runs once to fetch a font; WeasyPrint is let fetch over
HTTP and HTTPS only, and a text's images are files of its folder, an address of
the web refused. `apt remove md2pdf` takes away all that is under `/usr` and
leaves the user's folder.

## How it is checked

- Unit tests check what each module gives for what it is given.
- Integration tests run `md2pdf` on files and read each PDF as a person would,
  with poppler (its text, its fonts, its images, its pages) and veraPDF (PDF/UA
  for the screen; for a printer, PDF/X-4's rules as a validation profile and a
  policy of its own, `test/pdfx/`), so they hold whatever engine prints it.
- The `.deb` is installed, used and removed on clean Debian and Ubuntu by the
  CI.
