# SPDX-License-Identifier: GPL-3.0-or-later

"""The files of a font's subsets merged into one, by fontTools.

`md2pdf font add` gets a family as several files for each variant, one per
subset (latin, latin-ext, cyrillic…). WeasyPrint embeds two files of one family
as one font and prints the second one's letters as other glyphs, so the files
of a variant are merged into one. It is run by the Python that carries
WeasyPrint, whose dependencies include fontTools:

    merge_fonts.py OUTPUT FONT [FONT…]

The first font gives the merged one its names, its metrics and its tables
fontTools takes from one font only: the caller puts the main subset (latin) first.
"""

import sys

from fontTools.merge import Merger


def main(output, fonts):
    Merger().merge(fonts).save(output)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit("usage: merge_fonts.py OUTPUT FONT [FONT…]")
    try:
        main(sys.argv[1], sys.argv[2:])
    except Exception as error:
        # One line, which md2pdf tells; the traceback is the developer's.
        sys.exit(f"{type(error).__name__}: {error}")
