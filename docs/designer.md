# Making a template

For whoever draws the pages: a template is a folder of CSS, fonts and a few
small files, which every text naming it is printed with. This is the way in;
[templates/README.md](../templates/README.md) is the reference. Install
md2pdf first, as [the client's guide](user.md) says.

## 1. Start from the nearest template

```bash
cd ~/Documents/md2pdf/templates
cp -r report poster
cd poster
mv report.css poster.css
mv report.md poster.md
```

`report` is a document with a running head and foot, `letter` a letter for a
window envelope, `booklet` a booklet with a cover, a contents and boxes. A
folder holding a `brick.json` and a `<name>.css` is a template named after it:
there is nothing to register.

Behind: a template is shared by copying its folder, so it holds everything
it needs (its stylesheets, its fonts) and nothing outside it is read.

## 2. Say what the header gives: `brick.json`

```json
{ "title": "text", "date": "text", "author": "text" }
```

The keys a text's header must give, `title` always among them. Each reaches
the page as an element, `running-title`, `running-date`…, that your CSS
places where it wants: a running head, a foot, a cover.

Behind: a text that misses a key, or gives one you did not declare, is
refused with the list of yours.

## 3. Write the starter, and watch it

`poster.md` is the example text a client copies: change its header to
`template: poster` and write in it everything your template takes. Then:

```bash
md2pdf --watch poster.md
```

Open `poster.pdf` in a reader that reloads a changed file (GNOME's Document
Viewer, Okular, Zathura): each save of the CSS, of the starter or of an image
remakes it.

## 4. Draw the pages

`poster.css` is [CSS Paged Media](https://www.w3.org/TR/css-page-3/), as
[WeasyPrint](https://doc.courtbouillon.org/weasyprint/stable/) reads it:
`@page` for the format and the margins, margin boxes for the running heads,
plain CSS for the text. Every text reaches you as the same HTML (headings,
paragraphs, lists, figures, a `div` for each box): see
[the HTML your styles receive](../templates/README.md#the-html-your-styles-receive).

- **Colours** in `device-cmyk(c m y k)`, so the PDF for a printer is in its
  inks; on screen they show as well.
- **Fonts**: for a free one, Inter say, ask md2pdf for it by its name:

  ```bash
  md2pdf font add Inter --template poster
  ```

  It fetches the regular and the bold, upright and italic, from
  [Fontsource](https://fontsource.org/docs/api/font-id) (the Google fonts and
  other open fonts), and keeps them in the template's `fonts/`, one TrueType
  file for each, with the font's licence and `inter.css`, the `@font-face`
  rules to paste into a stylesheet of the template's folder; then
  `font-family: "Inter"` draws it.
  A name with spaces goes in quotes (`"Source Serif 4"`). In a terminal, a name
  alone lists the font's variants and asks which to keep (Enter alone keeps the
  regular and the bold); `--weights 300,700` and `--no-italic` say so instead,
  with no question. In place of a name, the address fonts.google.com gives, in
  quotes, adds the families it names, with the variants it chose. A font under
  a licence other than OFL, Apache 2.0 or MIT, or one Fontsource does not know,
  is refused, and nothing is written. The network is asked once: after it the
  folder carries the font, and a print needs none.

  By hand, put the font in the folder, TrueType or OpenType, whose licence
  lets a PDF embed it, and write its `@font-face`. Give one file for each
  variant: two files of one family that each hold some of its letters (a font
  cut by `unicode-range`) print the letters of the second as other glyphs.

  For French, a font that draws the narrow non-breaking space (U+202F) gets
  it; otherwise md2pdf prints a full one. The fonts must draw the quotes
  md2pdf sets for the document's language (`’ “ ” ‘` in English,
  `« » “ ” ’` in French): the door checks them as every character.
- **Figures and capitals** are the font's: `font-variant-numeric`
  (old-style or lining, proportional or tabular) and `font-variant-caps`
  (small capitals) draw the ones it has. `report` and `letter` do so with
  Source Serif 4: figures old-style in the text, lining and tabular in a
  table, small capitals in the head, the foot and a table's header row.
  Atkinson Hyperlegible, which `booklet` keeps, has neither old-style figures
  nor small capitals: its text keeps its figures, and its tables set them
  tabular.
- **What a client may write is what you style.** Name `h4`, `table`,
  `.footnote` or `sup` in a selector and texts may hold them; leave them out
  and they are refused at their line.
- **Facing pages**: `@page :left` and `@page :right` mirror the margins and put
  the head and the folio on the outer side; `h1 { break-before: right }` opens
  a chapter on a right page, and `@page :blank` bares the page it leaves empty.
  A named page (`page: dark`) forces a break on each side and leaves the page
  before it short; a box in the flow, kept whole with `break-inside: avoid`,
  forces none. See [the booklet](../templates/README.md#the-booklet-template).
- **A grid is WeasyPrint's**, which ignores `position: absolute` inside it:
  place a thing with the grid's rows and columns instead.
- **A place on a page**: `position: absolute` puts a box on the page it stands
  on, measured from the corner of the text area. The `letter` puts its
  recipient's box in the window of an envelope that way, and gives its first
  page, `@page :first`, a taller top margin, no head and no folio: see
  [the letter](../templates/README.md#the-letter-template).
- **Boxes**, `::: note` … `:::` in a text, are folders of `bricks/`, one per
  box: see [boxes](../templates/README.md#boxes-bricks).

Behind: what you do not draw, md2pdf does not print. A client never gets a
page you have not seen.

## 5. When md2pdf says the template has a fault

Before each PDF, md2pdf reads the template and refuses it, naming the file,
when something would break the PDF: a `brick.json` it cannot read, an
`@import` outside the folder, a font it may not embed, a colour in RGB for a
printer, a character of the text none of your fonts draw (for a printer; on
screen it is logged). The client is told the template has a fault and sends
you the sentence. The whole list is in
[what md2pdf checks](../templates/README.md#what-md2pdf-checks).

## 6. Hand it over

Send the folder, whole. The client copies it into
`~/Documents/md2pdf/templates/`, and their texts name it in their header.
