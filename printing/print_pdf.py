# SPDX-License-Identifier: GPL-3.0-or-later

"""WeasyPrint run with the protocols it may fetch read as URL schemes.

md2pdf lets WeasyPrint fetch over HTTP only, so that nothing a text holds can
put a file of the disk into a PDF. WeasyPrint's own --allowed-protocols reads
a protocol as what comes before "://", which a data: address has not: a
picture a drawing (an SVG) carries inside itself as data: is then refused,
whatever is allowed. This reads the scheme as a URL has it.

Only the layout knows the size an image is printed at, so the document is laid
out once, each raster image's pixels and the size of its box are written to
the file --images names, and the PDF is written from that same layout.

For a printer, --cmyk gives the printer's profile and the address the text's
images are fetched under: each raster image (PNG, JPEG) of the text is
printed in that profile (see CmykRasterImage). It takes the arguments md2pdf
hands WeasyPrint's command, no other:

    print_pdf.py --allowed-protocols http,https,data --pdf-variant pdf/ua-1 \\
        --images IMAGES_JSON [--cmyk PROFILE_URL IMAGES_URL] URL PDF
"""

import argparse
import json
import logging
from contextlib import closing, suppress
from io import BytesIO
from urllib.parse import urlsplit

import pydyf
import weasyprint.images
from PIL import Image, ImageCms
from weasyprint import DEFAULT_OPTIONS, HTML, LOGGER, default_url_fetcher
from weasyprint.formatting_structure.boxes import ReplacedBox
from weasyprint.images import RasterImage, rotate_pillow_image

RASTER_TYPES = {"image/png", "image/jpeg"}

# What a photo's second encoding, as a CMYK JPEG, may lose: next to nothing.
JPEG_QUALITY = 95

# The colour space an ICC profile must be in to describe an image of this mode.
PROFILE_SPACES = {"L": "GRAY", "RGB": "RGB"}


class ImageOfTheText(bytes):
    """The bytes of an image of the text, which the fetcher marks for CMYK."""


def body_of(result):
    """The bytes a fetcher's result holds, whether it gives a string or a file."""
    if "string" in result:
        return result["string"]
    with closing(result["file_obj"]) as file:
        return file.read()


def guarded_fetcher(protocols, text_images=None):
    """WeasyPrint's fetcher, for the schemes in protocols only.

    A raster image fetched under the address text_images is the text's, not the
    template's: its bytes are marked as such.
    """

    def fetch(url, *args, **kwargs):
        scheme = urlsplit(url).scheme.lower()
        if scheme not in protocols:
            raise ValueError(f"URI uses disallowed protocol: {scheme}")
        result = default_url_fetcher(url, *args, **kwargs)
        if text_images and url.startswith(text_images) and result["mime_type"] in RASTER_TYPES:
            return {"string": ImageOfTheText(body_of(result)), "mime_type": result["mime_type"]}
        return result

    return fetch


class PrinterColours:
    """What an image's colours become in a printer's CMYK profile."""

    def __init__(self, profile):
        self.printer = ImageCms.ImageCmsProfile(BytesIO(profile))
        self.srgb = ImageCms.createProfile("sRGB")

    def transform(self, source, mode):
        return ImageCms.buildTransform(
            source,
            self.printer,
            mode,
            "CMYK",
            renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC,
            flags=ImageCms.Flags.BLACKPOINTCOMPENSATION,
        )

    def cmyk_of(self, image, carried):
        """An image with no alpha channel, in the printer's CMYK, same size.

        Its colours are those of the profile it carried (the bytes of one, or
        None) when lcms reads it and it fits the image, else sRGB, as a
        browser reads an untagged image. A grey image goes through sRGB unless
        its profile is a grey one.
        """
        if image.mode in ("I", "I;16"):
            image = image.point(lambda value: value * (1 / 256)).convert("L")
        mode = "L" if image.mode == "L" else "RGB"
        image = image.convert(mode)
        transform = None
        if carried:
            with suppress(ImageCms.PyCMSError, OSError):
                profile = ImageCms.ImageCmsProfile(BytesIO(carried))
                if profile.profile.xcolor_space.strip() == PROFILE_SPACES[mode]:
                    transform = self.transform(profile, mode)
        if transform is None:
            image = image.convert("RGB")
            transform = self.transform(self.srgb, "RGB")
        return ImageCms.applyTransform(image, transform)


def without_alpha(image):
    """An image's colours and, when it has transparency, its alpha channel."""
    if "transparency" not in image.info and "A" not in image.getbands():
        return image, None
    image = image.convert("LA" if image.mode == "LA" else "RGBA")
    alpha = image.getchannel("A")
    # An alpha that hides nothing is no transparency to keep.
    return image.convert(image.mode[:-1]), None if alpha.getextrema() == (255, 255) else alpha


class CmykRasterImage(RasterImage):
    """WeasyPrint's raster image, printed in the printer's CMYK when marked.

    WeasyPrint embeds CMYK only as a JPEG, never with transparency, and Pillow
    has no CMYK mode with an alpha: a CMYK photo with its transparency, or a
    PNG without loss, is out of its reach. So an image the fetcher marked is
    converted here, once WeasyPrint has turned it as its EXIF says (its pixels
    stay as many), and embedded as WeasyPrint embeds an RGB one: a JPEG stays a
    CMYK JPEG, a PNG becomes CMYK pixels compressed without loss, its alpha a
    soft mask. This reaches into WeasyPrint's internals, which is why it is
    pinned: the integration tests fail when an update breaks it.
    """

    colours = None

    def __init__(
        self,
        pillow_image,
        image_id,
        image_data,
        filename=None,
        cache=None,
        orientation="none",
        options=DEFAULT_OPTIONS,
    ):
        super().__init__(pillow_image, image_id, image_data, filename, cache, orientation, options)
        self.pixels_without_loss = False
        self.alpha_data = None
        if isinstance(image_data, ImageOfTheText):
            self.convert_to_cmyk(pillow_image, orientation)

    def convert_to_cmyk(self, pillow_image, orientation):
        oriented = rotate_pillow_image(pillow_image, orientation)
        # An image already in CMYK has the colours its designer chose.
        if oriented.mode == "CMYK":
            return
        colours, alpha = without_alpha(oriented)
        cmyk = self.colours.cmyk_of(colours, oriented.info.get("icc_profile"))
        self.mode = "CMYK"
        if oriented.format in ("JPEG", "MPO"):
            jpeg = BytesIO()
            cmyk.save(jpeg, "JPEG", quality=JPEG_QUALITY, subsampling=0)
            self.format = "JPEG"
            # Pillow writes a CMYK JPEG with Adobe's marker and its channels
            # inverted, which a Decode array turns back.
            self.invert_colors = True
            self.image_data = self.cache_image_data(jpeg.getvalue())
            return
        # The four channels as a PNG's, whose Flate data a PDF reads as CMYK.
        pixels = Image.frombytes("RGBA", cmyk.size, cmyk.tobytes())
        self.format = "PNG"
        self.pixels_without_loss = True
        self.image_data = self.cache_image_data(self._get_png_data(pixels), slot="stream")
        if alpha is not None:
            self.alpha_data = self.cache_image_data(self._get_png_data(alpha), slot="streamalpha")

    def flate_stream(self, data, colour_space, colours, interpolate):
        return pydyf.Stream(
            [data],
            extra=pydyf.Dictionary(
                {
                    "Type": "/XObject",
                    "Subtype": "/Image",
                    "Width": self.width,
                    "Height": self.height,
                    "ColorSpace": colour_space,
                    "BitsPerComponent": 8,
                    "Interpolate": "true" if interpolate else "false",
                    "Filter": "/FlateDecode",
                    "DecodeParms": pydyf.Dictionary(
                        {"Predictor": 15, "Colors": colours, "Columns": self.width}
                    ),
                }
            ),
        )

    def get_x_object(self, interpolate, dpi_ratio):
        if not self.pixels_without_loss:
            return super().get_x_object(interpolate, dpi_ratio)
        image = self.flate_stream(self.image_data, "/DeviceCMYK", 4, interpolate)
        if self.alpha_data is not None:
            image.extra["SMask"] = self.flate_stream(
                self.alpha_data, "/DeviceGray", 1, interpolate
            )
        return image


def print_in_cmyk(profile):
    """From now on, the images the fetcher marks are printed in profile (its bytes)."""
    CmykRasterImage.colours = PrinterColours(profile)
    weasyprint.images.RasterImage = CmykRasterImage


def used_index(img):
    """The number md2pdf gave this use of an image in its page (data-use), or None."""
    use = img.get("data-use")
    return int(use) if use is not None and use.isdigit() else None


def measured_images(document):
    """Each raster img the pages draw, one entry for each box.

    A drawing (an SVG) has no resolution and is left out. The size of a box is
    in CSS pixels, as WeasyPrint lays it out; an image is in the pixels of its
    file, turned the way its EXIF orientation asks, as it is drawn. A page's
    boxes are reached through its private _page_box: WeasyPrint has no public
    way to them.
    """
    for page in document.pages:
        for box in page._page_box.descendants():
            if not isinstance(box, ReplacedBox) or box.element_tag != "img":
                continue
            image = box.replacement
            if not isinstance(image, RasterImage):
                continue
            yield {
                "src": box.element.get("src"),
                "use": used_index(box.element),
                "pixels": {"width": image.width, "height": image.height},
                "box": {"width": box.width, "height": box.height},
            }


def main():
    parser = argparse.ArgumentParser(prog="print_pdf.py")
    parser.add_argument("--allowed-protocols", required=True)
    parser.add_argument("--pdf-variant", required=True)
    parser.add_argument("--images")
    parser.add_argument("--cmyk", nargs=2, metavar=("PROFILE_URL", "IMAGES_URL"))
    parser.add_argument("url")
    parser.add_argument("pdf")
    args = parser.parse_args()
    # What WeasyPrint warns about goes to stderr, as its command does: md2pdf
    # writes it to its log.
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
    LOGGER.addHandler(handler)
    protocols = {p.strip().lower() for p in args.allowed_protocols.split(",") if p.strip()}
    profile_url, text_images = args.cmyk or (None, None)
    fetcher = guarded_fetcher(protocols, text_images)
    if profile_url:
        print_in_cmyk(body_of(fetcher(profile_url)))
    html = HTML(args.url, url_fetcher=fetcher)
    document = html.render(pdf_variant=args.pdf_variant)
    if args.images:
        with open(args.images, "w", encoding="utf-8") as images:
            json.dump(list(measured_images(document)), images)
    document.write_pdf(args.pdf, pdf_variant=args.pdf_variant)


if __name__ == "__main__":
    main()
