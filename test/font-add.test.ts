// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Added, addFonts, type Choice, type FontTools } from "../src/font-add";
import { Refusal } from "../src/refusals";
import {
  API,
  fakeAsk,
  fakeFontsource,
  INTER,
  inVersion,
  LICENCE_TEXT,
  templatesFolder,
} from "./fontsource";

// What a designer meets with `md2pdf font add` (md2web's docs/font-add.md, the
// spec both engines follow): each test is a case of the spec, checked by what
// lands in the template's fonts/ and the refusal it ends on. No network: what
// Fontsource answers is a fixture (test/fixtures), and the fetch and the merge
// of the subsets are the test's. The merged file printed right is proved by
// scripts/dev/test-md2pdf.sh.

const CDN = "https://cdn.jsdelivr.net/fontsource/fonts/inter@5.3.0";
const LICENCE_ADDRESS = "https://cdn.jsdelivr.net/npm/@fontsource/inter@5.3.0/LICENSE";
const GOOGLE = "https://fonts.googleapis.com/css2";

// One font by its name: what it is added as, or the refusal it throws.
async function addFont(
  name: string,
  template: string,
  tools: FontTools,
  templatesDir: string,
  choice: Choice = {},
): Promise<Added> {
  const [result, ...others] = await addFonts(name, template, tools, templatesDir, choice);
  if (others.length) throw new Error("a name is one font");
  if (result instanceof Refusal) throw result;
  return result;
}

// The refusal a call ends on, or the test fails.
async function refusedWith(call: Promise<unknown>): Promise<Refusal> {
  try {
    await call;
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error("the call was not refused");
}

// The variants an addition ended on, as weight and style.
const variantsOf = ({ variants }: Added): string[] =>
  variants.map(({ weight, style }) => `${weight} ${style}`);

// What Fontsource answers for a font that has these weights, upright and italic.
function withWeights(...weights: number[]): typeof INTER {
  const font = structuredClone(INTER);
  font.variants = Object.fromEntries(
    weights.map((weight) => [weight, INTER.variants[weight >= 600 ? "700" : "400"]]),
  );
  return font;
}

const fontsIn = (templates: string): string => join(templates, "poster", "fonts");
// The folders md2pdf makes to fetch in, left in the system's temporary folder.
const staged = (): string[] =>
  readdirSync(tmpdir()).filter((name) => name.startsWith("md2pdf-font-"));

describe("a font fetched by its name into a template's fonts/", () => {
  test("Inter is fetched once: its four variants, each the subsets merged into one file, its licence and its rules land in fonts/, and nothing else changes", async () => {
    const templates = templatesFolder();
    const fakes = fakeFontsource();
    const before = staged();

    const added = await addFont("Inter", "poster", fakes, templates);

    const folder = fontsIn(templates);
    expect(readdirSync(folder).sort()).toEqual([
      "inter-400-italic.ttf",
      "inter-400-normal.ttf",
      "inter-700-italic.ttf",
      "inter-700-normal.ttf",
      "inter-LICENSE.txt",
      "inter.css",
    ]);
    expect(added).toEqual({
      family: "Inter",
      template: "poster",
      variants: [
        { weight: 400, style: "normal" },
        { weight: 700, style: "normal" },
        { weight: 400, style: "italic" },
        { weight: 700, style: "italic" },
      ],
      folder,
      rules: join(folder, "inter.css"),
      version: "5.3.0",
      replaced: false,
    });
    // The files are the ones the answer gives, at its pinned version, the subsets
    // of a variant merged into one: latin first, though Fontsource lists it second.
    expect(readFileSync(join(folder, "inter-700-italic.ttf"), "utf8")).toBe(
      `${CDN}/latin-700-italic.ttf\n${CDN}/latin-ext-700-italic.ttf`,
    );
    expect(fakes.asked).toContain(LICENCE_ADDRESS);
    expect(readFileSync(join(folder, "inter-LICENSE.txt"), "utf8")).toBe(LICENCE_TEXT);
    // The rest of the template is as it was, and the fetching left no folder.
    expect(readdirSync(join(templates, "poster")).sort()).toEqual([
      "brick.json",
      "fonts",
      "poster.css",
      "poster.md",
    ]);
    expect(readFileSync(join(templates, "poster", "poster.css"), "utf8")).toBe(
      "body { color: black; }\n",
    );
    expect(staged()).toEqual(before);
  });

  test("the rules to paste: a @font-face per variant, with no unicode-range, its file where a stylesheet of the template names it", async () => {
    const templates = templatesFolder();
    await addFont("Inter", "poster", fakeFontsource(), templates);

    const rules = readFileSync(join(fontsIn(templates), "inter.css"), "utf8");

    expect(rules).toStartWith("/* Inter 5.3.0, from Fontsource (OFL-1.1)");
    expect(rules).not.toContain("unicode-range");
    const faces = [...rules.matchAll(/@font-face \{[^}]*\}/g)].map(([face]) => face);
    expect(faces).toEqual(
      ["400 normal", "700 normal", "400 italic", "700 italic"].map((variant) => {
        const [weight, style] = variant.split(" ");
        return `@font-face {\n  font-family: "Inter";\n  src: url("fonts/inter-${weight}-${style}.ttf") format("truetype");\n  font-weight: ${weight};\n  font-style: ${style};\n}`;
      }),
    );
  });

  test("a name of several words, quoted, is looked up by its id: Source Serif 4", async () => {
    const fakes = fakeFontsource({ "source-serif-4": { ...INTER, family: "Source Serif 4" } });

    const added = await addFont("Source Serif 4", "poster", fakes, templatesFolder());

    expect(fakes.asked[0]).toBe(`${API}source-serif-4`);
    expect(added.family).toBe("Source Serif 4");
    expect(added.rules.endsWith("/source-serif-4.css")).toBe(true);
  });

  test("a font with no regular and no bold takes the weight nearest to them, the heavier of two as near, each variant once", async () => {
    const added = await addFont(
      "Inter",
      "poster",
      fakeFontsource({ inter: withWeights(300, 500) }),
      templatesFolder(),
    );

    expect(variantsOf(added)).toEqual(["500 normal", "500 italic"]);
  });

  test("a font with no italic gives the upright ones alone", async () => {
    const upright = structuredClone(INTER);
    for (const weight of Object.values<any>(upright.variants)) delete weight.italic;

    const added = await addFont(
      "Inter",
      "poster",
      fakeFontsource({ inter: upright }),
      templatesFolder(),
    );

    expect(variantsOf(added)).toEqual(["400 normal", "700 normal"]);
  });
});

describe("a font that is refused or that cannot be had", () => {
  test("a name Fontsource does not know is refused with the name as typed, and nothing is written", async () => {
    const templates = templatesFolder();

    const refusal = await refusedWith(addFont("Intr", "poster", fakeFontsource(), templates));

    expect(refusal.told).toEqual([
      expect.objectContaining({ id: "font-unknown", values: { name: "Intr" } }),
    ]);
    expect(existsSync(fontsIn(templates))).toBe(false);
  });

  test("a licence other than OFL, Apache or MIT is refused, naming it, before any file is fetched", async () => {
    const templates = templatesFolder();
    const fakes = fakeFontsource({ inter: { ...INTER, license: "Proprietary" } });

    const refusal = await refusedWith(addFont("Inter", "poster", fakes, templates));

    expect(refusal.told[0]).toEqual(
      expect.objectContaining({
        id: "font-licence",
        values: { family: "Inter", licence: "Proprietary", accepted: "OFL-1.1, Apache-2.0, MIT" },
      }),
    );
    expect(fakes.asked).toEqual([`${API}inter`]);
    expect(existsSync(fontsIn(templates))).toBe(false);
  });

  test("no network, at the very first request, is refused, and nothing is written", async () => {
    const templates = templatesFolder();
    const fakes = fakeFontsource({ inter: INTER }, { [`${API}inter`]: null });

    const refusal = await refusedWith(addFont("Inter", "poster", fakes, templates));

    expect(refusal.told[0]).toEqual(
      expect.objectContaining({
        id: "font-unreachable",
        values: { address: `${API}inter`, reason: expect.stringContaining("Unable to connect") },
      }),
    );
    expect(existsSync(fontsIn(templates))).toBe(false);
  });

  test("a network that fails halfway is refused, and what was in fonts/ stays as it was", async () => {
    const templates = templatesFolder();
    const fonts = fontsIn(templates);
    mkdirSync(fonts);
    writeFileSync(join(fonts, "inter-400-normal.ttf"), "mine");
    writeFileSync(join(fonts, "MyFont.ttf"), "the designer's own");
    const failing = `${CDN}/latin-ext-400-italic.ttf`;
    const before = staged();

    const refusal = await refusedWith(
      addFont("Inter", "poster", fakeFontsource({ inter: INTER }, { [failing]: 404 }), templates),
    );

    expect(refusal.told[0].values).toEqual({ address: failing, reason: "HTTP 404" });
    expect(readdirSync(fonts).sort()).toEqual(["MyFont.ttf", "inter-400-normal.ttf"]);
    expect(readFileSync(join(fonts, "inter-400-normal.ttf"), "utf8")).toBe("mine");
    expect(staged()).toEqual(before);
  });

  test("a merge that fails is refused with its reason, and nothing is written", async () => {
    const templates = templatesFolder();
    const tools: FontTools = {
      ...fakeFontsource(),
      merge: async () => {
        throw new Error("the fonts have no common table");
      },
    };

    const refusal = await refusedWith(addFont("Inter", "poster", tools, templates));

    expect(refusal.told[0]).toEqual(
      expect.objectContaining({
        id: "font-failed",
        values: expect.objectContaining({
          family: "Inter",
          reason: "the fonts have no common table",
        }),
      }),
    );
    expect(existsSync(fontsIn(templates))).toBe(false);
  });

  test("a template that is not there is refused, with those that are, before anything is fetched", async () => {
    const fakes = fakeFontsource();

    const refusal = await refusedWith(
      addFont("Inter", "postr", fakes, templatesFolder(["poster", "report"])),
    );

    expect(refusal.message).toBe(
      'There is no template "postr"; the templates are: poster, report.',
    );
    expect(fakes.asked).toEqual([]);
    const none = await refusedWith(addFont("Inter", "poster", fakes, templatesFolder([])));
    expect(none.told[0].id).toBe("font-no-templates");
  });

  test("none of the variants asked for is refused, telling those the font has, and nothing is written", async () => {
    const italicOnly = structuredClone(INTER);
    for (const weight of Object.values<any>(italicOnly.variants)) delete weight.normal;
    const templates = templatesFolder();

    const refusal = await refusedWith(
      addFont("Inter", "poster", fakeFontsource({ inter: italicOnly }), templates, {
        italic: false,
      }),
    );

    expect(refusal.told[0]).toEqual(
      expect.objectContaining({
        id: "font-no-variant",
        values: { family: "Inter", has: "400 italic, 700 italic" },
      }),
    );
    expect(existsSync(fontsIn(templates))).toBe(false);
  });
});

// What Fontsource answers goes into file names, an address, a comment and the
// CSS the designer pastes: it must never write outside the template's fonts/,
// nor fetch what it should not, nor break the stylesheet.
describe("a font whose name or answer would do harm", () => {
  test("a name that is a path, or would break the address, is not asked for: nothing is fetched or written", async () => {
    for (const name of ["../etc", "in/ter", "inter?x=1"]) {
      const templates = templatesFolder();
      const fakes = fakeFontsource();

      const refusal = await refusedWith(addFont(name, "poster", fakes, templates));

      expect(refusal.told[0]).toEqual(
        expect.objectContaining({ id: "font-unknown", values: { name } }),
      );
      expect(fakes.asked).toEqual([]);
      expect(readdirSync(join(templates, "poster")).sort()).toEqual([
        "brick.json",
        "poster.css",
        "poster.md",
      ]);
    }
  });

  test("a template named as a path out of the templates' folder is a template that is not there", async () => {
    const templates = templatesFolder();
    for (const template of ["../poster", join(templates, "poster")]) {
      const fakes = fakeFontsource();

      const refusal = await refusedWith(addFont("Inter", template, fakes, templates));

      expect(refusal.told[0].id).toBe("font-template-unknown");
      expect(fakes.asked).toEqual([]);
    }
  });

  test("a font file at an address that is not https is not taken", async () => {
    const templates = templatesFolder();
    const insecure = structuredClone(INTER);
    for (const styles of Object.values<any>(insecure.variants))
      for (const subsets of Object.values<any>(styles))
        for (const file of Object.values<any>(subsets))
          file.url.ttf = file.url.ttf.replace("https:", "http:");

    const refusal = await refusedWith(
      addFont("Inter", "poster", fakeFontsource({ inter: insecure }), templates),
    );

    expect(refusal.told[0].id).toBe("font-unreachable");
    expect(existsSync(fontsIn(templates))).toBe(false);
  });

  test("a family or a version that would break the CSS is no answer: nothing is written", async () => {
    const hostile = [
      { family: 'Inter"; } body { color: red; } x { a: "' },
      { npmVersion: "5.3.0 */ body {" },
    ];
    for (const patch of hostile) {
      const templates = templatesFolder();
      const fakes = fakeFontsource({ inter: Object.assign(structuredClone(INTER), patch) });

      const refusal = await refusedWith(addFont("Inter", "poster", fakes, templates));

      expect(refusal.told[0].id).toBe("font-unreachable");
      expect(fakes.asked).toEqual([`${API}inter`]);
      expect(existsSync(fontsIn(templates))).toBe(false);
    }
  });

  test("a family name that would close the comment opening the rules is written in letters alone", async () => {
    const family = "Inter */ @import url(https://example.org/a.css); /*";
    const templates = templatesFolder();

    await addFont("Inter", "poster", fakeFontsource({ inter: { ...INTER, family } }), templates);

    const rules = readFileSync(join(fontsIn(templates), "inter.css"), "utf8");
    expect(rules).not.toContain("@import");
    expect(rules.match(/\*\//g)?.length).toBe(1);
  });
});

describe("files of that font already there", () => {
  test("they are replaced, and the designer's own files are left alone", async () => {
    const templates = templatesFolder();
    const fonts = fontsIn(templates);
    expect((await addFont("Inter", "poster", fakeFontsource(), templates)).replaced).toBe(false);
    writeFileSync(join(fonts, "MyFont.ttf"), "the designer's own");
    writeFileSync(join(fonts, "inter-400-normal.ttf"), "changed");

    const same = await addFont("Inter", "poster", fakeFontsource(), templates);

    expect([same.replaced, same.was]).toEqual([true, undefined]);
    expect(readFileSync(join(fonts, "inter-400-normal.ttf"), "utf8")).toContain("inter@5.3.0");
    expect(readFileSync(join(fonts, "MyFont.ttf"), "utf8")).toBe("the designer's own");
    // Rules that tell no version, written by hand: replaced all the same.
    writeFileSync(join(fonts, "inter.css"), "/* mine */\n");
    const byHand = await addFont("Inter", "poster", fakeFontsource(), templates);
    expect([byHand.replaced, byHand.was]).toEqual([true, undefined]);
  });

  test("a newer version of it is told with the one it replaces, and the files are the new ones", async () => {
    const templates = templatesFolder();
    const fonts = fontsIn(templates);
    await addFont("Inter", "poster", fakeFontsource(), templates);

    const newer = fakeFontsource({ inter: inVersion(INTER, "5.4.0") });
    const added = await addFont("Inter", "poster", newer, templates);

    expect([added.replaced, added.version, added.was]).toEqual([true, "5.4.0", "5.3.0"]);
    expect(readFileSync(join(fonts, "inter-400-normal.ttf"), "utf8")).toContain("inter@5.4.0");
    expect(readFileSync(join(fonts, "inter.css"), "utf8")).toStartWith("/* Inter 5.4.0, from");
    // Six files, and no half-written one left beside them.
    expect(readdirSync(fonts)).toHaveLength(6);
  });
});

describe("a font from an address", () => {
  // What an address takes, from a font that has the weights 300 to 900.
  const variantsFrom = async (address: string, choice: Choice = {}): Promise<string[]> => {
    const [result] = await addFonts(
      address,
      "poster",
      fakeFontsource({ inter: withWeights(300, 400, 700, 900) }),
      templatesFolder(),
      choice,
    );
    if (result instanceof Refusal) throw result;
    return variantsOf(result);
  };

  test("the address fonts.google.com gives: the variants it names are taken", async () => {
    expect(
      await variantsFrom(`${GOOGLE}?family=Inter:ital,wght@0,400;0,700;1,400&display=swap`),
    ).toEqual(["400 normal", "700 normal", "400 italic"]);
  });

  test("the address of a variable font, a range of weights and an optical size: the weights the font has in it, the size left out", async () => {
    expect(
      await variantsFrom(
        `${GOOGLE}?family=Inter:ital,opsz,wght@0,14..32,300..700;1,14..32,300..700&display=swap`,
      ),
    ).toEqual(["300 normal", "400 normal", "700 normal", "300 italic", "400 italic", "700 italic"]);
  });

  test("ital alone takes the regular and the bold, in italic", async () => {
    expect(await variantsFrom(`${GOOGLE}?family=Inter:ital@1`)).toEqual([
      "400 italic",
      "700 italic",
    ]);
  });

  test("several families are several fonts, each added or refused by itself", async () => {
    const templates = templatesFolder();
    const fakes = fakeFontsource({
      inter: INTER,
      "source-serif-4": { ...INTER, family: "Source Serif 4" },
    });
    const address = `${GOOGLE}?family=Inter:wght@400&family=Intr&family=Source+Serif+4:wght@700`;

    const [inter, unknown, serif] = await addFonts(address, "poster", fakes, templates);

    expect((inter as Added).family).toBe("Inter");
    expect((unknown as Refusal).told[0]).toEqual(
      expect.objectContaining({ id: "font-unknown", values: { name: "Intr" } }),
    );
    expect((serif as Added).family).toBe("Source Serif 4");
    expect(
      readdirSync(fontsIn(templates))
        .filter((name) => name.endsWith(".css"))
        .sort(),
    ).toEqual(["inter.css", "source-serif-4.css"]);
  });

  test("the address of a font's page on another site is refused, naming it, before anything is fetched", async () => {
    const fakes = fakeFontsource();
    const templates = templatesFolder();

    const [refusal] = await addFonts(
      "https://fonts.google.com/specimen/Inter",
      "poster",
      fakes,
      templates,
    );

    expect((refusal as Refusal).told[0]).toEqual(
      expect.objectContaining({ id: "font-address-host", values: { host: "fonts.google.com" } }),
    );
    expect(fakes.asked).toEqual([]);
    expect(existsSync(fontsIn(templates))).toBe(false);
  });

  test("an address of Google Fonts that names no font it can read is refused before anything is fetched", async () => {
    const fakes = fakeFontsource();

    const [refusal] = await addFonts(
      "https://fonts.googleapis.com/css?family=Inter:400,700",
      "poster",
      fakes,
      templatesFolder(),
    );

    expect((refusal as Refusal).told[0].id).toBe("font-address-unreadable");
    expect(fakes.asked).toEqual([]);
  });
});

describe("the variants chosen", () => {
  const wide = withWeights(300, 400, 700, 900);

  test("--weights and --no-italic give them, --italic being the default", async () => {
    const choose = async (choice: Choice) =>
      variantsOf(
        await addFont(
          "Inter",
          "poster",
          fakeFontsource({ inter: wide }),
          templatesFolder(),
          choice,
        ),
      );

    expect(await choose({ weights: [300, 700] })).toEqual([
      "300 normal",
      "700 normal",
      "300 italic",
      "700 italic",
    ]);
    expect(await choose({ weights: [900], italic: false })).toEqual(["900 normal"]);
  });

  test("a name alone at a terminal is listed, upright then italic, and the numbers typed are kept", async () => {
    const ask = fakeAsk("2, 3");

    const added = await addFont("Inter", "poster", fakeFontsource(), templatesFolder(), { ask });

    expect(variantsOf(added)).toEqual(["700 normal", "400 italic"]);
    expect(ask.questions).toEqual([
      "The font Inter comes in these variants:\n 1. 400\n 2. 700\n 3. 400 italic\n 4. 700 italic\n" +
        "The numbers to keep, separated by spaces or commas (Enter alone keeps 400, 700, 400 italic, 700 italic): ",
    ]);
  });

  test("nothing typed keeps the regular and the bold", async () => {
    const added = await addFont("Inter", "poster", fakeFontsource(), templatesFolder(), {
      ask: fakeAsk(""),
    });

    expect(variantsOf(added)).toEqual(["400 normal", "700 normal", "400 italic", "700 italic"]);
  });

  test("an answer that is not numbers of the list is told, and asked again", async () => {
    const ask = fakeAsk("9", "one", "4");

    const added = await addFont("Inter", "poster", fakeFontsource(), templatesFolder(), { ask });

    expect(variantsOf(added)).toEqual(["700 italic"]);
    expect(ask.questions).toHaveLength(3);
    expect(ask.questions[1]).toStartWith('"9" is not a list of numbers from 1 to 4.');
    expect(ask.questions[2]).toStartWith('"one" is not a list of numbers from 1 to 4.');
  });

  test("the options win over an address, and an address over the list: nothing is asked", async () => {
    const address = `${GOOGLE}?family=Inter:wght@700`;
    const ask = fakeAsk("1");
    const cases: [name: string, choice: Choice, variants: string[]][] = [
      [address, { ask }, ["700 normal"]],
      [address, { ask, weights: [400], italic: false }, ["400 normal"]],
      ["Inter", { ask, weights: [700] }, ["700 normal", "700 italic"]],
    ];

    for (const [name, choice, variants] of cases) {
      const [added] = await addFonts(name, "poster", fakeFontsource(), templatesFolder(), choice);
      expect(variantsOf(added as Added)).toEqual(variants);
    }

    expect(ask.questions).toEqual([]);
  });
});
