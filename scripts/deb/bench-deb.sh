#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Times the start and two PDF exports of md2pdf from the .deb in a clean container.
# Prints Markdown, which CI appends to the job summary. Env: IMAGE (ubuntu:24.04).
set -euo pipefail
# With CDPATH set, cd echoes the directory and would pollute the Markdown output.
cd "$(dirname "$0")/../.." > /dev/null

IMAGE="${IMAGE:-ubuntu:24.04}"
DEB=$(ls -t dist/md2pdf_*_amd64.deb | head -1)

docker run --rm \
  -v "$PWD/$DEB":/tmp/md2pdf.deb:ro \
  -v "$PWD/scripts/deb/bench-deb-in-container.sh":/tmp/bench.sh:ro \
  "$IMAGE" \
  bash /tmp/bench.sh

echo ""
echo "_Package: \`$(basename "$DEB")\` · image: \`$IMAGE\`_"
