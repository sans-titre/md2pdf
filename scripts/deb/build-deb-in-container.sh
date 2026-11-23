#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte
# Runs inside the tampon-build image, called by build-deb.sh.
set -euo pipefail

BUILD="dist/build"
# A standalone Python (python-build-standalone, the one uv installs) runs
# WeasyPrint whatever Python the system has. python.sha256 pins it: the
# release tag is the date after the "+" of its file name.
PYTHON_SUMS="$PWD/scripts/deb/python.sha256"
PYTHON_TGZ=$(awk '{ print $2 }' "$PYTHON_SUMS")
PYTHON_RELEASE=${PYTHON_TGZ#*+}
PYTHON_RELEASE=${PYTHON_RELEASE%%-*}
PYTHON_URL="https://github.com/astral-sh/python-build-standalone/releases/download/${PYTHON_RELEASE}/${PYTHON_TGZ}"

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
echo "— tampon ${DEB_VERSION} / ${PYTHON_TGZ}"

echo "— compiling the server and the command"
bun install --silent --frozen-lockfile
rm -rf "$BUILD"
mkdir -p "$BUILD" dist/cache
bun build --compile src/server.ts --outfile "$BUILD/tampon-bin" > /dev/null
bun build --compile src/cli.ts --outfile "$BUILD/md2pdf-bin" > /dev/null

echo "— fetching Python"
if [ ! -f "dist/cache/$PYTHON_TGZ" ]; then
  curl -fL --progress-bar -o "dist/cache/$PYTHON_TGZ" "$PYTHON_URL"
fi
(cd dist/cache && sha256sum --quiet -c "$PYTHON_SUMS")

echo "— assembling the package"
DEB="$BUILD/deb"
LIB="$DEB/usr/lib/tampon"
mkdir -p "$DEB/DEBIAN" "$DEB/usr/bin" "$LIB/bin" "$LIB/share"

cp "$BUILD/tampon-bin" "$LIB/bin/tampon"
cp "$BUILD/md2pdf-bin" "$LIB/bin/md2pdf"
cp -r ui templates examples printers profiles messages printing "$LIB/share/"
# make pdf writes its PDFs beside the texts of templates/ and examples/.
find "$LIB/share" -name '*.pdf' -delete
chmod 755 "$LIB/bin/tampon" "$LIB/bin/md2pdf"

echo "— installing WeasyPrint"
tar -xzf "dist/cache/$PYTHON_TGZ" -C "$LIB"
"$LIB/python/bin/python3" -m pip install --quiet --no-cache-dir --disable-pip-version-check --root-user-action=ignore \
  --require-hashes --only-binary=:all: -r docker/weasyprint/requirements.txt
# Compiled here, written nowhere at run time: a file Python adds under
# /usr/lib/tampon would outlive an uninstall.
"$LIB/python/bin/python3" -m compileall -q "$LIB/python/lib"
# WeasyPrint through printing/print_pdf.py, which reads the protocols it may
# fetch as URL schemes (WeasyPrint's own option refuses every data:). Python
# isolated (-I) and writing no bytecode (-B): nothing is added under
# /usr/lib/tampon at run time.
cat > "$LIB/bin/weasyprint" <<'WEASYPRINT'
#!/bin/sh
exec /usr/lib/tampon/python/bin/python3 -I -B /usr/lib/tampon/share/printing/print_pdf.py "$@"
WEASYPRINT
chmod 755 "$LIB/bin/weasyprint"

# The server and the command run in the same environment: the files they share
# are under /usr/lib/tampon/share, the user's own copies in their documents,
# and WeasyPrint is the package's.
for command in tampon md2pdf; do
  cat > "$DEB/usr/bin/$command" <<LAUNCHER
#!/bin/sh
export TAMPON_ROOT=/usr/lib/tampon/share
export TAMPON_USER_SPACE=1
export TAMPON_WEASYPRINT=/usr/lib/tampon/bin/weasyprint
exec /usr/lib/tampon/bin/$command "\$@"
LAUNCHER
  chmod 755 "$DEB/usr/bin/$command"
done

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
Depends: libc6, libpango-1.0-0, libpangoft2-1.0-0, fonts-liberation
Maintainer: Baptiste Laporte <contact@baptistelaporte.fr>
Description: Markdown to print-ready PDF typesetting
 Tampon turns Markdown into print-ready PDF documents using CSS Paged Media
 templates rendered by WeasyPrint.
 Self-contained: ships a compiled Bun server and WeasyPrint with its own
 Python, nothing else to install. The md2pdf command composes a Markdown
 file into the PDF beside it, with no server running.
CONTROL

dpkg-deb --build --root-owner-group "$DEB" "dist/tampon_${VERSION}_amd64.deb" > /dev/null

# The container runs as root; hand the artifacts back to the host user.
chown -R "$(stat -c %u:%g /src)" dist node_modules
