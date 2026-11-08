#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Runs inside the tampon-build image, called by build-deb.sh.
set -euo pipefail

CHS_VERSION=$(cat "$(dirname "$0")/chs-version")
BUILD="dist/build"
CHS_URL="https://storage.googleapis.com/chrome-for-testing-public/${CHS_VERSION}/linux64/chrome-headless-shell-linux64.zip"

# The version comes from the Git tag: v0.3.0-alpha.3 on a tagged commit,
# v0.3.0-alpha.3-5-gabc1234 five commits later.
# Before the first tag there is nothing to describe: count from version 0.
DESCRIBE=$(git describe --tags 2>/dev/null || echo "v0.0.0-$(git rev-list --count HEAD)-g$(git rev-parse --short HEAD)")
VERSION=${DESCRIBE#v}

# Debian ordering: "~" sorts before the final release, "+" sorts after the tag,
# so 0.3.0~alpha.3 < 0.3.0~alpha.3+5.gabc1234 < 0.3.0. The file name keeps the
# dashed form because GitHub rewrites "~" and "+" in asset names.
if [[ "$VERSION" =~ ^(.+)-([0-9]+)-(g[0-9a-f]+)$ ]]; then
  DEB_VERSION="$(printf '%s' "${BASH_REMATCH[1]}" | tr '-' '~')+${BASH_REMATCH[2]}.${BASH_REMATCH[3]}"
else
  DEB_VERSION="$(printf '%s' "$VERSION" | tr '-' '~')"
fi
echo "— tampon ${DEB_VERSION} / chrome-headless-shell ${CHS_VERSION}"

echo "— compiling the server"
bun install --silent --frozen-lockfile
rm -rf "$BUILD"
mkdir -p "$BUILD" dist/cache
bun build --compile src/server.ts --outfile "$BUILD/tampon-bin" > /dev/null

echo "— fetching chrome-headless-shell"
ZIP="dist/cache/chrome-headless-shell-${CHS_VERSION}-linux64.zip"
if [ ! -f "$ZIP" ]; then
  curl -fL --progress-bar -o "$ZIP" "$CHS_URL"
fi
unzip -q "$ZIP" -d "$BUILD/chs"

echo "— assembling the package"
DEB="$BUILD/deb"
LIB="$DEB/usr/lib/tampon"
mkdir -p "$DEB/DEBIAN" "$DEB/usr/bin" "$LIB/bin" "$LIB/share"

cp "$BUILD/tampon-bin" "$LIB/bin/tampon"
cp -r "$BUILD/chs/chrome-headless-shell-linux64" "$LIB/chrome-headless-shell"
cp -r ui templates examples "$LIB/share/"
chmod 755 "$LIB/bin/tampon" "$LIB/chrome-headless-shell/chrome-headless-shell"

cat > "$DEB/usr/bin/tampon" <<'LAUNCHER'
#!/bin/sh
export TAMPON_ROOT=/usr/lib/tampon/share
export TAMPON_USER_SPACE=1
export CHROMIUM_PATH=/usr/lib/tampon/chrome-headless-shell/chrome-headless-shell
exec /usr/lib/tampon/bin/tampon "$@"
LAUNCHER
chmod 755 "$DEB/usr/bin/tampon"

mkdir -p "$DEB/usr/share/doc/tampon"
cp scripts/deb/copyright "$DEB/usr/share/doc/tampon/copyright"
cp LICENSE THIRD-PARTY-NOTICES.md "$DEB/usr/share/doc/tampon/"

mkdir -p "$DEB/usr/share/applications" "$DEB/usr/share/icons/hicolor/scalable/apps"
cp ui/tampon.svg "$DEB/usr/share/icons/hicolor/scalable/apps/tampon.svg"
cat > "$DEB/usr/share/applications/tampon.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=Tampon
Comment=Compose print-ready PDFs from Markdown
Exec=tampon
Icon=tampon
Terminal=false
Categories=Office;Publishing;
Keywords=markdown;pdf;print;template;typesetting;
StartupNotify=false
DESKTOP

INSTALLED_SIZE_KB=$(du -sk "$DEB/usr" | cut -f1)
cat > "$DEB/DEBIAN/control" <<CONTROL
Package: tampon
Version: ${DEB_VERSION}
Section: text
Priority: optional
Architecture: amd64
Installed-Size: ${INSTALLED_SIZE_KB}
Depends: libc6, libnss3, libnspr4, libexpat1, libfontconfig1, libfreetype6, libglib2.0-0, zlib1g, libx11-6, libxcomposite1, libxdamage1, libxext6, libxfixes3, libxrandr2, libxcb1, libxkbcommon0, libasound2t64 | libasound2, libatk1.0-0, libatk-bridge2.0-0, libatspi2.0-0, libdbus-1-3, libgbm1, fonts-liberation
Maintainer: Baptiste Laporte <contact@baptistelaporte.fr>
Description: Markdown to print-ready PDF typesetting
 Tampon turns Markdown into print-ready PDF documents using CSS Paged Media
 templates rendered by Paged.js.
 Self-contained: ships a compiled Bun server and chrome-headless-shell,
 no installed browser required.
CONTROL

dpkg-deb --build --root-owner-group "$DEB" "dist/tampon_${VERSION}_amd64.deb" > /dev/null

# The container runs as root; hand the artifacts back to the host user.
chown -R "$(stat -c %u:%g /src)" dist node_modules
