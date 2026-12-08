#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Installs the .deb in a clean container and opens a shell in it, in a folder
# that holds the example. PDFs land in ./output/. Env: IMAGE (ubuntu:24.04).
set -euo pipefail
cd "$(dirname "$0")/../.."

IMAGE="${IMAGE:-ubuntu:24.04}"
DEB=$(ls -t dist/md2pdf_*_amd64.deb | head -1)

echo "Trying $DEB on $IMAGE"
mkdir -p output

TTY=""
[ -t 0 ] && TTY="-t"

docker run --rm -i $TTY \
  -v "$PWD/$DEB":/tmp/md2pdf.deb:ro \
  -v "$PWD/output":/work \
  -w /work \
  "$IMAGE" \
  bash -c '
    export DEBIAN_FRONTEND=noninteractive
    echo "— installing"
    apt-get update -qq > /dev/null
    apt-get install -y -qq /tmp/md2pdf.deb > /dev/null 2>&1
    cp -rn /usr/lib/md2pdf/share/examples/field-notes/. /work/
    echo "✓ installed: try md2pdf --help, or md2pdf field-notes.md (exit to leave)"
    exec bash
  '
