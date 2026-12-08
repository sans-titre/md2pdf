// SPDX-License-Identifier: GPL-3.0-or-later

// md2pdf font add <name> --template <template>: a free font fetched once, by
// its name, from Fontsource, and kept in the template's fonts/ folder, so the
// folder copied carries it and a print needs no network. md2web's
// docs/font-add.md is the spec both engines follow; this is md2pdf's half.
//
// The argument may be, instead of a name, the address fonts.google.com gives
// (css2?family=Inter:ital,wght@0,400;1,700): its families and the variants it
// names are read, and the address is kept nowhere. Other variants than the
// regular and the bold are asked for by --weights and --italic / --no-italic,
// or, for a name alone at a terminal, chosen in a list of those the font has.
//
// Fontsource gives a family as one file per subset (latin, latin-ext…), and
// WeasyPrint embeds two files of one family as one font, the second one's
// letters then printing as other glyphs. So the subsets of a variant are merged
// into one file, by the Python that carries WeasyPrint (printing/merge_fonts.py).
//
// The network, the merge and the question put at the terminal are handed over
// (FontTools, Ask), so a test hands over fakes and fetches nothing.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PRINTING_DIR, TEMPLATES_DIR } from "./config";
import { LOG_FILE, log } from "./log";
import { Refusal, refuse, say } from "./refusals";
import { listTemplates } from "./template";

const FONTSOURCE = "https://api.fontsource.org/v1/fonts";
const licenceAddress = (id: string, version: string): string =>
  `https://cdn.jsdelivr.net/npm/@fontsource/${id}@${version}/LICENSE`;

// The three licences that let a font be embedded and shared.
export const LICENCES = ["OFL-1.1", "Apache-2.0", "MIT"];

// The weights taken when nothing says: the regular and the bold. A font that
// lacks one is taken at the weight nearest to it.
const DEFAULT_WEIGHTS = [400, 700];
// Upright, then italic.
const STYLES = ["normal", "italic"] as const;

// The address of Google Fonts that is read, and what a weight in it is: 400, or
// a range of them (100..900), a variable font's.
const GOOGLE_HOST = "fonts.googleapis.com";
const ADDRESS = /^https?:\/\//i;
const WEIGHT_IN_ADDRESS = /^(\d+)(?:\.\.(\d+))?$/;
// The comment that opens <id>.css, where the version of files already there is
// read back from.
const FROM_LINE = /^\/\* .* (\S+), from Fontsource /;

// How many files are asked for at once: a family has dozens of subsets (a
// Japanese one, hundreds), and a CDN is not to be flooded.
const FETCHES_AT_ONCE = 8;
const FETCH_TIMEOUT_MS = 30_000;

// The Python that carries WeasyPrint, which has fontTools: a launcher names it
// (the package's own, the app image's); a developer's machine has its python3.
const PYTHON = process.env.MD2PDF_PYTHON ?? "python3";
const MERGE_SCRIPT = join(PRINTING_DIR, "merge_fonts.py");

// What a name must look like to be one of Fontsource's ids, which end up in an
// address and in file names: lowercase letters and digits, joined by dashes.
const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// A family's name ends up between quotes in CSS.
const FAMILY_FORMAT = /^[^"\\<>{}\p{Cc}]+$/u;
const VERSION_FORMAT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const WEIGHT_FORMAT = /^\d{1,4}$/;

type Style = (typeof STYLES)[number];
export type Variant = { weight: number; style: Style };
// A variant asked for: its weight, or the range the weights are taken in, and
// its style.
export type Wanted = { from: number; to: number; style: Style };

// What the command did: the folder and the file of rules the designer pastes
// from, the version put there, whether files of this font were already there,
// now replaced, and, when they were another version, which.
export type Added = {
  family: string;
  template: string;
  variants: Variant[];
  folder: string;
  rules: string;
  version: string;
  replaced: boolean;
  was?: string;
};

// What a font asked for ends on: it is added, or refused with what to tell.
export type Result = Added | Refusal;

// The question put to a person at a terminal, and the line typed in answer.
export type Ask = (question: string) => Promise<string>;

// How the variants are chosen when the argument is not an address that names
// them: --weights, --italic / --no-italic, and, where a person can answer, the
// question to put.
export type Choice = { weights?: number[]; italic?: boolean; ask?: Ask };

// What is handed over: the network, and the merge of the files of a variant
// (the first one gives the merged font its names and metrics) into one file.
export type FontTools = {
  fetch: (address: string) => Promise<Response>;
  merge: (inputs: string[], output: string) => Promise<void>;
};

export async function mergeWithPython(inputs: string[], output: string): Promise<void> {
  const merging = Bun.spawn([PYTHON, "-I", "-B", MERGE_SCRIPT, output, ...inputs], {
    stdout: "ignore",
    stderr: "pipe",
  });
  const [exitCode, stderr] = await Promise.all([
    merging.exited,
    new Response(merging.stderr).text(),
  ]);
  log.tool("fonttools", stderr);
  if (exitCode !== 0) {
    throw new Error(stderr.trim().split("\n").at(-1) || `the merge ended with status ${exitCode}`);
  }
}

export const REAL_TOOLS: FontTools = {
  fetch: (address) => fetch(address, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }),
  merge: mergeWithPython,
};

// A name as the designer types it (Source Serif 4) is Fontsource's id in lower
// case, its spaces dashes (source-serif-4). Anything else is no font's name.
export function fontId(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "-");
}

const message = (error: unknown): string =>
  String((error as { message?: unknown }).message ?? error);

function unreadable(address: string, reason: string): never {
  return refuse("font-unreachable", { address, reason });
}

// The bytes at an address, or the refusal that says the font could not be had:
// no network, or an answer that is an error.
async function bytesAt(tools: FontTools, address: string): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await tools.fetch(address);
  } catch (error) {
    return unreadable(address, message(error));
  }
  if (!response.ok) return unreadable(address, `HTTP ${response.status}`);
  try {
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    return unreadable(address, message(error));
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// What of Fontsource's answer is used: the family, its licence and version, the
// subset to put first, and for each weight, style and subset the address of the
// ttf (https://api.fontsource.org/v1/fonts/<id>).
type Answer = {
  family: string;
  licence: string;
  version: string;
  mainSubset?: string;
  files: Record<string, Record<string, Record<string, string>>>;
};

function readAnswer(raw: unknown, address: string): Answer {
  if (!isRecord(raw)) return unreadable(address, "the answer is not a font");
  const { family, license, npmVersion, defSubset, variants } = raw;
  if (typeof family !== "string" || !FAMILY_FORMAT.test(family))
    return unreadable(address, "the answer has no family name");
  if (typeof license !== "string") return unreadable(address, "the answer has no licence");
  if (typeof npmVersion !== "string" || !VERSION_FORMAT.test(npmVersion))
    return unreadable(address, "the answer has no version");
  if (!isRecord(variants)) return unreadable(address, "the answer has no files");
  const files: Answer["files"] = {};
  for (const [weight, styles] of Object.entries(variants)) {
    if (!WEIGHT_FORMAT.test(weight) || !isRecord(styles)) continue;
    for (const [style, subsets] of Object.entries(styles)) {
      if (!isRecord(subsets)) continue;
      for (const [subset, file] of Object.entries(subsets)) {
        // Only a ttf at an https address is taken: a file of another kind is no use here.
        const ttf = isRecord(file) && isRecord(file.url) ? file.url.ttf : undefined;
        if (typeof ttf !== "string" || !ttf.startsWith("https://")) continue;
        files[weight] ??= {};
        files[weight][style] ??= {};
        files[weight][style][subset] = ttf;
      }
    }
  }
  return {
    family,
    licence: license,
    version: npmVersion,
    mainSubset: typeof defSubset === "string" ? defSubset : undefined,
    files,
  };
}

// The weight nearest to the wanted one; between two as near, the heavier, as
// CSS matches a font to a weight (css-fonts-4, "Font matching algorithm").
function nearest(weights: number[], wanted: number): number | undefined {
  return weights.reduce<number | undefined>((best, weight) => {
    if (best === undefined) return weight;
    const [gap, bestGap] = [Math.abs(weight - wanted), Math.abs(best - wanted)];
    return gap < bestGap || (gap === bestGap && weight > best) ? weight : best;
  }, undefined);
}

type Files = Answer["files"];

// The variants the font has, upright first, the weights from the lightest.
function variantsOf(files: Files): Variant[] {
  const weights = Object.keys(files)
    .map(Number)
    .sort((a, b) => a - b);
  return STYLES.flatMap((style) =>
    weights.filter((weight) => files[weight][style]).map((weight) => ({ weight, style })),
  );
}

const exactly = (weight: number, style: Style): Wanted => ({ from: weight, to: weight, style });
const DEFAULT_WANTED = STYLES.flatMap((style) =>
  DEFAULT_WEIGHTS.map((weight) => exactly(weight, style)),
);

// Of the variants a font has, those that are wanted: the weights it has within
// a range, else the weight nearest to the one wanted; each once, upright first.
export function pickVariants(files: Files, wanted: Wanted[] = DEFAULT_WANTED): Variant[] {
  const has = variantsOf(files);
  const taken = wanted.flatMap(({ from, to, style }) => {
    const own = has.filter((variant) => variant.style === style).map(({ weight }) => weight);
    const inside = own.filter((weight) => weight >= from && weight <= to);
    const near = nearest(own, from);
    return (inside.length ? inside : near === undefined ? [] : [near]).map((weight) => ({
      weight,
      style,
    }));
  });
  return has.filter(({ weight, style }) =>
    taken.some((one) => one.weight === weight && one.style === style),
  );
}

// A variant as a person says it: its weight, and italic when it is.
export const variantWords = ({ weight, style }: Variant): string =>
  say(`font-variant-${style}`, { weight });
const variantsWords = (variants: Variant[]): string => variants.map(variantWords).join(", ");

// The files of a variant, the main subset (latin) first as it gives the merged
// font its names and metrics, then the others by name, whatever order the answer
// listed them in.
function subsetsOf(answer: Answer, { weight, style }: Variant): string[] {
  const subsets = Object.keys(answer.files[weight][style]).sort();
  const main = answer.mainSubset;
  return main !== undefined && subsets.includes(main)
    ? [main, ...subsets.filter((subset) => subset !== main)]
    : subsets;
}

const fileOf = (id: string, { weight, style }: Variant): string => `${id}-${weight}-${style}.ttf`;

// One @font-face for each variant, with no unicode-range (each file holds every
// subset), its file where a template's stylesheet names it.
function rulesOf(answer: Answer, id: string, variants: Variant[]): string {
  // The family in letters, digits and what a name holds, whatever Fontsource
  // says: it goes into a comment and a rule of CSS.
  const family = answer.family.replace(/[^\p{L}\p{N} .+_-]/gu, "");
  const origin = `/* ${family} ${answer.version}, from Fontsource (${answer.licence}); its licence is fonts/${id}-LICENSE.txt. */`;
  const faces = variants.map(
    (variant) =>
      `@font-face {\n  font-family: "${family}";\n  src: url("fonts/${fileOf(id, variant)}") format("truetype");\n  font-weight: ${variant.weight};\n  font-style: ${variant.style};\n}`,
  );
  return `${[origin, ...faces].join("\n")}\n`;
}

async function inChunks<T, R>(
  items: T[],
  size: number,
  work: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    const chunk = items.slice(start, start + size);
    results.push(...(await Promise.all(chunk.map((item, index) => work(item, start + index)))));
  }
  return results;
}

function templateFolder(template: string, templatesDir: string): string {
  const known = existsSync(templatesDir) ? listTemplates(templatesDir) : [];
  if (!known.includes(template)) {
    if (known.length) refuse("font-template-unknown", { template, known: known.join(", ") });
    refuse("font-no-templates", { template, folder: templatesDir });
  }
  return join(templatesDir, template);
}

// A font asked for: its name as typed, the variants an address names for it
// (none: the default, or those of the options or the list), and whether it was
// a name alone, which the list is for.
type Request = { name: string; wanted?: Wanted[]; alone?: boolean };

const unreadableAddress = (): never => refuse("font-address-unreadable");

// What an address says of one font: `Inter:ital,wght@0,400;1,700` is the
// family, the axes it chose, then each variant as a value per axis in that
// order. Only ital (0 or 1) and wght are read: the other axes (opsz, wdth) have
// no file of their own at Fontsource. No wght is the default weights.
function requestOf(value: string): Request {
  const colon = value.indexOf(":");
  const name = colon === -1 ? value : value.slice(0, colon);
  if (!name) return unreadableAddress();
  if (colon === -1) return { name };
  const [axes, variants, ...more] = value.slice(colon + 1).split("@");
  if (!variants || more.length) return unreadableAddress();
  const tags = axes.split(",");
  const wanted = variants.split(";").flatMap((variant): Wanted[] => {
    const values = variant.split(",");
    if (values.length !== tags.length) return unreadableAddress();
    const at = (tag: string): string | undefined => values[tags.indexOf(tag)];
    const ital = at("ital");
    if (ital !== undefined && ital !== "0" && ital !== "1") return unreadableAddress();
    const style = ital === "1" ? "italic" : "normal";
    const weight = at("wght");
    if (weight === undefined) return DEFAULT_WEIGHTS.map((own) => exactly(own, style));
    const range = WEIGHT_IN_ADDRESS.exec(weight);
    if (!range) return unreadableAddress();
    const from = Number(range[1]);
    return [{ from, to: Number(range[2] ?? from), style }];
  });
  return { name, wanted };
}

// What the argument asks for: a name, or the fonts of an address, which is read
// and kept nowhere. Only Google Fonts' css2 address is read, as
// fonts.google.com gives it.
function requestsOf(argument: string): Request[] {
  const text = argument.trim();
  if (!ADDRESS.test(text)) return [{ name: argument, alone: true }];
  const url = URL.canParse(text) ? new URL(text) : undefined;
  if (url?.hostname !== GOOGLE_HOST)
    return refuse("font-address-host", { host: url?.hostname ?? text });
  const families = url.pathname === "/css2" ? url.searchParams.getAll("family") : [];
  if (!families.length) return unreadableAddress();
  return families.map(requestOf);
}

// What --weights and --italic / --no-italic ask for: the weights given (the
// default ones with none), upright and italic, or upright alone with
// --no-italic; nothing when none is given.
function wantedBy({ weights, italic }: Choice): Wanted[] | undefined {
  if (!weights && italic === undefined) return undefined;
  const styles: readonly Style[] = italic === false ? ["normal"] : STYLES;
  return styles.flatMap((style) => (weights ?? DEFAULT_WEIGHTS).map((one) => exactly(one, style)));
}

// The variants the font has, numbered, and the numbers the person types to
// keep: nothing typed keeps the default. A wrong answer is told in plain words
// and asked again; the end of the input is nothing typed.
async function choose(ask: Ask, family: string, files: Files): Promise<Wanted[] | undefined> {
  const has = variantsOf(files);
  const width = String(has.length).length;
  const list = has
    .map((variant, index) => `${String(index + 1).padStart(width + 1)}. ${variantWords(variant)}`)
    .join("\n");
  const kept = variantsWords(pickVariants(files));
  let question = say("font-choose", { family, list, kept });
  for (;;) {
    const typed = (await ask(question)).trim();
    if (typed === "") return undefined;
    // Whole numbers, from 1 to the last of the list.
    const numbers = typed.split(/[\s,]+/);
    if (numbers.every((one) => /^\d+$/.test(one) && Number(one) >= 1 && Number(one) <= has.length))
      return numbers.map((one) => {
        const { weight, style } = has[Number(one) - 1];
        return exactly(weight, style);
      });
    question = say("font-choose-again", { answer: typed, count: has.length, kept });
  }
}

// The version of the files of this font already there, read back from the
// comment that opens their rules; none when there are no rules, or none ours.
function versionOf(rules: string): string | undefined {
  try {
    return readFileSync(rules, "utf8").match(FROM_LINE)?.[1];
  } catch {
    return undefined;
  }
}

// One family, with its files made in a folder of their own and moved into the
// template's fonts/ once all are there: a refusal or a failure leaves nothing
// of it. A Refusal says what is wrong, in the system's language; so does any
// other failure, once logged. How the variants are chosen, first that gives: the
// options, what an address names, the list for a name alone where someone can
// answer, the default.
async function addOne(
  { name, wanted, alone }: Request,
  template: string,
  templateDir: string,
  tools: FontTools,
  options: Wanted[] | undefined,
  ask: Ask | undefined,
): Promise<Added> {
  let staging: string | undefined;
  try {
    const id = fontId(name);
    if (!ID_FORMAT.test(id)) refuse("font-unknown", { name });

    const address = `${FONTSOURCE}/${id}`;
    const asked = await tools.fetch(address).catch((error) => unreadable(address, message(error)));
    if (asked.status === 404) refuse("font-unknown", { name });
    if (!asked.ok) unreadable(address, `HTTP ${asked.status}`);
    const answer = readAnswer(await asked.json().catch(() => undefined), address);
    if (!LICENCES.includes(answer.licence)) {
      refuse("font-licence", {
        family: answer.family,
        licence: answer.licence,
        accepted: LICENCES.join(", "),
      });
    }
    const has = variantsOf(answer.files);
    if (!has.length) unreadable(address, "the answer has no ttf file");
    const chosen =
      options ??
      wanted ??
      (alone && ask ? await choose(ask, answer.family, answer.files) : undefined) ??
      DEFAULT_WANTED;
    const variants = pickVariants(answer.files, chosen);
    if (!variants.length)
      refuse("font-no-variant", { family: answer.family, has: variantsWords(has) });

    staging = mkdtempSync(join(tmpdir(), "md2pdf-font-"));
    const raw = join(staging, "raw");
    const made = join(staging, "made");
    mkdirSync(raw);
    mkdirSync(made);
    for (const variant of variants) {
      const addresses = subsetsOf(answer, variant).map(
        (subset) => answer.files[variant.weight][variant.style][subset],
      );
      const inputs = await inChunks(addresses, FETCHES_AT_ONCE, async (file, index) => {
        const input = join(raw, `${index}-${fileOf(id, variant)}`);
        writeFileSync(input, await bytesAt(tools, file));
        return input;
      });
      const output = join(made, fileOf(id, variant));
      // One file holds all its font: there is nothing to merge.
      if (inputs.length === 1) copyFileSync(inputs[0], output);
      else await tools.merge(inputs, output);
    }
    writeFileSync(
      join(made, `${id}-LICENSE.txt`),
      await bytesAt(tools, licenceAddress(id, answer.version)),
    );
    const rules = `${id}.css`;
    writeFileSync(join(made, rules), rulesOf(answer, id, variants));

    // The rules last, so they never name a file that is not there yet; each file
    // is copied beside its place, then renamed onto it, so it is whole or absent.
    const folder = join(templateDir, "fonts");
    mkdirSync(folder, { recursive: true });
    const names = readdirSync(made).sort((a, b) => Number(a === rules) - Number(b === rules));
    const replaced = names.some((file) => existsSync(join(folder, file)));
    const before = versionOf(join(folder, rules));
    for (const file of names) {
      const part = join(folder, `.${file}.part`);
      copyFileSync(join(made, file), part);
      renameSync(part, join(folder, file));
    }
    return {
      family: answer.family,
      template,
      variants,
      folder,
      rules: join(folder, rules),
      version: answer.version,
      replaced,
      was: replaced && before !== answer.version ? before : undefined,
    };
  } catch (error) {
    if (error instanceof Refusal) throw error;
    log.error("Font add failed:", error);
    return refuse("font-failed", { family: name, reason: message(error), log: LOG_FILE });
  } finally {
    if (staging) rmSync(staging, { recursive: true, force: true });
  }
}

// What `call` gives, or the Refusal it throws; anything else is thrown on.
async function orRefused<T>(call: () => T | Promise<T>): Promise<T | Refusal> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
}

// What the argument asks for, each family added or refused by itself: a name,
// or an address of Google Fonts that may name several. A template that is not
// there, or an address that is not read, is refused for the whole, before
// anything is fetched.
export async function addFonts(
  argument: string,
  template: string,
  tools: FontTools = REAL_TOOLS,
  templatesDir: string = TEMPLATES_DIR,
  choice: Choice = {},
): Promise<Result[]> {
  const asked = await orRefused(() => ({
    templateDir: templateFolder(template, templatesDir),
    requests: requestsOf(argument),
  }));
  if (asked instanceof Refusal) return [asked];
  const options = wantedBy(choice);
  const results: Result[] = [];
  for (const request of asked.requests)
    results.push(
      await orRefused(() =>
        addOne(request, template, asked.templateDir, tools, options, choice.ask),
      ),
    );
  return results;
}
