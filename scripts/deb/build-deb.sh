#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Builds dist/md2pdf_<version>_amd64.deb inside the build image.
set -euo pipefail
cd "$(dirname "$0")/../.."

docker build -q --build-arg BUN_VERSION="$(cat docker/bun-version)" --build-arg BUN_DIGEST="$(cat docker/bun-digest)" --label md2pdf.repo="$PWD" -t md2pdf-build docker/build > /dev/null

mkdir -p dist/cache
docker run --rm \
  -v "$PWD":/src \
  -w /src \
  md2pdf-build \
  bash scripts/deb/build-deb-in-container.sh

echo "✓ Package: $(ls dist/md2pdf_*_amd64.deb)"
