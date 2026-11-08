#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Runs inside a clean container, called by bench-deb.sh.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
URL="http://localhost:3000/sans-titre.art/tampon"

apt-get update -qq > /dev/null
apt-get install -y -qq /tmp/tampon.deb curl jq > /dev/null 2>&1

now_ms() { date +%s%3N; }

compose() { # title
  jq -n --arg t "$1" \
    '{markdown: "# Benchmark\n\nA paragraph.", template: "report", meta: {title: $t, date: "June 2026"}}' \
    | curl -sf -X POST "$URL/compose" -H "Content-Type: application/json" -d @- > /dev/null
}

T0=$(now_ms)
TAMPON_NO_BROWSER=1 tampon > /tmp/tampon.log 2>&1 &
PID=$!
until curl -sf "$URL" > /dev/null 2>&1; do sleep 0.05; done
T1=$(now_ms)
compose "Benchmark 1"
T2=$(now_ms)
compose "Benchmark 2"
T3=$(now_ms)
kill "$PID"
wait "$PID" 2>/dev/null || true
T4=$(now_ms)

cat <<REPORT
### .deb benchmark

| Step | Duration |
|---|---:|
| Server startup | $((T1 - T0)) ms |
| PDF export 1 (cold Chromium) | $((T2 - T1)) ms |
| PDF export 2 (warm server) | $((T3 - T2)) ms |
| Shutdown | $((T4 - T3)) ms |
| **Start + export + stop** | **$((T2 - T0 + T4 - T3)) ms** |
REPORT
