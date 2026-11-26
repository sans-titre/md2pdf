# Contributing to Tampon

Thanks for your interest in Tampon. Bug reports, template ideas and pull
requests are welcome.

## Reporting bugs and suggesting features

Open an [issue](https://github.com/sans-titre/tampon/issues/new/choose). For bugs, include your distribution,
the Tampon version (`dpkg -s tampon | grep Version`), the Markdown and template
that trigger the problem, and the relevant lines of
`~/.local/state/tampon/tampon.log`.

To report a security vulnerability, follow [SECURITY.md](SECURITY.md) instead.

Everyone taking part in the project is expected to follow the
[code of conduct](CODE_OF_CONDUCT.md).

## Development setup

You need:

- [Docker](https://docs.docker.com/engine/install/) with the Compose plugin
- `make`
- `curl` and `jq`, used by the integration tests

Node and Bun are not required: everything else runs in containers.

```bash
git clone https://github.com/sans-titre/tampon.git
cd tampon
make up
```

Open <http://localhost:3000/sans-titre.art/tampon>. If port 3000 is taken, for
example by the installed app, use another one with `make up HOST_PORT=3100`.

The source, UI and templates are mounted into the container and the server
restarts when a file changes, so there is no rebuild between edits:

- edit `src/`: the server restarts by itself;
- edit `ui/` or `templates/`: refresh the browser;
- `messages/` and `reader/` are mounted too.

Stop it with `make down`, or run `make dev` to keep the logs in the foreground.
`make pdf MD=examples/field-notes/field-notes.md` composes a file with `md2pdf`,
the command the server does not need, in the same image; the PDF is left beside
the file (and git ignores it under `examples/` and `templates/`); add
`PRINTER=sample` for a PDF for a printer.
`make pdf watch MD=…` composes it again at each save of the file, its images,
a template of `templates/` or, with a printer, the printers' folder, until
Ctrl+C.
See all targets with `make help`.
The image is built on the first `make up`. Rebuild it with `make build` after
changing dependencies (`package.json` or `bun.lock`); `make lock` writes
`bun.lock` again after a change to `package.json`.

### Checks

```bash
make lint         # Biome and the TypeScript type check
make format       # apply Biome fixes
make test         # unit tests, then integration tests
make unit         # unit tests (bun test) and their coverage
make integration  # HTTP tests against the dev server, and md2pdf on the example
```

`make lint` also installs the dependencies into `node_modules/`, which gives
your editor types and autocompletion.

Changes to packaging or to the print pipeline should also pass the Debian
package tests, which CI runs on every push:

```bash
make package test-deb
```

`make try-deb` runs the built package in a clean container so you can try it
from your browser. `make clean` removes built packages, generated PDFs and
`node_modules/`, and keeps the downloaded Python in `dist/cache`. `make docker list`
shows the images Tampon built on this host, and for which clone; `make docker
remove` removes this clone's and the orphans.

### The reader, shared with md2web

`reader/` is the code md2web reads Markdown with, so a text means the same in
both. It is written in md2web and held here as a git subtree: never edit it in
Tampon, change it in md2web, where its tests are, and bring it with

```bash
make subtree pull                 # md2web is ../02-md2web
make subtree pull FROM=<folder>   # md2web is elsewhere
```

The first run adds `reader/`, the next ones bring what is new, squashed to one
commit so Tampon's history stays its own. The target needs md2web's
`reader-split` branch (`make subtree split`, run in md2web) and a clean working
tree. `make lint` and the license-header check leave `reader/` out.
[docs/reader.md](../docs/reader.md) says how Tampon reads a text.

### Tests

One file per module of `src/`, named after it: `test/renderer.test.ts` tests
`src/renderer.ts`. A test gives an input and expects an output; it does not
reach into the inside of a module, so a rework does not break it. A flaw the
code has today is pinned by a test whose name starts with `known flaw:`, so
fixing it shows up.

`make unit` prints the coverage of the files a test loads. Its floor,
`coverageThreshold` in `bunfig.toml`, goes up with the tests and never down; Bun
applies it to each file. `src/server.ts` starts the server as it is imported, so
the integration tests cover it, not the unit tests; `src/cli.ts` runs the command
only when it is the program started, so the unit tests check its arguments and
what it says, and the integration tests its print.

The integration tests compose each template's starter and read the PDF as a
person would: its page format, the title, date and author in it, no font but the
template's (another is a fallback for a character the template's font lacks).
They check the PDF, not how it is printed, so they hold whatever engine
prints it; that is why `src/printer.ts` has no unit test. They read it with
`poppler-utils`, in the app image, and have it validated as an accessible PDF
(PDF/UA) by veraPDF, whose image `docker/verapdf-image` pins. A PDF for a
printer is checked as PDF/X-4 by the rules of `test/pdfx/`: a veraPDF
validation profile, and a policy over the features veraPDF reports.

`md2pdf` is run in the app container on the invented example of `examples/`,
copied into a temporary folder of `output/`: its PDF is named after the file, in
it the header's values and the PNG, accessible (PDF/UA), and replaces one that was
there. A file refused, with an unknown key in its header and an image that is
missing, gets its sentences on stderr and status 1, or one `--json` line each and
nothing else on stdout. The temporary folder is removed after.

A photo too coarse for its size is composed with a copy of the report that shows
a photo as wide as its column, in a user space of the command's own, and read as
a person reads it: told at its line, a warning for the screen with the PDF made
(and the dpi poppler reads in it), a refusal for a printer with the PDF before
it left in place, a printer's own threshold winning. `--printer` is tried the
same way, and `--watch` with a printer composes again when its file is written.

A photo for a printer is drawn in the test (`scripts/dev/draw-photos.py`) and
composed, then read as a person reads it: no RGB image left in the PDF (`pdfimages`
lists them), as many pixels as the file has, veraPDF's PDF/X-4 still passing, its
colours once the page is rendered (`pdftoppm`, read by `scripts/dev/read-colours.py`)
close to the original within a tolerance that tells a colour a profile cannot print
from a conversion lost, a PNG's transparency kept, and a PDF for the screen left in
RGB. These tests also fail when a WeasyPrint update breaks the patch
`printing/print_pdf.py` makes to its raster image, which is why WeasyPrint is
pinned in `docker/weasyprint/`.

A drawing for a printer is drawn in the test (`scripts/dev/draw-drawing.py`) the
same way: its PDF read as text (`scripts/dev/read-pdf.py`) holds no RGB, its blacks
and greys are black ink alone, its gradients are shaded in CMYK, its picture is a CMYK
image with its soft mask, veraPDF's PDF/X-4 still passes, its colours once the page
is rendered (`pdftocairo`: `pdftoppm` leaves out some gradients) are close to the
original, and a PDF for the screen stays in RGB. A drawing of a template written in RGB is
refused for a printer, with its file and line. These tests also fail when a
WeasyPrint update breaks the patches of `printing/print_pdf.py`.

The `booklet` starter is composed the same way, beside its images, and read as a
person reads a booklet, also as PDF/X-4 for a printer: no running head on the cover, each heading of the
contents with the page it is on, a figure's caption, a note called in a box at
the foot of its page, a dark page that is dark (a pixel read with `pdftoppm`)
with its drawing in light lines, neither lost in the dark nor on a light card,
and an accessible PDF.

They also read what a client is told: a text with HTML and an unknown block
is answered with each refusal and its line, and a text with a footnote gives
a PDF whose note is at the foot of its page. `make test-deb` has the compiled
server tell a refusal in English and in French, so the package carries the
reader's catalogs and Tampon's `messages/`, and has the compiled `md2pdf`, with
no server running, compose the example, print a photo and a drawing in a
printer's CMYK (the package's Python carries lcms) and refuse a file.

### Working on templates

A template is a folder of `templates/`: its stylesheet, its fonts, a
`brick.json` saying what its header takes, the `bricks/` declaring the boxes a
text may open with `:::`, and a starter `.md`. Open
<http://localhost:3000/sans-titre.art/tampon/preview/report> to see a template's
PDF, printed from its starter. See [templates/README.md](../templates/README.md).

A text rewritten from one syntax into another must keep every word:
`make same-text OLD=<a.md> NEW=<b.md>` says whether the two hold the same words
once their markup is removed (a header, HTML tags, `:::` fences, an image's alt
and address, a link's address, Markdown's marks), and else shows where they
part. It runs through Bun in Docker, the folder of each file mounted read only.

## Project layout

| Path | Contents |
|---|---|
| `src/` | Server (`server.ts`), command (`cli.ts`), the routes the printer fetches (`routes.ts`), templates and their boxes, what their stylesheets style (`styled.ts`), images and the drawings a box inverts (`drawings.ts`), rendering, printing, configuration, and `same-text.ts`, the comparison of two texts |
| `printing/` | `print_pdf.py`, WeasyPrint run with the protocols it may fetch read as URL schemes, the size each image is printed at measured, and, for a printer, each photo printed in its CMYK |
| `reader/` | md2web's reader, a git subtree: never edited here |
| `messages/` | Tampon's words and sentences for what the reader refuses and what the command says, one file per language |
| `ui/` | Web interface (plain HTML and JavaScript, no build step) |
| `templates/` | Bundled templates, one folder each: CSS Paged Media, fonts, declaration and starter |
| `examples/` | Invented documents, each with its images beside it |
| `printers/` | Printer files, and the guide to writing them |
| `profiles/` | Free CMYK colour profiles, named after their printing condition |
| `test/` | Unit tests |
| `scripts/` | Test, packaging and benchmark scripts |
| `docker/` | Development and build images |

## Pull requests

- Keep each pull request focused on one change.
- Add or update tests for behaviour changes.
- Make sure `make lint test` passes.
- Write commit messages in the imperative mood, following
  [Conventional Commits](https://www.conventionalcommits.org/):
  `fix: keep the letter signature on the last page`.
- New source files start with the license header (see any file in `src/`);
  `make lint` checks it.
- Code, comments and documentation are written in English. Comments explain
  why, not what; prefer clear names over comments.

By contributing, you agree that your contributions are licensed under the
[GPL-3.0-or-later](../LICENSE).

## Releasing

For maintainers. The package version comes from the Git tag, so there is no
version number to bump by hand. Update `CHANGELOG.md`, then push a tag and the
release workflow builds the `.deb`, tests it on clean distributions, and
publishes it with SHA-256 checksums and a build provenance attestation:

```bash
git tag v0.4.0 && git push origin v0.4.0
```

Tags with a suffix such as `v0.4.0-beta.1` are published as pre-releases.
Packages built from untagged commits get a version like `0.4.0+5.gabc1234`.
