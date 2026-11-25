# SPDX-License-Identifier: GPL-3.0-or-later
"""Reads colours in a page drawn by pdftoppm, as a person looks at it.

Run in the app container, whose Python has Pillow: read-colours.py PNG SAMPLES.
The picture is the biggest thing on the page that is not white: a line of text
in a margin, with its few pixels, is not part of it. Each sample is
[across, down, [r, g, b]]: where to look, as fractions of the picture, and the
colour it should be. Prints the worst difference found, in one channel.
"""

import json
import sys

from PIL import Image

page = Image.open(sys.argv[1]).convert("RGB")
inked = page.convert("L").point(lambda v: 255 if v < 245 else 0)


def extent(shares):
    """The first and last place, along a line of shares inked (0 to 255), where it is a quarter."""
    places = [place for place, share in enumerate(shares.tobytes()) if share > 63]
    return places[0], places[-1]


# Each row, then each column, averaged to one pixel: the share of it that is inked.
top, bottom = extent(inked.resize((1, page.height), Image.Resampling.BOX))
left, right = extent(inked.resize((page.width, 1), Image.Resampling.BOX))

worst = 0
for across, down, colour in json.loads(sys.argv[2]):
    seen = page.getpixel((int(left + across * (right - left)), int(top + down * (bottom - top))))
    worst = max(worst, *(abs(a - b) for a, b in zip(seen, colour)))
print(worst)
