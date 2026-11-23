# Draft — The booklet

The design of the ROADMAP's jump "the booklet": Sans Titre's booklets, a `.md`
with no HTML, the `livret` template, one `md2pdf` command. What decides above
this page: `00-foundations/md.md`, `md2pdf.md`, `pdf.md`, then `ROADMAP.md`.
This draft becomes the docs (`templates/README.md`, `docs/reader.md`,
`README.md`) as the jump lands, then goes.

## Boxes, declared by a template

The reader (`reader/`, md2web's) reads a `::: name` … `:::` box whose kind is
`box`: its lines are Markdown, read as the text is, and come back as
`{ brick, blocks, values, modifiers }`, `blocks` as `read` gives them. The
text's notes work in it; a box inside a box is refused.

A template declares its boxes in `templates/<name>/bricks/<box>/brick.json`:

```json
{ "text": "markdown" }
```

- `"text": "markdown"` (md2web's type, the text under the header in md2web)
  makes the brick a box. It is the only field a box takes in this jump, with
  `contents` below; anything else is the designer's error, said as such.
- `"contents": [1, 2]`: this box is a table of contents; the heading levels
  it lists.
- No `bricks/`: the template has no box, as today, and `:::` is refused as
  today.
- The engine writes a box as `<div class="<name>">…its blocks…</div>`, the
  fence's own classes after the name. No `.html` in this jump: the designer
  styles the `div`.

## Figures

An image alone on its line with a caption is a figure:

```html
<figure><img src="…" alt="…"><figcaption>the caption, inline HTML</figcaption></figure>
```

An image with no caption stays `<p><img …></p>`. An image in a box is checked
and served as any other (its folder, its format, its bytes). The caption is
the client's words, numbering included ("Figure 1 : …"): the engine numbers
nothing.

## The contents

- Every heading of the text gets an id, `h-1`, `h-2`… in the order of the
  text, so a link can point to it.
- A box whose brick declares `contents` is followed, inside its `div`, after
  its own blocks (its title as the client writes it, `# Sommaire`), by
  `<nav><ol><li class="level-<n>"><a href="#h-…">heading</a></li>…</ol></nav>`:
  the headings of the levels it lists that come **after** the box, so a cover
  before it is left out. A heading keeps its inline HTML (emphasis).
- The page numbers are the template's: `target-counter(attr(href), page)`,
  which WeasyPrint draws. The engine writes no number and no word.
- A second contents box lists the same; none, none.

## The `livret` template

Sans Titre's booklet, the first `templates/livret/`, nothing in it the
memo's own. Ported to WeasyPrint from the booklet's old stylesheet (outside
the repository: `~/Documents/Tampon/gabarits/gabarit-parcours-photographique.css`,
read only). Its header:

```json
{ "title": "text", "collection": "text", "lang": "text" }
```

`collection` is the series a booklet belongs to, shown in its footer.

What it draws, as WeasyPrint can (tried in Docker before this jump):

- **The cover**: a `couverture` box, first in the text, on the first page,
  which has no running head nor footer; the brand "Sans-Titre n°2" is the
  template's.
- **The contents**: a `sommaire` box, `"contents": [1, 2]`, its numbers
  right-aligned (`leader(' ')`).
- **Chapters**: a level-1 heading opens a page, with the bar above it.
- **Running head**: the brand and the title; **footer**: the collection and
  "page / pages".
- **Boxes**: `note` (small text, a rule), `lumiere` (its pages marked by a
  white circle in the top right margin), `nuit` (its pages black, the text
  white, the black circle), `fiches` (error sheets: a paragraph opening on
  bold words shows them as a label in a column of their own), `formulaire`
  (a form: each list item a line to fill in; an emphasised word sits at the
  line's end, a unit; a bold word is a box to tick).
- **A figure on a `nuit` page** sits on a light card: WeasyPrint draws no CSS
  `filter`, nor `mix-blend-mode`, nor a page's CSS inside an SVG, so a black
  drawing cannot be turned white.
- Colours in CMYK, `device-cmyk()`, as the other templates; fonts its own
  (Atkinson Hyperlegible, copied into its folder).
- Its starter `livret.md`: an invented booklet using every box, a figure (an
  SVG and a PNG of its own, invented), a note in a box, a contents.

## The memo's syntax, from the v1.1

What the rewrite changes, and only that (the text stays word for word):

| v1.1 | v1.2 |
| --- | --- |
| no header | `template: livret`, `title:`, `collection: Parcours photographique`, `lang: fr` |
| `<div class="couverture">` … `</div>` | `::: couverture` … `:::` |
| `<nav class="sommaire">` … `</nav>` | `::: sommaire` … `:::` |
| `<div class="note">`, `lumiere`, `nuit`, `fiches`, `formulaire` | `::: note` … `:::`, and so on |
| `<figure><img src="S" alt="A"><figcaption>C</figcaption></figure>` | `![A](S "C")` |
| `<span class="unite">min</span>` | `*min*` |
| `<p class="cases"><span>Exploitable</span> <span>Non exploitable</span></p>` | `**Exploitable** **Non exploitable**` |
| `<script>` … `</script>` | nothing: it is no text, the contents does its work |

## `make same-text`

`make same-text OLD=<a.md> NEW=<b.md>`: says whether two texts are the same
words once their markup is removed, and else shows the first place they part.
The markup removed: a `---` header, `<script>` and `<style>` with what they
hold, HTML tags (their text kept, their attributes dropped, an `alt`
included), `:::` fence lines, an image's alt and address (its caption kept), a
link's address (its text kept), Markdown's marks (`#`, `*`, `_`, list
markers, a table's pipes and its rule line, `\` escapes), HTML entities
decoded; then the words compared, whitespace aside. A module of its own with
its unit tests on invented texts; the target runs it through Bun, as the
others do.

## Tests

- Unit, input and output: a box read and written with its classes; a box's
  images checked; a figure and a captionless image; heading ids; the contents
  (levels, after the box only, inline HTML kept, links); the bricks'
  declaration faults; `same-text` (same words through each markup, a word
  changed found).
- Integration, as a person reads the PDF: `md2pdf` on the `livret` starter:
  page 1 has no running head, the contents lists the headings with their
  page numbers (`pdftotext`), a figure's caption is there, the note in a box
  is at the foot of its page, the dark page is dark (a pixel read with
  `pdftoppm`), veraPDF's PDF/UA.
- By hand, outside the repository: the memo's v1.2 written, `make same-text`
  against the v1.1, its PDF made by `md2pdf` and compared page by page with
  the v1.1's.
