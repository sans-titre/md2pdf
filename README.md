# Tampon

[![CI](https://github.com/sans-titre/md2pdf/actions/workflows/ci.yml/badge.svg)](https://github.com/sans-titre/md2pdf/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)

Tampon turns Markdown into print-ready PDFs. Paste your text, pick a template,
get a typeset document with running headers, page numbers and proper
hyphenation. Or write a `.md` file and run `md2pdf` on it.

Templates are plain CSS ([Paged Media](https://www.w3.org/TR/css-page-3/)),
rendered by [WeasyPrint](https://weasyprint.org/).

## Install

Tampon ships as a self-contained Debian package: the server and the rendering
engine are bundled, so there is no browser or runtime to install.

**Requirements:** Linux on amd64. Tampon is tested on Debian 12 and
Ubuntu 24.04; other platforms are not supported yet.

Download the `.deb` from the [latest release](https://github.com/sans-titre/md2pdf/releases).
Before the first one, the CI builds it at each push: open the latest
[run on `main`](https://github.com/sans-titre/md2pdf/actions/workflows/ci.yml?query=branch%3Amain),
download its `tampon-deb` artifact and unzip it. Then:

```bash
sudo apt install ./tampon_*_amd64.deb
tampon
```

Tampon opens in your browser and is also listed in the desktop application
menu. Launching it again reopens the running instance. The package installs
`md2pdf` too, which needs no Tampon running (see [Usage](#from-a-file-md2pdf)).
To try it on your own text, follow [docs/try.md](docs/try.md).

To update, install the newer `.deb` the same way. To remove Tampon:

```bash
sudo apt remove tampon
```

Your documents and templates in `~/Documents/Tampon/` are never deleted.

## Usage

### In the interface

1. Write or paste Markdown.
2. Fill in the title (required: it names the PDF for screen readers), the date
   and the author, and pick a template.
3. Click **Compose**.

The PDF opens in a new tab and is saved to `~/Documents/Tampon/`.

Tampon reads CommonMark: paragraphs, lists, emphasis, images and the headings
`#` to `###`, which every template takes. Beyond them a text may hold what its
template's stylesheet styles: headings down to `######`, tables, footnotes
(`[^1]`) and superscripts (`^2^`). A footnote is printed at the foot of its
page. HTML is not Markdown: Tampon refuses it, and anything else it does not
take (a table the template does not style, say), telling you every
refusal at once with the line it is on, in your system's language (English or
French).

An image is a file beside a text written in a `.md` file, in its folder or below
it, as SVG, PNG or JPEG. A text pasted into the interface has no folder, so an
image in it is refused.

![The Tampon interface](docs/screenshots/interface.png)

The bundled templates and examples are copied to `~/Documents/Tampon/templates/`
and `~/Documents/Tampon/examples/` on first launch. A template is a folder with
its stylesheet, its fonts, the keys its header takes and a starter document;
`examples/` holds a document with images beside it. Edit them freely: upgrades
add new files but never overwrite yours. See [templates/README.md](templates/README.md)
to customise a template or create your own.

### From a file: `md2pdf`

`md2pdf` composes a `.md` file into the PDF beside it, named after it, and
needs no Tampon running:

```bash
md2pdf memo.md                   # writes memo.pdf, replacing the one that is there
md2pdf --printer sample memo.md  # the same, for a printer (see Printers)
```

The file is the whole source. Its header names the template and gives what that
template asks for, and its images are files beside it, in its folder or below.
Each template comes with a starter, a `.md` whose header shows its keys
(`~/Documents/Tampon/templates/report/report.md`), and `~/Documents/Tampon/examples/`
holds a document with images beside it. A key the template does not take is
refused, with the list of those it takes.

It tells you, in your system's language:

| It ends | What it says | Exit status |
|---|---|---|
| done | the PDF's path, on stdout | 0 |
| done, a photo too coarse | the PDF's path, on stdout, and on stderr the photo's line | 0 |
| your text is refused, or a photo is too coarse for a printer | every refusal on stderr, one per line, with its line | 1 |
| a template has a fault | the sentence for its designer, on stderr | 1 |
| the printer is not there, or its file is wrong | a sentence on stderr | 1 |
| the file is not there, or the print fails | a sentence on stderr, and the log has more | 1 |
| no file, or a wrong use | the usage, on stderr | 2 |

`md2pdf memo.md --json` tells the same as data, for an interface to read: one
JSON object per line on stdout, as md2web's `--json` does. Each refusal is a
`refusal` line (`id`, `file`, `line`, `values`, `text`), each warning a
`warning` line of the same shape, and a PDF made ends on a `done` line whose
`values.file` is its path. Nothing else is on stdout. The lines carry
`"format": 0`, which promises nothing yet.

A photo is told when it is printed too coarse for its size, at its line: you
give a file with more pixels. The size it is printed at is the one
the template gives it on the page, so a photo is measured once the pages are
laid out. Under 150 dpi, the PDF for the screen (which is also the one printed
at home) is made and the photo warned of; the PDF for a printer is refused,
and the one before it stays. A printer may ask for more or for less, in its
file ([printers/README.md](printers/README.md)), and its word wins. The line
is a `warning` or a `refusal` with the id `image-resolution` and the values
`src`, `dpi` and `threshold`. The interface writes it to its log.

`md2pdf --watch memo.md` is the preview while you write: it makes the PDF,
then makes it again each time you save the text, one of its images, its
template or, with `--printer`, the printers' folder, until Ctrl+C. Open `memo.pdf` in a reader that reloads a file when
it changes (GNOME's Document Viewer, Okular, Zathura) and keep it beside your
editor. A refusal is told in the terminal and the PDF before it stays.

In development, `make pdf MD=examples/field-notes/field-notes.md` runs it in the
app container and leaves the PDF beside the file (`PRINTER=sample` makes it for
a printer). `make same-text OLD=<a.md>
NEW=<b.md>` says whether two texts hold the same words once their markup is
removed, for a text rewritten from one syntax into another.

### Templates

Each is a folder of `templates/`, named after it.

| Template | Description |
|---|---|
| `report` | Multi-page document with a header (name, title, date), a footer (page numbers, author) and an H1–H4 hierarchy. |
| `letter` | Letter layout: the first paragraph (place and date) is right-aligned, the last one (signature) left-aligned. |
| `booklet` | An example booklet: a cover, a contents with its page numbers, chapters opening a page, a running head and foot, and boxes for notes, steps in the light and in the dark, error sheets and a form. Written in a file, with figures beside it. |

![A page composed with the report template](docs/screenshots/report.png)

### Printers

A PDF is for the screen unless you name a printer: then it is PDF/X-4, in the
printer's colour profile, with its bleed. A printer's requirements are a small
file in `~/Documents/Tampon/printers/`, or the `.joboptions` the printer sends;
see [printers/README.md](printers/README.md). The interface does not offer
printers yet: `POST /compose` takes one as `printer`, and `md2pdf --printer
<name> memo.md` makes a file's PDF for one, `<name>` being the file's name
without its extension (`sample` for `sample.txt`).

The photos of a text (PNG, JPEG) are printed in the printer's colour profile
too: each is converted as the PDF is made, from the profile it carries or else
sRGB, with its pixels and its transparency kept. Your file is never touched, a
PDF for the screen keeps its RGB, and an image already in CMYK is left as it
is.

The drawings (SVG) of a text are printed in the printer's colours too: each
colour a drawing writes (a fill, a stroke, the stops of a gradient, the black of
a shape that sets no colour) is converted, its opacity kept, and so is a
picture a drawing holds inside itself. A grey, black included, goes to black
ink alone, as a printer expects of a line or a letter. The images a template's
stylesheet draws (a background) are not converted: they are the designer's, and
a drawing of the template written in RGB is refused for a printer.

## Troubleshooting

**Nothing opens in the browser.** Tampon listens on the first free port from
3000 and logs its address. Read the last lines of `~/.local/state/tampon/tampon.log`.

**Composing fails or times out.** The same log contains the error and the
output of the rendering engine. Very long documents may need more time: set
`TAMPON_RENDER_TIMEOUT` (see [Configuration](#configuration)).

**Something else is wrong.** [Open an issue](https://github.com/sans-titre/md2pdf/issues/new/choose)
with the log lines and the Markdown that triggers it.

## How it works

```mermaid
flowchart LR
    Browser -->|POST /compose| Server[server.ts]
    Shell -->|md2pdf file.md| Command[cli.ts]
    Server --> Renderer["renderer.ts<br>Markdown → HTML"]
    Command --> Renderer
    Renderer --> Printer["printer.ts"]
    Printer --> WeasyPrint["WeasyPrint<br>HTML + CSS → PDF"]
    WeasyPrint --> Output[(the PDF)]
```

- `renderer.ts` reads the Markdown with the reader it shares with md2web
  (`reader/`, built on [markdown-it](https://github.com/markdown-it/markdown-it)),
  which refuses what Tampon does not take, and writes each value of the header
  its template declares (`template.ts` reads the template's folder, its boxes
  included) as a running element; `images.ts` checks the images a file names.
- `compose.ts` holds that page and its images in memory, asks `printer.ts` to
  print it, and returns the PDF.
- `printer.ts` runs WeasyPrint, which fetches the page, the template's files and
  the images from the routes of `routes.ts`, over HTTP only, and writes the PDF.
  Only the images checked for that page are answered, never a path of the disk.
  WeasyPrint runs through `printing/print_pdf.py`, which lets it fetch over
  HTTP and take the `data:` pictures a drawing carries inside itself, and
  nothing else: WeasyPrint's own option refuses every `data:`. It also
  writes, from the one layout the PDF is made from, the pixels and the printed
  size of each photo, which `resolution.ts` compares with the threshold. For a
  printer it also prints each photo of the text in the printer's CMYK, which
  WeasyPrint cannot do alone, so it patches WeasyPrint's raster image, and
  each colour of a drawing, which WeasyPrint reads as the printer's CMYK, with
  its gradients, which WeasyPrint drops when they are in CMYK, patched too.
- `cli.ts` is the command: it serves those routes on a port the system picks for
  the time of a print, composes the file beside itself, and tells a refusal as
  sentences or as `--json` lines. Its own sentences are in `messages/`.

The server and the command each compile to a single binary with
`bun build --compile`; the `.deb` ships them with WeasyPrint and a Python of its
own.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | first free port from 3000 | HTTP port |
| `TAMPON_HOST` | `127.0.0.1` | Listening address. Requests must still use `localhost`, `127.0.0.1` or `[::1]` as host name. |
| `TAMPON_OUTPUT_DIR` | `~/Documents/Tampon` | Where the interface saves PDFs, and your copies of the templates (`md2pdf` writes its PDF beside the file) |
| `TAMPON_LOG_DIR` | `~/.local/state/tampon` | Where `tampon.log` is written, by the server and by `md2pdf` |
| `TAMPON_RENDER_TIMEOUT` | `60000` | Printing timeout, in milliseconds |
| `TAMPON_NO_BROWSER` | unset | Do not open a browser on startup |
| `TAMPON_WEASYPRINT` | `weasyprint` | Print command, which takes the arguments of `printing/print_pdf.py`, as the package and the development image set it |
| `LC_ALL`, `LC_MESSAGES`, `LANG` | unset | Language of the messages about your text: the first one set, cut to its language (`fr_FR.UTF-8` is French). English when none is set. |

## Contributing

Development needs only Docker and `make`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md)
for the setup and workflow, and the [code of conduct](.github/CODE_OF_CONDUCT.md).

## License

GPL-3.0-or-later © Baptiste Laporte — Published by apapap, Sans-Titre N°2

The full text is in [LICENSE](LICENSE). Third-party components and their
licenses are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
