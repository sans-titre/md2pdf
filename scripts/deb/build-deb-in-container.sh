#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Runs inside the md2pdf-build image, called by build-deb.sh.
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
echo "— md2pdf ${DEB_VERSION} / ${PYTHON_TGZ}"

echo "— compiling the command"
bun install --silent --frozen-lockfile
rm -rf "$BUILD"
mkdir -p "$BUILD" dist/cache
# They say the version apt shows (src/version.ts).
DEFINE_VERSION="MD2PDF_VERSION=\"${DEB_VERSION}\""
bun build --compile --define "$DEFINE_VERSION" src/cli.ts --outfile "$BUILD/md2pdf-bin" > /dev/null

echo "— fetching Python"
if [ ! -f "dist/cache/$PYTHON_TGZ" ]; then
  curl -fL --progress-bar -o "dist/cache/$PYTHON_TGZ" "$PYTHON_URL"
fi
(cd dist/cache && sha256sum --quiet -c "$PYTHON_SUMS")

echo "— assembling the package"
DEB="$BUILD/deb"
LIB="$DEB/usr/lib/md2pdf"
mkdir -p "$DEB/DEBIAN" "$DEB/usr/bin" "$LIB/bin" "$LIB/share"

cp "$BUILD/md2pdf-bin" "$LIB/bin/md2pdf"
cp -r templates examples printers profiles messages printing "$LIB/share/"
# make pdf writes its PDFs beside the texts of templates/ and examples/.
find "$LIB/share" -name '*.pdf' -delete
chmod 755 "$LIB/bin/md2pdf"

echo "— installing WeasyPrint"
tar -xzf "dist/cache/$PYTHON_TGZ" -C "$LIB"
"$LIB/python/bin/python3" -m pip install --quiet --no-cache-dir --disable-pip-version-check --root-user-action=ignore \
  --require-hashes --only-binary=:all: -r docker/weasyprint/requirements.txt
# Compiled here, written nowhere at run time: a file Python adds under
# /usr/lib/md2pdf would outlive an uninstall.
"$LIB/python/bin/python3" -m compileall -q "$LIB/python/lib"
# WeasyPrint through printing/print_pdf.py, which reads the protocols it may
# fetch as URL schemes (WeasyPrint's own option refuses every data:). Python
# isolated (-I) and writing no bytecode (-B): nothing is added under
# /usr/lib/md2pdf at run time.
cat > "$LIB/bin/weasyprint" <<'WEASYPRINT'
#!/bin/sh
exec /usr/lib/md2pdf/python/bin/python3 -I -B /usr/lib/md2pdf/share/printing/print_pdf.py "$@"
WEASYPRINT
chmod 755 "$LIB/bin/weasyprint"

# The command runs with the files it shares under /usr/lib/md2pdf/share, the
# user's own copies in their documents, and WeasyPrint and its Python (which
# merges the files of a font md2pdf font add fetches) as the package's.
cat > "$DEB/usr/bin/md2pdf" <<'LAUNCHER'
#!/bin/sh
export MD2PDF_ROOT=/usr/lib/md2pdf/share
export MD2PDF_USER_SPACE=1
export MD2PDF_WEASYPRINT=/usr/lib/md2pdf/bin/weasyprint
export MD2PDF_PYTHON=/usr/lib/md2pdf/python/bin/python3
exec /usr/lib/md2pdf/bin/md2pdf "$@"
LAUNCHER
chmod 755 "$DEB/usr/bin/md2pdf"

mkdir -p "$DEB/usr/share/doc/md2pdf"
cp scripts/deb/copyright "$DEB/usr/share/doc/md2pdf/copyright"
cp LICENSE THIRD-PARTY-NOTICES.md "$DEB/usr/share/doc/md2pdf/"

# md2pdf's man page, compressed as Debian's policy asks.
mkdir -p "$DEB/usr/share/man/man1"
gzip -9n < scripts/deb/md2pdf.1 > "$DEB/usr/share/man/man1/md2pdf.1.gz"

# What Tab gives after md2pdf, where bash-completion and Debian's zsh look.
install -D -m 644 scripts/deb/completion/md2pdf.bash "$DEB/usr/share/bash-completion/completions/md2pdf"
install -D -m 644 scripts/deb/completion/_md2pdf "$DEB/usr/share/zsh/vendor-completions/_md2pdf"

INSTALLED_SIZE_KB=$(du -sk "$DEB/usr" | cut -f1)
cat > "$DEB/DEBIAN/control" <<CONTROL
Package: md2pdf
Version: ${DEB_VERSION}
Section: text
Priority: optional
Architecture: amd64
Installed-Size: ${INSTALLED_SIZE_KB}
Depends: libc6, libpango-1.0-0, libpangoft2-1.0-0, fonts-liberation
Maintainer: Baptiste Laporte <contact@baptistelaporte.fr>
Description: Markdown to print-ready PDF typesetting
 md2pdf turns Markdown into print-ready PDF documents using CSS Paged Media
 templates rendered by WeasyPrint.
 Self-contained: ships the compiled md2pdf command and WeasyPrint with its
 own Python, nothing else to install. md2pdf composes a Markdown file into
 the PDF beside it.
CONTROL

dpkg-deb --build --root-owner-group "$DEB" "dist/md2pdf_${VERSION}_amd64.deb" > /dev/null

# The container runs as root; hand the artifacts back to the host user.
chown -R "$(stat -c %u:%g /src)" dist node_modules
