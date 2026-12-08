# SPDX-License-Identifier: GPL-3.0-or-later
"""Prints what a PDF paints with, as text.

Run in the app container: read-pdf.py FILE. Each stream's dictionary, then its
content when that is text, decompressed: the operators of the pages, and the
objects a PDF packs together (colour spaces, shadings, graphics states). Fonts,
profiles and pixels are binary and left out, as is poppler's job to read them.
"""

import re
import sys
import zlib

data = open(sys.argv[1], "rb").read()
for stream in re.finditer(rb"\d+ 0 obj\s*<<(.*?)>>\s*stream\r?\n", data, re.S):
    length = re.search(rb"/Length (\d+)", stream.group(1))
    if length is None:
        continue
    content = data[stream.end() : stream.end() + int(length.group(1))]
    if b"/FlateDecode" in stream.group(1):
        content = zlib.decompress(content)
    print(stream.group(1).decode("latin-1"))
    if all(byte in b"\t\n\r" or 32 <= byte < 127 for byte in content[:200]):
        print(content.decode("latin-1"))
