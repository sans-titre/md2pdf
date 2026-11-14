# Roadmap

Where Tampon goes, at a high level: each line gets detailed and chosen in a
work session. Tampon and md2web are run the same way: the same `make`
targets, CI, checks and way of testing.

## Now

- **Tests where they matter**: the unit tests pin what the code does today,
  input and output only, so a rework does not break them, as in md2web. Test
  what a person would see break, not lines for the figure. `make unit` counts
  only the files a test loads: `src/printer.ts` (the PDF Chromium prints) and
  `src/compose.ts` are barely covered, `src/bootstrap.ts` not at all;
  `src/server.ts` is the integration tests'.

## Already in place

Strict typing, Biome, license headers checked by `make lint`; unit tests with
coverage, integration tests against the development server; the Debian
package built and tested on clean Debian and Ubuntu by the CI; images and
actions pinned; `make docker list` and `remove`.
