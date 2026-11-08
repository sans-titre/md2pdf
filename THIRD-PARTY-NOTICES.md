# Third-party notices

Tampon itself is licensed under [GPL-3.0-or-later](LICENSE). It includes or
ships the following components, which keep their own licenses.

| Component | Version | License | Used for |
|---|---|---|---|
| [marked](https://github.com/markedjs/marked) | 15.x | MIT | Markdown to HTML |
| [Paged.js](https://pagedjs.org/) | 0.4.3 | MIT | Pagination (`ui/vendor/paged.polyfill.js`) |
| [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) | 1.006 | SIL OFL 1.1 | Default font (`templates/fonts/`) |
| [Bun](https://bun.com) runtime | see `docker/bun-version` | MIT, with LGPL and other components | Embedded in the compiled server of the `.deb` |
| [chrome-headless-shell](https://googlechromelabs.github.io/chrome-for-testing/) | see `scripts/deb/chs-version` | BSD-3-Clause, with third-party components | PDF rendering, bundled in the `.deb` |

Development tools (Biome, TypeScript) are not distributed.

## marked

Copyright (c) 2018+, MarkedJS. Copyright (c) 2011-2018, Christopher Jeffrey.
MIT license, reproduced below.

## Paged.js

Copyright (c) Paged.js contributors. MIT license, reproduced below.

`ui/vendor/paged.polyfill.js` also embeds code under its own notices, which are
kept in the file, for example from the Mozilla Foundation and The Closure
Compiler Authors.

## MIT license

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Atkinson Hyperlegible

Copyright 2020 Braille Institute of America, Inc. Licensed under the SIL Open
Font License 1.1. The full text is in [templates/fonts/OFL.txt](templates/fonts/OFL.txt).

## Bun runtime

`bun build --compile` embeds the Bun runtime in the server binary shipped in the
`.deb`. Bun is MIT-licensed and statically links other libraries, notably
JavaScriptCore and WebKit (LGPL-2) and TinyCC (LGPL-2.1). The complete list is in
<https://bun.com/docs/project/licensing>.

The embedded version is the one pinned in [docker/bun-version](docker/bun-version).
Its source is at <https://github.com/oven-sh/bun>, and the modified WebKit it
uses is at <https://github.com/oven-sh/webkit>.

### Rebuilding with a modified Bun

You are free to replace the LGPL libraries with your own version and relink:

1. Build Bun with your modified libraries, following the instructions in the
   [Bun licensing documentation](https://bun.com/docs/project/licensing).
2. From a checkout of this repository, compile the server with your Bun, as
   [scripts/deb/build-deb-in-container.sh](scripts/deb/build-deb-in-container.sh)
   does:

   ```bash
   bun install --frozen-lockfile
   bun build --compile src/server.ts --outfile tampon
   ```

The `tampon` binary then embeds your Bun runtime. The complete source of Tampon is
available under GPL-3.0-or-later, so nothing else is needed to rebuild it.

## chrome-headless-shell

Built from the Chromium project, under a BSD-3-Clause license, and including
third-party components under their own licenses, some of them LGPL. The
complete notices are installed with the package, in
`/usr/lib/tampon/chrome-headless-shell/LICENSE.headless_shell`. The source is at
<https://chromium.googlesource.com/chromium/src>.
