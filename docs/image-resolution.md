Draft

# Images on paper: their resolution and their colours

How Tampon tells a client that a photo is too coarse for the size it is
printed at, and how a photo reaches a printer's PDF in its CMYK. The jump is
in `ROADMAP.md` ("Now"); this says how.

## The size an image is printed at

Only the layout knows it: a template sets an image's width (`width: 100%` of
a column, of a box, of a cover), not the text. So it is measured by WeasyPrint
itself, after it has laid the pages out, never guessed from the CSS.

`printing/print_pdf.py` renders the document once (`HTML(...).render()`),
walks each page's boxes, and for every replaced box whose element is an `img`
with a raster image (PNG, JPEG) writes down:

- the image's address, as the page names it (the served path, which holds
  the image's path from the text's folder), and the number Tampon gave this
  use of it in the page (`data-use`, in the order the text writes its images),
  which ties each measure to its line: an image used twice is two uses, each
  told at the line it is written on, never guessed from the address;
- its size in pixels, as the file has it;
- the size of its box on the page, in CSS pixels (96 to the inch).

It then writes the PDF from that same rendering (`document.write_pdf(...)`):
one layout, not two. The list goes to a file whose path md2pdf passes
(`--images PATH`, JSON), so stderr stays WeasyPrint's warnings for the log.

A drawing (SVG) has no resolution and is not measured. An image of the
template (a background, a logo in its CSS) is the designer's, not measured
here. Before building on it, the subagent checks that WeasyPrint's box tree
gives these sizes (box width and height, the image's intrinsic pixels); if it
does not, that is a break.

## The resolution, and what is told

An image's resolution is its pixels over its printed size in inches, on each
axis; the lower of the two counts (an image stretched one way is coarse that
way). Used twice at two sizes, each use is measured and told at its own line.

- The threshold is 150 dpi. A printer may give its own: in a `.joboptions`,
  `/ColorImageMinResolution`; in a Tampon printer file, an optional line
  `min-resolution: 200` (a whole number, in dpi). A `.joboptions`'s policy
  (`/ColorImageMinResolutionPolicy`) is not read: for a printer, Tampon
  refuses, as the jump says.
- Below it, in a PDF for the screen: a warning, the PDF made. In a PDF for a
  printer: a refusal, the PDF not moved in place, so the one before stays.
- Told at the image's line, as the image's other refusals are, with one id,
  `image-resolution`, and its values (`src`, `dpi`, `threshold`): as a
  sentence on stderr, or with `--json` as a `warning` or `refusal` line, as
  md2web's `interface-output.md` has them. The sentence says what to do:
  give a file with more pixels.
- A warning does not change the exit status (0). `--watch` tells it each
  round. The interface writes it to the log, as a character no font draws.

The check comes after the print, since only the print knows the size: a
refusal for a printer is decided once WeasyPrint is done, before the PDF is
moved in place.

## A photo in the printer's colours

For a printer only, each raster image of the text is converted from its
colours to the printer's CMYK profile as WeasyPrint reads it, with Pillow's
`ImageCms` (lcms). Nothing is written to the disk: the client's file is never
touched, and a PDF for the screen fetches the image as it is. `print_pdf.py`
takes the profile's address and the address the text's images are fetched
under (`--cmyk`), and fetches the profile over HTTP like everything else. Its
fetcher marks the raster images of that address, which are the text's, and
leaves the template's (a CSS background) and the drawings alone; the patched
image class below converts the ones it marked, since only there has WeasyPrint
turned the image as its EXIF says.

- From: the profile the image carries, else sRGB, as a browser reads an
  untagged image; a profile lcms cannot read, or of another colour space than
  the image (a CMYK one on an RGB image), is as none. A greyscale image is
  converted too, through sRGB unless its profile is a grey one; a 16-bit grey
  one is brought to 8 bits first. An image already in CMYK is left as it is:
  its colours are the designer's choice.
- To: the printer's profile, the one the PDF names as its output intent.
- Relative colorimetric with black point compensation: the default of
  Adobe's prepress colour settings (Europe Prepress 3), which a printer
  expects.
- The pixels stay the same in number, so the measure above is unchanged.
- Transparency is kept: a logo over a coloured box stays a logo.
- WeasyPrint takes CMYK only as a JPEG (it reads the Adobe marker Pillow
  writes and inverts the channels back), never with an alpha, and Pillow has
  no CMYK mode with one; no format the fetcher could give back carries both.
  So `print_pdf.py` patches WeasyPrint's raster image: a converted image is
  embedded as CMYK pixels, its alpha as a soft mask; a PNG is compressed
  without loss (Flate, as the four channels of a PNG's data, which a PDF
  reads as CMYK), a JPEG stays a JPEG, of high quality and no chroma
  subsampling. An alpha that hides nothing is left out. The patch reaches into
  WeasyPrint's internals, as the measure above does: WeasyPrint is pinned, and
  the integration tests fail if an update breaks it, which is then redone.
- The orientation a photo's EXIF gives is applied before converting, as
  WeasyPrint applies it, so the pixels measured are the ones printed.

The integration tests read it as a person would: a PDF for a printer whose
photo has no RGB left (veraPDF's PDF/X-4 profile already refuses an RGB
image), whose colours are close to the original once rendered, whose
transparency is kept, and whose pixels are as many. "Close" is a tolerance:
a profile cannot print every colour of a screen (a saturated blue is the
furthest), and the renderer draws CMYK by its own rule. The tolerance leaves
room for that and not for a conversion lost, which is off by a whole channel:
a CMYK JPEG read inverted, an alpha dropped.
