# Making a PDF from a text

For whoever writes: a text in a `.md` file, a template someone made for it,
and `md2pdf` to turn the one into a PDF with the other. Each step says in a
line what Tampon does behind it.

## 1. Install

Download the `.deb` as the [README](../README.md#install) says, then:

```bash
sudo apt install ./tampon_*_amd64.deb
dpkg -s tampon | grep Version   # the version installed
```

Behind: the package brings `md2pdf`, the rendering engine (WeasyPrint) and a
Python of its own, so nothing else is to install. The first `md2pdf` you run
creates `~/Documents/Tampon/`, with the bundled templates, an example,
printers and colour profiles. An upgrade adds new files there and never
overwrites yours; removing Tampon leaves the folder.

## 2. A first PDF

```bash
cd ~/Documents/Tampon/examples/field-notes
md2pdf field-notes.md          # writes field-notes.pdf beside it
```

Behind: `md2pdf` reads the text, checks it against its template, writes it
as HTML, and WeasyPrint lays out the pages with the template's stylesheet.
No server, no browser.

The example's photo is small: Tampon warns it prints coarse, at its line, and
makes the PDF all the same (see 6).

## 3. A template

A template is a folder in `~/Documents/Tampon/templates/`, named after it:
`report`, `letter` and `booklet` come with Tampon. To use one you were given,
copy its folder there, whole. Its starter, `<name>/<name>.md`, is an example
text that shows what it takes.

Behind: Tampon reads the template's folder at each PDF, so a template
changed or added counts at once.

## 4. A text

Put the `.md` in a folder of its own, its images beside it or below it. It
opens on a header that names the template and gives the keys that template
asks for, as its starter shows:

```markdown
---
template: report
title: Field notes
date: June 2026
author: Jane Doe
---

# Field notes

A paragraph, a *word in italics*, a **bold** one.

![A boat at anchor](images/boat.png)
```

- **Every template takes**: paragraphs, lists, emphasis, links, images and
  the headings `#` to `###`.
- **Some templates take more**: headings down to `######`, tables, footnotes
  (`[^1]`), superscripts (`^2^`), and boxes (`::: note` … `:::`). The
  template says which: what it does not take is refused.
- **Never taken**: HTML, an image from the web or from outside the text's
  folder. An image is an SVG, a PNG or a JPEG.

Behind: a template takes what its designer drew. Rather than print something
nobody styled, Tampon refuses it and tells you where.

## 5. Make the PDF, and watch it while you write

```bash
md2pdf memo.md                 # writes memo.pdf beside memo.md
md2pdf --watch memo.md         # makes it again at each save, until Ctrl+C
```

With `--watch`, open `memo.pdf` in a reader that reloads a changed file
(GNOME's Document Viewer, Okular, Zathura) beside your editor: each save of
the text, of one of its images or of its template remakes it.

Behind: the old PDF is replaced only when the new one is made, so a text
refused while you write leaves the last good PDF in place.

## 6. When Tampon refuses

Every refusal is told at once, one per line, naming the line of the text, in
your system's language (English or French):

```
memo.md, line 12: a heading of level 4 (####) is not in this template; its headings go down to level 3 (###). Write this one at level 3 at most, or as a plain paragraph.
```

Correct the line and run it again. What you may be told:

- **Something the template does not take**: write it another way, as the
  sentence says, or ask the template's designer.
- **A key of the header missing or unknown**: the sentence lists the keys the
  template takes.
- **An image**: missing, outside the text's folder, or not the format its
  name says.
- **A photo too coarse** for the size it is printed at (under 150 dpi): a
  warning for the screen, the PDF is made; give a file with more pixels.
- **The template has a fault**: the sentence is for its designer; send it on.

`md2pdf` exits 0 when the PDF is made, its path on stdout; 1 when it is not,
every sentence on stderr; 2 on a wrong use, with the usage.

`md2pdf memo.md --json` tells the same as data, for a program to read: one
JSON object per line on stdout, as md2web's `--json` does. Each refusal is a
`refusal` line (`id`, `file`, `line`, `values`, `text`), each warning a
`warning` line of the same shape, and a PDF made ends on a `done` line whose
`values.file` is its path. The lines carry `"format": 0`, which promises
nothing yet.

## 7. For a printer

```bash
md2pdf --printer sample memo.md
```

A printer is a file in `~/Documents/Tampon/printers/`: `sample` is
`sample.txt`. Write your print shop's requirements in such a file once, or
drop there the `.joboptions` it sends ([printers/README.md](../printers/README.md)).

Behind: the PDF for the screen is accessible (PDF/UA: a screen reader can
read it). The PDF for a printer is PDF/X-4: its colours, photos and drawings
converted to the printer's CMYK, its bleed and marks as asked. Tampon is
stricter for a printer: a coarse photo, a character none of the template's
fonts draw, a colour of the template in RGB are refused, not warned of. A
printer may ask more or less than 150 dpi in its file, and its word wins
([how a photo is measured](image-resolution.md)).

## 8. Something went wrong

Tell whoever gave you Tampon: the command, what the terminal said, what you
expected, and the version (`dpkg -s tampon | grep Version`). The log, with
the engine's own output, is `~/.local/state/tampon/tampon.log`.
