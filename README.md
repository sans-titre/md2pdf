# md2pdf

[![CI](https://github.com/sans-titre/md2pdf/actions/workflows/ci.yml/badge.svg)](https://github.com/sans-titre/md2pdf/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)

**Unbreakable page layout.** A client writes plain text, a designer shapes the
document; md2pdf makes a PDF for the screen or the printer, and refuses in
plain words whatever the template does not allow.

Today md2pdf is a command, typed in a terminal. The goal is an application
for the client and the designer: one interface over md2pdf and md2web alike,
plugged on these commands, so neither has to type one. What comes next is in
the [roadmap](ROADMAP.md).

## Three roles

- **The client writes.** A text is a plain file, opened with the editor the
  computer already has. They run `md2pdf` on it and get the PDF beside it.
- **The designer makes the template**: the look of a report, a letter, a
  booklet. What the template draws is what a text may hold; nothing else.
- **The engine checks.** It compares the text with its template. What the
  template does not take is refused, in a sentence the client understands,
  with the line.

## An example

The `report` template takes tables and headings down to level 4. The client
writes:

```markdown
| Size | Price |
|---|---:|
| A5 | 12 |

##### A detail
```

The table would be printed, its figures aligned. The heading is refused, and
no PDF is made:

```
prices.md, line 13: a heading of level 5 (#####) is not in this template; its headings go down to level 4 (####). Write this one at level 4 at most, or as a plain paragraph.
```

![A page composed with the report template](docs/screenshots/report.png)

## One Markdown, shared with md2web

md2pdf and [md2web](https://github.com/sans-titre/md2web), its twin for
light websites, read a text with the same brick, the reader: plain Markdown
(CommonMark), with a small layer on top for what a designer declares
(`::: note` boxes, `{…}` modifiers). The same rules, the same refusals in the
same words, the same typography, down to French's non-breaking spaces. A
client learns one way of writing, for their documents and for their site.
Each tool says what it takes, a template its deepest heading, a theme its
blocks; the reader refuses the rest. It is written in md2web and held here as
a git subtree: [the reader](docs/reader.md).

## A PDF checked before it leaves

- **For the screen**, the PDF is accessible: a screen reader can read it.
- **For a printer**, it is in the printer's colours, every font embedded,
  with its bleed. A photo too coarse, or a character no font of the template
  draws, is refused rather than printed badly.

The printer's requirements are a small file written once, or the
`.joboptions` it sends ([printers](printers/README.md)).

## Try it

On Debian 12 or Ubuntu 24.04 (amd64), from the `.deb` of the [latest
release](https://github.com/sans-titre/md2pdf/releases):

```bash
sudo apt install ./md2pdf_*_amd64.deb
md2pdf hello.md
```

md2pdf answers what the text lacks; follow it: [your first
PDF](docs/user.md). Tab completes the options and the names of your
printers, in bash and in zsh. The templates that come with it are `report`, `letter`
(for a window envelope) and `booklet` (an A5 in facing pages). A designer
starts at [making a template](docs/designer.md).

![Two facing pages composed with the booklet template: a dark page, a light box](docs/screenshots/booklet.png)

## For developers

The ideas md2pdf rests on, the bricks a text goes through and what lives on
a machine where it is installed: [architecture](docs/architecture.md).
Templates are CSS ([Paged Media](https://www.w3.org/TR/css-page-3/)),
printed by [WeasyPrint](https://weasyprint.org/); the package carries both,
with a Python of its own.

Between two releases, the CI builds the `.deb` at each push: the
`md2pdf-deb` artifact of the latest [run on
`main`](https://github.com/sans-titre/md2pdf/actions/workflows/ci.yml?query=branch%3Amain).
Development needs only Docker and `make`: [contributing](.github/CONTRIBUTING.md),
the [code of conduct](.github/CODE_OF_CONDUCT.md).

| Variable | Default | Purpose |
|---|---|---|
| `MD2PDF_OUTPUT_DIR` | `~/Documents/md2pdf` | Where your copies of the templates, examples and printers are |
| `MD2PDF_LOG_DIR` | `~/.local/state/md2pdf` | Where `md2pdf` writes `md2pdf.log` |
| `MD2PDF_RENDER_TIMEOUT` | `60000` | Printing timeout, in milliseconds |
| `MD2PDF_WEASYPRINT` | `weasyprint` | Print command, which takes the arguments of `printing/print_pdf.py` |
| `MD2PDF_PYTHON` | `python3` | The Python that carries WeasyPrint, which has fontTools: it merges the files of a font `md2pdf font add` fetches |
| `LC_ALL`, `LC_MESSAGES`, `LANG` | unset | Language of the messages: the first one set (`fr_FR.UTF-8` is French); English when none is |

Something wrong: [open an issue](https://github.com/sans-titre/md2pdf/issues/new/choose)
with the log lines and the text that triggers it.

## License

GPL-3.0-or-later © Baptiste Laporte — Published by apapap, Sans-Titre N°2

The full text is in [LICENSE](LICENSE). Third-party components and their
licenses are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
