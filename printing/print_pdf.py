# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte

"""WeasyPrint run with the protocols it may fetch read as URL schemes.

md2pdf lets WeasyPrint fetch over HTTP only, so that nothing a text holds can
put a file of the disk into a PDF. WeasyPrint's own --allowed-protocols reads
a protocol as what comes before "://", which a data: address has not: a
picture a drawing (an SVG) carries inside itself as data: is then refused,
whatever is allowed. This reads the scheme as a URL has it, and takes the
arguments md2pdf hands WeasyPrint's command, no other:

    print_pdf.py --allowed-protocols http,https,data --pdf-variant pdf/ua-1 URL PDF
"""

import argparse
import logging
from urllib.parse import urlsplit

from weasyprint import HTML, LOGGER, default_url_fetcher


def guarded_fetcher(protocols):
    """WeasyPrint's fetcher, for the schemes in protocols only."""

    def fetch(url, *args, **kwargs):
        scheme = urlsplit(url).scheme.lower()
        if scheme not in protocols:
            raise ValueError(f"URI uses disallowed protocol: {scheme}")
        return default_url_fetcher(url, *args, **kwargs)

    return fetch


def main():
    parser = argparse.ArgumentParser(prog="print_pdf.py")
    parser.add_argument("--allowed-protocols", required=True)
    parser.add_argument("--pdf-variant", required=True)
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
    html.write_pdf(args.pdf, pdf_variant=args.pdf_variant)


if __name__ == "__main__":
    main()
