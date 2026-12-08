/* typography.js — a language's typography, the engine's and never the
 * client's: its quotes and apostrophes, and the non-breaking spaces a printer
 * and a reader of French expect, set whatever the client typed. LaTeX's
 * babel-french, SPIP and Pandoc's smart extension do the same.
 *
 * Quotes: a language's pair, double then single, from QUOTES; an apostrophe
 * is ’ in every language. markdown-it pairs them (./commonmark.js), as it
 * pairs emphasis: by what stands on each side of each mark. A language with
 * no pair here keeps its quotes as typed.
 *
 * French (fr, fr-FR, fr-BE, fr-CH…): a narrow non-breaking space before
 * ; ! ? and inside « », a non-breaking space before :, added when none was
 * typed, a typed space replaced; a non-breaking space between a number and
 * its unit, from a closed list. Canadian French sets no space before ; ! ?,
 * as the Office québécois de la langue française writes it. Another language
 * changes no space. Code is never touched: it is no text token.
 */

// Each language's quotes: opening and closing double, opening and closing
// single, as its usual printed reference sets them (Imprimerie nationale for
// French, Duden for German); a region's own after them: Swiss German takes
// guillemets, as Switzerland prints them.
const QUOTES = {
  en: "“”‘’",
  fr: "«»“”",
  de: "„“‚‘",
  it: "«»“”",
  es: "«»“”",
};
const REGIONAL_QUOTES = { de: { ch: "«»‹›" } };

// The quotes of a language tag, its region's first, then its language's;
// none for a language without.
/** @param {string | undefined} lang @returns {string | undefined} */
function quotesOf(lang) {
  if (!lang) return undefined;
  const [language, region] = lang.toLowerCase().split("-");
  return REGIONAL_QUOTES[language]?.[region] ?? QUOTES[language];
}

const NARROW = " ";
const FULL = " ";

// The spaces a client may have typed where a non-breaking one goes.
const TYPED = "[ \\t\\u00a0\\u202f]*";

// What may follow a mark that takes a space: a space, the end, or a mark that
// closes. A mark followed by a letter or a digit is no punctuation
// (`12:30`, `https://`, `page.php?id=2`) and is left alone.
const AFTER = "(?=$|[\\s»)\\]\"”’'.,…;:!?])";

// What a space may go after: a character of the text, not a space, nor a mark
// that opens (`(!)` stays as it is).
const BEFORE = "([^\\s(\\[«“‘'\"])";

// Before ; ! ? (and their runs, `?!`): a narrow space.
const BEFORE_SEMICOLON_MARKS = new RegExp(`${BEFORE}${TYPED}([;!?]+)${AFTER}`, "gu");
// Before :, a full one.
const BEFORE_COLON = new RegExp(`${BEFORE}${TYPED}(:)${AFTER}`, "gu");
// After « and before »: a narrow space.
const AFTER_OPENING = new RegExp(`«${TYPED}(?=\\S)`, "gu");
const BEFORE_CLOSING = new RegExp(`(\\S)${TYPED}»`, "gu");

// A number and its unit, the space between them typed: the units of the
// International System a text writes most, percent, a currency, a size of
// file. A unit not followed by a letter or a digit, so `12 millions` is left.
const UNITS = [
  "%",
  "‰",
  "€",
  "\\$",
  "£",
  "¥",
  "°C",
  "°F",
  "°",
  "km/h",
  "kg",
  "mg",
  "g",
  "km",
  "cm",
  "mm",
  "m",
  "ml",
  "cl",
  "l",
  "L",
  "min",
  "ms",
  "h",
  "s",
  "ko",
  "Ko",
  "Mo",
  "Go",
  "To",
].join("|");
const NUMBER_UNIT = new RegExp(`(\\d)[ \\t\\u00a0\\u202f]+(${UNITS})(?![\\p{L}\\p{N}])`, "gu");

const CANADIAN = /^fr-ca$/i;
const FRENCH = /^fr(-|$)/i;

// The rules of a language, each a text → text; none for a language without.
/** @param {string | undefined} lang @returns {((text: string) => string)[]} */
function rulesOf(lang) {
  if (!lang || !FRENCH.test(lang)) return [];
  const marks = CANADIAN.test(lang)
    ? []
    : [(text) => text.replace(BEFORE_SEMICOLON_MARKS, `$1${NARROW}$2`)];
  return [
    ...marks,
    (text) => text.replace(BEFORE_COLON, `$1${FULL}$2`),
    (text) => text.replace(AFTER_OPENING, `«${NARROW}`),
    (text) => text.replace(BEFORE_CLOSING, `$1${NARROW}»`),
    (text) => text.replace(NUMBER_UNIT, `$1${FULL}$2`),
  ];
}

// A text's spaces set in its language. `before` is the character the text follows,
// out of it (the end of a word in bold before a "!"): a mark at its start
// takes its space from it.
/** @param {string} text @param {string | undefined} lang @param {string} [before] */
function setSpaces(text, lang, before = "") {
  const rules = rulesOf(lang);
  if (!rules.length) return text;
  const set = rules.reduce((done, rule) => rule(done), `${before}${text}`);
  return set.slice(before.length);
}

// The last character a token of a line shows, for the text that follows it:
// a break is a space, a tag shows none.
/** @param {any} token @param {string} last */
function shown(token, last) {
  if (token.type === "softbreak" || token.type === "hardbreak") return "\n";
  if (token.type === "text" || token.type === "code_inline") return token.content.slice(-1) || last;
  if (token.type === "image") return "x";
  return last;
}

// Every text of these tokens set in its language, in place; code is left as
// it is. A line's texts are read in order, each after the one before, so a
// mark following a word in bold or a link takes its space.
/** @param {any[]} tokens @param {string | undefined} lang */
function typesetTokens(tokens, lang) {
  if (!rulesOf(lang).length) return tokens;
  for (const token of tokens.filter((t) => t.type === "inline")) {
    let last = "";
    for (const child of token.children ?? []) {
      if (child.type === "text") child.content = setSpaces(child.content, lang, last);
      last = shown(child, last);
    }
  }
  return tokens;
}

export { quotesOf, setSpaces, typesetTokens };
