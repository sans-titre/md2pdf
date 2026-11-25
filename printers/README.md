# Printers

A PDF with no printer is for the screen: accessible, readable aloud. A PDF for
a printer follows what the printer asks: PDF/X-4, in its colour profile, with
its bleed. You write a printer's requirements once, in this folder, and choose
the printer when you compose: `md2pdf --printer sample memo.md`, `sample` being
the file's name without its extension.

## A printer file

`<name>.txt`, one `key: value` per line, every key required but the last:

```
profile: FOGRA39
bleed: 3mm
marks: none
min-resolution: 200
```

- `profile`: the printing condition the printer gives, which names its colour
  profile in `../profiles/` (`FOGRA39` → `FOGRA39.icc`).
- `bleed`: how far colours and images run past the page's edge, which the
  printer trims: `3mm`, `0.125in`.
- `marks`: `crop` to draw crop marks in the bleed, `none` when the printer adds
  its own.
- `min-resolution`: the least resolution, in dpi, a photo may be printed at, a
  whole number. A photo under it is refused, at its line, before a blurred page
  comes out. Left out, it is 150, which Tampon also warns of in a PDF for the
  screen.

`sample.txt` is one to copy.

## A printer's own file

A printer may send a `.joboptions` file, made for Adobe InDesign. Put it here
as it is: Tampon reads the printing condition, the bleed, the crop marks and the
least resolution of colour images (`/ColorImageMinResolution`) from it. What the
printer wants done with an image under it (`/ColorImageMinResolutionPolicy`) is
not read: Tampon refuses it.

## Colour profiles

`../profiles/` holds the free profiles Tampon comes with: `FOGRA39.icc` (ISO
Coated v2), `FOGRA30.icc` (ISO Uncoated Yellowish), `FOGRA43.icc` (PSO Coated
NPscreen), `FOGRA47.icc` (PSO Uncoated). For any other condition, put there
the profile your printer gives, named after its condition: `FOGRA51.icc`.

## Colours

A template made for print writes its colours in CMYK, `device-cmyk()`: the
printer's profile gives them their meaning.

A photo of the text (PNG, JPEG) is converted to the printer's profile as the
PDF is made, so no RGB image reaches a printer. Its colours are read from the
profile it carries, else as sRGB, as a browser reads an untagged image, and
turned to the printer's by relative colorimetric intent with black point
compensation, the default of Adobe's prepress colour settings. Its pixels are
as many, so its resolution is the one told. A PNG's transparency is kept. Your
file is never touched. An image already in CMYK is left as it is: its colours
are its designer's. Printing the colours of a screen in ink loses some of the
most saturated ones, a vivid blue most of all: that is the profile's gamut, not
an error. A drawing (SVG) and the images a template's stylesheet draws (a
background) are not converted.
