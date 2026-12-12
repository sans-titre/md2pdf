# SPDX-License-Identifier: GPL-3.0-or-later
"""Draws the invented photos test-md2pdf.sh prints for a printer.

Run in the app container, whose Python has Pillow: draw-photos.py FOLDER BANDS,
BANDS being the JSON list of the colours (r, g, b) of the vertical bands of the
photo, which read-colours.py checks once printed.
"""

import json
import sys

from PIL import Image, ImageDraw

folder, bands = sys.argv[1], json.loads(sys.argv[2])


def striped(size):
    image = Image.new("RGB", size)
    width = size[0] // len(bands)
    for index, colour in enumerate(bands):
        ImageDraw.Draw(image).rectangle(
            (index * width, 0, (index + 1) * width, size[1]), fill=tuple(colour)
        )
    return image


# Pixels enough for 150 dpi on a column of the report's width.
striped((1600, 1000)).save(f"{folder}/photo.png")

# A phone's photo, far finer than its column needs, its grain what a JPEG weighs.
grain = Image.effect_noise((4000, 2500), 12).convert("RGB")
Image.blend(striped((4000, 2500)), grain, 0.1).save(f"{folder}/phone.jpg", quality=92)

# A screenshot: flat colours and thin lines, which blended edges make heavier.
screenshot = Image.new("RGB", (1600, 1000), "white")
for y in range(10, 1000, 7):
    for x in range(10, 1600, 11):
        ImageDraw.Draw(screenshot).line((x, y, x + 5, y + 4), fill=(20, 20, 40))
screenshot.save(f"{folder}/screenshot.png")

# A magenta frame round a clear middle (black, with no alpha), and a half-clear
# red inside it, left of the middle.
logo = Image.new("RGBA", (1600, 1000), (0, 0, 0, 0))
ImageDraw.Draw(logo).rectangle((0, 0, 1599, 999), outline=(190, 40, 110, 255), width=60)
ImageDraw.Draw(logo).rectangle((240, 300, 560, 700), fill=(220, 30, 30, 128))
logo.save(f"{folder}/logo.png")

striped((800, 500)).save(f"{folder}/photo.jpg", quality=90)
Image.linear_gradient("L").resize((800, 500)).save(f"{folder}/grey.png")
striped((800, 500)).convert("P", palette=Image.Palette.ADAPTIVE, colors=8).save(
    f"{folder}/palette.png", transparency=0
)
Image.new("I;16", (800, 500), 30000).save(f"{folder}/deep.png")

# Stored 800 wide, 500 high, and drawn turned: 500 wide, 800 high.
exif = Image.Exif()
exif[0x0112] = 6
striped((800, 500)).save(f"{folder}/turned.jpg", exif=exif, quality=90)

Image.new("CMYK", (640, 400), (255, 0, 0, 0)).save(f"{folder}/cyan.jpg", quality=95)
