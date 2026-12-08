# SPDX-License-Identifier: GPL-3.0-or-later
"""Cuts a font into subsets, as Fontsource gives a family: one file per range of characters.

Run in the app container, whose Python has fontTools: split-font.py FONT FOLDER
NAME=RANGES…. Each RANGES is a CSS unicode-range (U+0000-00FF,U+0131), and each
file is FOLDER/NAME.ttf, with no hinting, as the subsets of Google's fonts are.
"""

import re
import sys

from fontTools import subset

font_file, folder = sys.argv[1:3]
RANGE = re.compile(r"U\+([0-9A-F]+)(?:-([0-9A-F]+))?", re.I)


def codepoints(ranges):
    """The code points a CSS unicode-range names."""
    return [
        code
        for first, last in RANGE.findall(ranges)
        for code in range(int(first, 16), int(last or first, 16) + 1)
    ]


for argument in sys.argv[3:]:
    name, ranges = argument.split("=", 1)
    options = subset.Options(hinting=False, layout_features=["*"], notdef_outline=True)
    font = subset.load_font(font_file, options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codepoints(ranges))
    subsetter.subset(font)
    subset.save_font(font, f"{folder}/{name}.ttf", options)
