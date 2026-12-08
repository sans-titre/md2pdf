/* refusal.js — what the person writing a text reads when it is wrong.
 *
 * The reader names a refusal, it does not phrase it: refuse("field-twice",
 * { file, field }). The sentence comes from a catalog, messages/<lang>.json,
 * in the language the engine speaks, its {{holes}} filled with the values; a
 * language with no file, or a sentence it lacks, shows the English one.
 * Adding a language is copying en.json, translating it, and importing it
 * below. What a refusal or a warning says is kept as data too, for an
 * interface (telling).
 *
 * The catalogs are looked for in order: the reader's own, then each folder an
 * engine adds for its own sentences (useMessages), in the language, then the
 * same in English. The reader names only what it refuses itself; an engine
 * that refuses more (a missing image, a dead link) keeps those sentences next
 * to its code and refuses with the same functions.
 *
 * Words: the reader's sentences speak of a theme, a site, a page, which are
 * md2web's; md2pdf has a template and a document. The words are held apart
 * from the sentences, as Mozilla Fluent's terms are: a catalog has a "words"
 * entry, { "this_theme": "this theme", … }, and a sentence uses one as any
 * hole, {{this_theme}}. say fills the words before the values, and they never
 * enter what is told as data. An engine gives its own in its folder, and they
 * win over the reader's, as an application's translations win over a
 * library's. A word carries its determiner ("this theme", « ce thème »), so a
 * language whose words agree in gender writes the whole group: no article is
 * built from a word.
 *
 * The reader's own catalogs are imported as JSON modules, not read from the
 * disk: an engine compiled into one file (bun build --compile) has no folder
 * beside it, and a bundler carries what is imported. The folders an engine
 * adds stay read from the disk.
 *
 * Where: "file", the source as the person knows it, content/projects/night-lines.md,
 * and "at", what was written there. The line is found again when the message
 * is made, the first holding "at". "block", the language of the text it was
 * read in, keeps the search in that text: from its "+++ xx" line, or from the
 * end of the header for the first language, so the same image in another
 * language or in the header is not taken for it. The text goes through too
 * many steps (header, languages, includes, groups) to carry its lines along.
 * "text", when an engine has one, is the source itself, for a text that is no
 * file (one pasted into an interface): the line is then found in it and the
 * disk is not touched. Like "at" and "block", it only finds the line, and is
 * not told as data. Not found, the message names the file alone.
 *
 * Only what a text's author can get wrong is a refusal: the content. What the
 * designer or the developer gets wrong is the engine's own business, and not
 * said here. */

import fs from "node:fs";
import path from "node:path";
import en from "./messages/en.json" with { type: "json" };
import fr from "./messages/fr.json" with { type: "json" };

// The reader's folder of sentences: the name an engine and a test know it by.
// Its catalogs are the imports, never read from it.
const MESSAGES = path.join(import.meta.dirname, "messages");
const OWN = new Map([
  ["en", en],
  ["fr", fr],
]);

// The folders the sentences are looked for in: the reader's, then those an
// engine adds.
const FOLDERS = [MESSAGES];

// An engine's own sentences, in <folder>/<lang>.json, looked for after the
// reader's.
function useMessages(folder) {
  if (!FOLDERS.includes(folder)) FOLDERS.push(folder);
}

// lang → { id: sentence }: the reader's own is imported, an engine's folder is
// read once; {} for a language with no file.
const catalogs = new Map();
function catalog(lang, folder = MESSAGES) {
  if (folder === MESSAGES) return OWN.get(lang) ?? {};
  const file = path.join(folder, `${lang}.json`);
  if (!catalogs.has(file))
    catalogs.set(file, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {});
  return catalogs.get(file);
}

// The sentence for id in lang, or in English, looked for in `within`, the
// folders of the reader and its engine by default. An id English lacks is
// the engine's own mistake: it fails as one.
function sentence(id, lang, within = FOLDERS) {
  for (const code of lang === "en" ? ["en"] : [lang, "en"]) {
    for (const folder of within) {
      const text = catalog(code, folder)[id];
      if (typeof text === "string") return text;
    }
  }
  const where = within.map(
    (folder) => `${path.basename(path.dirname(folder))}/${path.basename(folder)}/en.json`,
  );
  throw new Error(`refusal.js: no message "${id}" in ${where.join(", ")}`);
}

// The catalog entry that holds the words, not a sentence.
const WORDS = "words";

// The word for key, or undefined: in the language before English, and in each
// language an engine's folders before the reader's, the last folder added
// first.
function word(key, lang) {
  for (const code of lang === "en" ? ["en"] : [lang, "en"]) {
    for (const folder of [...FOLDERS].reverse()) {
      const found = catalog(code, folder)[WORDS]?.[key];
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

// The language the messages speak: the site's first, or the system's, which
// the engine hands over when it knows. Before that, English.
let LANG = "en";
function speak(lang = "en") {
  LANG = lang;
}

// The folder a refusal names its files from (content/a.md), set once by the
// engine, as the language is. The file is looked for there, for the line of
// what was written.
let ROOT = ".";
function namesFrom(root) {
  ROOT = root;
}

// A sentence's holes, filled. A hole with no value is the engine's mistake; a
// null one is empty and takes its line with it. A hole alone on its line (a
// list) loses the line breaks before it and the space after it, and each of
// its lines is indented as the hole is.
const LINE = /^.*\{\{\w+\}\}.*(?:\r?\n|$)/gm;
const ALONE = /^([ \t]*)\{\{(\w+)\}\}[ \t]*(\r?\n|$)/gm;
const HOLE = /\{\{(\w+)\}\}/g;
function fill(text, values) {
  const value = (key) => {
    if (values[key] === undefined) throw new Error(`refusal.js: no value for {{${key}}}`);
    return values[key] === null ? "" : String(values[key]);
  };
  const absent = (line) => [...line.matchAll(HOLE)].some(([, key]) => values[key] === null);
  return text
    .replace(LINE, (line) => (absent(line) ? "" : line))
    .replace(ALONE, (_line, indent, key, newline) => {
      const shown = value(key).replace(/^\n+/, "").trimEnd();
      if (!shown) return "";
      const indented = shown
        .split("\n")
        .map((line) => (line ? indent + line : line))
        .join("\n");
      return `${indented}${newline}`;
    })
    .replace(HOLE, (_hole, key) => value(key));
}

// A sentence's words put in their holes ({{this_theme}} → "this theme"); the
// other holes are the values', filled after.
const inWords = (text) => text.replace(HOLE, (hole, key) => word(key, LANG) ?? hole);

// The sentence for id in the language spoken, its words and its holes filled.
/** @param {string} id @param {Record<string, unknown>} [values] */
function say(id, values = {}) {
  return fill(inWords(sentence(id, LANG)), values);
}

// The line of `at` in the source, 1 for the first; 0 when it is not there.
// The source is `text` when there is one, else the file, read from the disk.
function lineOf(file, at, block, text) {
  let source = text;
  if (source === undefined) {
    const found = path.resolve(ROOT, file);
    if (!fs.existsSync(found)) return 0;
    source = fs.readFileSync(found, "utf8");
  }
  const lines = source.split("\n");
  const own = block
    ? lines.findIndex((l) => new RegExp(`^\\+{3}\\s*${block}\\s*$`, "i").test(l))
    : -1;
  const headerEnd = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const from = !block ? -1 : own === -1 ? headerEnd : own;
  const i = lines.findIndex((l, k) => k > from && l.includes(at));
  return i + 1;
}

// The file and, when it is found, the line: "content/a.md, line 12".
/** @param {{ file?: string, at?: string, block?: string, text?: string }} where */
function place({ file, at, block, text }) {
  const line = at ? lineOf(file, String(at), block, text) : 0;
  return line ? say("file-line", { file, line }) : file;
}

// One thing told, as data: its id, its file and the line found in it, the
// holes of its sentence, and the sentence. "at", "block" and "text" only find
// the line; holes: what the sentence is filled with besides the values.
/** @typedef {{ id: string, file?: string, line?: number, values: Record<string, unknown>, text: string }} Told */
/** @param {string} id @param {Record<string, unknown>} where @param {Record<string, unknown>} [holes] @returns {Told} */
function told(id, { file, at, block, text: source, ...values }, holes = {}) {
  const named = file !== undefined;
  const line = named && at ? lineOf(String(file), String(at), block, source) : 0;
  const shown = line ? say("file-line", { file, line }) : file;
  const text = say(id, { ...values, ...(named && { file: shown }), ...holes });
  return { id, ...(named && { file: String(file) }), ...(line && { line }), values, text };
}

// What id says: its sentence, and each thing it tells as data. A message
// that lists (dead links, drafts) takes items, one per line of its list,
// each { shown, ...values }: shown, the line as the list writes it, and the
// rest, that line as data, a file among it. The sentence lists them all; the
// data is one thing told per item, so an interface puts each beside its file.
/** @param {string} id @param {Record<string, unknown>} [values] @returns {{ text: string, told: Told[] }} */
function telling(id, values = {}) {
  const { items, ...common } = values;
  if (!Array.isArray(items)) {
    const one = told(id, common);
    return { text: one.text, told: [one] };
  }
  return {
    text: say(id, { ...common, list: items.map(({ shown }) => shown).join("\n") }),
    told: items.map(({ shown, ...item }) => told(id, { ...common, ...item }, { list: shown })),
  };
}

// The items of a list (telling), a line said twice kept once, the first.
/** @template {{ shown: string }} T @param {T[]} items @returns {T[]} */
function once(items) {
  return [...new Map(items.map((item) => [item.shown, item])).values()];
}

// A refusal is still an Error, of name "Error": what tells it from a crash is
// its class, and the top of a build prints it alone, without a stack. It
// keeps what it tells as data too (told), for an interface.
class Refusal extends Error {
  /** @param {string} message @param {Told[]} told */
  constructor(message, told) {
    super(message);
    this.told = told;
  }
}

// The refusal named id, its message made now. → a Refusal, not thrown.
/** @param {string} id @param {Record<string, unknown>} [values] */
function refusal(id, values = {}) {
  const { text, told } = telling(id, values);
  return new Refusal(text, told);
}

/** @param {string} id @param {Record<string, unknown>} [values] @returns {never} */
function refuse(id, values = {}) {
  throw refusal(id, values);
}

// Several refusals told at once, one after the other: every line of a
// header, every file of a build. The way unified's vfile and Astro do: what
// can be checked on its own is all listed, what the rest depends on stops
// there. → a Refusal, not thrown.
/** @param {Refusal[]} list */
// The refusals in the order of the text: file by file as they came, in each
// the one about the whole file (no line) first, then line by line; a sentence
// said twice (a note at two calls) kept once.
function together(list) {
  const unique = [...new Map(list.map((r) => [r.message, r])).values()];
  const files = [...new Set(unique.map((r) => r.told[0]?.file))];
  const place = (r) => [files.indexOf(r.told[0]?.file), r.told[0]?.line ?? 0];
  const sorted = [...unique].sort((a, b) => {
    const [fileA, lineA] = place(a);
    const [fileB, lineB] = place(b);
    return fileA - fileB || lineA - lineB;
  });
  return new Refusal(
    sorted.map((r) => r.message).join("\n"),
    sorted.flatMap((r) => r.told),
  );
}

// fn(), a refusal it throws added to `into` instead. → fn's value, or
// undefined when it was refused. Anything else is thrown on.
/** @template T @param {Refusal[]} into @param {() => T} fn @returns {T | undefined} */
function noting(into, fn) {
  try {
    return fn();
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    into.push(error);
    return undefined;
  }
}

export {
  catalog,
  MESSAGES as READER_MESSAGES,
  namesFrom,
  noting,
  once,
  place,
  Refusal,
  refuse,
  say,
  sentence,
  speak,
  telling,
  together,
  useMessages,
};
