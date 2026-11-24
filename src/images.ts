// SPDX-License-Identifier: GPL-3.0-or-later

// The images a text names: files beside it, in its folder or below. What is
// printed is what was checked here, so each one is found, of a format Tampon
// takes, and what its bytes say it is.

import { closeSync, openSync, readSync, statSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { refuse } from "./refusals";

type ImageFormat = {
  extensions: string[];
  // What the server answers the printer with.
  type: string;
  // How the file begins: a string is its first bytes, a pattern is looked for
  // in its first bytes read as text (an SVG may open on a prolog and comments).
  signatures: (string | RegExp)[];
};

// The formats an image may have: what WeasyPrint reads and a printer takes.
// A new one is a line: TIFF would be
//   { extensions: [".tif", ".tiff"], type: "image/tiff", signatures: ["II*\0", "MM\0*"] }
export const SVG_TYPE = "image/svg+xml";

const IMAGE_FORMATS: ImageFormat[] = [
  { extensions: [".svg"], type: SVG_TYPE, signatures: [/<svg[\s>]/] },
  { extensions: [".png"], type: "image/png", signatures: ["\x89PNG\r\n\x1a\n"] },
  { extensions: [".jpg", ".jpeg"], type: "image/jpeg", signatures: ["\xff\xd8\xff"] },
];

// A file named as an image of a format Tampon takes, whatever the case.
export function isImageName(name: string): boolean {
  const extension = extname(name).toLowerCase();
  return IMAGE_FORMATS.some((format) => format.extensions.includes(extension));
}

// How much of a file is read to tell its format.
const HEAD_BYTES = 2048;

// `https://…`, `file:///…`, `data:…` or `//host/…`: anything but a file name.
const ADDRESS = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

// Where a refusal points: the file the text is read from, what was written,
// and the text itself when it is no file.
export type Where = { file: string; at: string; text?: string };

// An image found and checked: the file, its path from the text's folder (how
// the server names it) and its type.
export type CheckedImage = { path: string; relative: string; type: string };

function head(path: string): string {
  const fd = openSync(path, "r");
  try {
    const bytes = Buffer.alloc(HEAD_BYTES);
    return bytes.toString("latin1", 0, readSync(fd, bytes, 0, HEAD_BYTES, 0));
  } finally {
    closeSync(fd);
  }
}

const isFile = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

function isInside(folder: string, path: string): boolean {
  const from = relative(folder, path);
  return from !== ".." && !from.startsWith(`..${sep}`) && !isAbsolute(from);
}

// A src as written, then URL-decoded (my%20photo.png) when that differs.
function spellings(src: string): string[] {
  try {
    const decoded = decodeURIComponent(src);
    return decoded === src ? [src] : [src, decoded];
  } catch {
    return [src];
  }
}

// The file `src` names, from the folder of the text that holds it. `folder` is
// null for a text with no folder (one pasted), which can name no file. Throws
// the Refusal naming where it was written.
export function checkImage(src: string, folder: string | null, where: Where): CheckedImage {
  if (folder === null) refuse("image-in-pasted-text", { ...where, src });

  let found: string | undefined;
  for (const spelling of spellings(src)) {
    if (ADDRESS.test(spelling) || isAbsolute(spelling)) {
      refuse("image-not-beside", { ...where, src });
    }
    const path = resolve(folder, spelling);
    if (!isInside(folder, path)) refuse("image-outside", { ...where, src });
    if (isFile(path)) {
      found = path;
      break;
    }
  }
  if (found === undefined) refuse("image-not-found", { ...where, src, folder });

  const extension = extname(found).toLowerCase();
  const format = IMAGE_FORMATS.find((candidate) => candidate.extensions.includes(extension));
  if (!format) {
    const formats = IMAGE_FORMATS.flatMap((candidate) => candidate.extensions).join(", ");
    refuse("image-format", { ...where, src, formats });
  }
  const start = head(found);
  const itsOwn = format.signatures.some((signature) =>
    typeof signature === "string" ? start.startsWith(signature) : signature.test(start),
  );
  if (!itsOwn) refuse("image-bytes", { ...where, src, extension });

  return { path: found, relative: relative(folder, found).split(sep).join("/"), type: format.type };
}
