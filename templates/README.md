# Templates

For the designer, once a first template is made: the reference of what a
template holds. To make one, start with [the designer's guide](../docs/designer.md).

A template is a folder: the stylesheet that decides how a PDF looks, with
everything it needs and the list of what a document gives it. The folders in
this one are yours to edit: changes apply to the next document you compose.

## What a template is

```
templates/report/
  report.css     the stylesheet: the page, the colours, the running heads
  brick.json     the keys a document's header gives it, each with its type
  bricks/        the boxes a text may open with ":::", a folder each (optional)
  report.md      the starter: a document whose header gives every key
  tokens.css     what report.css imports, from this folder only
  base.css
  fonts/         its fonts, with their licence
```

A folder with a `brick.json` and a `<name>.css` is a template, and shows up in
the template menu as `<name>`. Anything else in this folder is left aside.
There is nothing to register, and nothing outside the folder: `tokens.css`,
`base.css` and the fonts are copied into each template, so a template is shared
by copying its folder.

A format is a template too: an A4 letter and an A5 letter are two folders.

`base.css` is optional: `report` and `letter` build on it, `booklet` draws its own
page and brings `tokens.css` alone. Copy whichever folder is nearest to what
you want.

## Creating a template

1. Copy a folder, for example `report/`, and rename the copy and its files:
   `poster/`, `poster.css`, `poster.md`.
2. Edit it. It appears in the menu without restarting md2pdf.
3. Write its starter, `poster.md`, so a client learns from it what the header
   takes.

Templates are written in [CSS Paged Media](https://www.w3.org/TR/css-page-3/)
and rendered by [WeasyPrint](https://doc.courtbouillon.org/weasyprint/stable/),
whose documentation lists the CSS it supports.

## What the header gives: `brick.json`

```json
{ "title": "text", "date": "text", "author": "text" }
```

The keys a document's header may hold, each with its type, in the order the
template wants them. A document gives every one of them: a key missing is
refused, and so is a key the template does not declare, with the list of those
it takes.

- The types are md2web's. md2pdf takes two: `text`, the value as written, and
  `date`, a year or a year and a month (`2026`, `2026-06`), shown as written.
- `title` is required, as `text`: an accessible PDF names its document.
- `lang`, when declared, is the language of the document, which hyphenation,
  the PDF's language and the engine's typography follow (its quotes and
  apostrophes; in French, the non-breaking spaces before `; : ! ?`, inside
  « », after a number): its value
  is a language tag (`fr`, `en-GB`). Without it the document is in English.
- `template` is the engine's own key, which names the template, and is never
  declared.

A declaration that does not hold is the designer's error: the client is told
the template has a fault, and which.

## The header, and the starter

A document starts with its header, which names the template and gives what it
declares. The starter is the model of one:

```markdown
---
template: report
title: Field notes
date: June 2026
author: Jane Doe
lang: en
---

# Field notes
```

A test reads each bundled template's starter against its declaration: it gives
every key and is read without a refusal. To see your template while you make
it, run `md2pdf --watch <name>.md` in its folder and open `<name>.pdf` in a PDF
reader that reloads it (GNOME's Document Viewer, Okular, Zathura): each save of
the stylesheet, the starter or an image makes it again.

## Boxes: `bricks/`

A text opens a box with `::: name` … `:::`, which holds Markdown: paragraphs,
headings, lists, tables, images and the text's notes. The template declares
each box it accepts: a folder of `bricks/`, named as the text names the box
(lowercase letters, digits and dashes), with its own `brick.json`:

```
templates/booklet/bricks/note/brick.json
```

```json
{ "text": "markdown" }
```

- `"text": "markdown"` is what a box declares, md2web's type for the text under
  a header. It is the only text a box holds, and with `contents` and `drawings`
  below the only fields a `brick.json` of a box takes.
- A box holds no other box: a `:::` opened inside one is refused, with its line.
- A template with no `bricks/` has no box, and a `:::` is refused saying so.
  A name the template does not declare is refused with the list of those it
  does. A fence's `{…}` option is refused too: a template cannot declare any yet.
- Everything else is the designer's error, told with the file: a `brick.json`
  that is missing or no object, a field a box does not take, a name with
  capitals or spaces.

The engine writes the box as a `div` of its name, then the fence's own classes
(none yet), around its blocks as the text's are written. There is no HTML to
bring: style the `div` and what it holds.

```html
<div class="note">
<p>A <em>small</em> note.</p>
</div>
```

## Drawings for a dark page

A box whose `brick.json` declares `"drawings": "inverted"` has its SVG drawings
printed in inverted colours, for a box drawn on a dark page:

```json
{ "text": "markdown", "drawings": "inverted" }
```

The engine serves each drawing of the box with its colours turned as CSS's
`filter: invert(1) hue-rotate(180deg)` would draw them, which WeasyPrint does
not draw: black is white, white is black, and a hue stays itself, a red arrow
red. It turns the colours the SVG writes (`fill`, `stroke`, `stop-color`… as
attributes or in its styles), and what it leaves in the default black. A PNG or
a JPEG is a photograph's, never turned, and so is a picture a drawing holds
inside itself. `drawings` takes `"inverted"` or is left out.

## Drawings of the template

A drawing the stylesheets draw (`background: url("night.svg")`) is the
designer's, as the colours of the CSS are: for a printer it writes its colours
`device-cmyk(c m y k)`, as an attribute or in a style, a gradient's
`stop-color` too (WeasyPrint draws such a gradient in CMYK for a printer; a
gradient in a stylesheet it does not):

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" preserveAspectRatio="none">
  <rect width="1" height="1" style="fill: device-cmyk(0 0 0 1)"/>
</svg>
```

A drawing in RGB (`#hex`, `rgb()`, a name) is refused for a printer, naming the
file, the line and the colour, and drawn as it is for the screen. A drawing in a
folder of the template that no stylesheet draws, such as the pictures beside a
starter, is the text's: the engine converts it, whatever colours it writes.

## The contents

A box whose `brick.json` declares `contents`, the heading levels it lists, is a
table of contents:

```json
{ "text": "markdown", "contents": [1, 2] }
```

The engine writes, after the box's own blocks (its title, as the client writes
it), the links to the headings of those levels that come **after** the box, so
a cover placed before it is left out. Every heading of the text has an id,
`h-1`, `h-2`… in the order of the text, a box's headings included:

```html
<div class="contents">
<h1 id="h-2">Contents</h1>
<nav><ol>
<li class="level-1"><a href="#h-3">First stop</a></li>
<li class="level-2"><a href="#h-4">The quay</a></li>
</ol></nav>
</div>
```

- An entry keeps the inline HTML of its heading (an emphasis); its links and
  notes are left out, as the entry is a link itself and a note would print
  twice.
- A text with no heading after the box gets no `nav`; a second contents box
  lists what follows it, as the first does.
- The page numbers are the template's, and the engine writes none:
  `li a::after { content: leader('.') target-counter(attr(href), page); }`
  draws them, `level-<n>` indents each level.

## The HTML your styles receive

Every document has the same structure, whatever the template:

```html
<body>
  <div class="running-title" aria-hidden="true">Field notes</div>
  <div class="running-date" aria-hidden="true">June 2026</div>
  <div class="running-author" aria-hidden="true">Jane Doe</div>
  <div class="document-body">
    <!-- the rendered Markdown: h1-h6, each with its id, p, ul, ol, table,
         blockquote, pre, hr, img, figure, sup, a div for each box, and a
         span.footnote inside the paragraph that calls a note... -->
  </div>
</body>
```

Each key the template declares, but `lang`, is a `running-<key>` element, in the
order of the declaration, with the value as written. Nothing else of the header
is written: a key the template does not place shows nowhere. `<title>` is the
title.

None of them is drawn in the page by itself. `base.css` turns `running-title`,
`running-date` and `running-author` into running headers and footers with
`position: running(...)` and places them in the page margins with
`content: element(...)` inside `@page`. A template places each key where it
wants it: a running head, a footer, a cover in the flow (`letter` draws its
author on the first page, at the top left). Override those rules after the
imports to move or restyle them.

## What a client may write

Beyond the base every template takes (paragraphs, lists, emphasis, images and
the headings `#` to `###`), what a text may hold is what your stylesheet
styles: a heading of level 4 to 6, a table, a note or a superscript is taken
only if a selector of the template's CSS, its imports included, names `h4` to
`h6`, `table`, `.footnote` or `sup`. A text that writes one you have not styled
is refused at its line, rather than printed as a page you never drew. There is
nothing to declare beside the CSS.

- A name counts wherever it stands in a selector: `.box h4`, `h4 + p`,
  `h1, h2, h3, h4`. The deepest of `h4` to `h6` you name is the deepest heading
  taken; naming `h6` alone takes all six.
- It counts as a whole name: `.footnote-call`, `thead`, `.table-x` and `supply`
  name none of them, and a name inside an attribute selector (`[title=sup]`)
  neither.
- A comment, an `@page` with its margin boxes (and `@footnote`), and a
  declaration are no selector: `@page { @footnote { … } }` styles the area of
  the notes, not `.footnote`.
- `base.css` names `table` and `.footnote`, so a template that imports it takes
  tables and notes; style `sup` to take superscripts.

## Footnotes

A note's text sits where it is called, in a `span.footnote`. `base.css` gives
it `float: footnote`, so WeasyPrint sets it at the foot of its page, numbered
across the document. To restyle it, override `.footnote`,
`.footnote::footnote-call` (the number in the text), `.footnote::footnote-marker`
(the number before the note) and `@page { @footnote { … } }` (the area the notes
sit in) after the imports.

## Images

An image is a file beside the text, in its folder or below it: SVG, PNG or
JPEG. A document composed from a file (`![A boat](images/boat.svg)`) has them
read from there. A format is told by its extension and checked by its first
bytes, so a renamed file is refused, not printed blank. An image is refused,
with its line, when it is:

- an address (`https://…`) or an absolute path;
- outside the folder of the text (`../`);
- missing;
- of another format, or a file whose bytes are not its format's.

A photo is measured at the size the
template prints it, and told under 150 dpi: a template that leaves it its
own size prints it at 96, however many pixels it has, so size it to its
column (`img { max-width: 100%; height: auto; }`, as `report`, `letter` and
`booklet` do), and a larger file prints sharper: the `booklet` starter's PNG has
pixels enough to stay sharp across its column, for the screen and for a
printer. One finer than 150 dpi on the screen, or 300 for a printer, is
lightened as the PDF is made; an image of your stylesheet goes in as you made
it, so size it yourself.

For a printer, a PNG or a JPEG of the text is converted to the printer's CMYK
as the PDF is made, and so are the colours of an SVG (its fills, strokes and
the stops of its gradients, the black of a shape that sets no colour, which
goes to black ink alone) and a picture it holds inside itself. The images a
template's stylesheet draws (a background) are not converted: they are the
designer's.

An image in a box is checked and served as any other. An image alone on its
line with a caption is a figure, its caption shown as the client wrote it,
numbering included (`Figure 1 : …`): the engine numbers nothing.

```markdown
![A small boat](images/boat.svg "Figure 1 : A boat at *anchor*")
```

```html
<figure><img src="…" alt="A small boat"><figcaption>Figure 1 : A boat at <em>anchor</em></figcaption></figure>
```

An image with no caption stays `<p><img …></p>`. In a link, the `img` is in its
`a` inside the figure.

## The `letter` template

A letter for a DL envelope with its window at the right, the A4 folded in
three. The recipient is a `to` box, placed on the first page where the window
shows it, a line of the address each (a backslash ends a line); the sender, the
header's `author`, stands at the top left. Its starter, `letter.md`, uses the
box:

```markdown
::: to
Ms Claire Martin\
Director of Cultural Affairs\
12 rue des Exemples\
69001 LYON
:::
```

- **The window.** The box is 85 mm wide and 30 mm high, its corner 110 mm from
  the left edge of the page and 50 mm from the top: `--window-*` in
  `tokens.css`. The folded sheet slides a few millimetres in its envelope, so
  the lines stay in the part of the window that shows whatever the slip. After
  La Poste's *Guide pratique du courrier* (a window 13 mm or more from the
  envelope's right edge, the lowest 20 mm of its face kept free) and
  KOMA-Script's `NF.lco` for NF Z 11-001 (a window 100 × 45 mm, 35 mm from the
  top); DIN 5008 form B, the German one, puts its field 50 mm from the top.
- **The lines of the address** are set for a sorting machine, which reads them
  through the window: lining figures and no ligature.
- **The first page** has no running head and no folio, and its text starts
  under the window (`@page :first`, `--margin-top-first`). From the second page
  on, the pages have the head and the folio of `base.css`.
- **The sender** is the `author`, drawn once at the top left of the first
  page, not repeated in the foot of the next ones.
- **Absolute position** is measured from the corner of the text area, which on
  the first page is under the taller top margin: the offsets subtract it.

## The `booklet` template

An example booklet: an A5 in facing pages, as an A4 sheet folded is, with a
cover, a contents, chapters, and boxes for the notes, the steps done in the
light or in the dark, error sheets and a form. It asks for a header with its
title, the collection the booklet belongs to (shown in the foot) and its
language, and its starter, `booklet.md`, is an invented booklet that uses every
box:

```markdown
---
template: booklet
title: Seedlings on a windowsill
collection: Garden Notes
lang: en
---
```

| Box | What the text puts in it | How it is drawn |
|---|---|---|
| `cover` | A title (`#`), a line under it, and a last paragraph. First in the text. | The first page, which has no running head and no foot. The title sits under the bar, the last paragraph at the foot, under a rule. |
| `contents` | A title (`# Contents`); the engine adds the list. Declares `"contents": [1, 2]`. | The titles of the first two levels after it, the number of each page at the right (`leader(" ")`), a rule above each chapter. |
| `note` | Sources and cross-references. | Small type, under a rule two thirds of the column wide. |
| `light` | A step done in the light. | A box in the flow, kept whole where it fits, with a circle with a white centre above its title. |
| `dark` | A step done in the dark. Declares `"drawings": "inverted"`. | Its pages are black inside the grid, the text white; the head, the foot and the margins stay paper, with a black circle at the inner end of the head. A drawing is drawn in inverted colours, its black lines white. |
| `sheets` | Error sheets: a `###` title, then paragraphs opening on bold words (`**Symptom** …`). | The bold words become a label in a column of their own. |
| `form` | A list, each item a line to fill; an emphasised word ends the line; a paragraph of bold words. | Each item a ruled line, its `*unit*` at the right, not in italic; each bold word a box to tick, drawn in CSS so a font need not have the glyph. |

Outside a box, a level-1 heading opens a right page, with the bar above it; the
page it leaves blank, if any, has no head and no folio. The cover is the first
page, and the contents, which is no chapter, follows it on the left page,
facing the first chapter. Each page carries the running head (the title of the
header) and the folio on its outer side, and the collection on its inner one.
`####` is a label, in spaced capitals: an accessible PDF wants no level
skipped, so it comes after a `###`.

What is worth knowing when you copy it:

- **Facing pages.** `@page :right` and `@page :left` mirror the margins, as a
  book's canon sets them: the inner margin and the head a ninth of the page,
  the outer margin and the foot two ninths, so the text block is two thirds of
  the page each way (`tokens.css`). The head and the folio are margin boxes on
  the outer side (`@top-right` and `@bottom-right` on a right page, the other
  two on a left one), the collection on the inner side. A running element keeps
  its own style, so its margin box is left without a width: it takes its
  text's, and sits on its side of the page.
- **Chapters on a right page.** `h1 { break-before: right }`. WeasyPrint adds
  a blank page when the one before is already a right one, and `@page :blank`
  strips it of its head, its rule and its folio, as `@page :first` does the
  cover. The cover and the contents say `break-before: auto` for their own
  title.
- **A box in the flow.** `light` is a `div` like the others: its mark, the open
  circle, is its own `::before`, and `break-inside: avoid` keeps it whole where
  it fits on a page, and breaks it where it is taller than one.
- **Named pages.** `dark` is `page: dark`, and its page is marked from
  `@page dark`, with `@page dark:left` and `@page dark:right` for its circle,
  which stays on the inner side. A box of a named page starts on a page of its
  own. WeasyPrint puts an element with no page name on the page of the box
  before it, so the rest of the text is named too
  (`.document-body > * { page: text; }`) and the box's page ends with it.
- **Drawings on dark pages.** WeasyPrint draws no CSS `filter`, nor
  `mix-blend-mode`, nor a page's CSS inside an SVG, so a stylesheet cannot turn
  a black drawing white: the `dark` box declares its drawings inverted, and the
  engine serves them so.
- **Black on part of a page.** A page's background colour covers the whole
  sheet, bleed included, whatever `background-clip` says (CSS Paged Media).
  An image does lie where it is placed: `@page dark` draws `dark.svg`, a
  square of `device-cmyk` black, over the page's border box (from the head's
  rule down), stretched half a line past the column. A CSS gradient would not
  do: WeasyPrint cannot draw one in CMYK.
- **The head.** The rule above it is the page's own top border. The title, a
  running element, is the margin box of the outer top corner, and the circle of
  a dark page the one of the inner corner. The head stays on paper on every
  page, so the title keeps its colour on dark pages too.
- **The cover** is a box of the height of the text area, its last paragraph
  placed at its foot.

## Shared files

- **`tokens.css`**: fonts, sizes, colors and margins as CSS variables
  (`--size-body`, `--margin-x`…), and how figures are set (`--figures-text`,
  `--figures-table`). Changing a value here updates every template that
  imports it, which is the one of its own folder.
- **`base.css`**: page setup, running headers and footers, tables, lists, code,
  footnotes and rules.
- **`fonts/`**: font files, with their licence.
  `md2pdf font add <name> --template <template>` fetches a free font into it,
  by its name or the address Google Fonts gives, and writes the `@font-face`
  rules to paste (see
  [the designer's guide](../docs/designer.md)); a file put there by hand is
  declared with `@font-face` (see `tokens.css`). Paths are relative to the file
  that names them: `url("fonts/MyFont.ttf")`. `report` and `letter` are set in
  Source Serif 4, `booklet` in Atkinson Hyperlegible, their code in Source Code
  Pro.
- **Figures and capitals** are the font's, asked for in CSS:
  `font-variant-numeric` for old-style or lining, proportional or tabular
  figures, `font-variant-caps` for small capitals. `report` and `letter` set
  old-style proportional figures in the text, lining tabular ones in a table
  (a column of figures is aligned right in the Markdown, `---:`), and small
  capitals in the running head and foot and a table's header row. Atkinson
  Hyperlegible draws lining, proportional figures and no small capitals:
  `booklet` keeps its text as the font draws it and sets a table's figures
  tabular.

Start your templates with `@import "tokens.css";` and `@import "base.css";` to
inherit the shared settings.

## What md2pdf checks

Before composing, md2pdf reads your template and refuses it, naming the file,
when something would break the PDF:

- **Declaration**: `brick.json` is an object of keys and types, with a `title`
  as `text`, a type md2pdf takes, and no `template` key.
- **Boxes**: each folder of `bricks/` has a name a text can write and a
  `brick.json` declaring `"text": "markdown"`, and `contents` when it has it,
  a list of heading levels from 1 to 6, and `drawings` when it has it,
  `"inverted"`.
- **Imports**: each `@import` is a file of this folder.
- **Fonts**: each `@font-face` file is TrueType or OpenType (`.ttf`, `.otf`),
  in this folder, and its licence lets a PDF embed it. Convert a WOFF or WOFF2
  font back with any font tool.
- **Characters**: every character of the text is drawn by one of the
  template's fonts, the spaces the engine writes included. On screen another
  font stands in, and md2pdf logs it; a PDF for a printer refuses the text.
  French's narrow non-breaking space (U+202F) is printed as a full one when no
  font of the template draws it.
- **Colours, for a printer**: written in CMYK, `device-cmyk(c m y k)`, never
  `#hex`, `rgb()` or a colour name, in the stylesheets and in the drawings they
  draw (see above). The printer's profile gives them their meaning. On screen,
  CMYK colours show as well. A variable's name is read like any word of a
  declaration, so `--grey` is taken for the colour grey: name it for what it
  does (`--ink-muted`).

## Good to know

- PDFs are saved to `~/Documents/md2pdf/`, the parent folder.
- Uninstalling md2pdf does not delete this folder.
- An upgrade adds the files it brings and never overwrites yours. A template
  of an earlier layout, a stylesheet named `template-<name>.css` beside
  `tokens.css`, is not a template any more: copy its rules into a folder.
