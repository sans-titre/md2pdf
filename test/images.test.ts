// SPDX-License-Identifier: GPL-3.0-or-later

import { beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkImage, isImageName } from "../src/images";
import { Refusal } from "../src/refusals";

const PNG = Buffer.from("\x89PNG\r\n\x1a\nrest of the file", "latin1");
const JPEG = Buffer.from("\xff\xd8\xff\xe0rest of the file", "latin1");
const SVG =
  '<?xml version="1.0"?>\n<!-- drawn by hand -->\n<svg xmlns="http://www.w3.org/2000/svg"/>';

let folder: string;

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "tampon-images-"));
  folder = join(dir, "memo");
  mkdirSync(join(folder, "images"), { recursive: true });
  const files: Record<string, Buffer | string> = {
    "a.png": PNG,
    "b.jpg": JPEG,
    "c.jpeg": JPEG,
    "d.svg": SVG,
    "UPPER.PNG": PNG,
    "my photo.png": PNG,
    "images/e.png": PNG,
    "renamed.png": "this is a text, not a picture",
    "renamed.jpg": PNG,
    "plain.svg": "<html></html>",
    "f.gif": "GIF89a",
    "g.mp4": "video",
  };
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(folder, name), bytes);
  writeFileSync(join(dir, "outside.png"), PNG);
});

const where = { file: "memo.md", at: "![x](a.png)", text: "# Title\n\n![x](a.png)\n" };

// The Refusal an image is refused with.
function refusalOf(src: string, inFolder: string | null = folder): Refusal {
  try {
    checkImage(src, inFolder, where);
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error(`${src} was not refused`);
}

describe("checkImage, the formats", () => {
  test("takes an SVG, a PNG and a JPEG, with the type the server answers them with", () => {
    expect(checkImage("d.svg", folder, where)).toMatchObject({ type: "image/svg+xml" });
    expect(checkImage("a.png", folder, where)).toMatchObject({ type: "image/png" });
    expect(checkImage("b.jpg", folder, where)).toMatchObject({ type: "image/jpeg" });
    expect(checkImage("c.jpeg", folder, where)).toMatchObject({ type: "image/jpeg" });
  });

  test("tells a format by its extension whatever its case", () => {
    expect(checkImage("UPPER.PNG", folder, where).type).toBe("image/png");
  });

  test("finds an SVG's element after a prolog and a comment", () => {
    expect(checkImage("d.svg", folder, where).path).toBe(join(folder, "d.svg"));
  });
});

describe("checkImage, where it is found", () => {
  test("names an image from the text's folder, below it too, with a slash whatever the system", () => {
    expect(checkImage("a.png", folder, where).relative).toBe("a.png");
    expect(checkImage("./a.png", folder, where).relative).toBe("a.png");
    expect(checkImage("images/e.png", folder, where).relative).toBe("images/e.png");
    expect(checkImage("images/../a.png", folder, where).relative).toBe("a.png");
  });

  test("reads a src as written, then URL-decoded", () => {
    expect(checkImage("my%20photo.png", folder, where).relative).toBe("my photo.png");
    expect(checkImage("my photo.png", folder, where).relative).toBe("my photo.png");
  });
});

describe("checkImage, refused", () => {
  test("refuses an address and an absolute path: an image is a file beside the text", () => {
    for (const src of [
      "https://example.org/a.png",
      "http://example.org/a.png",
      "//example.org/a.png",
      "file:///etc/hostname",
      "data:image/png;base64,AAAA",
      "/etc/hostname",
      "%2Fetc%2Fhostname",
    ]) {
      expect(refusalOf(src).told[0].id).toBe("image-not-beside");
    }
  });

  test("refuses an image outside the folder once resolved", () => {
    expect(refusalOf("../outside.png").told[0].id).toBe("image-outside");
    expect(refusalOf("images/../../outside.png").told[0].id).toBe("image-outside");
    expect(refusalOf("..%2Foutside.png").told[0].id).toBe("image-outside");
  });

  test("refuses a missing image, naming the folder", () => {
    const refusal = refusalOf("nope.png");
    expect(refusal.told[0]).toMatchObject({ id: "image-not-found", values: { src: "nope.png" } });
    expect(refusal.message).toBe(`memo.md, line 3: the image nope.png is not in ${folder}.`);
    expect(refusalOf("images").told[0].id).toBe("image-not-found");
  });

  test("refuses a format that is not in the table, listing those that are", () => {
    for (const src of ["f.gif", "g.mp4"]) expect(refusalOf(src).told[0].id).toBe("image-format");
    expect(refusalOf("f.gif").message).toContain("the formats are .svg, .png, .jpg, .jpeg");
  });

  test("refuses a file whose bytes are not its format's, a renamed file", () => {
    for (const src of ["renamed.png", "renamed.jpg", "plain.svg"]) {
      expect(refusalOf(src).told[0].id).toBe("image-bytes");
    }
    expect(refusalOf("renamed.jpg").message).toContain("named as a .jpg file");
  });

  test("refuses an image in a text that has no folder, saying to compose the file", () => {
    const refusal = refusalOf("a.png", null);
    expect(refusal.told[0].id).toBe("image-in-pasted-text");
    expect(refusal.message).toContain("compose that file with md2pdf");
  });

  test("tells each refusal with its line in the text", () => {
    expect(refusalOf("nope.png").told[0]).toMatchObject({ file: "memo.md", line: 3 });
  });
});

describe("isImageName", () => {
  test("is a name of a format Tampon takes, whatever the case, in a folder or not", () => {
    expect(["boat.png", "images/Boat.JPG", "a.jpeg", "drawing.svg"].map(isImageName)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  test("is not a format it does not take, nor a name with no extension", () => {
    expect(["boat.gif", "notes.md", "png", "notes.pdf"].map(isImageName)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
