# Tampon

[![CI](https://github.com/sans-titre/tampon/actions/workflows/ci.yml/badge.svg)](https://github.com/sans-titre/tampon/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)

Tampon turns Markdown into print-ready PDFs. Paste your text, pick a template,
get a typeset document with running headers, page numbers and proper
hyphenation.

Templates are plain CSS ([Paged Media](https://www.w3.org/TR/css-page-3/)),
rendered by [Paged.js](https://pagedjs.org/) in a headless Chromium.

## Install

Tampon ships as a self-contained Debian package: the server and the rendering
engine are bundled, so there is no browser or runtime to install.

**Requirements:** Linux on amd64. Tampon is tested on Debian 12 and
Ubuntu 24.04; other platforms are not supported yet.

Download the `.deb` from the [latest release](https://github.com/sans-titre/tampon/releases), then:

```bash
sudo apt install ./tampon_*_amd64.deb
tampon
```

Tampon opens in your browser and is also listed in the desktop application
menu. Launching it again reopens the running instance.

To update, install the newer `.deb` the same way. To remove Tampon:

```bash
sudo apt remove tampon
```

Your documents and templates in `~/Documents/Tampon/` are never deleted.

## Usage

1. Write or paste Markdown.
2. Fill in the title, date and author, and pick a template.
3. Click **Compose**.

The PDF opens in a new tab and is saved to `~/Documents/Tampon/`.

![The Tampon interface](docs/screenshots/interface.png)

The bundled templates and examples are copied to `~/Documents/Tampon/templates/`
and `~/Documents/Tampon/examples/` on first launch. Edit them freely: upgrades
add new files but never overwrite yours. See [templates/README.md](templates/README.md)
to customise a template or create your own.

### Templates

| Template | Description |
|---|---|
| `report` | Multi-page document with a header (name, title, date), a footer (page numbers, author) and an H1–H3 hierarchy. |
| `letter` | Letter layout: the first paragraph (place and date) is right-aligned, the last one (signature) left-aligned. |

![A page composed with the report template](docs/screenshots/report.png)

## Troubleshooting

**Nothing opens in the browser.** Tampon listens on the first free port from
3000 and logs its address. Read the last lines of `~/.local/state/tampon/tampon.log`.

**Composing fails or times out.** The same log contains the error and the
output of the rendering engine. Very long documents may need more time: set
`TAMPON_RENDER_TIMEOUT` (see [Configuration](#configuration)).

**Something else is wrong.** [Open an issue](https://github.com/sans-titre/tampon/issues/new/choose)
with the log lines and the Markdown that triggers it.

## How it works

```mermaid
flowchart LR
    Browser -->|POST /compose| Server[server.ts]
    Server --> Renderer["renderer.ts<br>Markdown → HTML"]
    Renderer --> Printer["printer.ts<br>Chrome DevTools Protocol"]
    Printer --> Chromium["chrome-headless-shell<br>Paged.js → PDF"]
    Chromium --> Output[(~/Documents/Tampon)]
```

- `renderer.ts` converts Markdown to HTML with [marked](https://marked.js.org/)
  and adds the running header and footer elements.
- `compose.ts` serves that page in memory, asks `printer.ts` to print it, and
  returns the PDF file name.
- `printer.ts` drives Chromium over the DevTools Protocol: it waits for Paged.js
  to finish paginating, then calls `Page.printToPDF`.

There is no Puppeteer or pagedjs-cli, so the whole server compiles to a single
binary with `bun build --compile`.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | first free port from 3000 | HTTP port |
| `TAMPON_HOST` | `127.0.0.1` | Listening address. Requests must still use `localhost`, `127.0.0.1` or `[::1]` as host name. |
| `TAMPON_OUTPUT_DIR` | `~/Documents/Tampon` | Where PDFs are saved |
| `TAMPON_LOG_DIR` | `~/.local/state/tampon` | Where `tampon.log` is written |
| `TAMPON_RENDER_TIMEOUT` | `60000` | Pagination timeout, in milliseconds |
| `TAMPON_NO_BROWSER` | unset | Do not open a browser on startup |
| `CHROMIUM_PATH` | `/usr/bin/chromium` | Chromium or chrome-headless-shell binary |

## Contributing

Development needs only Docker and `make`. See [CONTRIBUTING.md](.github/CONTRIBUTING.md)
for the setup and workflow, and the [code of conduct](.github/CODE_OF_CONDUCT.md).

## License

GPL-3.0-or-later © Baptiste Laporte — Published by apapap, Sans-Titre N°2

The full text is in [LICENSE](LICENSE). Third-party components and their
licenses are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
