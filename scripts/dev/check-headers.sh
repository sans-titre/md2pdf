#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Fails when a source file has no license header. Untracked files count too.
set -euo pipefail
cd "$(dirname "$0")/../.." > /dev/null

missing=$(git ls-files --cached --others --exclude-standard \
  | grep -E '\.(ts|js|css|html|sh|py)$|^Makefile$' \
  | grep -v -e '^ui/vendor/' -e '^reader/' -e '^templates/[^/]*/fonts/' \
  | xargs grep -L 'SPDX-License-Identifier: GPL-3.0-or-later' || true)

if [ -n "$missing" ]; then
  echo "✗ Missing license header (see CONTRIBUTING.md):" >&2
  echo "$missing" >&2
  exit 1
fi
echo "✓ License headers"
