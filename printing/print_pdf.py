# SPDX-License-Identifier: GPL-3.0-or-later

"""WeasyPrint run with the protocols it may fetch read as URL schemes.

md2pdf lets WeasyPrint fetch over HTTP only, so that nothing a text holds can
put a file of the disk into a PDF. WeasyPrint's own --allowed-protocols reads
a protocol as what comes before "://", which a data: address has not: a
picture a drawing (an SVG) carries inside itself as data: is then refused,
whatever is allowed. This reads the scheme as a URL has it.

Only the layout knows the size an image is printed at, so the document is laid
out once, each raster image's pixels and the size of its box are written to
the file --images names, and the PDF is written from that same layout. It
takes the arguments md2pdf hands WeasyPrint's command, no other:

    print_pdf.py --allowed-protocols http,https,data --pdf-variant pdf/ua-1 \\
        --images IMAGES_JSON URL PDF
"""

import argparse
import json
import logging
from urllib.parse import urlsplit

from weasyprint import HTML, LOGGER, default_url_fetcher
from weasyprint.formatting_structure.boxes import ReplacedBox
from weasyprint.images import RasterImage


def guarded_fetcher(protocols):
    """WeasyPrint's fetcher, for the schemes in protocols only."""

    def fetch(url, *args, **kwargs):
        scheme = urlsplit(url).scheme.lower()
        if scheme not in protocols:
            raise ValueError(f"URI uses disallowed protocol: {scheme}")
        return default_url_fetcher(url, *args, **kwargs)

    return fetch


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
    parser.add_argument("url")
    parser.add_argument("pdf")
    args = parser.parse_args()
    # What WeasyPrint warns about goes to stderr, as its command does: md2pdf
    # writes it to its log.
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
    LOGGER.addHandler(handler)
    protocols = {p.strip().lower() for p in args.allowed_protocols.split(",") if p.strip()}
    html = HTML(args.url, url_fetcher=guarded_fetcher(protocols))
    document = html.render(pdf_variant=args.pdf_variant)
    if args.images:
        with open(args.images, "w", encoding="utf-8") as images:
            json.dump(list(measured_images(document)), images)
    document.write_pdf(args.pdf, pdf_variant=args.pdf_variant)


if __name__ == "__main__":
    main()
