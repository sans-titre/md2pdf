# markdown-it-footnote

The `footnote` extension of the shared reader (`reader/`): `[^1]` and
`[^1]: …`, borrowed from PHP Markdown Extra, Pandoc and GFM. The reader turns
it on or off for each engine, and writes a note where the engine asks for it
(`reader/commonmark.js`); this plugin only reads the syntax.

It is copied here rather than installed, as the project has no npm
dependency: the engine and the reader run with Node alone, and the file only
changes when it is copied again by hand.

- `markdown-it-footnote.mjs`: `index.mjs` from the npm package
  `markdown-it-footnote`, renamed, not edited. An ES module with no
  dependency, which `reader/commonmark.js` hands to markdown-it.
- `LICENSE`: its licence (MIT).

The version and the checksums are in the message of the commit that copied
the file (`git log reader/vendor/markdown-it-footnote`).

## Updating

Only when a real text needs it, and only for a version that works with the
markdown-it copied next to it. Fetch the package
(`npm pack markdown-it-footnote@<version>`), check its integrity against the
registry, copy the same file and the licence, then `make -C dev test` and look
at what the snapshot shows.
