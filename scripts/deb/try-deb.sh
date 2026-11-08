#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Installs the .deb in a clean container and serves it on http://localhost:$PORT.
# PDFs land in ./output/. Ctrl-C to stop. Env: IMAGE (ubuntu:24.04), PORT (3000).
set -euo pipefail
cd "$(dirname "$0")/../.."

IMAGE="${IMAGE:-ubuntu:24.04}"
PORT="${PORT:-3000}"
DEB=$(ls -t dist/tampon_*_amd64.deb | head -1)
URL="http://localhost:${PORT}/sans-titre.art/tampon"

echo "Trying $DEB on $IMAGE"
echo "UI: $URL (Ctrl-C to stop)"
mkdir -p output

if command -v xdg-open > /dev/null; then
  (
    for _ in $(seq 1 120); do
      if curl -sf "$URL" > /dev/null 2>&1; then
        xdg-open "$URL" > /dev/null 2>&1
        break
      fi
      sleep 1
    done
  ) &
fi

TTY=""
[ -t 0 ] && TTY="-t"

docker run --rm -i $TTY \
  -p "${PORT}:3000" \
  -v "$PWD/$DEB":/tmp/tampon.deb:ro \
  -v "$PWD/output":/root/Documents/Tampon \
  "$IMAGE" \
  bash -c '
    export DEBIAN_FRONTEND=noninteractive
    echo "— installing"
    apt-get update -qq > /dev/null
    apt-get install -y -qq /tmp/tampon.deb > /dev/null 2>&1
    echo "✓ installed, starting tampon"
    exec env TAMPON_NO_BROWSER=1 PORT=3000 TAMPON_HOST=0.0.0.0 tampon
  '
