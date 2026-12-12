Draft

# Images on paper: their resolution and their colours

How md2pdf tells a client that a photo is too coarse for the size it is
printed at, how it lightens one finer than that size asks, and how a photo and a
drawing reach a printer's PDF in its CMYK.
The jump is in `ROADMAP.md` ("Now"); this says how.

## The size an image is printed at

Only the layout knows it: a template sets an image's width (`width: 100%` of
a column, of a box, of a cover), not the text. So it is measured by WeasyPrint
itself, after it has laid the pages out, never guessed from the CSS.

`printing/print_pdf.py` renders the document once (`HTML(...).render()`),
walks each page's boxes, and for every replaced box whose element is an `img`
with a raster image (PNG, JPEG) writes down:

- the image's address, as the page names it (the served path, which holds
  the image's path from the text's folder), and the number md2pdf gave this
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
  `/ColorImageMinResolution`; in a md2pdf printer file, an optional line
  `min-resolution: 200` (a whole number, in dpi). A `.joboptions`'s policy
  (`/ColorImageMinResolutionPolicy`) is not read: for a printer, md2pdf
  refuses, as the jump says.
- Below it, in a PDF for the screen: a warning, the PDF made. In a PDF for a
  printer: a refusal, the PDF not moved in place, so the one before stays.
- Told at the image's line, as the image's other refusals are, with one id,
  `image-resolution`, and its values (`src`, `dpi`, `threshold`): as a
  sentence on stderr, or with `--json` as a `warning` or `refusal` line, as
  md2web's `interface-output.md` has them. The sentence says what to do:
  give a file with more pixels.
- A warning does not change the exit status (0). `--watch` tells it each
  round.

The check comes after the print, since only the print knows the size: a
refusal for a printer is decided once WeasyPrint is done, before the PDF is
moved in place.

## A photo finer than it needs

A phone's photo holds several times the pixels its size on a page asks, and a
few of them make a PDF too heavy to send. Past what the PDF's reader can show,
a photo is resampled as the PDF is made; the client's file is never touched.

- For the screen: above 150 dpi, to 150. Whoever needs more needs another file
  than a PDF.
- For a printer: above 1.5 times 300 dpi, to 300. The 1.5 is the threshold of
  Acrobat's presets: a photo little finer than asked is not encoded again for
  little. A printer gives its own: `/ColorImageResolution` in a `.joboptions`
  (unless it says `/DownsampleColorImages false`), `max-resolution: 300` in a
  printer file. It is never brought under the least resolution the printer
  takes.
- The resolution is the lower of the two axes, as above, at the largest size
  the image is drawn at. It is read as WeasyPrint draws, not from the boxes: a
  `transform`, an `object-fit` and the scale of a drawing all count.
- An image the resampling does not lighten goes in as it is: a screenshot, flat
  colours and letters in a PNG, weighs more once its edges are blended, and
  reads less well.
- A JPEG stays a JPEG, a PNG stays without loss, a transparency is kept. A
  picture a drawing holds is treated as a photo. The images of a template's
  stylesheet are its designer's, left alone.
- What is told of a photo too coarse is measured on the client's file, before.

## A photo in the printer's colours

For a printer only, each raster image of the text is converted from its
colours to the printer's CMYK profile as WeasyPrint reads it, with Pillow's
`ImageCms` (lcms). Nothing is written to the disk: the client's file is never
touched, and a PDF for the screen fetches the image as it is. `print_pdf.py`
takes the profile's address (`--cmyk`) and the one the text's images are fetched
under (`--text-images`), and fetches the profile over HTTP like everything else. Its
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
- A photo finer than it needs is resampled first, then converted, so it is
  encoded once.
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
transparency is kept, and whose pixels are as many when it is not too fine.
"Close" is a tolerance:
a profile cannot print every colour of a screen (a saturated blue is the
furthest), and the renderer draws CMYK by its own rule. The tolerance leaves
room for that and not for a conversion lost, which is off by a whole channel:
a CMYK JPEG read inverted, an alpha dropped.

## A drawing in the printer's colours

A drawing (SVG) has no resolution to measure, but its colours and the pictures
it holds are in the PDF, and a printer's PDF holds none in RGB. For a printer,
`print_in_cmyk` (`printing/print_pdf.py`) has WeasyPrint print them in the
printer's CMYK, as it does the photos.

- Where: WeasyPrint reads every colour of an SVG with one function, however
  the drawing writes it: an attribute, a `style`, a `<style>`, inherited,
  `currentColor`, the black of a shape that sets no fill. For a printer that
  function gives the colour in the printer's CMYK, its alpha kept. md2pdf
  rewrites no drawing, so it keeps no grammar of colours beside WeasyPrint's:
  `drawings.ts` finds the colours of a drawing for the two things that need its
  text (inverting it for a dark page, checking a template's drawings for RGB),
  and an inverted drawing is read by WeasyPrint like any other, so it is
  converted after its inversion. The client's file is never touched and a PDF
  for the screen keeps its RGB.
- To what: the conversion of a photo's colours (from sRGB, relative
  colorimetric with black point compensation). A colour already in CMYK, or in
  a space no device draws (Lab), is left as it is.
- A neutral grey (red, green and blue equal), black included, goes to black ink
  alone, as a printer expects of a line or a letter. Its tint is not
  `1 - grey`: black ink alone prints a mid grey lighter than a screen shows it.
  It is the tint that prints, by the printer's own profile, as light as the
  grey converted as a photo's colour would, and black is full black.
- A gradient: WeasyPrint reads the alpha of a stop as its fourth channel and
  writes every shading in DeviceRGB, with three channels, so a gradient whose
  stops are CMYK is dropped without a word. The patch has a CMYK stop answer
  with its four channels and its alpha, and has a shading whose functions give
  four channels written in DeviceCMYK; a linear and a radial gradient share
  the code. It holds for the screen too, where a drawing may write CMYK.
- Transparency groups: WeasyPrint writes each in DeviceRGB (a drawing's, a
  gradient's, a CSS opacity's), which PDF/X-4 refuses under a CMYK output
  intent. For a printer they are written in DeviceCMYK.
- A picture a drawing holds (a `data:` PNG or JPEG, as Inkscape embeds one) is
  fetched as any image. The patch marks each raster image fetched while an SVG
  draws an `<image>`, and the photo's path converts it: its pixels and
  transparency kept, an image already in CMYK left alone.
- A drawing of the template is the designer's, and refused in RGB at the door
  as its CSS is (`checks.ts`). Those it checks are the drawings its stylesheets
  draw (`url()`), not every SVG of its folder: the pictures beside a starter
  are the text's, which the engine converts.

The integration tests draw an invented drawing holding each of these and read
its PDF as a person would: the operators and shadings of the PDF, the images
poppler lists, the colours of the rendered page within the photos' tolerance,
and veraPDF's PDF/X-4. The booklet starter, whose dark page draws inverted
drawings, passes the same way.
