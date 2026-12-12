// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { BASE } from "../src/config";
import { parseJoboptions, parsePrinterFile, profileRoute } from "../src/printers";
import { answerFetch, routeOf } from "../src/routes";

describe("parsePrinterFile", () => {
  test("reads the profile, the bleed and the marks", () => {
    const text = "profile: FOGRA39\nbleed: 3mm\nmarks: crop\n";
    expect(parsePrinterFile(text, "offset.txt")).toEqual({
      profile: "FOGRA39",
      bleed: "3mm",
      cropMarks: true,
    });
  });

  test("reads the least resolution when the printer gives one", () => {
    const text = "profile: FOGRA39\nbleed: 3mm\nmarks: none\nmin-resolution: 200\n";
    expect(parsePrinterFile(text, "offset.txt")).toEqual({
      profile: "FOGRA39",
      bleed: "3mm",
      cropMarks: false,
      minResolution: 200,
    });
  });

  test("gives no least resolution when the printer gives none", () => {
    const text = "profile: FOGRA39\nbleed: 3mm\nmarks: none\n";
    expect(parsePrinterFile(text, "offset.txt")).not.toHaveProperty("minResolution");
  });

  test("refuses a least resolution that is not a whole number of dpi", () => {
    for (const value of ["high", "200dpi", "0", "-150", "150.5", ""]) {
      const text = `profile: FOGRA39\nbleed: 3mm\nmarks: none\nmin-resolution: ${value}\n`;
      expect(() => parsePrinterFile(text, "offset.txt")).toThrow(/min-resolution|empty/);
    }
  });

  test("reads the resolution a finer photo is brought down to, and refuses one under the least", () => {
    const text = "profile: FOGRA39\nbleed: 3mm\nmarks: none\nmin-resolution: 200\n";
    expect(parsePrinterFile(`${text}max-resolution: 350\n`, "offset.txt").maxResolution).toBe(350);
    expect(() => parsePrinterFile(`${text}max-resolution: 150\n`, "offset.txt")).toThrow(
      "offset.txt: the max-resolution 150 is under the min-resolution 200",
    );
  });

  test("refuses a line it does not know, listing the keys it takes", () => {
    const text = "profile: FOGRA39\nbleed: 3mm\nmarks: none\npaper: coated\n";
    expect(() => parsePrinterFile(text, "offset.txt")).toThrow(
      'offset.txt, line 4: "paper: coated" is not a line of a printer file; it takes profile, bleed, marks, min-resolution, max-resolution',
    );
  });

  test("refuses a missing key", () => {
    expect(() => parsePrinterFile("profile: FOGRA39\nmarks: none\n", "offset.txt")).toThrow(
      'offset.txt: no "bleed"; add a line "bleed: …"',
    );
  });

  test("refuses a key written twice", () => {
    const text = "profile: FOGRA39\nprofile: FOGRA51\nbleed: 3mm\nmarks: none\n";
    expect(() => parsePrinterFile(text, "offset.txt")).toThrow(
      'line 2: "profile" is written twice',
    );
  });

  test("refuses a bleed that is not a length", () => {
    const text = "profile: FOGRA39\nbleed: 3\nmarks: none\n";
    expect(() => parsePrinterFile(text, "offset.txt")).toThrow('the bleed "3" is not a length');
  });

  test("refuses marks other than crop or none", () => {
    const text = "profile: FOGRA39\nbleed: 3mm\nmarks: cross\n";
    expect(() => parsePrinterFile(text, "offset.txt")).toThrow('marks are "crop" or "none"');
  });

  test("refuses a profile name that could not be a file name", () => {
    const text = "profile: ../FOGRA39\nbleed: 3mm\nmarks: none\n";
    expect(() => parsePrinterFile(text, "offset.txt")).toThrow(
      "is not the name of a printing condition",
    );
  });
});

describe("profileRoute", () => {
  test("is where the server answers the profile of a printing condition", () => {
    expect(profileRoute("FOGRA39")).toBe(`${BASE}/profiles/FOGRA39.icc`);
    expect(answerFetch(routeOf(profileRoute("FOGRA39")))?.status).toBe(200);
  });
});

// The entries print needs, as a printer's .joboptions writes them among many others.
const JOBOPTIONS = `<<
  /CheckCompliance [ /PDFX4:2008 ]
  /PDFXOutputConditionIdentifier (FOGRA39)
  /PDFXOutputIntentProfile (Coated FOGRA39 \\(ISO 12647-2:2004\\))
  /Namespace [ (Adobe) (InDesign) (4.0) ]
  /AddCropMarks true
  /BleedOffset [
    8.50394
    8.50394
    8.50394
    8.50394
  ]
>>`;

describe("parseJoboptions", () => {
  test("reads the printing condition, the widest bleed and the crop marks", () => {
    expect(parseJoboptions(JOBOPTIONS, "offset.joboptions")).toEqual({
      profile: "FOGRA39",
      bleed: "8.50394pt",
      cropMarks: true,
    });
  });

  test("reads the least resolution of colour images, and leaves its policy to md2pdf", () => {
    const text = JOBOPTIONS.replace(
      "/AddCropMarks true",
      "/AddCropMarks true\n  /ColorImageMinResolution 200\n  /ColorImageMinResolutionPolicy 2",
    );
    expect(parseJoboptions(text, "offset.joboptions").minResolution).toBe(200);
  });

  test("gives no least resolution when the file names none, or asks for none", () => {
    expect(parseJoboptions(JOBOPTIONS, "offset.joboptions")).not.toHaveProperty("minResolution");
    const onlyPolicy = JOBOPTIONS.replace(
      "/AddCropMarks true",
      "/AddCropMarks true\n  /ColorImageMinResolutionPolicy 2",
    );
    expect(parseJoboptions(onlyPolicy, "offset.joboptions")).not.toHaveProperty("minResolution");
    const zero = JOBOPTIONS.replace("/AddCropMarks true", "/ColorImageMinResolution 0");
    expect(parseJoboptions(zero, "offset.joboptions")).not.toHaveProperty("minResolution");
  });

  test("reads the resolution colour images are brought down to, unless the file brings none down", () => {
    const text = JOBOPTIONS.replace(
      "/AddCropMarks true",
      "/AddCropMarks true\n  /DownsampleColorImages true\n  /ColorImageResolution 350",
    );
    expect(parseJoboptions(text, "offset.joboptions").maxResolution).toBe(350);
    const kept = text.replace("/DownsampleColorImages true", "/DownsampleColorImages false");
    expect(parseJoboptions(kept, "offset.joboptions")).not.toHaveProperty("maxResolution");
  });

  test("leaves the crop marks out when the printer does", () => {
    const text = JOBOPTIONS.replace("/AddCropMarks true", "/AddCropMarks false");
    expect(parseJoboptions(text, "offset.joboptions").cropMarks).toBe(false);
  });

  test("refuses a file that names no printing condition", () => {
    const text = JOBOPTIONS.replace("/PDFXOutputConditionIdentifier (FOGRA39)", "");
    expect(() => parseJoboptions(text, "offset.joboptions")).toThrow("names no printing condition");
  });

  test("refuses a file that gives no bleed", () => {
    const text = JOBOPTIONS.replace(/\/BleedOffset \[[^\]]*\]/, "");
    expect(() => parseJoboptions(text, "offset.joboptions")).toThrow("gives no bleed");
  });
});
