# Draft — the text read by md2web's reader

The spec of the jump in `ROADMAP.md` ("Now: the text read by md2web's
reader"): where the reader ends and each engine starts. It carries the
judgment of the jump; once built, its md2web half goes into md2web's
`docs/reader.md`, its Tampon half stays here as how Tampon reads a text, and
the "Draft" goes.

The reader is md2web's `reader/` ([its doc](../../02-md2web/docs/reader.md)):
written there only, held here as a git subtree. Everything below that
changes `reader/` is made in md2web, on a branch of its own, with md2web's
rules and tests; Quattro's snapshot does not move, and every refusal md2web
says today says the same words.

## 1. Extensions, turned on by each engine

**What.** `read`, `inline` and `plain` take `options.extensions`: a list of
names from a closed set the reader knows. Each one is borrowed from an
existing flavour, never invented:

| Name | Syntax | Borrowed from | markdown-it |
| --- | --- | --- | --- |
| `table` | a GFM table | GitHub Flavored Markdown | its own `table` rule |
| `footnote` | `[^1]` and `[^1]: …` | PHP Markdown Extra, Pandoc, GFM | `markdown-it-footnote`, vendored |
| `superscript` | `^…^` | Pandoc | `markdown-it-sup`, vendored |

A name outside the set is the engine's mistake: an `Error`, not a refusal.
md2web turns none on; Tampon turns on all three, in one place of its code.

**Off is refused.** What an engine does not turn on, it refuses, never
reads another way. The reader parses with every extension of the set and
refuses the tokens of each one the engine left off, with the line, as it
refuses HTML: a table in an md2web text is refused rather than shown as
lines of pipes. None of md2web's three sites writes one today, so nothing
they build moves; md2web's tests pin the refusal.

**Footnotes, two places.** `footnote` takes where a note goes:
`{ footnote: "end" }`, a numbered list at the end of the text, as
`markdown-it-footnote` writes it (the web's way), or `"call"`, each note's
text at its call, `<span class="footnote">…</span>`, the way print places
them (LaTeX's `\footnote{…}`, WeasyPrint's `float: footnote`). A plain
`"footnote"` in the list means `"end"`. At its call a note is a line of
inline text, as a `:::` block's line is: a note of several paragraphs, a
list or a quote is refused there, with a sentence that says so. A call with
no note, or a note no call names, is refused in both places.

**How, in short.** One markdown-it per set of extensions, made once and
kept; `settle()` hands the right one on, so `parse`, `render`, `inline` and
`plain` use it. The two plugins sit in `reader/vendor/` beside markdown-it,
their licences with them, checked and covered as markdown-it is.

## 2. Each engine's words

**The need.** The reader's sentences say "theme", "site" and "page", which
are md2web's: Tampon's client has a template and a document.

**What.** The words are held apart from the sentences, as Mozilla Fluent's
terms are (`-brand-name`, written once, used by every message): a catalog
has a `words` entry, `{ "this_theme": "this theme", "this_site": "this
site", "this_page": "this page" }`, and a sentence uses one as any hole,
`{{this_theme}}`. `say` fills the words before the values; they never enter
what is told as data. An engine gives its own `words` in its catalog
folder (`useMessages`); its words win over the reader's, as an
application's translations win over a library's (Django's `LOCALE_PATHS`,
Rails's load path).

The words carry their determiner ("this theme", « ce thème »), so a
language whose words agree in gender writes the whole group: no article is
built from a word.

md2web's words are today's, so its sentences say exactly what they said.
Tampon's: `this_theme` "this template", « ce modèle »; `this_site` "this
template", « ce modèle » (the template declares the `:::` blocks);
`this_page` "this document", « ce document ».

## 3. A text that is no file

**The need.** A refusal names the line by reading the file again from the
disk (`lineOf`). Tampon's client pastes a text: there is no file.

**What.** What `where(at)` gives may carry `text`, the source itself; the
line is then found in it, the disk untouched. `text` only finds the line,
as `at` and `block` do: it is not told as data. md2web gives no `text` and
reads its files as before.

## 4. A reader compiled into one file

**The need.** Tampon's `.deb` runs a server compiled by `bun build
--compile`: one file, no folder beside it. The reader finds its catalogs
from `import.meta.dirname`, which then names no folder on the disk.

**What.** The reader's own catalogs are imported as JSON modules
(`import en from "./messages/en.json" with { type: "json" }`), so a bundler
carries them; the folders an engine adds stay read from the disk. The
boundary test follows: the reader imports its own files, its catalogs
included, and `node:fs` and `node:path`; `refusal.js` alone touches the
disk, for an engine's catalogs and a refusal's line.

## 5. Every refusal of a text at once

**The need.** `read` throws at the first refusal: a text with a `<br>`, a
`<b>` and an unknown `::: box` tells the `<br>` alone. The jump promises the
client every refusal at once.

**What.** `read` and `inline` take `noted`, a list, in their options, as
`header(text, file, keys, noted)` does: each piece of the text (a stretch of
prose, a `:::` block) is read under `noting`, and inside a piece each check
(HTML, an image in a sentence, an extension, a note, a fence) adds its
refusal and goes on. The engine then throws `together(noted)`. Without
`noted`, the first refusal is thrown as today, so md2web reads as it does and
Quattro's snapshot does not move. unified's vfile and markdownlint do the
same: every message of a file, collected, then told.

## 6. In Tampon

- **The subtree.** `reader/` is added once by `git subtree add` from
  md2web's `reader-split` branch, then brought by `make subtree pull`
  (`FROM=../02-md2web` by default), md2web's own command for its sites.
  It is never edited here; `make lint` leaves it out, as `ui/vendor/` is;
  its licence notices (markdown-it and the two plugins, MIT) go into
  `THIRD-PARTY-NOTICES.md`, and `marked`'s out.
- **The reading.** `src/renderer.ts` reads the text with `read(text, {
  extensions: ["table", { footnote: "call" }, "superscript"], where })` and
  joins the blocks' HTML; no declaration yet, so a `:::` block or an
  image's `{…}` is refused as the reader refuses them ("this template has no
  `::: …` block"). An image alone on its line comes back as a block: this
  jump writes it as `<img>` with its alt and caption, as `marked` did; its
  preparation for paper is the print needs' chantier.
- **Where a refusal points.** `where(at)` gives `{ file, at, text }`:
  `file` Tampon's word for the pasted text ("Your text", « Votre texte »),
  from its own catalog `messages/<lang>.json`, which also holds its words.
- **The language.** The system's: the first of `LC_ALL`, `LC_MESSAGES`,
  `LANG` that is set, cut to its language (`fr_FR.UTF-8` → `fr`), handed to
  `speak` once at start; English when none is set or no catalog has it.
- **The client.** A refused text, read with `noted`, answers `400` with `error`, every refusal
  at once, one per line, and `told`, the same as data. The interface shows
  `error` as it shows an error today, its lines kept.
- **Footnotes on paper.** `base.css` gives `.footnote` WeasyPrint's
  `float: footnote`: at the foot of its page, numbered across pages, the
  call and the note's number drawn by `::footnote-call` and
  `::footnote-marker`. The PDF stays PDF/UA, which veraPDF checks.

## 7. The proof

- **Same PDF.** Before `marked` goes, each example (`report.md`,
  `letter.md`) is composed for the screen and for a printer; after, again;
  each page drawn by `pdftoppm` is the same image. A difference is either
  explained (what CommonMark reads otherwise than `marked`) and listed in
  the report, or fixed. Once `marked` is gone this comparison has nothing to
  run against: its result goes in the commit message, not in a test.
- **The refusals.** The integration tests compose a text with a `<br>` and
  an unknown `::: box`, and read the two sentences, each with its line;
  a text with a footnote, and read its note at the foot of its page, the
  PDF still PDF/UA.
- **md2web.** Its `make lint` and `make test`, its snapshot unchanged; unit
  tests for each extension on and off, both places of a footnote, the words,
  `text` in `where`, the catalogs imported.
