#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# md2pdf run on files in the app container, and the PDFs it makes read as a
# person reads them, whatever engine printed them. Exits on the first failure.
# make integration keeps the container up for the time of the tests: there is
# no server and no port.
# veraPDF starts a Java machine at each run, so it reads the PDFs once per
# profile, at the end: a check queues its PDF, and the "✓" line it ends on,
# printed before veraPDF's verdict, means the rest of the check passed.
set -euo pipefail
cd "$(dirname "$0")/../.." > /dev/null

CONTAINER="${TEST_CONTAINER:-md2pdf-test}"

fail() { echo "✗ $*" >&2; exit 1; }

# md2pdf, WeasyPrint and poppler-utils are in the app image, not on the host.
in_app() { docker exec "$CONTAINER" "$@"; }
md2pdf() { in_app bun run src/cli.ts "$@"; }

# Each test works in a folder of output/, which the app container writes and
# veraPDF reads; the last one made is removed when the tests end, with the queue
# of the PDFs veraPDF reads (below).
# mktemp makes a folder private to the host user, and veraPDF's container is another.
md2pdf_dir=
queue_dir=$(mktemp -d output/md2pdf-queue-XXXXXX)
chmod 755 "$queue_dir"
trap 'rm -rf "$md2pdf_dir" "$queue_dir"' EXIT
new_work_dir() {
  md2pdf_dir=$(mktemp -d output/md2pdf-XXXXXX)
  chmod 755 "$md2pdf_dir"
}

# veraPDF, the reference validator of PDF/UA and PDF/X, reads the PDFs in output/.
VERAPDF_IMAGE=$(cat docker/verapdf-image)
verapdf() { docker run --rm -v "$PWD/output":/data:ro -v "$PWD/test/pdfx":/pdfx:ro "$VERAPDF_IMAGE" "$@"; }

# A check does not run veraPDF: it queues its PDF under a profile, ua1 (PDF/UA)
# or pdfx (PDF/X-4 as md2pdf checks it, by test/pdfx/), and the sentence it ends
# on (passed) names the PDF if veraPDF refuses it, once validate_queue has run
# veraPDF over each profile's folder. The PDF is copied when it is queued: its
# check goes on in its own folder, which may remove it or compose over it.
#   queue       a line each queued PDF: its profile, its copy, its check's sentence
#   waiting     the PDFs of the check running, which have no sentence yet
queue=
waiting=
queued=0
queue_pdf() { # profile file, from output/
  local copy="$queue_dir/$1/$((++queued))-$(basename "$2")"
  mkdir -p "$queue_dir/$1"
  cp "output/$2" "$copy"
  waiting+="$1"$'\t'"$copy"$'\n'
}
passed() { # sentence: what the check ends on
  local profile copy
  echo "✓ $1"
  while IFS=$'\t' read -r profile copy; do
    [ -z "$profile" ] || queue+="$profile"$'\t'"$copy"$'\t'"$1"$'\n'
  done <<< "$waiting"
  waiting=
}

# What veraPDF says of each PDF of a folder, one line each: "ok" or what it
# breaks, then the path. veraPDF ends on a status for a PDF it refuses, which
# these lines already tell; one it cannot read is never "ok".
verdicts_ua1() { # folder, as veraPDF sees it
  { verapdf --flavour ua1 --format text "$1" || true; } \
    | awk '$1 == "PASS" { print "ok", $2 } $1 == "FAIL" { print "ua1", $2 }'
}
# PDF/X-4 is two reads of one report: the validation profile says whether the
# PDF is compliant, the policy report how many features it fails.
verdicts_pdfx() { # folder, as veraPDF sees it
  { verapdf -p /pdfx/profile.xml --policyfile /pdfx/policy.sch \
    --extract informationDict,metadata,outputIntent,iccProfile,page --format xml "$1" || true; } \
    | awk '
      /<job>/ { compliant = 0; policy_ok = 0; in_policy = 0 }
      /<name>/ { name = $0; sub(/.*<name>/, "", name); sub(/<\/name>.*/, "", name) }
      /isCompliant="true"/ { compliant = 1 }
      /<policyReport/ { in_policy = 1 }
      in_policy && /failedChecks="/ { policy_ok = /failedChecks="0"/; in_policy = 0 }
      /<\/job>/ { print (!compliant ? "profile" : policy_ok ? "ok" : "policy"), name }'
}

# The last thing the tests do: veraPDF once per profile, then each queued PDF it
# refuses told with its check's sentence; the tests fail if there is one.
validate_queue() {
  local verdicts profile copy sentence verdict name reason failed=0 folder="/data/${queue_dir#output/}"
  verdicts=$(verdicts_ua1 "$folder/ua1"; verdicts_pdfx "$folder/pdfx")
  while IFS=$'\t' read -r profile copy sentence; do
    [ -n "$profile" ] || continue
    verdict=$(awk -v path="/data/${copy#output/}" '$2 == path { print $1 }' <<< "$verdicts")
    name=${copy##*/}
    name=${name#*-}
    # A PDF veraPDF said nothing of is refused under its own profile.
    case "${verdict:-$profile}" in
      ok) continue ;;
      ua1) reason="is not an accessible PDF (PDF/UA)" ;;
      policy) reason="breaks a PDF/X-4 rule of test/pdfx/policy.sch" ;;
      *) reason="breaks a PDF/X-4 rule of test/pdfx/profile.xml" ;;
    esac
    echo "✗ $sentence: $name $reason" >&2
    failed=1
  done <<< "$queue"
  [ "$failed" = 0 ] || exit 1
  awk -F'\t' '$1 { n[$1]++ } END { printf "✓ veraPDF, one run per profile: %d PDFs pass PDF/UA, %d pass PDF/X-4\n", n["ua1"], n["pdfx"] }' <<< "$queue"
}

# The fonts of the report and the letter, as pdffonts names them.
TEMPLATE_FONTS='Source-(Serif-4|Code-Pro)'
BOOKLET_FONTS='Atkinson-?Hyperlegible|Source-Code-Pro'

# What a person reads in the PDF md2pdf makes from a template's starter. Its
# folder stays for a check that reads the same PDF: the caller removes it.
check_starter() { # template title date body_line
  local template="$1" title="$2" date="$3" body="$4" pdf text
  new_work_dir
  cp "templates/$template/$template.md" "$md2pdf_dir/"
  md2pdf "$md2pdf_dir/$template.md" > /dev/null || fail "$template: md2pdf does not compose the starter"
  pdf="/app/$md2pdf_dir/$template.pdf"
  in_app pdfinfo "$pdf" | grep -q 'Page size:.*(A4)' || fail "$template: not A4"
  text=$(in_app pdftotext "$pdf" -)
  for expected in "$title" "$date" "Jane Doe" "$body"; do
    grep -qF "$expected" <<< "$text" || fail "$template: \"$expected\" missing"
  done
  if grep -qi md2pdf <<< "$text"; then fail "$template: the engine's name is in the PDF"; fi
  # A font other than the template's is a fallback for a character it lacks.
  in_app pdffonts "$pdf" | tail -n +3 | awk '$(NF-4) != "yes" || $1 !~ /'"$TEMPLATE_FONTS"'/ { bad = 1 } END { exit bad }' \
    || fail "$template: a font is not the template's, or not embedded"
  queue_pdf ua1 "${md2pdf_dir#output/}/$template.pdf"
}

check_starter report "Annual report" "June 2026" "Financial summary"
passed "Composes a report, accessible (PDF/UA)"
rm -rf "$md2pdf_dir"

check_starter letter "Partnership request" "12 July 2026" "What we propose"
passed "Composes a letter, accessible (PDF/UA)"

# The starter letter is one page, with the sender at the top left and the
# recipient in the window of a DL envelope with its window at the right, the A4
# folded in three (110 mm from the left edge, 50 mm from the top, 85 mm wide, 30
# mm high), and neither running head nor folio: the title and the date, which
# the head would repeat, and a folio, are not on it. It is the PDF just composed
# above, in the same folder.
pdf="/app/$md2pdf_dir/letter.pdf"
[ "$(in_app pdfinfo "$pdf" | awk '/^Pages:/ { print $2 }')" = 1 ] || fail "the starter letter is not one page"
# Each word with its box, in points (1 mm is 72 / 25.4 pt): ` <word xMin=".." yMin=".." xMax=".." yMax="..">word</word>`,
# cut at its quotes, the box in fields 2, 4, 6 and 8 and the word in the ninth.
words=$(in_app pdftotext -bbox "$pdf" -)
# A word's box is its font's, a little taller than its line: one millimetre of slack.
word_inside() { # word left_mm top_mm right_mm bottom_mm: the word is there, in that box
  awk -F'"' -v word=">$1</word>" -v box="$2 $3 $4 $5" '
    BEGIN { mm = 72 / 25.4; slack = 1; split(box, edge, " ") }
    $9 == word { found = 1
      if ($2 < (edge[1] - slack) * mm || $4 < (edge[2] - slack) * mm \
        || $6 > (edge[3] + slack) * mm || $8 > (edge[4] + slack) * mm) bad = 1 }
    END { exit !found || bad }' <<< "$words"
}
for word in Claire Director Affairs Exemples 69001 LYON; do
  word_inside "$word" 110 50 195 80 || fail "the starter letter: \"$word\" of the recipient is not in the window"
done
word_inside Jane 0 0 105 40 || fail "the starter letter: the sender is not at the top left"
text=$(in_app pdftotext "$pdf" -)
[ "$(grep -ci 'partnership request' <<< "$text")" = 1 ] || fail "the starter letter has a running head on its first page"
[ "$(grep -c '12 July 2026' <<< "$text")" = 1 ] || fail "the starter letter repeats its date in a running head"
if grep -qE '[0-9] ?/ ?[0-9]' <<< "$text"; then fail "the starter letter has a folio on its first page"; fi
rm -rf "$md2pdf_dir"

# A letter of several pages has the running head (title and date) and the folio from its second page, the sender once.
new_work_dir
awk '/^## What we propose/ { for (n = 1; n <= 24; n++) printf "Filler paragraph %s.\n\n", n } { print }' \
  templates/letter/letter.md > "$md2pdf_dir/letter.md"
md2pdf "$md2pdf_dir/letter.md" > /dev/null || fail "md2pdf does not compose a letter of several pages"
pdf="/app/$md2pdf_dir/letter.pdf"
[ "$(in_app pdfinfo "$pdf" | awk '/^Pages:/ { print $2 }')" -ge 2 ] || fail "the long letter is on one page"
first=$(in_app pdftotext -f 1 -l 1 "$pdf" -)
second=$(in_app pdftotext -f 2 -l 2 "$pdf" -)
if grep -qE '[0-9] ?/ ?[0-9]' <<< "$first"; then fail "the long letter has a folio on its first page"; fi
grep -qE '2 ?/ ?[0-9]' <<< "$second" || fail "the long letter has no folio on its second page"
grep -qi 'partnership request' <<< "$second" || fail "the long letter has no running head on its second page"
grep -qF '12 July 2026' <<< "$second" || fail "the long letter's running head has no date on its second page"
grep -qF 'Jane Doe' <<< "$first" || fail "the long letter has no sender on its first page"
if grep -qF 'Jane Doe' <<< "$second"; then fail "the long letter repeats its sender after its first page"; fi
passed "Puts a letter's recipient in the window of its envelope, its sender at the top left, and no running head or folio on its first page"
rm -rf "$md2pdf_dir"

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
  queue_pdf pdfx "$1"
}

# A footnote stands at the foot of its page and is numbered across the pages;
# the PDF stays accessible. Sixty paragraphs push the second call onto a later page.
new_work_dir
{
  printf -- '---\ntemplate: report\ntitle: Notes test\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n'
  printf '# Notes\n\nFirst call[^1].\n\n'
  for n in $(seq 1 60); do printf 'Filler paragraph %s.\n\n' "$n"; done
  printf 'Second call[^2].\n\n[^1]: The first note, by Jane Doe.\n\n[^2]: The second note, see example.org.\n'
} > "$md2pdf_dir/notes.md"
md2pdf "$md2pdf_dir/notes.md" > /dev/null || fail "md2pdf does not compose a text with footnotes"
file="${md2pdf_dir#output/}/notes.pdf"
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
queue_pdf ua1 "$file"
passed "Puts a footnote at the foot of its page, numbered across pages, accessible (PDF/UA)"
rm -rf "$md2pdf_dir"

# md2pdf, run as a person runs it: a file of the example, composed beside its
# images. It is copied into the output folder, which the app container may
# write, and the old PDF that is there is replaced.
new_work_dir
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
queue_pdf ua1 "${md2pdf_dir#output/}/field-notes.pdf"
passed "md2pdf composes the example beside its images, replacing the PDF there, accessible (PDF/UA)"

# As a person runs it on a folder (md2pdf *.md): each file its PDF beside it,
# one path a line, in their order.
cp "$md2pdf_dir/field-notes.md" "$md2pdf_dir/second.md"
both=$(md2pdf "$md2pdf_dir/field-notes.md" "$md2pdf_dir/second.md" 2> /dev/null)
[ "$both" = "$md2pdf_dir/field-notes.pdf"$'\n'"$md2pdf_dir/second.pdf" ] \
  || fail "md2pdf does not tell each file's PDF in turn: $both"
[ "$(head -c 5 "$md2pdf_dir/second.pdf")" = "%PDF-" ] || fail "md2pdf does not compose the second file"
# -o names where the PDF goes, --output=… the same; -o - sends it on the output.
named=$(md2pdf --output="$md2pdf_dir/named.pdf" "$md2pdf_dir/second.md" 2> /dev/null)
[ "$named" = "$md2pdf_dir/named.pdf" ] || fail "md2pdf -o does not say where the PDF is: $named"
[ "$(head -c 5 "$md2pdf_dir/named.pdf")" = "%PDF-" ] || fail "md2pdf -o does not write the PDF it names"
rm "$md2pdf_dir/second.pdf" "$md2pdf_dir/named.pdf"
[ "$(md2pdf -o - "$md2pdf_dir/second.md" 2> /dev/null | head -c 5)" = "%PDF-" ] \
  || fail "md2pdf -o - does not send the PDF on the output"
[ "$(ls -A "$md2pdf_dir" | sort | tr '\n' ' ')" = "field-notes.md field-notes.pdf images second.md " ] \
  || fail "md2pdf -o - leaves a file behind: $(ls -A "$md2pdf_dir")"
rm "$md2pdf_dir/second.md"
passed "md2pdf composes several files, writes where -o says, and sends the PDF on the output with -o -"

# --verbose shows on stderr what WeasyPrint prints, which the log file keeps
# otherwise; stdout stays the answer, the PDF's bytes alone with -o -. A
# WeasyPrint that says one line, as it does a warning, then prints for real (the
# image's own), so the check holds whatever the templates' stylesheets happen to
# make it say.
cat > "$md2pdf_dir/weasyprint" <<'SH'
#!/bin/sh
echo 'WARNING: Ignored `invented: 1` at 1:1, unknown property.' >&2
exec "$REAL_WEASYPRINT" "$@"
SH
chmod 755 "$md2pdf_dir/weasyprint"
real_weasyprint=$(in_app printenv MD2PDF_WEASYPRINT)
chatty() {
  in_app env MD2PDF_WEASYPRINT="/app/$md2pdf_dir/weasyprint" REAL_WEASYPRINT="$real_weasyprint" \
    bun run src/cli.ts "$@"
}
chatty "$md2pdf_dir/field-notes.md" > /dev/null 2> "$md2pdf_dir/stderr" || fail "md2pdf fails with a WeasyPrint that warns"
! grep -q 'Ignored `invented: 1`' "$md2pdf_dir/stderr" || fail "md2pdf shows what WeasyPrint prints without --verbose"
chatty --verbose "$md2pdf_dir/field-notes.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || fail "md2pdf --verbose fails"
grep -qx 'WARNING: Ignored `invented: 1` at 1:1, unknown property.' "$md2pdf_dir/stderr" \
  || fail "md2pdf --verbose does not show what WeasyPrint prints on stderr"
[ "$(cat "$md2pdf_dir/stdout")" = "$md2pdf_dir/field-notes.pdf" ] || fail "md2pdf --verbose changes what is on stdout"
chatty --verbose -o - "$md2pdf_dir/field-notes.md" > "$md2pdf_dir/piped.pdf" 2> "$md2pdf_dir/stderr" \
  || fail "md2pdf --verbose -o - fails"
grep -q 'Ignored `invented: 1`' "$md2pdf_dir/stderr" || fail "md2pdf --verbose -o - does not show what WeasyPrint prints on stderr"
[ "$(head -c 5 "$md2pdf_dir/piped.pdf")" = "%PDF-" ] && in_app pdfinfo "/app/$md2pdf_dir/piped.pdf" > /dev/null \
  || fail "md2pdf --verbose -o - does not leave the PDF clean on stdout"
chatty --verbose --json "$md2pdf_dir/field-notes.md" 2> "$md2pdf_dir/stderr" | jq -s -e 'all(.format == 0) and (last | .type == "done")' > /dev/null \
  || fail "md2pdf --verbose --json does not leave the lines of data alone on stdout"
grep -q 'Ignored `invented: 1`' "$md2pdf_dir/stderr" || fail "md2pdf --verbose --json does not show what WeasyPrint prints on stderr"
rm "$md2pdf_dir/weasyprint" "$md2pdf_dir/piped.pdf" "$md2pdf_dir/stdout" "$md2pdf_dir/stderr"
passed "md2pdf --verbose shows what WeasyPrint prints on stderr, and leaves stdout the answer, the PDF clean with -o -"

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
printf -- '---\ntemplate: report\ntitle: Drawing\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n![A drawing](drawing.svg)\n' \
  > "$md2pdf_dir/drawing.md"
md2pdf "$md2pdf_dir/drawing.md" > /dev/null || fail "md2pdf: a drawing with a picture inside is not composed"
sizes=$(in_app pdfimages -list "/app/$md2pdf_dir/drawing.pdf" | awk 'NR > 2 && $3 == "image" { print $4 "x" $5 }')
grep -qx '1x1' <<< "$sizes" || fail "md2pdf: the picture a drawing carries inside itself (data:) is not printed"
! grep -qx "${png_size/ /x}" <<< "$sizes" || fail "md2pdf: a drawing put a file of the disk (file://) into the PDF"
passed "md2pdf prints the picture a drawing carries inside itself, never a file of the disk it names"

# A file refused: every refusal at once on stderr, one per line, exit 1, nothing
# on stdout and no PDF; as data, one line each on stdout and nothing else.
cat > "$md2pdf_dir/refused.md" <<'MARKDOWN'
---
template: report
title: Refused
date: June 2026
author: Jane Doe
lang: en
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
head -n 1 "$md2pdf_dir/stderr" | grep -q "^$refused, line 7: the header line \"colour: blue\" is not a field" \
  || fail "md2pdf does not tell the unknown key with its line"
tail -n 1 "$md2pdf_dir/stderr" | grep -q "^$refused, line 12: the image images/missing.png is not in" \
  || fail "md2pdf does not tell the missing image with its line"
[ ! -e "$md2pdf_dir/refused.pdf" ] || fail "md2pdf left a PDF for a refused file"

status=0
md2pdf "$refused" --json > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf --json exits $status for a refused file, not 1"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf --json writes on stderr for a refused file"
jq -s -e --arg file "$refused" '
  length == 2 and all(.format == 0 and .type == "refusal" and .file == $file)
  and (map(.id) == ["unknown-field", "image-not-found"])
  and (map(.line) == [7, 12])
  and (.[1].values.src == "images/missing.png")
  and (all(.text | startswith($file + ", line ")))' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf --json does not give one refusal line each, with its id, file and line"

status=0
in_app env LANG=fr_FR.UTF-8 bun run src/cli.ts "$refused" 2> "$md2pdf_dir/stderr" || status=$?
grep -q ", ligne 7 : " "$md2pdf_dir/stderr" || fail "md2pdf does not tell a refusal in the system's language"
passed "md2pdf tells a refused file's sentences on stderr, or as one line each with --json, and makes no PDF"

# A text the reader refuses, with HTML and a box the template does not have:
# every refusal at once, one per line, each with its line, as sentences and as
# data, and no PDF made. The container sets no locale: the sentences are English.
cat > "$md2pdf_dir/html.md" <<'MARKDOWN'
---
template: report
title: Refused
date: June 2026
author: Jane Doe
lang: en
---

# Refused

One<br>two

::: box
hello
:::
MARKDOWN
html="$md2pdf_dir/html.md"
status=0
md2pdf "$html" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a text with HTML, not 1"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf writes on stdout for a text with HTML"
[ "$(wc -l < "$md2pdf_dir/stderr")" = 2 ] || fail "md2pdf does not tell the <br> and the unknown box, one per line"
head -n 1 "$md2pdf_dir/stderr" | grep -q "^$html, line 11: \"<br>\" is HTML" \
  || fail "md2pdf does not tell the <br> with its line"
tail -n 1 "$md2pdf_dir/stderr" | grep -q "^$html, line 13: \"::: box\" does not exist; this template has no" \
  || fail "md2pdf does not tell the unknown box with its line"
[ ! -e "$md2pdf_dir/html.pdf" ] || fail "md2pdf left a PDF for a text with HTML"
md2pdf "$html" --json > "$md2pdf_dir/stdout" 2> /dev/null || true
jq -s -e '(map(.id) == ["html-in-text", "group-none"]) and (map(.line) == [11, 13])' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf --json does not tell the <br> and the unknown box, each with its line"
passed "md2pdf tells every refusal of a text at once, each with its line, and makes no PDF"

# HTML in a text could ask for a file of the disk to be put into the PDF
# (<a rel="attachment" href="file:///…">): the reader refuses it at the door.
cat > "$md2pdf_dir/trap.md" <<'MARKDOWN'
---
template: report
title: Trap
date: June 2026
author: Jane Doe
lang: en
---

# Trap

<a rel="attachment" href="file:///etc/hostname">x</a>
MARKDOWN
status=0
md2pdf "$md2pdf_dir/trap.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a text with an attachment link in HTML, not 1"
grep -q 'is HTML' "$md2pdf_dir/stderr" || fail "an attachment link in HTML is refused, but not as HTML"
[ ! -e "$md2pdf_dir/trap.pdf" ] || fail "md2pdf left a PDF for a text with an attachment link"
passed "md2pdf refuses the HTML that would put a file of the disk into a PDF"

# A character the template's fonts lack (a Han one): the screen's PDF is made
# anyway, a printer's PDF refuses it.
cat > "$md2pdf_dir/han.md" <<'MARKDOWN'
---
template: report
title: Han
date: June 2026
author: Jane Doe
lang: en
---

# 漢字
MARKDOWN
md2pdf "$md2pdf_dir/han.md" > /dev/null || fail "a missing character blocks a PDF for the screen"
[ "$(head -c 5 "$md2pdf_dir/han.pdf")" = "%PDF-" ] || fail "md2pdf makes no PDF for a missing character on the screen"
rm "$md2pdf_dir/han.pdf"
status=0
md2pdf --printer sample "$md2pdf_dir/han.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a character no font draws, for a printer, not 1"
grep -q '漢' "$md2pdf_dir/stderr" || fail "a missing character passes into a PDF for a printer"
[ ! -e "$md2pdf_dir/han.pdf" ] || fail "md2pdf left a PDF for a character a printer refuses"
passed "md2pdf refuses a character the template's fonts lack, for a printer only"

# A file with no template, and one with no title, which an accessible PDF
# (PDF/UA) needs, are refused with their sentences.
printf '# No header\n' > "$md2pdf_dir/bare.md"
status=0
md2pdf "$md2pdf_dir/bare.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a file with no template, not 1"
grep -q 'the header names no template' "$md2pdf_dir/stderr" || fail "md2pdf does not tell a file with no template"
printf -- '---\ntemplate: report\n---\n\n# No title\n' > "$md2pdf_dir/untitled.md"
status=0
md2pdf "$md2pdf_dir/untitled.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a file with no title, not 1"
grep -q 'no "title"' "$md2pdf_dir/stderr" || fail "md2pdf does not tell a file with no title"
[ ! -e "$md2pdf_dir/bare.pdf" ] && [ ! -e "$md2pdf_dir/untitled.pdf" ] || fail "md2pdf left a PDF for a file with no template or no title"
passed "md2pdf refuses a file with no template or no title"

# What the template's stylesheet does not style is refused at its line: the
# letter's names no h4, and neither the letter's nor the report's names sup.
cat > "$md2pdf_dir/unstyled.md" <<'MARKDOWN'
---
template: letter
title: Unstyled
date: June 2026
author: Jane Doe
lang: en
---

# Unstyled

#### A level the letter does not draw
MARKDOWN
unstyled="$md2pdf_dir/unstyled.md"
status=0
md2pdf "$unstyled" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a heading the template does not style, not 1"
[ "$(wc -l < "$md2pdf_dir/stderr")" = 1 ] || fail "md2pdf does not tell the heading's refusal in one line"
grep -q "^$unstyled, line 11: a heading of level 4 (####) is not in this template" "$md2pdf_dir/stderr" \
  || fail "md2pdf does not refuse a #### the template does not style, with its line"
[ ! -e "$md2pdf_dir/unstyled.pdf" ] || fail "md2pdf left a PDF for a heading the template does not style"
cat > "$md2pdf_dir/sup.md" <<'MARKDOWN'
---
template: report
title: Sup
date: June 2026
author: Jane Doe
lang: en
---

# Title

m^2^
MARKDOWN
status=0
md2pdf "$md2pdf_dir/sup.md" --json > "$md2pdf_dir/stdout" 2> /dev/null || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a superscript the template does not style, not 1"
jq -s -e '(map(.id) == ["superscript-in-text"]) and .[0].line == 11' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf does not refuse a superscript the template does not style, at its line"
passed "Refuses what the template's stylesheet does not style, at its line: a ####, a superscript"

# A wrong use is a usage sentence on stderr and status 2, a done file its PDF's path or its done line.
status=0
md2pdf > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 2 ] || fail "md2pdf with no file exits $status, not 2"
[ ! -s "$md2pdf_dir/stdout" ] || fail "md2pdf with no file writes on stdout"
grep -qF 'Usage: md2pdf [options] <file.md>…' "$md2pdf_dir/stderr" || fail "md2pdf with no file does not say its usage"
md2pdf "$md2pdf_dir/field-notes.md" --json 2> /dev/null | jq -e --arg file "$md2pdf_dir/field-notes.pdf" '
  select(.type == "done") | .format == 0 and .id == "pdf-ready" and .values.file == $file and (.text | contains($file))' > /dev/null \
  || fail "md2pdf --json does not end on its done line"
passed "md2pdf tells its usage with status 2, and ends on a done line with --json"

# md2pdf --watch, the text saved by a person on this host: the PDF made again,
# a refusal told with the PDF before it left in place, a signal (Ctrl+C)
# ending it. What it tells and its process id are written beside the text,
# which a save there that is not the text's or an image's leaves alone.
watched="$md2pdf_dir/field-notes.md"
watch_out="$md2pdf_dir/watch.out"
docker exec -d "$CONTAINER" sh -c 'echo $$ > "$1/watch.pid"; exec bun run src/cli.ts --watch "$2" > "$1/watch.out" 2>&1' \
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
passed "md2pdf --watch composes the file again at each save, tells a refusal over the PDF before it, ends on Ctrl+C"
rm -rf "$md2pdf_dir"

# md2pdf --printer: a PDF for a printer from a file, PDF/X-4 with its bleed as
# veraPDF reads it; a printer that is not there is told as a sentence in the
# system's language, with no PDF, and --json tells the PDF made on its done line.
new_work_dir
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
passed "md2pdf --printer makes a PDF for a printer from a file, and tells a printer that is not there"

# A text in French: the engine sets its spaces, typed or not ("Bonjour!"), and
# prints them with the template's fonts alone, for the screen and for a
# printer (its narrow space, which the report's font draws).
cat > "$md2pdf_dir/note.md" << 'EOF_NOTE'
---
template: report
title: Une note
date: juin 2026
author: Jeanne Martin
lang: fr
---

Bonjour! Il dit «oui»; vraiment?
EOF_NOTE
for printer in "" sample; do
  md2pdf ${printer:+--printer "$printer"} "$md2pdf_dir/note.md" > /dev/null \
    || fail "md2pdf refuses a text in French${printer:+ for a printer}"
  text=$(in_app pdftotext "/app/$md2pdf_dir/note.pdf" -)
  grep -qF "Bonjour ! Il dit « oui » ; vraiment ?" <<< "$text" \
    || fail "md2pdf does not set the spaces of a text in French${printer:+ for a printer}"
  in_app pdffonts "/app/$md2pdf_dir/note.pdf" | tail -n +3 | awk '$1 !~ /'"$TEMPLATE_FONTS"'/ { bad = 1 } END { exit bad }' \
    || fail "md2pdf prints a space of a text in French with another font than the template's"
  rm "$md2pdf_dir/note.pdf"
done
passed "md2pdf sets the spaces of a text in French, with the template's fonts, for the screen and for a printer"

# --watch for a printer also watches the printers' folder: a printer that is not
# there is told, then written, and the PDF is made. The command runs in a user
# space of its own (the container's printers are read only), seeded on its first
# round as the installed md2pdf's is.
space="$md2pdf_dir/space"
watch_out="$md2pdf_dir/watch.out"
docker exec -d "$CONTAINER" sh -c 'echo $$ > "$1/watch.pid"; exec env MD2PDF_USER_SPACE=1 MD2PDF_OUTPUT_DIR="$2" bun run src/cli.ts --watch --printer mine "$3" > "$1/watch.out" 2>&1' \
  sh "/app/$md2pdf_dir" "/app/$space" "/app/$md2pdf_dir/memo.md"
eventually grep -q 'There is no printer "mine"' "$watch_out" || fail "md2pdf --watch does not tell a printer that is not there"
cp printers/sample.txt "$space/printers/mine.txt"
eventually test -s "$md2pdf_dir/memo.pdf" || fail "md2pdf --watch does not make the PDF when the printer is written"
check_printer_pdf "${md2pdf_dir#output/}/memo.pdf"
in_app sh -c 'kill -INT "$(cat "$1/watch.pid")"' sh "$md2pdf_dir"
eventually watch_ended || fail "md2pdf --watch for a printer does not end on Ctrl+C"
passed "md2pdf --watch for a printer composes again when the printer's file is written"
rm -rf "$md2pdf_dir"

# A photo too coarse for the size it is printed at is told at its line, before
# a blurred page comes out of a printer. The templates leave an image its size,
# so the text is composed with a copy of the report that shows a photo as wide
# as its column, in a user space of the command's own, as a client's template
# would be. The coarse photo has 240 pixels over 6.7 inches, the sharp one ten
# times more.
new_work_dir
space="$md2pdf_dir/space"
space_md2pdf() { in_app env MD2PDF_USER_SPACE=1 MD2PDF_OUTPUT_DIR="/app/$space" bun run src/cli.ts "$@"; }
space_md2pdf > /dev/null 2>&1 || true
cp -r "$space/templates/report" "$space/templates/wide"
mv "$space/templates/wide/report.css" "$space/templates/wide/wide.css"
rm "$space/templates/wide/report.md"
printf '\nimg { width: 100%%; }\n' >> "$space/templates/wide/wide.css"
in_app /opt/weasyprint/bin/python3 -c '
import sys
from PIL import Image
for name, size in (("coarse.png", (240, 150)), ("sharp.png", (1800, 1125))):
    Image.new("RGB", size, (200, 80, 40)).save(f"{sys.argv[1]}/{name}")' "$md2pdf_dir"
cat > "$md2pdf_dir/memo.md" <<'MARKDOWN'
---
template: wide
title: A memo
date: June 2026
author: Jane Doe
lang: en
---

# A memo

A line before.

![A coarse photo](coarse.png)

![A sharp photo](sharp.png)
MARKDOWN
memo="$md2pdf_dir/memo.md"
told_line="$memo, line 13: the image coarse.png has only [0-9]* dpi at the size it is printed, under the 150 dpi"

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
  and (.[0] | .format == 0 and .type == "warning" and .id == "image-resolution" and .file == $file and .line == 13
       and .values.src == "coarse.png" and .values.threshold == 150 and .values.dpi < 150 and (.text | startswith($file + ", line 13: ")))
  and (.[1] | .type == "done" and .id == "pdf-ready")' "$md2pdf_dir/stdout" > /dev/null \
  || fail "md2pdf --json does not tell the coarse photo as a warning line, then its done line"
in_app env MD2PDF_USER_SPACE=1 MD2PDF_OUTPUT_DIR="/app/$space" LANG=fr_FR.UTF-8 bun run src/cli.ts "$memo" 2>&1 > /dev/null \
  | grep -q "l'image coarse.png n'a que $dpi ppp" || fail "md2pdf does not warn of the coarse photo in the system's language"
passed "md2pdf warns of a photo too coarse for its size at its line, makes the PDF, status 0, as a sentence or a warning line"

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
[ "$(ls -A "$md2pdf_dir" | grep -c '^\.md2pdf-')" = 0 ] || fail "md2pdf left its working folder beside the file"
status=0
space_md2pdf --printer sample "$memo" --json > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf --json exits $status for a coarse photo for a printer, not 1"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf --json writes on stderr for a coarse photo for a printer"
jq -s -e --arg file "$memo" '
  length == 1 and (.[0] | .format == 0 and .type == "refusal" and .id == "image-resolution" and .file == $file and .line == 13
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
grep -q "line 13: the image coarse.png has only $dpi dpi at the size it is printed, under the 400 dpi" "$md2pdf_dir/stderr" \
  && grep -q "line 15: the image sharp.png has only 35[0-9] dpi at the size it is printed, under the 400 dpi" "$md2pdf_dir/stderr" \
  || fail "md2pdf does not refuse each photo under the printer's 400 dpi at its line: $(cat "$md2pdf_dir/stderr")"
passed "md2pdf refuses a photo too coarse for a printer at its line and keeps the PDF before; the printer's own threshold wins"

# --watch tells it at each round.
watch_out="$md2pdf_dir/watch.out"
docker exec -d "$CONTAINER" sh -c 'echo $$ > "$1/watch.pid"; exec env MD2PDF_USER_SPACE=1 MD2PDF_OUTPUT_DIR="$2" bun run src/cli.ts --watch "$3" > "$1/watch.out" 2>&1' \
  sh "$md2pdf_dir" "/app/$space" "$memo"
warnings_told() { [ "$(grep -c "^$told_line" "$watch_out")" -ge "$1" ]; }
eventually warnings_told 1 || fail "md2pdf --watch does not warn of the coarse photo at its first round"
printf '\nA line saved while watched.\n' >> "$memo"
eventually warnings_told 2 || fail "md2pdf --watch does not warn of the coarse photo again at the next round"
in_app sh -c 'kill -INT "$(cat "$1/watch.pid")"' sh "$md2pdf_dir"
eventually watch_ended || fail "md2pdf --watch does not end on Ctrl+C"
passed "md2pdf --watch warns of the coarse photo at each round"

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
docker exec -i "$CONTAINER" /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir" "$BANDS" < scripts/dev/draw-photos.py

photos_text() { # name image…: a text holding only these images
  printf -- '---\ntemplate: wide\ntitle: Photos\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n' > "$md2pdf_dir/$1.md"
  for image in "${@:2}"; do printf '![A picture](%s)\n\n' "$image" >> "$md2pdf_dir/$1.md"; done
}
# The images of a PDF as pdfimages lists them, the header left out.
images_of() { in_app pdfimages -list "/app/$md2pdf_dir/$1.pdf" | tail -n +3; }
# The worst difference, in one channel, between the colours a page of a PDF
# shows at each sample (scripts/dev/read-colours.py) and the ones it should.
worst_colour_difference() { # name samples-json
  in_app pdftoppm -r 96 -png -singlefile "/app/$md2pdf_dir/$1.pdf" "/app/$md2pdf_dir/$1-page"
  docker exec -i "$CONTAINER" /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/$1-page.png" "$2" < scripts/dev/read-colours.py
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
awk '$3 == "image" && $6 == "rgb" { found = 1 } END { exit !found }' <<< "$(images_of photo)" \
  || fail "the photo of a PDF for the screen is not left in RGB"
passed "A photo for a printer has no RGB left, its pixels, its colours close to the original, veraPDF's PDF/X-4 passing; the screen's stays RGB"

# A JPEG photo keeps its colours too: Pillow writes a CMYK JPEG with its channels
# inverted, and the PDF has to read them back.
photos_text jpeg photo.jpg
space_md2pdf --printer lenient "$md2pdf_dir/jpeg.md" > /dev/null || fail "md2pdf does not compose a JPEG photo for a printer"
close_to_original jpeg "$bands_samples"
passed "A JPEG photo for a printer keeps its colours"

# A phone's photo is finer than its size asks: it goes in at 150 dpi for the
# screen, at 300 for a printer, or at the printer's own, its colours kept and the
# client's file untouched. One and a half times finer than a printer asks, it is
# left its pixels; so is a screenshot, which would weigh more.
dpi_of() { images_of "$1" | awk '$3 == "image" { print $13; exit }'; }
photos_text phone phone.jpg
before=$(sha256sum "$md2pdf_dir/phone.jpg")
space_md2pdf "$md2pdf_dir/phone.md" > /dev/null || fail "md2pdf does not compose a phone's photo for the screen"
[ "$(dpi_of phone)" = 150 ] || fail "a phone's photo is at $(dpi_of phone) dpi on the screen, not 150"
[ "$(stat -c %s "$md2pdf_dir/phone.pdf")" -lt "$(($(stat -c %s "$md2pdf_dir/phone.jpg") / 2))" ] \
  || fail "a PDF for the screen weighs as much as the phone's photo it holds"
queue_pdf ua1 "${md2pdf_dir#output/}/phone.pdf"
close_to_original phone "$bands_samples"
printf 'profile: FOGRA39\nbleed: 3mm\nmarks: none\nmax-resolution: 200\n' > "$space/printers/coarser.txt"
printf 'profile: FOGRA39\nbleed: 3mm\nmarks: none\nmax-resolution: 600\n' > "$space/printers/finer.txt"
for asked in "coarser 200" "finer 78[0-9]" "sample 300"; do
  space_md2pdf --printer "${asked% *}" "$md2pdf_dir/phone.md" > /dev/null || fail "md2pdf does not compose a phone's photo for the printer ${asked% *}"
  grep -qx "${asked#* }" <<< "$(dpi_of phone)" || fail "a phone's photo is at $(dpi_of phone) dpi for the printer ${asked% *}, not ${asked#* }"
done
check_printer_pdf "${md2pdf_dir#output/}/phone.pdf"
close_to_original phone "$bands_samples"
[ "$(sha256sum "$md2pdf_dir/phone.jpg")" = "$before" ] || fail "md2pdf changed the client's photo"
photos_text screenshot screenshot.png
space_md2pdf "$md2pdf_dir/screenshot.md" > /dev/null || fail "md2pdf does not compose a screenshot"
[ "$(images_of screenshot | awk '{ print $4; exit }')" = 1600 ] || fail "a screenshot is resampled, which makes it heavier"
passed "A photo finer than its size asks goes in at 150 dpi for the screen, at 300 or the printer's own for a printer; a screenshot is left as it is"

# A photo drawn at two sizes keeps the pixels its largest needs, and a picture in
# a half-clear group of a drawing those of the size it is seen at.
printf '\nimg[alt="Small"] { width: 2cm; }\n' >> "$space/templates/wide/wide.css"
photos_text twice phone.jpg
sed -i 's/^!\[A picture\](phone.jpg)$/![Small](phone.jpg)\n\n&/' "$md2pdf_dir/twice.md"
space_md2pdf "$md2pdf_dir/twice.md" > /dev/null || fail "md2pdf does not compose a photo drawn at two sizes"
images_of twice | awk '$3 == "image" && $13 == 150 { found = 1 } $3 == "image" && $13 < 150 { bad = 1 } END { exit !found || bad }' \
  || fail "a photo drawn at two sizes is coarse at its largest: $(images_of twice)"
{
  printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 25" width="640" height="400"><g opacity="0.5"><image width="40" height="25" href="data:image/jpeg;base64,'
  base64 -w 0 "$md2pdf_dir/phone.jpg"
  printf '"/></g></svg>'
} > "$md2pdf_dir/group.svg"
photos_text group group.svg
space_md2pdf "$md2pdf_dir/group.md" > /dev/null || fail "md2pdf does not compose a drawing that holds a photo"
# The drawing fills its column, 5.1 inches wide.
width=$(images_of group | awk '$3 == "image" { print $4; exit }')
{ [ "$width" -ge 740 ] && [ "$width" -le 800 ]; } || fail "a photo in a half-clear group of a drawing is $width pixels wide, not what 150 dpi asks"
passed "A photo drawn at two sizes keeps what its largest needs, and one in a drawing what the size it is seen at needs"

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
passed "A logo with transparency keeps it in a printer's PDF: its clear middle is the page, its half-clear red is mixed with it"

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
passed "Every other image of a printer's PDF is CMYK: JPEG, greyscale, palette with its transparency, 16-bit grey, a turn by EXIF"

# An image already in CMYK is the designer's: it goes into the PDF as it is, and
# Adobe's inverted channels are read back (cyan stays cyan).
photos_text cyan cyan.jpg
space_md2pdf --printer lenient "$md2pdf_dir/cyan.md" > /dev/null || fail "md2pdf does not compose a CMYK photo for a printer"
in_app pdfimages -j "/app/$md2pdf_dir/cyan.pdf" "/app/$md2pdf_dir/cyan-image"
cmp "$md2pdf_dir/cyan-image-000.jpg" "$md2pdf_dir/cyan.jpg" || fail "a CMYK JPEG is not left as it is in a printer's PDF"
close_to_original cyan '[[0.5, 0.5, [0, 172, 239]]]'
passed "An image already in CMYK is left as it is, and cyan stays cyan"

# A drawing for a printer is in the printer's CMYK, as its photos are: each
# colour its SVG writes (a hex, a function, a name), a stroke, the black of a
# shape with no fill, a half-clear fill, a linear and a radial gradient, and the
# picture it holds inside itself. A PDF for the screen keeps its RGB. The
# drawing is invented (scripts/dev/draw-drawing.py) and read as a person reads
# it: the PDF's operators and shadings (scripts/dev/read-pdf.py), poppler's
# images, and the colours of the page as drawn, within the photos' tolerance.
docker exec -i "$CONTAINER" /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir" < scripts/dev/draw-drawing.py
photos_text drawing drawing.svg
photos_text empty empty.svg
# The worst difference, in one channel, between the colours a page of a PDF
# shows at each sample, as pdftocairo draws it: pdftoppm leaves out a gradient
# WeasyPrint writes whose stops are opaque, in a PDF for the screen as well.
worst_drawn_difference() { # name samples-json
  in_app pdftocairo -r 96 -png -singlefile "/app/$md2pdf_dir/$1.pdf" "/app/$md2pdf_dir/$1-page"
  docker exec -i "$CONTAINER" /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/$1-page.png" "$2" < scripts/dev/read-colours.py
}
# What a PDF paints with, as text.
read_pdf() { docker exec -i "$CONTAINER" /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/$1.pdf" < scripts/dev/read-pdf.py; }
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
passed "A drawing for a printer has no RGB left: black ink alone for its blacks and greys, its gradients shaded in CMYK, its picture CMYK, veraPDF's PDF/X-4 passing, its colours close to the original"

# A PDF for the screen keeps the drawing as it is, in RGB, gradients included.
space_md2pdf "$md2pdf_dir/drawing.md" > /dev/null || fail "md2pdf does not compose a drawing for the screen"
shown=$(read_pdf drawing)
grep -qx '0.784314 0.196078 0.196078 rg' <<< "$shown" || fail "the red of a drawing for the screen is not left in RGB"
grep -q 'ShadingType 2/ColorSpace /DeviceRGB' <<< "$shown" || fail "the gradient of a drawing for the screen is not left in RGB"
if grep -q 'ShadingType 2/ColorSpace /DeviceCMYK' <<< "$shown"; then fail "the gradient of a drawing for the screen is in CMYK"; fi
[ "$(worst_drawn_difference drawing "$drawing_samples")" -le 10 ] || fail "the drawing for the screen does not show its colours"
passed "A drawing for the screen keeps its RGB"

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
printf -- '---\ntemplate: night\ntitle: Night\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n# Night\n' > "$md2pdf_dir/night.md"
space_md2pdf "$md2pdf_dir/night.md" > /dev/null || fail "md2pdf does not compose, for the screen, a template whose drawing is in RGB"
status=0
space_md2pdf --printer sample "$md2pdf_dir/night.md" > "$md2pdf_dir/stdout" 2> "$md2pdf_dir/stderr" || status=$?
[ "$status" = 1 ] || fail "md2pdf exits $status for a template whose drawing is in RGB, for a printer, not 1"
grep -qF 'a PDF for a printer takes colours in CMYK, device-cmyk(), not art/night.svg, line 2: #ff0000' "$md2pdf_dir/stderr" \
  || fail "md2pdf does not tell the RGB colour of the template's drawing with its file and line: $(cat "$md2pdf_dir/stderr")"
sed -i 's/#ff0000/device-cmyk(0 1 1 0)/' "$night"
space_md2pdf --printer sample "$md2pdf_dir/night.md" > /dev/null || fail "md2pdf does not compose, for a printer, a template whose drawing is in device-cmyk()"
check_printer_pdf "${md2pdf_dir#output/}/night.pdf"
passed "A drawing of the template in RGB is refused for a printer, with its file, line and colour; in device-cmyk() it prints as PDF/X-4"

# The booklet starter for a printer: its drawings (its dark page's, inverted)
# are converted as the text's, its PNG is sharp enough for `sample`, which
# refuses a coarse one, and its PDF is PDF/X-4.
mkdir "$md2pdf_dir/booklet"
cp -r templates/booklet/booklet.md templates/booklet/images "$md2pdf_dir/booklet/"
md2pdf --printer sample "$md2pdf_dir/booklet/booklet.md" > /dev/null 2> "$md2pdf_dir/stderr" \
  || fail "md2pdf --printer sample does not compose the booklet starter: $(cat "$md2pdf_dir/stderr")"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf tells something of the booklet starter for a printer: $(cat "$md2pdf_dir/stderr")"
if grep -qE ' (rg|RG)$|DeviceRGB' <<< "$(docker exec -i "$CONTAINER" /opt/weasyprint/bin/python3 - "/app/$md2pdf_dir/booklet/booklet.pdf" < scripts/dev/read-pdf.py)"; then
  fail "the booklet starter for a printer has RGB left in its PDF"
fi
check_printer_pdf "${md2pdf_dir#output/}/booklet/booklet.pdf"
passed "The booklet starter, drawings inverted on its dark page included, is PDF/X-4 for a printer, with no RGB left"
rm -rf "$md2pdf_dir"

# The booklet: its starter composed as a person would, then read as one reads
# the PDF. It is an A5 in facing pages: each page has its running head and its
# folio on the outer side and the collection on the inner one, a chapter opens a
# right page, and the page that leaves blank is bare. Its cover has no running
# head, its contents tells the page of each heading, its dark page is dark with
# its drawing light, a note called in a box is at the foot of its page, and its
# PNG is sharp enough for print: composed for the screen, md2pdf says nothing.
new_work_dir
cp -r templates/booklet/booklet.md templates/booklet/images "$md2pdf_dir/"
md2pdf "$md2pdf_dir/booklet.md" > /dev/null 2> "$md2pdf_dir/stderr" || fail "md2pdf does not compose the booklet starter: $(cat "$md2pdf_dir/stderr")"
[ ! -s "$md2pdf_dir/stderr" ] || fail "md2pdf tells something of the booklet starter (a coarse image?): $(cat "$md2pdf_dir/stderr")"
# page_with and page_text read $file, the PDF's path under output/.
file="${md2pdf_dir#output/}/booklet.pdf"
[ "$(head -c 5 "output/$file")" = "%PDF-" ] || fail "md2pdf makes no PDF of the booklet starter"

pages=$(in_app pdfinfo "/app/output/$file" | awk '/^Pages:/ { print $2 }')
in_app pdfinfo -f 1 -l "$pages" "/app/output/$file" \
  | awk -v pages="$pages" '/^Page +[0-9]+ size:/ { n++; if ($4 < 419.4 || $4 > 419.6 || $6 < 595.2 || $6 > 595.4) bad = 1 } END { exit bad || n != pages }' \
  || fail "booklet: a page is not an A5"

# A page's words with their boxes, in points, "xMin xMax yMin yMax word", and
# the bands the running head and the foot are in: above the text area, and
# under it.
page_words() { in_app pdftotext -bbox -f "$1" -l "$1" "/app/output/$file" - 2> /dev/null | awk -F'"' '/<word / { w = $9; sub(/^>/, "", w); sub(/<.*/, "", w); print $2, $6, $4, $8, w }'; }
height=$(in_app pdftotext -bbox -f 1 -l 1 "/app/output/$file" - | awk -F'"' '/<page / { print $4 }')
width=$(in_app pdftotext -bbox -f 1 -l 1 "/app/output/$file" - | awk -F'"' '/<page / { print $2 }')
in_head() { awk -v h="$height" '$4 < h * 0.09'; }
in_foot() { awk -v h="$height" '$3 > h * 0.79'; }
in_body() { awk -v h="$height" '$4 >= h * 0.09 && $3 <= h * 0.79'; }
# The side of the page a block of words is on, by their middle.
side_of() { awk -v w="$width" '{ sum += ($1 + $2) / 2; n++ } END { print (n == 0 ? "none" : (sum / n > w / 2 ? "right" : "left")) }'; }

# The cover is page 1: its title is there once, not again as a running head,
# and no foot (the collection, the folio) is under it.
page_text 1 | grep -qF "By Ada Fernsby" || fail "booklet: the cover does not show its authors"
[ "$(page_text 1 | grep -c "Seedlings")" = 1 ] || fail "booklet: the cover has a running head"
[ -z "$(page_words 1 | in_head)" ] || fail "booklet: the cover has a running head"
[ -z "$(page_words 1 | in_foot)" ] || fail "booklet: the cover has a foot"
if page_text 1 | grep -q 'Garden Notes'; then fail "booklet: the cover has a foot"; fi
page_text 2 | grep -qF "Seedlings on a windowsill" || fail "booklet: the second page has no running head"

# In facing pages, a right page is odd and a left page even: the running head
# and the folio are on the outer side of each page, the collection on the inner
# one. A page with no text in its body is blank, and has nothing at all.
blank=0
for page in $(seq 2 "$pages"); do
  words=$(page_words "$page")
  if [ -z "$(in_body <<< "$words")" ]; then
    [ -z "$words" ] || fail "booklet: page $page is blank but has a running head or a folio"
    blank=$((blank + 1))
    continue
  fi
  if [ $((page % 2)) = 1 ]; then outer=right inner=left; else outer=left inner=right; fi
  [ "$(in_head <<< "$words" | side_of)" = "$outer" ] || fail "booklet: the running head of page $page is not on its outer side, $outer"
  [ "$(in_foot <<< "$words" | awk -v n="$page" '$5 == n' | side_of)" = "$outer" ] || fail "booklet: the folio of page $page is not on its outer side, $outer"
  [ "$(in_foot <<< "$words" | awk -v n="$page" '$5 != n' | side_of)" = "$inner" ] || fail "booklet: the collection of page $page is not on its inner side, $inner"
done
[ "$blank" -ge 1 ] || fail "booklet: the starter leaves no page blank, which it is there to try"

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

# A chapter opens a right page, which is an odd one.
chapters=$(awk '/^::: contents/ { seen = 1 } seen && /^# / && !/^# Contents/ { sub(/^# /, ""); print }' templates/booklet/booklet.md)
while IFS= read -r chapter; do
  [ $(($(heading_page "$chapter") % 2)) = 1 ] || fail "booklet: the chapter \"$chapter\" does not open a right page"
done <<< "$chapters"

# A figure's caption is shown, and the PNG is in the PDF, at the 150 dpi a screen
# needs at the size it is shown.
[ -n "$(page_with "Figure 1: A seed tray on a windowsill")" ] || fail "booklet: a figure's caption is missing"
[ -n "$(page_with "Figure 3: Six stages of a seedling")" ] || fail "booklet: the caption of the PNG figure is missing"
in_app pdfimages -list "/app/output/$file" | awk 'NR > 2 { n++; if ($3 != "image" || $13 != 150 || $14 != 150) bad = 1 } END { exit bad || n != 1 }' \
  || fail "booklet: the PNG of the starter is not in its PDF, or not at 150 dpi"

# A note called in a box sits at the foot of its page, under the body, and is
# numbered after the one called in the text.
call=$(page_with "Look at the tray each morning")
page_text "$call" | grep -q '^ *2\. A towel laid flat' || fail "booklet: the note called in a box is not numbered 2 on its page"
page_text "$call" | awk '/Look at the tray/ { body = NR } /A towel laid flat/ { note = NR } END { exit !(note > body) }' \
  || fail "booklet: the note called in a box is not under the body of its page"
page_text "$(page_with "weeks of patience")" | grep -q '^ *1\. A sill facing south' || fail "booklet: the first note is not at the foot of its page"

# One pixel of a page, as grey from 0 (black) to 255 (white), read where no
# text reaches: in the outer margin, or in the black of a dark page just inside
# the column's inner edge (the black is half a line wider than the column, its
# margin 33 mm on a left page, 16 mm on a right one); the share of a page that
# is light; and the share of the band between the margins above the word that
# opens a caption, where its drawing is.
pixel_at() { # page x
  in_app pdftoppm -gray -r 40 -f "$1" -l "$1" -x "$2" -y 200 -W 1 -H 1 "/app/output/$file" | tail -c 1 | od -An -tu1 | tr -d ' '
}
margin_pixel() { pixel_at "$1" 10; }
grid_pixel() { if [ $(($1 % 2)) = 0 ]; then pixel_at "$1" 50; else pixel_at "$1" 24; fi; }
light_share() { # page
  in_app pdftoppm -gray -r 10 -f "$1" -l "$1" "/app/output/$file" | od -An -v -tu1 | tr -s ' ' '\n' | awk 'NF { n++; if ($1 > 200) l++ } END { print int(100 * l / n) }'
}
light_above() { # page word
  local y x
  y=$(in_app pdftotext -bbox -f "$1" -l "$1" "/app/output/$file" - | awk -F'"' -v w=">$2<" 'index($0, w) { print int($4); exit }')
  if [ $(($1 % 2)) = 0 ]; then x=51; else x=28; fi
  in_app pdftoppm -gray -r 36 -f "$1" -l "$1" -x "$x" -y $(((y - 100) / 2)) -W 130 -H 45 "/app/output/$file" | tail -c $((130 * 45)) | od -An -v -tu1 | tr -s ' ' '\n' | awk 'NF { n++; if ($1 > 128) l++ } END { print int(100 * l / n) }'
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
[ "$(light_share "$day")" -gt 85 ] || fail "booklet: the light page is not mostly white"
[ "$(light_share "$dark")" -lt 65 ] || fail "booklet: the dark page is not mostly black"
# The light box is in the flow, not on a page of its own: the title that follows
# it is on its page.
[ "$(heading_page "Water and thin")" = "$day" ] || fail "booklet: the light box has a page of its own"

in_app pdffonts "/app/output/$file" | tail -n +3 | awk '$(NF-4) != "yes" || $1 !~ /'"$BOOKLET_FONTS"'/ { bad = 1 } END { exit bad }' \
  || fail "booklet: a font is not the template's, or not embedded"
queue_pdf ua1 "$file"
passed "Composes the booklet starter in A5 facing pages: folios and running heads outside, chapters on right pages, the blank page bare, a cover with no running head, a contents with each heading's page, a note in a box, a dark page with its drawing light, its PNG at 150 dpi, accessible (PDF/UA), and no word from md2pdf"
rm -rf "$md2pdf_dir"

# The booklet's code is in the bundled monospace font, with no system font
# behind it, and a table's figures are tabular: a column of ones and a column of
# zeros are as wide.
new_work_dir
cat > "$md2pdf_dir/figures.md" <<'MARKDOWN'
---
template: booklet
title: Figures
collection: Notes
lang: en
---

# Figures

A word, `code` and a block:

```
make pdf
```

| Item | Amount |
| --- | ---: |
| Ones | 1111 |
| Zeros | 0000 |
MARKDOWN
md2pdf "$md2pdf_dir/figures.md" > /dev/null || fail "md2pdf does not compose a booklet with code and a table"
file="${md2pdf_dir#output/}/figures.pdf"
in_app pdffonts "/app/output/$file" | tail -n +3 | awk '$(NF-4) != "yes" || $1 !~ /'"$BOOKLET_FONTS"'/ { bad = 1 } END { exit bad }' \
  || fail "booklet: code or a table is set in a font that is not the template's, or not embedded"
in_app pdffonts "/app/output/$file" | grep -q 'Source-Code-Pro' || fail "booklet: its code is not in Source Code Pro"
page_words 1 | awk '$5 == "1111" || $5 == "0000" { n++; w[$5] = $2 - $1 } END { d = w["1111"] - w["0000"]; exit !(n == 2 && d < 0.05 && d > -0.05) }' \
  || fail "booklet: the figures of a table are not tabular"
passed "The booklet's code is in Source Code Pro and the figures of its tables are tabular"
rm -rf "$md2pdf_dir"

# The client's first PDF, as docs/user.md (section 2) writes it: its texts and
# the answers it shows are read from the guide itself, so that the guide cannot
# drift from md2pdf. Then the README's example, its text under a header.
# fenced_block FILE HEADING LANG N: the N-th block fenced as ```LANG (a bare
# ``` for LANG empty) of the section that opens on the line HEADING.
fenced_block() {
  awk -v heading="$2" -v lang="$3" -v n="$4" '
    $0 == heading { inside = 1; next }
    inside && !fenced && /^## / { exit }
    inside && !fenced && /^```/ { fenced = 1; ours = (substr($0, 4) == lang); if (ours) k++; next }
    inside && fenced && $0 == "```" { fenced = 0; next }
    inside && fenced && ours && k == n { print }
  ' "$1"
}
# says_all SAID EXPECTED: every line of EXPECTED is in SAID (grep -F alone
# would take any one of them).
says_all() {
  local line
  while IFS= read -r line; do grep -qF -- "$line" <<< "$1" || return 1; done <<< "$2"
}
GUIDE_HEADING='## 2. A first PDF'
new_work_dir
for step in 1 2; do
  fenced_block docs/user.md "$GUIDE_HEADING" markdown "$step" > "$md2pdf_dir/hello.md"
  expected=$(fenced_block docs/user.md "$GUIDE_HEADING" '' "$step")
  [ -n "$expected" ] || fail "docs/user.md: the answer $step of its first PDF is missing"
  said=$(md2pdf "$md2pdf_dir/hello.md" 2>&1) && fail "docs/user.md: the text $step of its first PDF is not refused"
  says_all "$said" "$expected" || fail "docs/user.md: md2pdf does not answer the text $step as the guide says: $said"
done
fenced_block docs/user.md "$GUIDE_HEADING" markdown 3 > "$md2pdf_dir/hello.md"
md2pdf "$md2pdf_dir/hello.md" > /dev/null || fail "docs/user.md: its first PDF is not made"
in_app pdftotext "/app/$md2pdf_dir/hello.pdf" - | grep -qF "My first PDF." || fail "docs/user.md: its first PDF does not say its text"
passed "The client's first PDF, as the guide writes it: two answers, then the PDF"

{
  printf -- '---\ntemplate: report\ntitle: Prices\ndate: June 2026\nauthor: Jane Doe\nlang: en\n---\n\n'
  fenced_block README.md '## An example' markdown 1
} > "$md2pdf_dir/prices.md"
expected=$(fenced_block README.md '## An example' '' 1)
said=$(md2pdf "$md2pdf_dir/prices.md" 2>&1) && fail "README: its example is not refused"
says_all "$said" "$expected" || fail "README: md2pdf does not answer its example as it says: $said"
passed "The README's example, refused as it says"
rm -rf "$md2pdf_dir"

# A font md2pdf font add fetches comes as one file per subset (latin, latin-ext…),
# and WeasyPrint prints the letters of the second file of a family as other
# glyphs, the text extracting right all the same; so the files of a variant are
# merged into one by fontTools, run by the Python that carries WeasyPrint, as
# md2pdf runs it. Offline, a font the repository holds is cut into the two
# subsets Fontsource gives for Inter (their ranges are the unit tests' fixture's)
# and merged; three templates, each its own font, print the letters ż ł ę, and
# their pages are drawn: pdftotext reads the text right in all three, so the
# glyphs are compared by their pixels.
python=$(in_app printenv MD2PDF_PYTHON)
new_work_dir
space="$md2pdf_dir/space/templates"
source_font=templates/report/fonts/SourceSerif4-Regular.ttf
fixture=test/fixtures/fontsource-inter.json
mkdir "$md2pdf_dir/subsets"
docker exec -i "$CONTAINER" "$python" - "$source_font" "$md2pdf_dir/subsets" \
  "latin=$(jq -r '.unicodeRange.latin' "$fixture")" "latin-ext=$(jq -r '.unicodeRange["latin-ext"]' "$fixture")" \
  < scripts/dev/split-font.py || fail "a font is not cut into its subsets"
in_app bun -e 'import { mergeWithPython } from "./src/font-add";
const [output, ...inputs] = process.argv.slice(1);
await mergeWithPython(inputs, output);' \
  "$md2pdf_dir/merged.ttf" "$md2pdf_dir/subsets/latin.ttf" "$md2pdf_dir/subsets/latin-ext.ttf" \
  || fail "the subsets of a font are not merged by the Python that carries WeasyPrint"

# A template with the fonts given, each declared as a face of one family, and a
# text in it that prints the letters apart (no kerning between a letter of one
# file and a letter of another).
font_template() { # name, then the font files
  local name="$1" file
  shift
  mkdir -p "$space/$name/fonts"
  echo '{ "title": "text" }' > "$space/$name/brick.json"
  for file in "$@"; do
    cp "$file" "$space/$name/fonts/"
    printf '@font-face { font-family: "Tried"; src: url("fonts/%s") format("truetype"); }\n' "$(basename "$file")" \
      >> "$space/$name/$name.css"
  done
  printf '@page { size: A5; margin: 20mm }\nbody { font-family: "Tried"; font-size: 28pt }\n' >> "$space/$name/$name.css"
  printf -- '---\ntemplate: %s\ntitle: Letters\n---\n\nż ł ę\n' "$name" > "$md2pdf_dir/$name.md"
}
font_template whole "$source_font"
font_template merged "$md2pdf_dir/merged.ttf"
font_template split "$md2pdf_dir/subsets/latin.ttf" "$md2pdf_dir/subsets/latin-ext.ttf"
for name in whole merged split; do
  in_app env MD2PDF_USER_SPACE=1 MD2PDF_OUTPUT_DIR="/app/$md2pdf_dir/space" bun run src/cli.ts "$md2pdf_dir/$name.md" > /dev/null \
    || fail "$name: md2pdf does not compose the letters"
  text=$(in_app pdftotext "/app/$md2pdf_dir/$name.pdf" -)
  for letter in ż ł ę; do
    grep -qF "$letter" <<< "$text" || fail "$name: the letter $letter is not in the PDF's text"
  done
  in_app pdftoppm -r 100 -png -singlefile "/app/$md2pdf_dir/$name.pdf" "/app/$md2pdf_dir/$name-page"
done
# How many pixels of the page differ from the whole font's.
pixels_off() { docker exec -i "$CONTAINER" "$python" - "/app/$md2pdf_dir/whole-page.png" "/app/$md2pdf_dir/$1-page.png" < scripts/dev/compare-pages.py; }
[ "$(in_app pdffonts "/app/$md2pdf_dir/merged.pdf" | tail -n +3 | wc -l)" = 1 ] \
  || fail "the merged font's page has another font than it: a fallback draws a letter"
[ "$(pixels_off merged)" -le 10 ] || fail "the merged font draws ż ł ę other than the font it is cut from does"
# The flaw the merge avoids, as WeasyPrint has it: the same letters from the two files, drawn as others.
[ "$(pixels_off split)" -ge 100 ] \
  || fail "two files of one family now draw ż ł ę right: WeasyPrint changed, the merge may no longer be needed"
passed "The subsets of a font, merged by the Python that carries WeasyPrint, print ż ł ę as the font they are cut from does"
rm -rf "$md2pdf_dir"

validate_queue
