# markdown-it-sup

The `superscript` extension of the shared reader (`reader/`): `^…^`, borrowed
from Pandoc. The reader turns it on or off for each engine
(`reader/commonmark.js`); this plugin only reads the syntax.

It is copied here rather than installed, as the project has no npm
dependency: the engine and the reader run with Node alone, and the file only
changes when it is copied again by hand.

- `markdown-it-sup.mjs`: `index.mjs` from the npm package `markdown-it-sup`,
  renamed, not edited. An ES module with no dependency, which
  `reader/commonmark.js` hands to markdown-it.
- `LICENSE`: its licence (MIT).

The version and the checksums are in the message of the commit that copied
the file (`git log reader/vendor/markdown-it-sup`).

## Updating

Only when a real text needs it, and only for a version that works with the
markdown-it copied next to it. Fetch the package
(`npm pack markdown-it-sup@<version>`), check its integrity against the
registry, copy the same file and the licence, then `make -C dev test` and look
at what the snapshot shows.
