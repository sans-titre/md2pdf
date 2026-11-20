// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// Reads what a template's font file says of itself, as the OpenType
// specification lays it out (https://learn.microsoft.com/typography/opentype/spec/):
// whether it is a font Tampon reads (TrueType or OpenType), whether its licence
// lets a PDF embed it (the OS/2 table's fsType), and which characters it draws
// (the cmap table).

export type FontInfo = {
  embeddable: boolean;
  characters: Set<number>;
};

export class FontError extends Error {}

// The first four bytes of a TrueType or OpenType file. WOFF and WOFF2 wrap the
// same tables compressed: a designer converts them back with any font tool.
const SFNT_VERSIONS = new Set([0x00010000, 0x4f54544f /* OTTO */, 0x74727565 /* true */]);

// fsType bit 1: "Restricted License embedding", the font must not be embedded.
const RESTRICTED = 0x0002;

export function readFont(bytes: Uint8Array): FontInfo {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 12 || !SFNT_VERSIONS.has(view.getUint32(0))) {
    throw new FontError("is not a TrueType or OpenType font (.ttf, .otf)");
  }

  const tables = new Map<string, number>();
  const count = view.getUint16(4);
  for (let i = 0; i < count; i++) {
    const record = 12 + i * 16;
    const tag = String.fromCharCode(...bytes.subarray(record, record + 4));
    tables.set(tag, view.getUint32(record + 8));
  }

  const os2 = tables.get("OS/2");
  const cmap = tables.get("cmap");
  if (os2 === undefined || cmap === undefined) {
    throw new FontError("lacks the tables a font needs (OS/2, cmap)");
  }
  return {
    embeddable: (view.getUint16(os2 + 8) & RESTRICTED) === 0,
    characters: readCmap(view, cmap),
  };
}

// The characters of the font's Unicode subtables: format 4 (the Basic
// Multilingual Plane, in segments) and format 12 (all of Unicode, in groups).
function readCmap(view: DataView, cmap: number): Set<number> {
  const characters = new Set<number>();
  const count = view.getUint16(cmap + 2);
  for (let i = 0; i < count; i++) {
    const platform = view.getUint16(cmap + 4 + i * 8);
    const encoding = view.getUint16(cmap + 6 + i * 8);
    // Unicode (platform 0), or Windows Unicode BMP (3, 1) and full (3, 10).
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const table = cmap + view.getUint32(cmap + 8 + i * 8);
    const format = view.getUint16(table);
    if (format === 4) readFormat4(view, table, characters);
    if (format === 12) readFormat12(view, table, characters);
  }
  return characters;
}

function readFormat4(view: DataView, table: number, characters: Set<number>): void {
  const segments = view.getUint16(table + 6) / 2;
  const ends = table + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const offsets = deltas + segments * 2;
  for (let s = 0; s < segments; s++) {
    const end = view.getUint16(ends + s * 2);
    const start = view.getUint16(starts + s * 2);
    const delta = view.getUint16(deltas + s * 2);
    const offset = view.getUint16(offsets + s * 2);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      let glyph: number;
      if (offset === 0) {
        glyph = (c + delta) & 0xffff;
      } else {
        const at = offsets + s * 2 + offset + (c - start) * 2;
        glyph = view.getUint16(at);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph !== 0) characters.add(c);
    }
  }
}

function readFormat12(view: DataView, table: number, characters: Set<number>): void {
  const groups = view.getUint32(table + 12);
  for (let g = 0; g < groups; g++) {
    const group = table + 16 + g * 12;
    const start = view.getUint32(group);
    const end = view.getUint32(group + 4);
    const glyph = view.getUint32(group + 8);
    for (let c = start; c <= end; c++) {
      if (glyph + (c - start) !== 0) characters.add(c);
    }
  }
}
