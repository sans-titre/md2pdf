# Printers

For whoever has a document printed by a print shop: write its requirements
once here, then name it when you make the PDF.

A PDF with no printer is for the screen: accessible, readable aloud. A PDF for
a printer follows what the printer asks: PDF/X-4, in its colour profile, with
its bleed. You write a printer's requirements once, in this folder, and choose
the printer when you compose: `md2pdf --printer sample memo.md`, `sample` being
the file's name without its extension.

## A printer file

`<name>.txt`, one `key: value` per line, every key required but the last two:

```
profile: FOGRA39
bleed: 3mm
marks: none
min-resolution: 200
max-resolution: 300
```

- `profile`: the printing condition the printer gives, which names its colour
  profile in `../profiles/` (`FOGRA39` → `FOGRA39.icc`).
- `bleed`: how far colours and images run past the page's edge, which the
  printer trims: `3mm`, `0.125in`.
- `marks`: `crop` to draw crop marks in the bleed, `none` when the printer adds
  its own.
- `min-resolution`: the least resolution, in dpi, a photo may be printed at, a
  whole number. A photo under it is refused, at its line, before a blurred page
  comes out. Left out, it is 150, which md2pdf also warns of in a PDF for the
  screen.
- `max-resolution`: the resolution a finer photo is brought down to, a whole
  number, so a PDF does not weigh for nothing. A photo is left as it is up to
  one and a half times that. Left out, it is 300.

`sample.txt` is one to copy.

## A printer's own file

A printer may send a `.joboptions` file, made for Adobe InDesign. Put it here
as it is: md2pdf reads the printing condition, the bleed, the crop marks, the
least resolution of colour images (`/ColorImageMinResolution`) and the one they
are brought down to (`/ColorImageResolution`) from it. What the
printer wants done with an image under it (`/ColorImageMinResolutionPolicy`) is
not read: md2pdf refuses it.

## Colour profiles

`../profiles/` holds the free profiles md2pdf comes with: `FOGRA39.icc` (ISO
Coated v2), `FOGRA30.icc` (ISO Uncoated Yellowish), `FOGRA43.icc` (PSO Coated
NPscreen), `FOGRA47.icc` (PSO Uncoated). For any other condition, put there
the profile your printer gives, named after its condition: `FOGRA51.icc`.

## Colours

Nothing to do here: md2pdf converts every colour itself. This is for your
print shop, if it asks how.

A template made for print writes its colours in CMYK, `device-cmyk()`: the
printer's profile gives them their meaning.

A photo of the text (PNG, JPEG) is converted to the printer's profile as the
PDF is made, so no RGB image reaches a printer. Its colours are read from the
profile it carries, else as sRGB, as a browser reads an untagged image, and
turned to the printer's by relative colorimetric intent with black point
compensation, the default of Adobe's prepress colour settings. A photo
finer than `max-resolution` asks is brought down to it. A PNG's transparency is kept. Your
file is never touched. An image already in CMYK is left as it is: its colours
are its designer's. Printing the colours of a screen in ink loses some of the
most saturated ones, a vivid blue most of all: that is the profile's gamut, not
an error.

A drawing (SVG) of the text is converted the same way: each colour it writes
(a fill, a stroke, the stops of a gradient, the black of a shape that sets no
colour) goes to the printer's profile, with its opacity, and so does a picture
the drawing holds inside itself. A grey, black included, goes to black ink
alone, as a printer expects of a line or a letter: the tint of black that
prints as light as the grey does, not a plain `1 - grey`, which would print a
mid grey lighter than a screen shows it. The images and drawings a template's
stylesheet draws (a background) are the designer's: a drawing of the template
written in RGB is refused, and one written `device-cmyk()` is printed as it is.
