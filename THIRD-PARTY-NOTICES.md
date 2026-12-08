# Third-party notices

md2pdf itself is licensed under [GPL-3.0-or-later](LICENSE). It includes or
ships the following components, which keep their own licenses.

| Component | Version | License | Used for |
|---|---|---|---|
| [markdown-it](https://github.com/markdown-it/markdown-it), with [markdown-it-footnote](https://github.com/markdown-it/markdown-it-footnote) and [markdown-it-sup](https://github.com/markdown-it/markdown-it-sup) | vendored in `reader/vendor/` | MIT; markdown-it carries entities (BSD-2-Clause), linkify-it, mdurl, punycode.js and uc.micro (MIT) | Markdown to HTML, in md2web's reader (`reader/`) |
| [basICColor](https://www.basiccolor.de/) printing profiles | 2009 set, as Debian's `icc-profiles-free` ships it | Zlib | CMYK profiles of a printer (`profiles/`) |
| [Source Serif 4](https://github.com/adobe-fonts/source-serif) | 4.005 | SIL OFL 1.1 | Text face of the `report` and `letter` templates (`templates/<name>/fonts/`, one copy in each template) |
| [Source Code Pro](https://github.com/adobe-fonts/source-code-pro) | 2.042 | SIL OFL 1.1 | Monospace font of the three templates, in their `fonts/` folders |
| [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) | 1.006 | SIL OFL 1.1 | Font of the `booklet` template (`templates/booklet/fonts/`) |
| [Bun](https://bun.com) runtime | see `docker/bun-version` | MIT, with LGPL and other components | Embedded in the compiled command of the `.deb` |
| [WeasyPrint](https://weasyprint.org/) and the packages it pulls | see `docker/weasyprint/requirements.txt` | BSD-3-Clause, with packages under their own licenses | PDF rendering, bundled in the `.deb` |
| [Python](https://www.python.org/), built by [python-build-standalone](https://github.com/astral-sh/python-build-standalone) | see `scripts/deb/python.sha256` | PSF-2.0, with libraries under their own licenses | Runs WeasyPrint, bundled in the `.deb` |

Development tools (Biome, TypeScript) are not distributed.

## markdown-it and its plugins

The reader (`reader/`, written in md2web and held here as a git subtree) reads
Markdown with markdown-it, and vendors it with two plugins in
`reader/vendor/`, each with its license file. The `.deb` carries them compiled
into the command, so their notices are reproduced here.

| Component | Copyright | License |
|---|---|---|
| markdown-it | (c) 2014 Vitaly Puzrin, Alex Kocharin | MIT |
| markdown-it-footnote, markdown-it-sup | (c) 2014-2015 Vitaly Puzrin, Alex Kocharin | MIT |
| linkify-it | (c) 2015 Vitaly Puzrin | MIT |
| mdurl | (c) 2015 Vitaly Puzrin, Alex Kocharin; its `parse` is based on Joyent's Node.js `url`, (c) Joyent, Inc. and other Node contributors | MIT |
| punycode.js, uc.micro | (c) Mathias Bynens | MIT |
| entities | (c) Felix Böhm | BSD-2-Clause, reproduced below |

The MIT license of each is reproduced below.

### entities, BSD-2-Clause

Copyright (c) Felix Böhm. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

Redistributions of source code must retain the above copyright notice, this
list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this
list of conditions and the following disclaimer in the documentation and/or
other materials provided with the distribution.

THIS IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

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

## basICColor printing profiles

Copyright (c) 2007-2010, basICColor GmbH. Zlib license, in
[profiles/LICENSE-basICColor.txt](profiles/LICENSE-basICColor.txt). The files
are renamed after their printing condition and otherwise unchanged:
`FOGRA39.icc` is ISO Coated v2, `FOGRA30.icc` ISO Uncoated Yellowish,
`FOGRA43.icc` PSO Coated NPscreen ISO12647, `FOGRA47.icc` PSO Uncoated
ISO12647, from <https://sources.debian.org/src/icc-profiles-free/>.

## Source Serif 4 and Source Code Pro

Copyright 2014 - 2023 Adobe (<http://www.adobe.com/>), with Reserved Font Name
"Source", for Source Serif 4; Copyright 2023 Adobe for Source Code Pro. Licensed
under the SIL Open Font License 1.1. The full text is in
[templates/report/fonts/OFL.txt](templates/report/fonts/OFL.txt), copied in
[templates/letter/fonts/OFL.txt](templates/letter/fonts/OFL.txt) and, with
Atkinson Hyperlegible's, in
[templates/booklet/fonts/OFL.txt](templates/booklet/fonts/OFL.txt).

## Atkinson Hyperlegible

Copyright 2020 Braille Institute of America, Inc. Licensed under the SIL Open
Font License 1.1. The full text is in [templates/booklet/fonts/OFL.txt](templates/booklet/fonts/OFL.txt).

## Bun runtime

`bun build --compile` embeds the Bun runtime in the command binary shipped in the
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
2. From a checkout of this repository, compile the command with your Bun, as
   [scripts/deb/build-deb-in-container.sh](scripts/deb/build-deb-in-container.sh)
   does:

   ```bash
   bun install --frozen-lockfile
   bun build --compile src/cli.ts --outfile md2pdf
   ```

The `md2pdf` binary then embeds your Bun runtime. The complete source of md2pdf is
available under GPL-3.0-or-later, so nothing else is needed to rebuild it.

## WeasyPrint

Copyright (c) 2011-2021, Simon Sapin and contributors. BSD-3-Clause license.
The `.deb` installs it with the packages it pulls, each with its license file
in its `*.dist-info/licenses/` folder under
`/usr/lib/md2pdf/python/lib/python3.*/site-packages/`:

| Package | License |
|---|---|
| WeasyPrint, pydyf, tinycss2, cssselect2, webencodings, pycparser | BSD-3-Clause |
| tinyhtml5, fonttools, brotli, pip | MIT |
| cffi | MIT-0 |
| Pillow | MIT-CMU; its wheel bundles image libraries (libjpeg, libpng, libtiff, libwebp, libavif, openjpeg, lcms2, freetype, harfbuzz, zstd, xz, libxcb) under their own licenses |
| zopfli | Apache-2.0 |
| Pyphen | GPL-2.0-or-later, LGPL-2.1-or-later or MPL-1.1, at your choice |

The source of each is on <https://pypi.org>, at the version pinned in
[docker/weasyprint/requirements.txt](docker/weasyprint/requirements.txt).

## Python

CPython is under the PSF License 2.0. The `.deb` ships the build of
python-build-standalone pinned in [scripts/deb/python.sha256](scripts/deb/python.sha256),
which links libraries under their own licenses (OpenSSL, libffi, SQLite, zlib,
bzip2, xz and others), listed in its documentation. CPython's notices are
installed in `/usr/lib/md2pdf/python/lib/python3.*/LICENSE.txt`.
