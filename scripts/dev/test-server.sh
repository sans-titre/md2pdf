#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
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

# A PDF for a printer, `sample`: PDF/X-4, its trim box inside a bleed box 3 mm
# wider, as veraPDF reads it.
check_printer_pdf() { # file, from output/
  local boxes trim_x bleed_x
  in_app pdfinfo -meta "/app/output/$1" | grep -q 'PDF/X-4' || fail "$1: a printer's PDF is not PDF/X-4"
  # pdfinfo -box prints "TrimBox: x0 y0 x1 y1": the bleed box starts 3 mm (8.5 pt) further out.
  boxes=$(in_app pdfinfo -box "/app/output/$1")
  trim_x=$(awk '/^TrimBox:/ { print $2; exit }' <<< "$boxes")
  bleed_x=$(awk '/^BleedBox:/ { print $2; exit }' <<< "$boxes")
  awk -v t="$trim_x" -v b="$bleed_x" 'BEGIN { d = t - b; exit !(d > 8.4 && d < 8.6) }' \
    || fail "$1: a printer's PDF has no 3 mm bleed (trim $trim_x, bleed $bleed_x)"
  check_pdfx "$1"
}

file=$(jq -n --rawfile md <(body_of templates/report/report.md) \
  '{markdown: $md, template: "report", printer: "sample", meta: {title: "Print test"}}' \
  | curl -sf -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d @- | jq -r .file)
check_printer_pdf "$file"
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
# The pages of a PDF as pdftotext writes them, cut at its form feeds. Each reads
# all its input: with pipefail, an awk that stops early would fail the pipe.
page_with() { in_app pdftotext -layout "/app/output/$file" - | awk -v RS='\f' -v t="$1" 'index($0, t) && !found { found = NR } END { if (found) print found }'; }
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

# The example's PNG is shown at its own size, 96 dpi: its warning is on stderr,
# and told on purpose by the test of the coarse photo below.
done_line=$(md2pdf "$md2pdf_dir/field-notes.md" 2> /dev/null)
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

# A drawing that carries its picture inside itself (data:, as Inkscape embeds
# one) is printed whole; one that names a file of the disk (file://, here the
# example's own PNG, which the container has) gets nothing of it.
pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
cat > "$md2pdf_dir/drawing.svg" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20">
  <image x="0" y="0" width="20" height="20" href="data:image/png;base64,$pixel"/>
  <image x="20" y="0" width="20" height="20" href="file:///app/examples/field-notes/images/tides.png"/>
</svg>
SVG
printf -- '---\ntemplate: report\ntitle: Drawing\ndate: June 2026\nauthor: Jane Doe\n---\n\n![A drawing](drawing.svg)\n' \
  > "$md2pdf_dir/drawing.md"
md2pdf "$md2pdf_dir/drawing.md" > /dev/null || fail "md2pdf: a drawing with a picture inside is not composed"
sizes=$(in_app pdfimages -list "/app/$md2pdf_dir/drawing.pdf" | awk 'NR > 2 && $3 == "image" { print $4 "x" $5 }')
grep -qx '1x1' <<< "$sizes" || fail "md2pdf: the picture a drawing carries inside itself (data:) is not printed"
! grep -qx "${png_size/ /x}" <<< "$sizes" || fail "md2pdf: a drawing put a file of the disk (file://) into the PDF"
echo "✓ md2pdf prints the picture a drawing carries inside itself, never a file of the disk it names"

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

# What the template's stylesheet does not style is refused at its line: the
# letter's names no h4, and neither the letter's nor the report's names sup.
cat > "$md2pdf_dir/unstyled.md" <<'MARKDOWN'
---
template: letter
title: Unstyled
date: June 2026
author: Jane Doe
---

# Unstyled

#### A level the letter does not draw
MARKDOWN
unstyled="$md2pdf_dir/unstyled.md"
status=0
md2pdf "$unstyled" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a heading the template does not style, not 1"
[ "$(wc -l < "$md2pdf_dir/stderr")" = 1 ] || fail "md2pdf does not tell the heading's refusal in one line"
grep -q "^$unstyled, line 10: a heading of level 4 (####) is not in this template" "$md2pdf_dir/stderr" \
  || fail "md2pdf does not refuse a #### the template does not style, with its line"
[ ! -e "$md2pdf_dir/unstyled.pdf" ] || fail "md2pdf left a PDF for a heading the template does not style"
sup_refusal=$(jq -n '{markdown: "# Title\n\nm^2^", template: "report", meta: {title: "Sup"}}' \
  | curl -s -w '\n%{http_code}' -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d @-)
[ "$(tail -n 1 <<< "$sup_refusal")" = 400 ] || fail "a pasted superscript the template does not style is not answered 400"
head -n -1 <<< "$sup_refusal" | jq -e '(.told | map(.id) == ["superscript-in-text"]) and .told[0].line == 3' > /dev/null \
  || fail "a pasted superscript the template does not style is not refused at its line"
echo "✓ Refuses what the template's stylesheet does not style, at its line: a #### by md2pdf, a pasted superscript"

# A wrong use is a usage sentence on stderr and status 2, a done file its PDF's path or its done line.
status=0
md2pdf > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 2 ] || fail "md2pdf with no file exits $status, not 2"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf with no file writes on stdout"
grep -q '^Usage: md2pdf <file.md> \[--printer <name>\] \[--json\] \[--watch\]$' "$md2pdf_dir/stderr" || fail "md2pdf with no file does not say its usage"
md2pdf "$md2pdf_dir/field-notes.md" --json 2> /dev/null | jq -e --arg file "$md2pdf_dir/field-notes.pdf" '
  select(.type == "done") | .format == 0 and .id == "pdf-ready" and .values.file == $file and (.text | contains($file))' > /dev/null \
  || fail "md2pdf --json does not end on its done line"
echo "✓ md2pdf tells its usage with status 2, and ends on a done line with --json"

# md2pdf --watch, the text saved by a person on this host: the PDF made again,
# a refusal told with the PDF before it left in place, a signal (Ctrl+C)
# ending it. What it tells and its process id are written beside the text,
# which a save there that is not the text's or an image's leaves alone.
watched="$md2pdf_dir/field-notes.md"
watch_out="$md2pdf_dir/watch.out"
docker exec -d tampon-dev sh -c 'echo $$ > "$1/watch.pid"; exec bun run src/cli.ts --watch "$2" > "$1/watch.out" 2>&1' \
  sh "$md2pdf_dir" "$watched"
eventually() { # command…: true within 30 seconds
  for _ in $(seq 1 60); do "$@" && return 0; sleep 0.5; done
  return 1
}
pdf_says() { in_app pdftotext "$md2pdf_dir/field-notes.pdf" - 2> /dev/null | grep -qF "$1"; }
eventually grep -qx "$md2pdf_dir/field-notes.pdf" "$watch_out" || fail "md2pdf --watch does not compose the file first"
printf '\nA paragraph saved while watched.\n' >> "$watched"
eventually pdf_says "saved while watched" || fail "md2pdf --watch does not compose the file again when it is saved"
printf '\n<b>Bold</b>\n' >> "$watched"
eventually grep -q '"<b>" is HTML' "$watch_out" || fail "md2pdf --watch does not tell a refusal"
pdf_says "saved while watched" || fail "md2pdf --watch does not leave the PDF before a refusal"
# kill is the shell's own in the container, not a program docker exec finds.
watch_alive() { in_app sh -c 'kill -0 "$(cat "$1/watch.pid")" 2> /dev/null' sh "$md2pdf_dir"; }
watch_ended() { ! watch_alive; }
watch_alive || fail "md2pdf --watch is not running before Ctrl+C"
in_app sh -c 'kill -INT "$(cat "$1/watch.pid")"' sh "$md2pdf_dir"
eventually watch_ended || fail "md2pdf --watch does not end on Ctrl+C"
echo "✓ md2pdf --watch composes the file again at each save, tells a refusal over the PDF before it, ends on Ctrl+C"
rm -rf "$md2pdf_dir"

# md2pdf --printer: a PDF for a printer from a file, as /compose makes one for
# the interface; a printer that is not there is told as a sentence in the
# system's language, with no PDF, and --json tells the PDF made on its done line.
md2pdf_dir=$(mktemp -d output/md2pdf-XXXXXX)
chmod 755 "$md2pdf_dir"
cp templates/report/report.md "$md2pdf_dir/memo.md"
done_line=$(md2pdf --printer sample "$md2pdf_dir/memo.md")
[ "$done_line" = "$md2pdf_dir/memo.pdf" ] || fail "md2pdf --printer does not say where the PDF is: $done_line"
check_printer_pdf "${md2pdf_dir#output/}/memo.pdf"
rm "$md2pdf_dir/memo.pdf"
md2pdf "$md2pdf_dir/memo.md" --json --printer sample | jq -e --arg file "$md2pdf_dir/memo.pdf" '
  .type == "done" and .id == "pdf-ready" and .values.file == $file' > /dev/null \
  || fail "md2pdf --printer --json does not end on its done line"
rm "$md2pdf_dir/memo.pdf"
status=0
md2pdf --printer nowhere "$md2pdf_dir/memo.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a printer that is not there, not 1"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf writes on stdout for a printer that is not there"
grep -q '^There is no printer "nowhere"; the printers are: .*sample' "$md2pdf_dir/stderr" \
  || fail "md2pdf does not tell a printer that is not there"
[ ! -e "$md2pdf_dir/memo.pdf" ] || fail "md2pdf left a PDF for a printer that is not there"
in_app env LANG=fr_FR.UTF-8 bun run src/cli.ts --printer nowhere "$md2pdf_dir/memo.md" 2> "$md2pdf_dir/stderr" || true
grep -q "^Il n'y a pas d'imprimeur « nowhere »" "$md2pdf_dir/stderr" \
  || fail "md2pdf does not tell a printer that is not there in the system's language"
status=0
md2pdf --printer 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 2 ] || fail "md2pdf --printer with no name exits $status, not 2"
echo "✓ md2pdf --printer makes a PDF for a printer from a file, and tells a printer that is not there"

# --watch for a printer also watches the printers' folder: a printer that is not
# there is told, then written, and the PDF is made. The command runs in a user
# space of its own (the container's printers are read only), seeded on its first
# round as the installed Tampon's is.
space="$md2pdf_dir/space"
watch_out="$md2pdf_dir/watch.out"
docker exec -d tampon-dev sh -c 'echo $$ > "$1/watch.pid"; exec env TAMPON_USER_SPACE=1 TAMPON_OUTPUT_DIR="$2" bun run src/cli.ts --watch --printer mine "$3" > "$1/watch.out" 2>&1' \
  sh "/app/$md2pdf_dir" "/app/$space" "/app/$md2pdf_dir/memo.md"
eventually grep -q 'There is no printer "mine"' "$watch_out" || fail "md2pdf --watch does not tell a printer that is not there"
cp printers/sample.txt "$space/printers/mine.txt"
eventually test -s "$md2pdf_dir/memo.pdf" || fail "md2pdf --watch does not make the PDF when the printer is written"
check_printer_pdf "${md2pdf_dir#output/}/memo.pdf"
in_app sh -c 'kill -INT "$(cat "$1/watch.pid")"' sh "$md2pdf_dir"
eventually watch_ended || fail "md2pdf --watch for a printer does not end on Ctrl+C"
echo "✓ md2pdf --watch for a printer composes again when the printer's file is written"
rm -rf "$md2pdf_dir"

# A photo too coarse for the size it is printed at is told at its line, before
# a blurred page comes out of a printer. The templates leave an image its size,
# so the text is composed with a copy of the report that shows a photo as wide
# as its column, in a user space of the command's own, as a client's template
# would be. The coarse photo has 240 pixels over 6.7 inches, the sharp one ten
# times more.
md2pdf_dir=$(mktemp -d output/md2pdf-XXXXXX)
chmod 755 "$md2pdf_dir"
space="$md2pdf_dir/space"
space_md2pdf() { in_app env TAMPON_USER_SPACE=1 TAMPON_OUTPUT_DIR="/app/$space" bun run src/cli.ts "$@"; }
space_md2pdf > /dev/null 2>&1 || true
cp -r "$space/templates/report" "$space/templates/wide"
mv "$space/templates/wide/report.css" "$space/templates/wide/wide.css"
rm "$space/templates/wide/report.md"
printf '\nimg { width: 100%%; }\n' >> "$space/templates/wide/wide.css"
in_app /opt/weasyprint/bin/python3 -c '
import sys
from PIL import Image
for name, size in (("coarse.png", (240, 150)), ("sharp.png", (2400, 1500))):
    Image.new("RGB", size, (200, 80, 40)).save(f"{sys.argv[1]}/{name}")' "$md2pdf_dir"
cat > "$md2pdf_dir/memo.md" <<'MARKDOWN'
---
template: wide
title: A memo
date: June 2026
author: Jane Doe
---

# A memo

A line before.

![A coarse photo](coarse.png)

![A sharp photo](sharp.png)
MARKDOWN
memo="$md2pdf_dir/memo.md"
told_line="$memo, line 12: the image coarse.png has only [0-9]* dpi at the size it is printed, under the 150 dpi"

# For the screen: a warning at the image's line, the PDF made, status 0. The dpi
# told is what poppler reads from the PDF.
status=0
space_md2pdf "$memo" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 0 ] || fail "md2pdf exits $status for a coarse photo on the screen, not 0"
[ "$(cat "$md2pdf_dir/stdout")" = "$md2pdf_dir/memo.pdf" ] || fail "md2pdf does not say where the PDF is for a coarse photo"
[ "$(wc -l < "$md2pdf_dir/stderr")" = 1 ] || fail "md2pdf does not warn of the coarse photo alone: $(cat "$md2pdf_dir/stderr")"
grep -q "^$told_line" "$md2pdf_dir/stderr" || fail "md2pdf does not warn of the coarse photo at its line: $(cat "$md2pdf_dir/stderr")"
[ "$(head -c 5 "$md2pdf_dir/memo.pdf")" = "%PDF-" ] || fail "md2pdf makes no PDF for a coarse photo on the screen"
dpi=$(sed 's/.* has only \([0-9]*\) dpi.*/\1/' "$md2pdf_dir/stderr")
in_app pdfimages -list "/app/$md2pdf_dir/memo.pdf" | awk -v dpi="$dpi" '$4 == 240 { found = 1; ok = ($13 - dpi <= 1 && dpi - $13 <= 1) } END { exit !(found && ok) }' \
  || fail "md2pdf tells $dpi dpi for the coarse photo, which is not what poppler reads in its PDF"
space_md2pdf "$memo" --json > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || fail "md2pdf --json exits non-zero for a coarse photo on the screen"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf --json writes on stderr for a coarse photo"
jq -s -e --arg file "$memo" '
  length == 2
  and (.[0] | .format == 0 and .type == "warning" and .id == "image-resolution" and .file == $file and .line == 12
       and .values.src == "coarse.png" and .values.threshold == 150 and .values.dpi < 150 and (.text | startswith($file + ", line 12: ")))
  and (.[1] | .type == "done" and .id == "pdf-ready")' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf --json does not tell the coarse photo as a warning line, then its done line"
in_app env TAMPON_USER_SPACE=1 TAMPON_OUTPUT_DIR="/app/$space" LANG=fr_FR.UTF-8 bun run src/cli.ts "$memo" 2>&1 > /dev/null \
  | grep -q "l'image coarse.png n'a que $dpi ppp" || fail "md2pdf does not warn of the coarse photo in the system's language"
echo "✓ md2pdf warns of a photo too coarse for its size at its line, makes the PDF, status 0, as a sentence or a warning line"

# For a printer: a refusal at the same line, status 1, and the PDF that was
# there stays. A printer that asks for less takes the photo.
printf 'the old PDF' > "$md2pdf_dir/memo.pdf"
status=0
space_md2pdf --printer sample "$memo" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a coarse photo for a printer, not 1"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf writes on stdout for a coarse photo for a printer"
[ "$(wc -l < "$md2pdf_dir/stderr")" = 1 ] && grep -q "^$told_line" "$md2pdf_dir/stderr" \
  || fail "md2pdf does not refuse the coarse photo at its line: $(cat "$md2pdf_dir/stderr")"
grep -q "has only $dpi dpi" "$md2pdf_dir/stderr" \
  || fail "md2pdf tells another dpi for the photo in a PDF for a printer than for the screen: $(cat "$md2pdf_dir/stderr")"
[ "$(cat "$md2pdf_dir/memo.pdf")" = "the old PDF" ] || fail "md2pdf replaced the PDF for a photo a printer refuses"
[ "$(ls -A "$md2pdf_dir" | grep -c '^\.tampon-')" = 0 ] || fail "md2pdf left its working folder beside the file"
status=0
space_md2pdf --printer sample "$memo" --json > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf --json exits $status for a coarse photo for a printer, not 1"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf --json writes on stderr for a coarse photo for a printer"
jq -s -e --arg file "$memo" '
  length == 1 and (.[0] | .format == 0 and .type == "refusal" and .id == "image-resolution" and .file == $file and .line == 12
                          and .values.src == "coarse.png" and .values.threshold == 150)' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf --json does not tell the coarse photo as a refusal line"
printf 'profile: FOGRA39\nbleed: 3mm\nmarks: none\nmin-resolution: 30\n' > "$space/printers/lenient.txt"
printf 'profile: FOGRA39\nbleed: 3mm\nmarks: none\nmin-resolution: 400\n' > "$space/printers/strict.txt"
space_md2pdf --printer lenient "$memo" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || fail "a printer that asks for 30 dpi refuses a photo at $dpi"
[ ! -s "$md2pdf_dir/stderr" ] || fail "a printer that asks for 30 dpi warns of a photo at $dpi: $(cat "$md2pdf_dir/stderr")"
[ "$(head -c 5 "$md2pdf_dir/memo.pdf")" = "%PDF-" ] || fail "md2pdf makes no PDF for a printer that takes the photo"
status=0
space_md2pdf --printer strict "$memo" 2> "$md2pdf_dir/stderr" > /dev/null || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for photos under the 400 dpi a printer asks, not 1"
grep -q "line 12: the image coarse.png has only $dpi dpi at the size it is printed, under the 400 dpi" "$md2pdf_dir/stderr" \
  && grep -q "line 14: the image sharp.png has only 36[0-9] dpi at the size it is printed, under the 400 dpi" "$md2pdf_dir/stderr" \
  || fail "md2pdf does not refuse each photo under the printer's 400 dpi at its line: $(cat "$md2pdf_dir/stderr")"
echo "✓ md2pdf refuses a photo too coarse for a printer at its line and keeps the PDF before; the printer's own threshold wins"

# --watch tells it at each round.
watch_out="$md2pdf_dir/watch.out"
docker exec -d tampon-dev sh -c 'echo $$ > "$1/watch.pid"; exec env TAMPON_USER_SPACE=1 TAMPON_OUTPUT_DIR="$2" bun run src/cli.ts --watch "$3" > "$1/watch.out" 2>&1' \
  sh "$md2pdf_dir" "/app/$space" "$memo"
warnings_told() { [ "$(grep -c "^$told_line" "$watch_out")" -ge "$1" ]; }
eventually warnings_told 1 || fail "md2pdf --watch does not warn of the coarse photo at its first round"
printf '\nA line saved while watched.\n' >> "$memo"
eventually warnings_told 2 || fail "md2pdf --watch does not warn of the coarse photo again at the next round"
in_app sh -c 'kill -INT "$(cat "$1/watch.pid")"' sh "$md2pdf_dir"
eventually watch_ended || fail "md2pdf --watch does not end on Ctrl+C"
echo "✓ md2pdf --watch warns of the coarse photo at each round"

# A photo for a printer is in the printer's CMYK: no RGB image is left in its
# PDF (veraPDF's PDF/X-4 refuses one), its pixels are as many, its colours once
# a page is rendered are close to the original, a transparency is kept, and a
# PDF for the screen keeps its RGB. The photos are invented, drawn here.
#
# The colours are those a person sees, drawn by pdftoppm. "Close" is a tolerance
# of 40 per channel: a CMYK profile cannot print every colour of a screen (the
# last band, a saturated blue, is the furthest a colour goes from what ink
# prints) and pdftoppm draws CMYK by its own rule. It leaves room for that and
# none for a conversion lost, a CMYK read inverted or an alpha dropped, which
# is off by a whole channel.
TOLERANCE=40
BANDS='[[230,170,140],[110,160,220],[80,140,60],[170,70,50],[220,200,150],[40,40,50],[128,128,128],[40,70,200]]'
docker exec -i tampon-dev /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir" "$BANDS" < scripts/dev/draw-photos.py

photos_text() { # name image…: a text holding only these images
  printf -- '---\ntemplate: wide\ntitle: Photos\ndate: June 2026\nauthor: Jane Doe\n---\n\n' > "$md2pdf_dir/$1.md"
  for image in "${@:2}"; do printf '![A picture](%s)\n\n' "$image" >> "$md2pdf_dir/$1.md"; done
}
# The images of a PDF as pdfimages lists them, the header left out.
images_of() { in_app pdfimages -list "/app/$md2pdf_dir/$1.pdf" | tail -n +3; }
# The worst difference, in one channel, between the colours a page of a PDF
# shows at each sample (scripts/dev/read-colours.py) and the ones it should.
worst_colour_difference() { # name samples-json
  in_app pdftoppm -r 96 -png -singlefile "/app/$md2pdf_dir/$1.pdf" "/app/$md2pdf_dir/$1-page"
  docker exec -i tampon-dev /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/$1-page.png" "$2" < scripts/dev/read-colours.py
}
close_to_original() { # name samples-json, for a printer's PDF
  local worst
  worst=$(worst_colour_difference "$1" "$2")
  [ "$worst" -le "$TOLERANCE" ] || fail "$1: a colour of the printed photo is $worst off its original, over $TOLERANCE"
}
bands_samples=$(jq -c '[length as $n | to_entries[] | [(.key + 0.5) / $n, 0.5, .value]]' <<< "$BANDS")

photos_text photo photo.png
space_md2pdf --printer sample "$md2pdf_dir/photo.md" > /dev/null || fail "md2pdf --printer sample does not compose a photo"
images=$(images_of photo)
[ "$(wc -l <<< "$images")" = 1 ] && awk '$3 == "image" && $4 == 1600 && $5 == 1000 && $6 == "cmyk" { found = 1 } END { exit !found }' <<< "$images" \
  || fail "the photo of a printer's PDF is not one CMYK image of the pixels it had: $images"
check_printer_pdf "${md2pdf_dir#output/}/photo.pdf"
close_to_original photo "$bands_samples"
space_md2pdf "$md2pdf_dir/photo.md" > /dev/null || fail "md2pdf does not compose a photo for the screen"
awk '$3 == "image" && $4 == 1600 && $6 == "rgb" { found = 1 } END { exit !found }' <<< "$(images_of photo)" \
  || fail "the photo of a PDF for the screen is not left in RGB"
echo "✓ A photo for a printer has no RGB left, its pixels, its colours close to the original, veraPDF's PDF/X-4 passing; the screen's stays RGB"

# A JPEG photo keeps its colours too: Pillow writes a CMYK JPEG with its channels
# inverted, and the PDF has to read them back.
photos_text jpeg photo.jpg
space_md2pdf --printer lenient "$md2pdf_dir/jpeg.md" > /dev/null || fail "md2pdf does not compose a JPEG photo for a printer"
close_to_original jpeg "$bands_samples"
echo "✓ A JPEG photo for a printer keeps its colours"

# A transparency is kept: the clear middle of a logo, black underneath, is the
# page's white and not black; the half-clear red is the red mixed with white.
photos_text logo logo.png
logo_samples='[[0.01, 0.5, [190, 40, 110]], [0.25, 0.5, [237, 142, 142]], [0.75, 0.5, [255, 255, 255]]]'
space_md2pdf --printer sample "$md2pdf_dir/logo.md" > /dev/null || fail "md2pdf --printer sample does not compose a logo with transparency"
images=$(images_of logo)
awk '$3 == "image" && $6 == "cmyk" { image = 1 } $3 == "smask" && $4 == 1600 && $5 == 1000 { mask = 1 } END { exit !(image && mask) }' <<< "$images" \
  || fail "the logo of a printer's PDF is not a CMYK image with a soft mask: $images"
if awk '$3 == "image" && $6 != "cmyk" { bad = 1 } END { exit !bad }' <<< "$images"; then fail "the logo of a printer's PDF has an image that is not CMYK"; fi
check_printer_pdf "${md2pdf_dir#output/}/logo.pdf"
close_to_original logo "$logo_samples"
space_md2pdf "$md2pdf_dir/logo.md" > /dev/null || fail "md2pdf does not compose a logo for the screen"
[ "$(worst_colour_difference logo "$logo_samples")" -le "$TOLERANCE" ] || fail "the logo for the screen does not show its transparency as the printer's does"
echo "✓ A logo with transparency keeps it in a printer's PDF: its clear middle is the page, its half-clear red is mixed with it"

# Every other kind of image: a JPEG stays a JPEG, a greyscale, a palette and a
# 16-bit grey image are CMYK too, a palette's transparency is a soft mask, the
# turn a JPEG asks for by its EXIF is made once (500 wide, 800 high).
photos_text others photo.jpg grey.png palette.png deep.png turned.jpg
space_md2pdf --printer lenient "$md2pdf_dir/others.md" > /dev/null || fail "md2pdf does not compose photos of every kind for a printer"
images=$(images_of others)
[ "$(awk '$3 == "image" && $6 == "cmyk" { n++ } END { print n + 0 }' <<< "$images")" = 5 ] \
  && [ "$(awk '$3 == "image" { n++ } END { print n + 0 }' <<< "$images")" = 5 ] \
  || fail "a photo of a printer's PDF is not CMYK, one image each: $images"
awk '$3 == "image" && $4 == 800 && $5 == 500 && $9 == "jpeg" { found = 1 } END { exit !found }' <<< "$images" \
  || fail "a JPEG of a printer's PDF is no longer a JPEG"
awk '$3 == "image" && $4 == 500 && $5 == 800 && $9 == "jpeg" { found = 1 } END { exit !found }' <<< "$images" \
  || fail "a JPEG turned by its EXIF is not 500 wide and 800 high in a printer's PDF"
awk '$3 == "smask" { found = 1 } END { exit !found }' <<< "$images" || fail "the transparency of a palette is lost in a printer's PDF"
check_printer_pdf "${md2pdf_dir#output/}/others.pdf"
echo "✓ Every other image of a printer's PDF is CMYK: JPEG, greyscale, palette with its transparency, 16-bit grey, a turn by EXIF"

# An image already in CMYK is the designer's: it goes into the PDF as it is, and
# Adobe's inverted channels are read back (cyan stays cyan).
photos_text cyan cyan.jpg
space_md2pdf --printer lenient "$md2pdf_dir/cyan.md" > /dev/null || fail "md2pdf does not compose a CMYK photo for a printer"
in_app pdfimages -j "/app/$md2pdf_dir/cyan.pdf" "/app/$md2pdf_dir/cyan-image"
cmp "$md2pdf_dir/cyan-image-000.jpg" "$md2pdf_dir/cyan.jpg" || fail "a CMYK JPEG is not left as it is in a printer's PDF"
close_to_original cyan '[[0.5, 0.5, [0, 172, 239]]]'
echo "✓ An image already in CMYK is left as it is, and cyan stays cyan"

# A drawing for a printer is in the printer's CMYK, as its photos are: each
# colour its SVG writes (a hex, a function, a name), a stroke, the black of a
# shape with no fill, a half-clear fill, a linear and a radial gradient, and the
# picture it holds inside itself. A PDF for the screen keeps its RGB. The
# drawing is invented (scripts/dev/draw-drawing.py) and read as a person reads
# it: the PDF's operators and shadings (scripts/dev/read-pdf.py), poppler's
# images, and the colours of the page as drawn, within the photos' tolerance.
docker exec -i tampon-dev /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir" < scripts/dev/draw-drawing.py
photos_text drawing drawing.svg
photos_text empty empty.svg
# The worst difference, in one channel, between the colours a page of a PDF
# shows at each sample, as pdftocairo draws it: pdftoppm leaves out a gradient
# WeasyPrint writes whose stops are opaque, in a PDF for the screen as well.
worst_drawn_difference() { # name samples-json
  in_app pdftocairo -r 96 -png -singlefile "/app/$md2pdf_dir/$1.pdf" "/app/$md2pdf_dir/$1-page"
  docker exec -i tampon-dev /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/$1-page.png" "$2" < scripts/dev/read-colours.py
}
# What a PDF paints with, as text.
read_pdf() { docker exec -i tampon-dev /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/$1.pdf" < scripts/dev/read-pdf.py; }
# The drawing's colours at where they are in it, as fractions of its frame: red,
# a hsl blue edged with a grey stroke, a half-clear green over white, the black
# a shape with no fill draws, a linear gradient at a tenth, a half and nine
# tenths, a radial one at its centre and four fifths out, then the picture's
# orange and its half-clear blue over white.
drawing_samples='[
  [0.14375, 0.2, [200, 50, 50]], [0.38125, 0.2, [46, 115, 184]], [0.2875, 0.2, [128, 128, 128]],
  [0.61875, 0.2, [147, 187, 152]], [0.85625, 0.2, [0, 0, 0]],
  [0.0925, 0.52, [213, 165, 72]], [0.2625, 0.52, [145, 145, 120]], [0.4325, 0.52, [77, 125, 168]],
  [0.675, 0.52, [240, 200, 60]], [0.745, 0.52, [96, 88, 108]],
  [0.796875, 0.52, [220, 110, 30]], [0.928125, 0.52, [142, 182, 237]]]'

space_md2pdf --printer sample "$md2pdf_dir/empty.md" > /dev/null || fail "md2pdf --printer sample does not compose an empty drawing"
space_md2pdf --printer sample "$md2pdf_dir/drawing.md" > /dev/null || fail "md2pdf --printer sample does not compose a drawing"
bare=$(read_pdf empty)
drawn=$(read_pdf drawing)
# No RGB is left: no operator, no colour space, in the pages, the shadings or the images.
if grep -qE ' (rg|RG)$|DeviceRGB' <<< "$drawn"; then fail "a drawing for a printer has RGB left in its PDF"; fi
if [ -n "$(images_of drawing | awk '$6 == "rgb"')" ]; then fail "the picture a drawing holds is RGB in a printer's PDF"; fi
# What the drawing paints, apart from the template's own colours: its black
# lines and black shapes are black ink alone, and so is a grey.
colours_of() { grep -aE '^[0-9. ]+ (scn|SCN)$'; }
inked=$(colours_of <<< "$drawn" | grep -vxFf <(colours_of <<< "$bare") || true)
grep -qx '0 0 0 1 SCN' <<< "$inked" || fail "the black stroke of a drawing is not black ink alone"
grep -qx '0 0 0 1 scn' <<< "$inked" || fail "the black of a shape with no fill is not black ink alone"
grep -qE '^0 0 0 0\.[0-9]+ SCN$' <<< "$inked" || fail "the grey stroke of a drawing is not black ink alone"
# Its gradients are shaded in CMYK, linear and radial; its half-clear fill has its alpha.
grep -q 'ShadingType 2/ColorSpace /DeviceCMYK' <<< "$drawn" || fail "the linear gradient of a drawing is not shaded in CMYK"
grep -q 'ShadingType 3/ColorSpace /DeviceCMYK' <<< "$drawn" || fail "the radial gradient of a drawing is not shaded in CMYK"
if grep -q 'ca 0.5' <<< "$bare" || ! grep -q 'ca 0.5' <<< "$drawn"; then fail "the half-clear fill of a drawing has not its alpha in a printer's PDF"; fi
# Its picture is a CMYK image with its soft mask, as a photo's is.
images=$(images_of drawing)
awk '$3 == "image" && $4 == 16 && $5 == 16 && $6 == "cmyk" { image = 1 } $3 == "smask" && $4 == 16 { mask = 1 } END { exit !(image && mask) }' <<< "$images" \
  || fail "the picture of a drawing is not a CMYK image with a soft mask: $images"
check_printer_pdf "${md2pdf_dir#output/}/drawing.pdf"
worst=$(worst_drawn_difference drawing "$drawing_samples")
[ "$worst" -le "$TOLERANCE" ] || fail "a colour of the printed drawing is $worst off its original, over $TOLERANCE"
echo "✓ A drawing for a printer has no RGB left: black ink alone for its blacks and greys, its gradients shaded in CMYK, its picture CMYK, veraPDF's PDF/X-4 passing, its colours close to the original"

# A PDF for the screen keeps the drawing as it is, in RGB, gradients included.
space_md2pdf "$md2pdf_dir/drawing.md" > /dev/null || fail "md2pdf does not compose a drawing for the screen"
shown=$(read_pdf drawing)
grep -qx '0.784314 0.196078 0.196078 rg' <<< "$shown" || fail "the red of a drawing for the screen is not left in RGB"
grep -q 'ShadingType 2/ColorSpace /DeviceRGB' <<< "$shown" || fail "the gradient of a drawing for the screen is not left in RGB"
if grep -q 'ShadingType 2/ColorSpace /DeviceCMYK' <<< "$shown"; then fail "the gradient of a drawing for the screen is in CMYK"; fi
[ "$(worst_drawn_difference drawing "$drawing_samples")" -le 10 ] || fail "the drawing for the screen does not show its colours"
echo "✓ A drawing for the screen keeps its RGB"

# A drawing of the template is the designer's, as its stylesheet's colours are:
# in RGB it is refused for a printer at the door, naming its file, its line and
# its colour, and drawn as it is for the screen; in device-cmyk() it passes. A
# drawing beside a text is the text's, which the engine converts, so the
# template's own `images/` (the starters') are left aside.
cp -r "$space/templates/report" "$space/templates/night"
mv "$space/templates/night/report.css" "$space/templates/night/night.css"
rm "$space/templates/night/report.md"
printf '\n@page { background: url("art/night.svg") no-repeat border-box; }\n' >> "$space/templates/night/night.css"
mkdir "$space/templates/night/art"
night="$space/templates/night/art/night.svg"
printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" preserveAspectRatio="none">\n  <rect width="1" height="1" fill="#ff0000"/>\n</svg>\n' > "$night"
printf -- '---\ntemplate: night\ntitle: Night\ndate: June 2026\nauthor: Jane Doe\n---\n\n# Night\n' > "$md2pdf_dir/night.md"
space_md2pdf "$md2pdf_dir/night.md" > /dev/null || fail "md2pdf does not compose, for the screen, a template whose drawing is in RGB"
status=0
space_md2pdf --printer sample "$md2pdf_dir/night.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a template whose drawing is in RGB, for a printer, not 1"
grep -qF 'a PDF for a printer takes colours in CMYK, device-cmyk(), not art/night.svg, line 2: #ff0000' "$md2pdf_dir/stderr" \
  || fail "md2pdf does not tell the RGB colour of the template's drawing with its file and line: $(cat "$md2pdf_dir/stderr")"
sed -i 's/#ff0000/device-cmyk(0 1 1 0)/' "$night"
space_md2pdf --printer sample "$md2pdf_dir/night.md" > /dev/null || fail "md2pdf does not compose, for a printer, a template whose drawing is in device-cmyk()"
check_printer_pdf "${md2pdf_dir#output/}/night.pdf"
echo "✓ A drawing of the template in RGB is refused for a printer, with its file, line and colour; in device-cmyk() it prints as PDF/X-4"

# The booklet starter for a printer: its drawings (its dark page's, inverted)
# are converted as the text's, and its PDF is PDF/X-4. The printer takes the
# starter's small PNG (the starters' photos are not sharp enough for `sample`).
mkdir "$md2pdf_dir/booklet"
cp -r templates/booklet/booklet.md templates/booklet/images "$md2pdf_dir/booklet/"
space_md2pdf --printer lenient "$md2pdf_dir/booklet/booklet.md" > /dev/null || fail "md2pdf --printer does not compose the booklet starter"
if grep -qE ' (rg|RG)$|DeviceRGB' <<< "$(docker exec -i tampon-dev /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/booklet/booklet.pdf" < scripts/dev/read-pdf.py)"; then
  fail "the booklet starter for a printer has RGB left in its PDF"
fi
check_printer_pdf "${md2pdf_dir#output/}/booklet/booklet.pdf"
echo "✓ The booklet starter, drawings inverted on its dark page included, is PDF/X-4 for a printer, with no RGB left"
rm -rf "$md2pdf_dir"

# The booklet: its starter composed as a person would, then read as one reads
# the PDF. Its cover has no running head, its contents tells the page of each
# heading, its dark page is dark with its drawing light, and a note called in a
# box is at the foot of its page.
md2pdf_dir=$(mktemp -d output/md2pdf-XXXXXX)
chmod 755 "$md2pdf_dir"
cp -r templates/booklet/booklet.md templates/booklet/images "$md2pdf_dir/"
md2pdf "$md2pdf_dir/booklet.md" > /dev/null
# page_with and page_text read $file, the PDF's path under output/.
file="${md2pdf_dir#output/}/booklet.pdf"
[ "$(head -c 5 "output/$file")" = "%PDF-" ] || fail "md2pdf makes no PDF of the booklet starter"

# The cover is page 1: its title is there once, not again as a running head,
# and no foot (the collection, the page numbers) is under it.
page_text 1 | grep -qF "By Ada Fernsby" || fail "booklet: the cover does not show its authors"
[ "$(page_text 1 | grep -c "Seedlings")" = 1 ] || fail "booklet: the cover has a running head"
if page_text 1 | grep -qE 'Garden Notes|[0-9] ?/ ?[0-9]'; then fail "booklet: the cover has a foot"; fi
page_text 2 | grep -qF "Seedlings on a windowsill" || fail "booklet: the second page has no running head"
page_text 2 | grep -qE "Garden Notes +2 ?/ ?[0-9]+" || fail "booklet: the second page has no foot with its page"

# Each heading after the contents, as the text writes it, is listed there with
# the number of the page it is on.
heading_page() { # heading: the first page after the contents where it stands alone on a line
  in_app pdftotext -layout "/app/output/$file" - | awk -v RS='\f' -v h="$1" '
    NR > 2 && !found { n = split($0, lines, "\n"); for (i = 1; i <= n; i++) { l = lines[i]; gsub(/^ +| +$/, "", l); if (l == h) found = NR } }
    END { if (found) print found }'
}
listed_page() { # heading: the number its line of the contents ends with
  page_text 2 | awk -v h="$1" '
    { l = $0; sub(/^ +/, "", l); if (index(l, h) == 1) { rest = substr(l, length(h) + 1); if (rest ~ /^ +[0-9]+ *$/) { gsub(/ /, "", rest); number = rest } } }
    END { if (number) print number }'
}
headings=$(awk '/^::: contents/ { seen = 1 } seen && /^##? / && !/^# Contents/ { sub(/^#+ /, ""); print }' templates/booklet/booklet.md)
[ "$(wc -l <<< "$headings")" -ge 8 ] || fail "booklet: the starter has too few headings to try its contents"
while IFS= read -r heading; do
  there=$(heading_page "$heading")
  [ -n "$there" ] || fail "booklet: \"$heading\" is not a heading of its own on a page"
  [ "$(listed_page "$heading")" = "$there" ] || fail "booklet: the contents does not give \"$heading\" its page, $there"
done <<< "$headings"
if page_text 2 | grep -q 'Seedlings on a windowsill *[0-9]'; then fail "booklet: the contents lists the cover"; fi

# A figure's caption is shown, and the PNG is in the PDF.
[ -n "$(page_with "Figure 1: A seed tray on a windowsill")" ] || fail "booklet: a figure's caption is missing"
[ -n "$(page_with "Figure 3: Six stages of a seedling")" ] || fail "booklet: the caption of the PNG figure is missing"
in_app pdfimages -list "/app/output/$file" | awk '$3 == "image" && $4 == 480 && $5 == 120 { found = 1 } END { exit !found }' \
  || fail "booklet: the PNG of the starter is not in its PDF"

# A note called in a box sits at the foot of its page, under the body, and is
# numbered after the one called in the text.
call=$(page_with "Look at the tray each morning")
page_text "$call" | grep -q '^ *2\. A towel laid flat' || fail "booklet: the note called in a box is not numbered 2 on its page"
page_text "$call" | awk '/Look at the tray/ { body = NR } /A towel laid flat/ { note = NR } END { exit !(note > body) }' \
  || fail "booklet: the note called in a box is not under the body of its page"
page_text "$(page_with "weeks of patience")" | grep -q '^ *1\. A sill facing south' || fail "booklet: the first note is not at the foot of its page"

# One pixel of a page, as grey from 0 (black) to 255 (white), read where no
# text reaches: in its left margin, or just left of the column, inside the
# black of a dark page; and how many pixels of a page are light.
pixel_at() { # page x
  in_app pdftoppm -gray -r 20 -f "$1" -l "$1" -x "$2" -y 100 -W 1 -H 1 "/app/output/$file" | tail -c 1 | od -An -tu1 | tr -d ' '
}
margin_pixel() { pixel_at "$1" 10; }
grid_pixel() { pixel_at "$1" 26; }
light_pixels() { # page
  in_app pdftoppm -gray -r 10 -f "$1" -l "$1" "/app/output/$file" | od -An -v -tu1 | tr -s ' ' '\n' | awk '$1 > 200 { n++ } END { print n + 0 }'
}
# The share of light pixels, in hundredths, of the band of a page above the
# word that opens a caption, between the margins: where its drawing is.
light_above() { # page word
  local y
  y=$(in_app pdftotext -bbox -f "$1" -l "$1" "/app/output/$file" - | awk -F'"' -v w=">$2<" 'index($0, w) { print int($4); exit }')
  in_app pdftoppm -gray -r 36 -f "$1" -l "$1" -x 50 -y $(((y - 100) / 2)) -W 198 -H 45 "/app/output/$file" | tail -c $((198 * 45)) | od -An -v -tu1 | tr -s ' ' '\n' | awk 'NF { n++; if ($1 > 128) l++ } END { print int(100 * l / n) }'
}
dark=$(heading_page "Sow and cover")
day=$(heading_page "Into the light")
[ "$(grid_pixel "$dark")" -lt 64 ] || fail "booklet: the dark page is not dark"
[ "$(margin_pixel "$dark")" -gt 250 ] || fail "booklet: the black of the dark page goes past the grid"
[ "$(margin_pixel "$day")" -gt 250 ] || fail "booklet: the light page is not white"
[ "$(margin_pixel 2)" -gt 250 ] || fail "booklet: a page of text is not white"
# The drawing on the dark page is inverted: light lines on the dark page, not
# black ones lost on it (none light), nor a light card behind it (most light).
drawn=$(light_above "$dark" "Figure")
[ "$drawn" -ge 1 ] || fail "booklet: the drawing on the dark page is not drawn light"
[ "$drawn" -le 30 ] || fail "booklet: the drawing on the dark page is on a light card"
[ "$(light_pixels "$day")" -gt 5000 ] || fail "booklet: the light page is not mostly white"

in_app pdffonts "/app/output/$file" | tail -n +3 | awk '$(NF-4) != "yes" || $1 !~ /Atkinson-?Hyperlegible/ { bad = 1 } END { exit bad }' \
  || fail "booklet: a font is not the template's, or not embedded"
verapdf --flavour ua1 --format text "/data/$file" | grep '^PASS' > /dev/null \
  || fail "booklet: not an accessible PDF (PDF/UA)"
echo "✓ Composes the booklet starter: a cover with no running head, a contents with each heading's page, a caption, a note in a box, a dark page with its drawing light, accessible (PDF/UA)"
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

curl -s "$BASE_URL/templates" | jq -e 'index("report") and index("letter") and index("booklet")' > /dev/null
echo "✓ Lists templates"

[ "$(curl -sf "$BASE_URL/preview/report" | head -c 5)" = "%PDF-" ]
[ "$(curl -sf "$BASE_URL/preview/booklet" | head -c 5)" = "%PDF-" ]
echo "✓ Previews a template, one with boxes and images too"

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
