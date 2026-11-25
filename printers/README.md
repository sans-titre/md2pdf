# Printers

A PDF with no printer is for the screen: accessible, readable aloud. A PDF for
a printer follows what the printer asks: PDF/X-4, in its colour profile, with
its bleed. You write a printer's requirements once, in this folder, and choose
the printer when you compose: `md2pdf --printer sample memo.md`, `sample` being
the file's name without its extension.

## A printer file

`<name>.txt`, one `key: value` per line, every key required:

```
profile: FOGRA39
bleed: 3mm
marks: none
```

- `profile`: the printing condition the printer gives, which names its colour
  profile in `../profiles/` (`FOGRA39` → `FOGRA39.icc`).
- `bleed`: how far colours and images run past the page's edge, which the
  printer trims: `3mm`, `0.125in`.
- `marks`: `crop` to draw crop marks in the bleed, `none` when the printer adds
  its own.

`sample.txt` is one to copy.

## A printer's own file

A printer may send a `.joboptions` file, made for Adobe InDesign. Put it here
as it is: Tampon reads the printing condition, the bleed and the crop marks
from it.

## Colour profiles

`../profiles/` holds the free profiles Tampon comes with: `FOGRA39.icc` (ISO
Coated v2), `FOGRA30.icc` (ISO Uncoated Yellowish), `FOGRA43.icc` (PSO Coated
NPscreen), `FOGRA47.icc` (PSO Uncoated). For any other condition, put there
the profile your printer gives, named after its condition: `FOGRA51.icc`.

## Colours

A template made for print writes its colours in CMYK, `device-cmyk()`: the
printer's profile gives them their meaning. A photo stays as it is for now.
