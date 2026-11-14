#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Builds dist/tampon_<version>_amd64.deb inside the build image.
set -euo pipefail
cd "$(dirname "$0")/../.."

docker build -q --build-arg BUN_VERSION="$(cat docker/bun-version)" --build-arg BUN_DIGEST="$(cat docker/bun-digest)" --label tampon.repo="$PWD" -t tampon-build docker/build > /dev/null

mkdir -p dist/cache
docker run --rm \
  -v "$PWD":/src \
  -w /src \
  tampon-build \
  bash scripts/deb/build-deb-in-container.sh

echo "✓ Package: $(ls dist/tampon_*_amd64.deb)"
