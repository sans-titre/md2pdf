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
  file=$(compose "$title" "$template" "templates/$template/$template.md" "June 2026" "Jane Doe" | jq -r .file)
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
file=$(jq -n --rawfile md <(body_of templates/report/report.md) \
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

# HTML in a text could ask for a file of the disk to be put into the PDF
# (<a rel="attachment" href="file:///…">): the reader refuses it at the door.
trap_md=$(printf '# Trap\n\n<a rel="attachment" href="file:///etc/hostname">x</a>\n')
trapped=$(jq -n --arg md "$trap_md" '{markdown: $md, template: "report", meta: {title: "Trap"}}' \
  | curl -s -w '\n%{http_code}' -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d @-)
[ "$(tail -n 1 <<< "$trapped")" = 400 ] || fail "a text with an attachment link in HTML is not refused"
head -n -1 <<< "$trapped" | jq -e '.error | contains("is HTML")' > /dev/null \
  || fail "an attachment link in HTML is refused, but not as HTML"
echo "✓ Refuses the HTML that would put a file of the disk into a PDF"

# A text the reader refuses: every refusal at once, one per line, each with its
# line, as sentences and as data, and no PDF made. The dev server speaks
# English: its container sets no locale.
refused_md=$(printf '# Refused\n\nOne<br>two\n\n::: box\nhello\n:::\n')
pdfs_before=$(find output -name '*.pdf' | wc -l)
refusal=$(jq -n --arg md "$refused_md" '{markdown: $md, template: "report", meta: {title: "Refused"}}' \
  | curl -s -w '\n%{http_code}' -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d @-)
[ "$(tail -n 1 <<< "$refusal")" = 400 ] || fail "a text with HTML is not answered 400"
head -n -1 <<< "$refusal" | jq -e '
  (.error | split("\n")) as $lines
  | ($lines | length) == 2
  and ($lines[0] | test("^Your text, line 3: \"<br>\" is HTML"))
  and ($lines[1] | test("^Your text, line 5: \"::: box\" does not exist; this template has no"))
  and (.told | map(.line)) == [3, 5]' > /dev/null \
  || fail "a refused text does not tell the <br> and the unknown box, each with its line"
[ "$(find output -name '*.pdf' | wc -l)" = "$pdfs_before" ] || fail "a refused text left a PDF"
echo "✓ Tells every refusal of a text at once, each with its line"

# A footnote stands at the foot of its page and is numbered across the pages;
# the PDF stays accessible. Sixty paragraphs push the second call onto a later page.
notes_md=$(mktemp)
{
  printf '# Notes\n\nFirst call[^1].\n\n'
  for n in $(seq 1 60); do printf 'Filler paragraph %s.\n\n' "$n"; done
  printf 'Second call[^2].\n\n[^1]: The first note, by Jane Doe.\n\n[^2]: The second note, see example.org.\n'
} > "$notes_md"
file=$(compose "Notes test" report "$notes_md" | jq -r .file)
rm -f "$notes_md"
# The pages of a PDF as pdftotext writes them, cut at its form feeds.
page_with() { in_app pdftotext -layout "/app/output/$file" - | awk -v RS='\f' -v t="$1" 'index($0, t) { print NR; exit }'; }
page_text() { in_app pdftotext -layout "/app/output/$file" - | awk -v RS='\f' -v p="$1" 'NR == p'; }
first=$(page_with "First call")
second=$(page_with "Second call")
[ "$second" -gt "$first" ] || fail "the two calls are on one page"
page_text "$first" | grep -q '^ *1\. The first note' || fail "the first note is not at the foot of its page"
if page_text "$first" | grep -q 'The second note'; then fail "the second note is on the first call's page"; fi
page_text "$second" | grep -q '^ *2\. The second note' || fail "the second note is not numbered 2 at the foot of its page"
if page_text "$second" | grep -q 'The first note'; then fail "the first note is on the second call's page"; fi
# The foot: after the last line of the body on that page.
page_text "$second" | awk '/Filler paragraph|Second call/ { body = NR } /The second note/ { note = NR } END { exit !(note > body) }' \
  || fail "the second note is not under the body of its page"
verapdf --flavour ua1 --format text "/data/$file" | grep '^PASS' > /dev/null \
  || fail "a PDF with footnotes is not an accessible PDF (PDF/UA)"
echo "✓ Puts a footnote at the foot of its page, numbered across pages, accessible (PDF/UA)"

# md2pdf, run as a person runs it, with no server asked: a file of the example,
# composed beside its images. It is copied into the output folder, which the
# app container may write, and the old PDF that is there is replaced.
md2pdf_dir=$(mktemp -d output/md2pdf-XXXXXX)
# mktemp makes it private to the host user, and veraPDF's container is another.
chmod 755 "$md2pdf_dir"
trap 'rm -rf "$md2pdf_dir"' EXIT
md2pdf() { in_app bun run src/cli.ts "$@"; }
cp -r examples/field-notes/. "$md2pdf_dir/"
printf 'the old PDF' > "$md2pdf_dir/field-notes.pdf"

done_line=$(md2pdf "$md2pdf_dir/field-notes.md")
[ "$done_line" = "$md2pdf_dir/field-notes.pdf" ] || fail "md2pdf does not say where the PDF is: $done_line"
[ "$(head -c 5 "$md2pdf_dir/field-notes.pdf")" = "%PDF-" ] || fail "md2pdf does not replace the PDF beside the file"
[ "$(ls -A "$md2pdf_dir" | sort | tr '\n' ' ')" = "field-notes.md field-notes.pdf images " ] \
  || fail "md2pdf leaves something beside the file: $(ls -A "$md2pdf_dir")"
pdf="/app/$md2pdf_dir/field-notes.pdf"
text=$(in_app pdftotext "$pdf" -)
for expected in "Field notes from the harbour" "June 2026" "Jane Doe" "The anchorage"; do
  grep -qF "$expected" <<< "$text" || fail "md2pdf: \"$expected\" missing from the PDF of the example"
done
# The PNG, by the size its own header gives (width, then height, 4 bytes each, big-endian).
png_size=$(od -An -tu1 -j16 -N8 examples/field-notes/images/tides.png \
  | awk '{ print $1 * 16777216 + $2 * 65536 + $3 * 256 + $4, $5 * 16777216 + $6 * 65536 + $7 * 256 + $8 }')
in_app pdfimages -list "$pdf" | awk -v size="$png_size" '$3 == "image" && ($4 " " $5) == size { found = 1 } END { exit !found }' \
  || fail "md2pdf: the PNG of the example is not in its PDF"
# The container reads the PDF where it was written; veraPDF reads it from output/.
verapdf --flavour ua1 --format text "/data/${md2pdf_dir#output/}/field-notes.pdf" | grep '^PASS' > /dev/null \
  || fail "md2pdf: the PDF of the example is not an accessible PDF (PDF/UA)"
echo "✓ md2pdf composes the example beside its images, replacing the PDF there, accessible (PDF/UA)"

# A file refused: every refusal at once on stderr, one per line, exit 1, nothing
# on stdout and no PDF; as data, one line each on stdout and nothing else.
cat > "$md2pdf_dir/refused.md" <<'MARKDOWN'
---
template: report
title: Refused
date: June 2026
author: Jane Doe
colour: blue
---

# Refused

![A boat that is not there](images/missing.png)
MARKDOWN
refused="$md2pdf_dir/refused.md"
status=0
md2pdf "$refused" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a refused file, not 1"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf writes on stdout for a refused file"
[ "$(wc -l < "$md2pdf_dir/stderr")" = 2 ] || fail "md2pdf does not tell the two refusals, one per line"
head -n 1 "$md2pdf_dir/stderr" | grep -q "^$refused, line 6: the header line \"colour: blue\" is not a field" \
  || fail "md2pdf does not tell the unknown key with its line"
tail -n 1 "$md2pdf_dir/stderr" | grep -q "^$refused, line 11: the image images/missing.png is not in" \
  || fail "md2pdf does not tell the missing image with its line"
[ ! -e "$md2pdf_dir/refused.pdf" ] || fail "md2pdf left a PDF for a refused file"

status=0
md2pdf "$refused" --json > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf --json exits $status for a refused file, not 1"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf --json writes on stderr for a refused file"
jq -s -e --arg file "$refused" '
  length == 2 and all(.format == 0 and .type == "refusal" and .file == $file)
  and (map(.id) == ["unknown-field", "image-not-found"])
  and (map(.line) == [6, 11])
  and (.[1].values.src == "images/missing.png")
  and (all(.text | startswith($file + ", line ")))' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf --json does not give one refusal line each, with its id, file and line"

status=0
in_app env LANG=fr_FR.UTF-8 bun run src/cli.ts "$refused" 2> "$md2pdf_dir/stderr" || status=$?
grep -q ", ligne 6 : " "$md2pdf_dir/stderr" || fail "md2pdf does not tell a refusal in the system's language"
echo "✓ md2pdf tells a refused file's sentences on stderr, or as one line each with --json, and makes no PDF"

# A wrong use is a usage sentence on stderr and status 2, a done file its PDF's path or its done line.
status=0
md2pdf > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 2 ] || fail "md2pdf with no file exits $status, not 2"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf with no file writes on stdout"
grep -q '^Usage: md2pdf <file.md> \[--json\]$' "$md2pdf_dir/stderr" || fail "md2pdf with no file does not say its usage"
md2pdf "$md2pdf_dir/field-notes.md" --json | jq -e --arg file "$md2pdf_dir/field-notes.pdf" '
  .format == 0 and .type == "done" and .id == "pdf-ready" and .values.file == $file and (.text | contains($file))' > /dev/null \
  || fail "md2pdf --json does not end on its done line"
echo "✓ md2pdf tells its usage with status 2, and ends on a done line with --json"
rm -rf "$md2pdf_dir"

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
