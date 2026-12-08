/* styled.js — what a stylesheet names. The CSS is the designer's declaration
 * of what a client may write beyond the base: a word is accepted if a selector
 * of the stylesheet names it as a class, so there is nothing to write beside
 * the CSS that could one day disagree with it (docs/reader.md, classesIn).
 *
 * The CSS is read by pattern, with no parser: comments and strings blanked,
 * the text before each "{" is a selector, and a name counts wherever it stands
 * in one (".box .hours", "li + .hours", "a:not(.hours)"), as a whole name:
 * ".hours-note" is not ".hours". An at-rule's own words ("@media", "@page")
 * and a declaration are no selector. md2pdf's own reading of its templates'
 * stylesheets (src/styled.ts) works the same way.
 */

// What a stylesheet holds that is no code: a comment, or a string. Blanked
// in one pass, so a "/*" inside a string starts no comment and a quote
// inside a comment starts no string.
const COMMENT_OR_STRING = /\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;

// An attribute selector, [data-x=hours]: what it holds is no class.
const ATTRIBUTE = /\[[^\]]*\]/g;

// A class in a selector: a dot, then a name, which does not start with a
// digit (so the "5" of a keyframe's "12.5%" is none) and goes on as long as a
// letter, a digit, a dash, an underscore, an accented letter or an escaped
// character does. A dot after a backslash is an escaped dot, no class.
//   CLASS  the name, in its first group
const NAME_START = String.raw`(?:[^\W\d]|[\u0080-￿]|-|\\.)`;
const NAME_PART = String.raw`(?:[\w\u0080-￿-]|\\.)`;
const CLASS = new RegExp(String.raw`(?<!\\)\.(${NAME_START}${NAME_PART}*)`, "g");

// A name as a client types it: an escape ("md\:wide") is its character.
const unescaped = (name) => name.replace(/\\(.)/g, "$1");

// The selectors of a stylesheet, as written: what stands before each "{",
// back to the last "{", "}" or ";". That reads a rule inside a "@media" too.
// What an at-rule says before its "{" is no selector.
/** @param {string} css @returns {string[]} */
function selectorsOf(css) {
  const blanked = css.replace(COMMENT_OR_STRING, (match) => match.replace(/[^\n]/g, " "));
  const selectors = [];
  let start = 0;
  for (let at = 0; at < blanked.length; at++) {
    const char = blanked[at];
    if (char === "{") {
      const prelude = blanked.slice(start, at).trim();
      if (!prelude.startsWith("@")) selectors.push(prelude.replace(ATTRIBUTE, ""));
    }
    if (char === "{" || char === "}" || char === ";") start = at + 1;
  }
  return selectors;
}

// The class names the selectors of a stylesheet's text name, once each, in the
// order they first appear. A name inside ":not()" counts: the selector speaks
// of it.
/** @param {string} css @returns {string[]} */
function classesIn(css) {
  const names = selectorsOf(css).flatMap((selector) =>
    [...selector.matchAll(CLASS)].map(([, name]) => unescaped(name)),
  );
  return [...new Set(names)];
}

export { classesIn };
