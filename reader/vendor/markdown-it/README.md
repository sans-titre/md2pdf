# markdown-it

The CommonMark reader of the shared reader (`reader/`): the base of the
Markdown is read by a library that follows the spec, the reader only adds its
own layer on top.

It is copied here rather than installed, as the project has no npm
dependency: the engine and the reader run with Node alone, and the file only
changes when it is copied again by hand.

- `markdown-it.js`: `dist/browser/markdown-it.umd.min.js` from the npm package
  `markdown-it`, renamed, not edited. It bundles its own dependencies
  (`entities`, `linkify-it`, `mdurl`, `punycode.js`, `uc.micro`).
- `markdown-it.d.ts`, `markdown-it.d.mts`: its type declarations,
  `dist/markdown-it.d.cts` (renamed, so that the type check reads it instead
  of the bundle) and `dist/markdown-it.d.mts`, not edited.
- `LICENSE`, `LICENSE.*`: the licences of markdown-it and of what it bundles.

The version and the checksums are in the message of the commit that copied
the file (`git log reader/vendor/markdown-it`).

## Updating

Only when a real text needs it: a reading that breaks a page, seen with
`make -C dev snapshot`, in md2web's repository. Fetch the package
(`npm pack markdown-it@<version>`), check its integrity against the registry,
copy the same files and the licences, then `make -C dev test` and look at
what the snapshot shows.
