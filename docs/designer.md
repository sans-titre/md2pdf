# Making a template

For whoever draws the pages: a template is a folder of CSS, fonts and a few
small files, which every text naming it is printed with. This is the way in;
[templates/README.md](../templates/README.md) is the reference. Install
Tampon first, as [the client's guide](user.md) says.

## 1. Start from the nearest template

```bash
cd ~/Documents/Tampon/templates
cp -r report poster
cd poster
mv report.css poster.css
mv report.md poster.md
```

`report` is a document with a running head and foot, `letter` a letter,
`booklet` a booklet with a cover, a contents and boxes. A folder holding a
`brick.json` and a `<name>.css` is a template named after it: there is
nothing to register.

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
- **Fonts** in the folder, TrueType or OpenType, whose licence lets a PDF
  embed them.
- **What a client may write is what you style.** Name `h4`, `table`,
  `.footnote` or `sup` in a selector and texts may hold them; leave them out
  and they are refused at their line.
- **Boxes**, `::: note` … `:::` in a text, are folders of `bricks/`, one per
  box: see [boxes](../templates/README.md#boxes-bricks).

Behind: what you do not draw, Tampon does not print. A client never gets a
page you have not seen.

## 5. When Tampon says the template has a fault

Before each PDF, Tampon reads the template and refuses it, naming the file,
when something would break the PDF: a `brick.json` it cannot read, an
`@import` outside the folder, a font it may not embed, a colour in RGB for a
printer, a character of the text none of your fonts draw (for a printer; on
screen it is logged). The client is told the template has a fault and sends
you the sentence. The whole list is in
[what Tampon checks](../templates/README.md#what-tampon-checks).

## 6. Hand it over

Send the folder, whole. The client copies it into
`~/Documents/Tampon/templates/`, and their texts name it in their header.
