#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Runs inside a clean container, called by test-deb.sh.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

USER_SPACE="$HOME/Documents/md2pdf"

trap 'echo "✗ line $LINENO: $BASH_COMMAND"; echo "— log —"; cat "$HOME/.local/state/md2pdf/md2pdf.log" 2>/dev/null' ERR

echo "— installing"
apt-get update -qq > /dev/null
apt-get install -y -qq /tmp/md2pdf.deb poppler-utils > /dev/null 2>&1

[ -f /usr/share/doc/md2pdf/copyright ]
grep -q "^Upstream-Name: md2pdf$" /usr/share/doc/md2pdf/copyright
# Minimal Ubuntu images drop /usr/share/doc/* except copyright, so check the package itself.
# grep reads the whole listing: -q would stop early and break dpkg-deb's pipe.
dpkg-deb -c /tmp/md2pdf.deb | grep '/usr/share/doc/md2pdf/THIRD-PARTY-NOTICES.md$' > /dev/null
ls /usr/lib/md2pdf/python/lib/python3.*/LICENSE.txt > /dev/null
[ -x /usr/bin/md2pdf ]
# md2pdf alone, under its one name: no desktop entry, no icon, no other name.
[ ! -e /usr/share/applications/md2pdf.desktop ]
[ ! -e /usr/share/icons/hicolor/scalable/apps/md2pdf.svg ]
# Every file installed is under md2pdf's name, but the system's own folders.
SYSTEM_FOLDERS='/\.|/usr(/bin|/lib|/share(/doc|/man(/man1)?|/bash-completion(/completions)?|/zsh(/vendor-completions)?)?)?'
[ -z "$(dpkg -L md2pdf | grep -v md2pdf | grep -vxE "$SYSTEM_FOLDERS")" ]
echo "✓ Copyright and md2pdf alone, under its one name, with no desktop entry or icon"

# Minimal images drop /usr/share/man too: the package's listing says it ships.
dpkg-deb -c /tmp/md2pdf.deb | grep '/usr/share/man/man1/md2pdf.1.gz$' > /dev/null
# Asked for help or the version, md2pdf answers and composes nothing.
md2pdf --help | grep -q '^Usage: md2pdf'
md2pdf --version | grep -Eq '^md2pdf [0-9]'
echo "✓ md2pdf's man page, --help and --version"

# A file of the example, copied where a person keeps their texts, composed beside
# its images. The first run of md2pdf seeds the user's folder.
[ ! -e "$USER_SPACE" ]
WORK=$(mktemp -d)
cp -r /usr/lib/md2pdf/share/examples/field-notes/. "$WORK/"
[ "$(md2pdf "$WORK/field-notes.md")" = "$WORK/field-notes.pdf" ]
pdftotext "$WORK/field-notes.pdf" - | grep -q "Field notes from the harbour"
pdfimages -list "$WORK/field-notes.pdf" | awk '$3 == "image" { found = 1 } END { exit !found }'
echo "✓ md2pdf composes the example beside its images"

[ -f "$USER_SPACE/templates/report/report.css" ]
[ -f "$USER_SPACE/templates/letter/letter.css" ]
[ -f "$USER_SPACE/templates/report/brick.json" ]
[ -f "$USER_SPACE/templates/report/tokens.css" ]
[ -f "$USER_SPACE/templates/README.md" ]
[ -n "$(ls -A "$USER_SPACE/templates/report/fonts"/*.ttf 2>/dev/null)" ]
[ -f "$USER_SPACE/templates/report/report.md" ]
[ -f "$USER_SPACE/templates/letter/letter.md" ]
[ -f "$USER_SPACE/examples/field-notes/field-notes.md" ]
[ -f "$USER_SPACE/printers/sample.txt" ]
[ -f "$USER_SPACE/profiles/FOGRA39.icc" ]
echo "✓ Templates, examples, guide, printers and profiles seeded into ~/Documents/md2pdf"
[ -w "$USER_SPACE/templates/report/report.css" ]
echo "✓ Seeded files are writable"

# Tab, at the prompt of each shell as the package sets it up, the word typed but
# for its end: an option of each command, a text, the person's own printers and
# templates.
apt-get install -y -qq --no-install-recommends bash-completion zsh > /dev/null 2>&1
cp "$USER_SPACE/printers/sample.txt" "$USER_SPACE/printers/offset.txt"
cd "$WORK"
cat > /tmp/whole <<'LINES'
md2pdf field-notes.md
md2pdf --printer
md2pdf --watch
md2pdf --verbose
md2pdf --output
md2pdf --json
md2pdf field-notes.md --version
md2pdf --printer offset
md2pdf --printer=offset
md2pdf font
md2pdf font add
md2pdf font add Inter --template
md2pdf font add Inter --template booklet
md2pdf font add Inter --weights
md2pdf font add Inter --no-italic
LINES
sed 's/.$//' /tmp/whole | zsh -f /tmp/tab.zsh | sed 's/[ =]*$//' > /tmp/zsh.out
diff /tmp/whole /tmp/zsh.out
bash -c '
source /usr/share/bash-completion/bash_completion
if declare -F _comp_load > /dev/null; then _comp_load md2pdf; else __load_completion md2pdf; fi
complete -p md2pdf' | grep -q _md2pdf
cd /
rm "$USER_SPACE/printers/offset.txt"
echo "✓ Tab completes md2pdf in bash and in zsh"

for template in report letter; do
  cp "$USER_SPACE/templates/$template/$template.md" "$WORK/"
  md2pdf "$WORK/$template.md" > /dev/null
  pages=$(pdfinfo "$WORK/$template.pdf" | awk '/^Pages:/{print $2}')
  [ "$pages" -ge 1 ]
  echo "✓ Composes the starter of $template ($pages pages)"
done

# A photo for a printer is printed in its CMYK, which the package's own Python
# and the Pillow it carries do: no image of the PDF is left in RGB.
/usr/lib/md2pdf/python/bin/python3 -c 'import sys; from PIL import Image; Image.new("RGB", (2000, 1200), (200, 90, 50)).save(sys.argv[1])' "$WORK/images/wide.png"
printf -- '---\ntemplate: report\ntitle: Printed\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n![A photo](images/wide.png)\n' \
  > "$WORK/printed.md"
md2pdf --printer sample "$WORK/printed.md" > /dev/null
pdfimages -list "$WORK/printed.pdf" | awk '$3 == "image" { all++ } $3 == "image" && $6 == "cmyk" { cmyk++ } END { exit !(all && all == cmyk) }'
echo "✓ md2pdf --printer prints a photo in the printer's CMYK"

# A drawing for a printer is printed in its CMYK too, which the package's
# WeasyPrint does only patched, a gradient included: no RGB is left in the PDF.
cat > "$WORK/images/drawn.svg" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 40 20">
  <defs>
    <linearGradient id="g"><stop offset="0" stop-color="#c83232"/><stop offset="1" stop-color="#3232c8"/></linearGradient>
  </defs>
  <rect width="20" height="20" fill="#c83232"/>
  <rect x="20" width="20" height="20" fill="url(#g)"/>
</svg>
SVG
printf -- '---\ntemplate: report\ntitle: Drawn\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n![A drawing](images/drawn.svg)\n' \
  > "$WORK/drawn.md"
md2pdf --printer sample "$WORK/drawn.md" > /dev/null
/usr/lib/md2pdf/python/bin/python3 - "$WORK/drawn.pdf" <<'PY'
import re
import sys
import zlib

pdf = open(sys.argv[1], "rb").read()
parts = [pdf]
for stream in re.findall(rb"stream\r?\n(.*?)\r?\nendstream", pdf, re.S):
    try:
        parts.append(zlib.decompress(stream))
    except zlib.error:
        pass
text = b"\n".join(parts)
assert b"ShadingType 2/ColorSpace /DeviceCMYK" in text, "the gradient is not shaded in CMYK"
assert b"DeviceRGB" not in text and not re.search(rb"(?m)^[0-9. ]+ (rg|RG)$", text), "RGB is left in the PDF"
PY
echo "✓ md2pdf --printer prints a drawing in the printer's CMYK, a gradient included"

# A file refused: its sentences on stderr and status 1, no PDF; in the system's
# language when it is French.
printf -- '---\ntemplate: report\ntitle: Refused\ndate: June 2026\nauthor: Jane Doe\nlang: en\ncolour: blue\n---\n\n# Refused\n' \
  > "$WORK/refused.md"
status=0
md2pdf "$WORK/refused.md" > /tmp/md2pdf.out 2> /tmp/md2pdf.err || status=$?
[ "$status" = 1 ]
[ ! -s /tmp/md2pdf.out ]
grep -q "line 7: the header line \"colour: blue\" is not a field" /tmp/md2pdf.err
[ ! -e "$WORK/refused.pdf" ]
french=$(LANG=fr_FR.UTF-8 md2pdf "$WORK/refused.md" 2>&1 || true)
grep -q ", ligne 7 : la ligne d'en-tête « colour: blue »" <<< "$french"
echo "✓ md2pdf refuses a file with its sentences, status 1, in the system's language"

# The compiled command holds the reader's catalogs in itself and finds md2pdf's
# own, with its words, in share/messages: a text with HTML and an unknown box is
# told, each refusal at its line, in English and in French.
[ -f /usr/lib/md2pdf/share/messages/en.json ] && [ -f /usr/lib/md2pdf/share/messages/fr.json ]
printf -- '---\ntemplate: report\ntitle: Refused\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\nOne<br>two\n\n::: box\nhello\n:::\n' \
  > "$WORK/html.md"
english=$(md2pdf "$WORK/html.md" 2>&1 || true)
grep -q ", line 9: \"<br>\" is HTML" <<< "$english"
grep -q ", line 11: \"::: box\" does not exist; this template has no" <<< "$english"
french=$(LANG=fr_FR.UTF-8 md2pdf "$WORK/html.md" 2>&1 || true)
grep -q ", ligne 9" <<< "$french"
grep -q "ce modèle n'a aucun bloc" <<< "$french"
[ ! -e "$WORK/html.pdf" ]
echo "✓ md2pdf tells a refused text in English and in French, with md2pdf's words"

# md2pdf font add: the compiled command holds its sentences (a template that is
# not there is refused, status 1, in the system's language), and the package's
# Python, the one the launcher names, merges the files of a font into one.
status=0
md2pdf font add Inter --template nowhere > /tmp/md2pdf.out 2> /tmp/md2pdf.err || status=$?
[ "$status" = 1 ]
[ ! -s /tmp/md2pdf.out ]
grep -q 'There is no template "nowhere"; the templates are: .*report' /tmp/md2pdf.err
french=$(LANG=fr_FR.UTF-8 md2pdf font add Inter --template nowhere 2>&1 || true)
grep -q "Il n'y a pas de modèle « nowhere »" <<< "$french"
PYTHON=$(sed -n 's/^export MD2PDF_PYTHON=//p' /usr/bin/md2pdf)
[ -x "$PYTHON" ]
"$PYTHON" - "$USER_SPACE/templates/report/fonts/SourceSerif4-Regular.ttf" "$WORK" <<'PY'
import sys

from fontTools import subset

font_file, folder = sys.argv[1:3]
for name, codes in (("a", range(0x20, 0x7F)), ("b", range(0x100, 0x180))):
    options = subset.Options(hinting=False)
    font = subset.load_font(font_file, options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    subset.save_font(font, f"{folder}/{name}.ttf", options)
PY
"$PYTHON" -I -B /usr/lib/md2pdf/share/printing/merge_fonts.py "$WORK/merged.ttf" "$WORK/a.ttf" "$WORK/b.ttf"
"$PYTHON" -c 'import sys; from fontTools.ttLib import TTFont; cmap = TTFont(sys.argv[1]).getBestCmap(); assert all(ord(c) in cmap for c in "aż")' "$WORK/merged.ttf"
echo "✓ md2pdf font add is told in English and in French, and the package's Python merges a font's files"

# A file the user edited is never overwritten when md2pdf seeds the folder again.
echo "/* user-edit */" >> "$USER_SPACE/templates/report/report.css"
md2pdf "$WORK/field-notes.md" > /dev/null
grep -q "user-edit" "$USER_SPACE/templates/report/report.css"
echo "✓ Seeding does not overwrite user edits"

echo "— uninstalling"
apt-get purge -y -qq md2pdf > /dev/null
hash -r
! command -v md2pdf > /dev/null 2>&1 || false
[ ! -e /usr/bin/md2pdf ]
[ ! -e /usr/lib/md2pdf ]
[ ! -e /usr/share/doc/md2pdf ]
[ ! -e /usr/share/bash-completion/completions/md2pdf ]
[ ! -e /usr/share/zsh/vendor-completions/_md2pdf ]
! dpkg -s md2pdf > /dev/null 2>&1 || false
echo "✓ Clean uninstall, nothing left under /usr"

[ -d "$USER_SPACE/templates" ] && [ -f "$USER_SPACE/examples/field-notes/field-notes.md" ]
grep -q "user-edit" "$USER_SPACE/templates/report/report.css"
echo "✓ User data in ~/Documents/md2pdf is preserved"
