#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# HTTP tests against a running Tampon server. Exits on the first failure.
set -euo pipefail
cd "$(dirname "$0")/../.." > /dev/null
source scripts/test-lib.sh

wait_for_server
echo "✓ UI is served"

fail() { echo "✗ $*" >&2; exit 1; }

# poppler-utils is in the app image, not on the host.
in_app() { docker exec tampon-dev "$@"; }

# veraPDF, the reference validator of PDF/UA, reads the PDFs in output/.
VERAPDF_IMAGE=$(cat docker/verapdf-image)
verapdf() { docker run --rm -v "$PWD/output":/data:ro -v "$PWD/test/pdfx":/pdfx:ro "$VERAPDF_IMAGE" "$@"; }

# PDF/X-4 as Tampon checks it: veraPDF's validation profile for what it sees
# of the content, its policy for the features it reports (test/pdfx/).
check_pdfx() { # file
  local report
  report=$(verapdf -p /pdfx/profile.xml --policyfile /pdfx/policy.sch \
    --extract informationDict,metadata,outputIntent,iccProfile,page --format xml "/data/$1")
  grep -q 'isCompliant="true"' <<< "$report" || fail "$1: breaks a PDF/X-4 rule of test/pdfx/profile.xml"
  grep -A2 '<policyReport' <<< "$report" | grep -q 'failedChecks="0"' \
    || fail "$1: breaks a PDF/X-4 rule of test/pdfx/policy.sch"
}

# What a person reads in a composed PDF, whatever engine printed it.
check_pdf() { # template title body_line
  local template="$1" title="$2" body="$3" file pdf text
  file=$(compose "$title" "$template" "examples/$template.md" "June 2026" "Jane Doe" | jq -r .file)
  pdf="/app/output/$file"
  in_app pdfinfo "$pdf" | grep -q 'Page size:.*(A4)' || fail "$template: not A4"
  text=$(in_app pdftotext "$pdf" -)
  for expected in "$title" "June 2026" "Jane Doe" "$body"; do
    grep -qF "$expected" <<< "$text" || fail "$template: \"$expected\" missing"
  done
  if grep -qi tampon <<< "$text"; then fail "$template: the engine's name is in the PDF"; fi
  # A font other than the template's is a fallback for a character it lacks.
  in_app pdffonts "$pdf" | tail -n +3 | awk '$(NF-4) != "yes" || $1 !~ /Atkinson-?Hyperlegible/ { bad = 1 } END { exit bad }' \
    || fail "$template: a font is not the template's, or not embedded"
  verapdf --flavour ua1 --format text "/data/$file" | grep '^PASS' > /dev/null \
    || fail "$template: not an accessible PDF (PDF/UA)"
}

check_pdf report "Report test" "Annual report"
echo "✓ Composes a report, accessible (PDF/UA)"

check_pdf letter "Letter test" "Partnership request"
echo "✓ Composes a letter, accessible (PDF/UA)"

# A PDF for a printer: PDF/X-4, its trim box inside a bleed box 3 mm wider.
file=$(jq -n --rawfile md examples/report.md \
  '{markdown: $md, template: "report", printer: "sample", meta: {title: "Print test"}}' \
  | curl -sf -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d @- | jq -r .file)
in_app pdfinfo -meta "/app/output/$file" | grep -q 'PDF/X-4' || fail "a printer's PDF is not PDF/X-4"
# pdfinfo -box prints "TrimBox: x0 y0 x1 y1": the bleed box starts 3 mm (8.5 pt) further out.
boxes=$(in_app pdfinfo -box "/app/output/$file")
trim_x=$(awk '/^TrimBox:/ { print $2; exit }' <<< "$boxes")
bleed_x=$(awk '/^BleedBox:/ { print $2; exit }' <<< "$boxes")
awk -v t="$trim_x" -v b="$bleed_x" 'BEGIN { d = t - b; exit !(d > 8.4 && d < 8.6) }' \
  || fail "a printer's PDF has no 3 mm bleed (trim $trim_x, bleed $bleed_x)"
check_pdfx "$file"
echo "✓ Composes for a printer: PDF/X-4 with its bleed, as veraPDF reads it"

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "# x", "template": "report", "printer": "nope", "meta": {"title": "x"}}' \
  | jq -e '.error' > /dev/null
echo "✓ Rejects an unknown printer"

# A character the template's fonts lack: another font draws it on screen, a
# printer's PDF refuses it.
cyrillic='{"markdown": "# Жизнь", "template": "report", "meta": {"title": "x"}}'
curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d "$cyrillic" \
  | jq -e '.file' > /dev/null || fail "a missing character blocks a PDF for the screen"
curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d "$(jq '.printer = "sample"' <<< "$cyrillic")" | jq -e '.error | contains("Ж")' > /dev/null \
  || fail "a missing character passes into a PDF for a printer"
echo "✓ Refuses a character the template's fonts lack, for a printer only"

trap_md=$(mktemp)
printf '# Trap\n\n<a rel="attachment" href="file:///etc/hostname">x</a>\n' > "$trap_md"
file=$(compose "Trap" report "$trap_md" | jq -r .file)
rm -f "$trap_md"
in_app pdfdetach -list "/app/output/$file" | grep -q '^0 embedded files' \
  || fail "a file of the disk was put into the PDF"
echo "✓ Puts no file of the disk into a PDF"

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "", "template": "report", "meta": {}}' | jq -e '.error' > /dev/null
echo "✓ Rejects empty content"

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "# x", "meta": {}}' | jq -e '.error' > /dev/null
echo "✓ Rejects a missing template"

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "# x", "template": "report", "meta": {"title": " "}}' | jq -e '.error' > /dev/null
echo "✓ Rejects a missing title"

curl -s "$BASE_URL/templates" | jq -e 'index("report") and index("letter")' > /dev/null
echo "✓ Lists templates"

[ "$(curl -sf "$BASE_URL/preview/report" | head -c 5)" = "%PDF-" ]
echo "✓ Previews a template"

[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/preview/nope")" = 404 ]
echo "✓ Rejects an unknown preview"

status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(status -X POST "$BASE_URL/compose" -H 'Content-Type: text/plain' -d '{}')" = 415 ]
echo "✓ Rejects a POST that is not JSON"

[ "$(status -H 'Origin: https://evil.example' "$BASE_URL/health")" = 403 ]
echo "✓ Rejects a foreign origin"

[ "$(status -H 'Host: evil.example' "$BASE_URL/health")" = 403 ]
echo "✓ Rejects a foreign Host header"

curl -s "$BASE_URL/health" | jq -e '.application == "tampon"' > /dev/null
echo "✓ Health check"
