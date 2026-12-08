// SPDX-License-Identifier: GPL-3.0-or-later

// md2pdf's version, as the package names it: the build of the .deb writes it
// into both binaries (`bun build --define MD2PDF_VERSION=…`, from the Git
// tag). Run from the sources, there is no package, so no version to claim.
declare const MD2PDF_VERSION: string | undefined;

export const VERSION = typeof MD2PDF_VERSION === "string" ? MD2PDF_VERSION : "development";
