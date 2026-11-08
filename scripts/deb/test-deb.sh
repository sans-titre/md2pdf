#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Installs the .deb on clean Debian and Ubuntu containers and runs the package tests.
# Ubuntu matters: its chromium is a snap, which the bundled engine must sidestep.
set -euo pipefail
cd "$(dirname "$0")/../.."

DEB=$(ls -t dist/tampon_*_amd64.deb | head -1)
echo "Testing $DEB"

for IMAGE in debian:bookworm ubuntu:24.04; do
  echo ""
  echo "═══ $IMAGE ═══"
  docker run --rm \
    -v "$PWD/$DEB":/tmp/tampon.deb:ro \
    -v "$PWD/scripts/deb/test-deb-in-container.sh":/tmp/test.sh:ro \
    -v "$PWD/scripts/test-lib.sh":/tmp/test-lib.sh:ro \
    "$IMAGE" \
    bash /tmp/test.sh
done

echo ""
echo "✓ test-deb: all images pass"
