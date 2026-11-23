#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Runs inside a clean container, called by test-deb.sh.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
source "$(dirname "$0")/test-lib.sh"

trap 'echo "✗ line $LINENO: $BASH_COMMAND"; echo "— server log —"; cat /tmp/tampon.log 2>/dev/null' ERR

echo "— installing"
apt-get update -qq > /dev/null
apt-get install -y -qq /tmp/tampon.deb curl jq poppler-utils desktop-file-utils > /dev/null 2>&1

desktop-file-validate /usr/share/applications/tampon.desktop
[ -f /usr/share/icons/hicolor/scalable/apps/tampon.svg ]
[ -f /usr/share/doc/tampon/copyright ]
grep -q "Baptiste Laporte" /usr/share/doc/tampon/copyright
# Minimal Ubuntu images drop /usr/share/doc/* except copyright, so check the package itself.
# grep reads the whole listing: -q would stop early and break dpkg-deb's pipe.
dpkg-deb -c /tmp/tampon.deb | grep '/usr/share/doc/tampon/THIRD-PARTY-NOTICES.md$' > /dev/null
ls /usr/lib/tampon/python/lib/python3.*/LICENSE.txt > /dev/null
echo "✓ Desktop entry, icon and copyright"

echo "— starting tampon"
TAMPON_NO_BROWSER=1 tampon > /tmp/tampon.log 2>&1 &
SERVER_PID=$!
wait_for_server 30 0.5
echo "✓ UI is served"

USER_SPACE="$HOME/Documents/Tampon"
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
echo "✓ Templates, examples, guide, printers and profiles seeded into ~/Documents/Tampon"
[ -w "$USER_SPACE/templates/report/report.css" ]
echo "✓ Seeded files are writable"

curl -sf "$BASE_URL/preview/letter" -o /tmp/preview.pdf
pdftotext /tmp/preview.pdf - | grep -q "Partnership request"
echo "✓ Previews a seeded template with its example"

for job in "Report test:report:$USER_SPACE/templates/report/report.md" \
           "Letter test:letter:$USER_SPACE/templates/letter/letter.md"; do
  IFS=: read -r title template markdown <<< "$job"
  pdf=$(compose "$title" "$template" "$markdown" | jq -re .file)
  pages=$(pdfinfo "$USER_SPACE/$pdf" | awk '/^Pages:/{print $2}')
  [ "$pages" -ge 1 ]
  echo "✓ Composes $template → $pdf ($pages pages)"
done

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "", "template": "report"}' | jq -e '.error' > /dev/null
echo "✓ Rejects empty content"

# The compiled server holds the reader's catalogs in itself and finds Tampon's
# own, with the words and the name of the pasted text, in share/messages.
refusal() { # the error told for a text with HTML and an unknown block
  curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
    -d '{"markdown": "One<br>two\n\n::: box\nhello\n:::", "template": "report", "meta": {"title": "x"}}' \
    | jq -re .error
}
[ -f /usr/lib/tampon/share/messages/en.json ] && [ -f /usr/lib/tampon/share/messages/fr.json ]
english=$(refusal)
grep -q "^Your text, line 1: \"<br>\" is HTML" <<< "$english"
grep -q "this template has no" <<< "$english"
echo "✓ Tells a refused text in English, with Tampon's words"

# Without TAMPON_NO_BROWSER, as when launched from the desktop menu.
tampon > /tmp/tampon2.log 2>&1
grep -q "already running" /tmp/tampon2.log
echo "✓ A second launch reuses the running instance"

# A second launch exits before seeding, so restart cold to exercise it.
echo "/* user-edit */" >> "$USER_SPACE/templates/report/report.css"
kill "$SERVER_PID" 2>/dev/null || true
wait "$SERVER_PID" 2>/dev/null || true
TAMPON_NO_BROWSER=1 LANG=fr_FR.UTF-8 tampon > /tmp/tampon3.log 2>&1 &
SERVER_PID=$!
wait_for_server 30 0.5
grep -q "user-edit" "$USER_SPACE/templates/report/report.css"
echo "✓ Seeding does not overwrite user edits"

# This server was started in French: the system's language.
french=$(refusal)
grep -q "^Votre texte, ligne 1" <<< "$french"
grep -q "ce modèle n'a aucun bloc" <<< "$french"
echo "✓ Tells a refused text in the system's language, French, with Tampon's words"

echo "— uninstalling"
kill "$SERVER_PID" 2>/dev/null || true
wait "$SERVER_PID" 2>/dev/null || true
apt-get purge -y -qq tampon > /dev/null
hash -r
! command -v tampon > /dev/null 2>&1
[ ! -e /usr/bin/tampon ]
[ ! -e /usr/lib/tampon ]
[ ! -e /usr/share/applications/tampon.desktop ]
[ ! -e /usr/share/icons/hicolor/scalable/apps/tampon.svg ]
[ ! -e /usr/share/doc/tampon ]
! dpkg -s tampon > /dev/null 2>&1
echo "✓ Clean uninstall, nothing left under /usr"

[ -d "$USER_SPACE/templates" ] && [ -f "$USER_SPACE/examples/field-notes/field-notes.md" ]
grep -q "user-edit" "$USER_SPACE/templates/report/report.css"
echo "✓ User data in ~/Documents/Tampon is preserved"
