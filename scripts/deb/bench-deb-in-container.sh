#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Runs inside a clean container, called by bench-deb.sh.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update -qq > /dev/null
apt-get install -y -qq /tmp/md2pdf.deb > /dev/null 2>&1

now_ms() { date +%s%3N; }

WORK=$(mktemp -d)
cp -r /usr/lib/md2pdf/share/examples/field-notes/. "$WORK/"

T0=$(now_ms)
md2pdf --version > /dev/null
T1=$(now_ms)
# The first print also seeds the user's folder.
md2pdf "$WORK/field-notes.md" > /dev/null 2>&1
T2=$(now_ms)
md2pdf "$WORK/field-notes.md" > /dev/null 2>&1
T3=$(now_ms)

cat <<REPORT
### .deb benchmark

| Step | Duration |
|---|---:|
| Command start (\`--version\`) | $((T1 - T0)) ms |
| PDF export 1 (first run, seeds the user's folder) | $((T2 - T1)) ms |
| PDF export 2 | $((T3 - T2)) ms |
| **Start + both exports** | **$((T3 - T0)) ms** |
REPORT
