#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# HTTP tests against a running Tampon server. Exits on the first failure.
set -euo pipefail
cd "$(dirname "$0")/../.." > /dev/null
source scripts/test-lib.sh

wait_for_server
echo "✓ UI is served"

compose "Report test" report examples/report.md | jq -e '.file | endswith(".pdf")' > /dev/null
echo "✓ Composes a report"

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "", "template": "report", "meta": {}}' | jq -e '.error' > /dev/null
echo "✓ Rejects empty content"

curl -s -X POST "$BASE_URL/compose" -H "Content-Type: application/json" \
  -d '{"markdown": "# x", "meta": {}}' | jq -e '.error' > /dev/null
echo "✓ Rejects a missing template"

curl -s "$BASE_URL/templates" | jq -e 'index("report") and index("letter")' > /dev/null
echo "✓ Lists templates"

curl -sf "$BASE_URL/preview/report" | grep -q 'class="document-body"'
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
