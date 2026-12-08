# SPDX-License-Identifier: GPL-3.0-or-later
"""Draws the invented drawing test-server.sh prints for a printer.

Run in the app container, whose Python has Pillow: draw-drawing.py FOLDER writes
drawing.svg there. It holds what a drawing may hold in colour: flat colours
written as a hex, a function and a name, a stroke, a shape with no fill (which
draws in black), a fill that is half clear, a linear and a radial gradient, and
a picture of its own (a PNG, as an Inkscape drawing embeds one). The colours
are mild, so a printer's profile prints them close to what a screen shows;
read-colours.py checks them once printed. Its frame is black and defines where
the drawing is on the page; empty.svg is a drawing that draws nothing.
"""

import base64
import sys
from io import BytesIO

from PIL import Image, ImageDraw

folder = sys.argv[1]

# The picture the drawing holds: orange on its left half, half-clear blue on
# its right.
picture = Image.new("RGBA", (16, 16), (30, 110, 220, 128))
ImageDraw.Draw(picture).rectangle((0, 0, 7, 15), fill=(220, 110, 30, 255))
png = BytesIO()
picture.save(png, "PNG")
data = base64.b64encode(png.getvalue()).decode()

with open(f"{folder}/drawing.svg", "w", encoding="utf-8") as drawing:
    drawing.write(
        f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#e6aa3c"/>
      <stop offset="1" stop-color="#3c78b4"/>
    </linearGradient>
    <radialGradient id="sun" r="0.5">
      <stop offset="0" stop-color="#f0c83c"/>
      <stop offset="1" stop-color="#3c3c78"/>
    </radialGradient>
  </defs>
  <rect x="1" y="1" width="158" height="98" fill="none" stroke="#000" stroke-width="2"/>
  <rect x="8" y="8" width="30" height="24" fill="#c83232"/>
  <rect x="46" y="8" width="30" height="24" style="fill: hsl(210 60% 45%); stroke: #808080; stroke-width: 3"/>
  <rect x="84" y="8" width="30" height="24" fill="#287832" fill-opacity="0.5"/>
  <rect x="122" y="8" width="30" height="24"/>
  <rect x="8" y="40" width="68" height="24" fill="url(#sky)"/>
  <circle cx="108" cy="52" r="14" fill="url(#sun)"/>
  <image x="124" y="40" width="28" height="24" href="data:image/png;base64,{data}"/>
</svg>
"""
    )

with open(f"{folder}/empty.svg", "w", encoding="utf-8") as empty:
    empty.write(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100">'
        '<rect width="160" height="100" fill="none"/></svg>\n'
    )
