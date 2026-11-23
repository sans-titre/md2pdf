#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Shared by test-server.sh, test-deb-in-container.sh and the Makefile debug targets.

BASE_URL="${BASE_URL:-http://localhost:3000/sans-titre.art/tampon}"

wait_for_server() { # [attempts=30] [delay_seconds=1]
  local attempts="${1:-30}" delay="${2:-1}"
  for _ in $(seq 1 "$attempts"); do
    curl -sf "$BASE_URL" > /dev/null 2>&1 && return 0
    sleep "$delay"
  done
  curl -sf "$BASE_URL" > /dev/null
}

# The text of a Markdown file without its header: a text pasted to the server has
# its values beside it as JSON, and a file's header is for the command.
body_of() { # markdown_file
  awk 'NR == 1 && $0 == "---" { inside = 1; next } inside && $0 == "---" { inside = 0; next } !inside' "$1"
}

compose() { # title template markdown_file [date] [author] -> JSON response
  jq -n --rawfile md <(body_of "$3") --arg tpl "$2" --arg t "$1" --arg d "${4:-June 2026}" --arg a "${5:-}" \
    '{markdown: $md, template: $tpl, meta: {title: $t, date: $d, author: $a}}' \
    | curl -sf -X POST "$BASE_URL/compose" -H "Content-Type: application/json" -d @-
}
