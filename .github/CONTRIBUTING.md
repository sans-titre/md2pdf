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
- edit `ui/` or `templates/`: refresh the browser.

Stop it with `make down`, or run `make dev` to keep the logs in the foreground.
See all targets with `make help`.
The image is built on the first `make up`. Rebuild it with `make build` after
changing dependencies (`package.json` or `bun.lock`).

### Checks

```bash
make lint         # Biome and the TypeScript type check
make format       # apply Biome fixes
make test         # unit tests, then integration tests
make unit         # unit tests (bun test) and their coverage
make integration  # HTTP tests against the dev server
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

### Tests

One file per module of `src/`, named after it: `test/renderer.test.ts` tests
`src/renderer.ts`. A test gives an input and expects an output; it does not
reach into the inside of a module, so a rework does not break it. A flaw the
code has today is pinned by a test whose name starts with `known flaw:`, so
fixing it shows up.

`make unit` prints the coverage of the files a test loads. Its floor,
`coverageThreshold` in `bunfig.toml`, goes up with the tests and never down; Bun
applies it to each file. `src/server.ts` starts the server as it is imported, so
the integration tests cover it, not the unit tests.

The integration tests compose each example and read the PDF as a person
would: its page format, the title, date and author in it, no font but the
template's (another is a fallback for a character the template's font lacks).
They check the PDF, not how it is printed, so they hold whatever engine
prints it; that is why `src/printer.ts` has no unit test. They read it with
`poppler-utils`, in the app image, and have it validated as an accessible PDF
(PDF/UA) by veraPDF, whose image `docker/verapdf-image` pins. A PDF for a
printer is checked as PDF/X-4 by the rules of `test/pdfx/`: a veraPDF
validation profile, and a policy over the features veraPDF reports.

### Working on templates

Open <http://localhost:3000/sans-titre.art/tampon/preview/report> to see a
template's PDF, printed from its example. See
[templates/README.md](../templates/README.md).

## Project layout

| Path | Contents |
|---|---|
| `src/` | Server (`server.ts`), rendering, printing and configuration |
| `ui/` | Web interface (plain HTML and JavaScript, no build step) |
| `templates/` | Bundled CSS Paged Media templates and fonts |
| `examples/` | Sample Markdown documents |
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
