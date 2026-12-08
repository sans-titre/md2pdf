# SPDX-License-Identifier: GPL-3.0-or-later
"""Says how far two pages drawn by pdftoppm are from each other, as a person would.

Run in the app container, whose Python has Pillow: compare-pages.py A.png B.png.
Prints how many pixels differ by more than a rounding of the greys: none for the
same glyphs drawn twice, a few hundred for a letter drawn as another. A page of
another size differs everywhere.
"""

import sys

from PIL import Image, ImageChops

first, second = (Image.open(path).convert("L") for path in sys.argv[1:3])
if first.size != second.size:
    print(first.width * first.height)
else:
    differing = ImageChops.difference(first, second).point(lambda grey: 255 if grey > 64 else 0)
    print(sum(1 for pixel in differing.tobytes() if pixel))
