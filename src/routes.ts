// SPDX-License-Identifier: GPL-3.0-or-later

// What WeasyPrint fetches while it prints, over HTTP only so that a text can
// never put a file of the disk into a PDF: the page, the template's files, the
// printer's profile, and the images the page was checked to hold. The server
// answers them for the interface, and the command for the time of a print.

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { file } from "bun";
import { BASE, PROFILES_DIR, TEMPLATES_DIR } from "./config";
import { invertDrawing } from "./drawings";
import type { CheckedImage } from "./images";

// A page to print and the images it holds, by their path from the text's
// folder: as they are, and the drawings a box has inverted.
export type Composition = {
  html: string;
  images: ReadonlyMap<string, CheckedImage>;
  inverted: ReadonlyMap<string, CheckedImage>;
};

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".pdf": "application/pdf",
  ".icc": "application/vnd.iccprofile",
};

function mimeType(path: string): string {
  return MIME_TYPES[path.slice(path.lastIndexOf("."))] ?? "application/octet-stream";
}

const isFile = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

// The page and its images are held, under a token only the print knows, from
// the time the printer is asked until it has fetched them.
const held = new Map<string, Composition>();

export function hold(token: string, composition: Composition): void {
  held.set(token, composition);
}

export function release(token: string): void {
  held.delete(token);
}

export function serveFile(dir: string, name: string): Response {
  let path: string;
  try {
    path = decodeURIComponent(name);
  } catch {
    return new Response("Invalid path", { status: 400 });
  }
  if (path.includes("..")) return new Response("Invalid path", { status: 400 });
  const found = join(dir, path);
  if (!isFile(found)) return new Response("File not found", { status: 404 });
  return new Response(file(found), { headers: { "Content-Type": mimeType(found) } });
}

// A held composition's image: only one it checked, by the path it was named
// by, never a path of the disk. An inverted one is a drawing, its colours
// turned as it is served.
function serveImage(rest: string, inverted: boolean): Response {
  const cut = rest.indexOf("/");
  const composition = cut === -1 ? undefined : held.get(rest.slice(0, cut));
  let path: string | undefined;
  try {
    path = decodeURIComponent(rest.slice(cut + 1));
  } catch {}
  const images = inverted ? composition?.inverted : composition?.images;
  const image = path === undefined ? undefined : images?.get(path);
  if (!image) return new Response("File not found", { status: 404 });
  const headers = { "Content-Type": image.type };
  if (!inverted) return new Response(file(image.path), { headers });
  return new Response(invertDrawing(readFileSync(image.path, "utf-8")), { headers });
}

// Where the printer fetches the images a composition holds, which a path of
// the text's folder follows.
export function imagesRoute(token: string, inverted = false): string {
  return `${BASE}/${inverted ? "inverted" : "files"}/${token}/`;
}

// The part of a request's path after the application's own, or null when the
// path is not the application's.
export function routeOf(pathname: string): string | null {
  return pathname.startsWith(BASE) ? pathname.slice(BASE.length) : null;
}

// The answer to a GET the printer makes, or undefined for any other route.
export function answerFetch(route: string | null): Response | undefined {
  if (route?.startsWith("/profiles/")) {
    return serveFile(PROFILES_DIR, route.slice("/profiles/".length));
  }
  if (route?.startsWith("/templates/")) {
    return serveFile(TEMPLATES_DIR, route.slice("/templates/".length));
  }
  if (route?.startsWith("/files/")) return serveImage(route.slice("/files/".length), false);
  if (route?.startsWith("/inverted/")) {
    return serveImage(route.slice("/inverted/".length), true);
  }
  if (route?.startsWith("/print/")) {
    const html = held.get(route.slice("/print/".length))?.html;
    if (!html) return new Response("Print page expired", { status: 404 });
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  return undefined;
}
