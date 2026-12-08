/* header.js — a text's header: the "key: value" lines between two "---"
 * lines at the top of a file. One rule and not YAML: a line is a key, a
 * colon, a value, and a value is text as written, quotes included; what a
 * key means, and so what its value is, belongs to whoever declares the keys
 * (a brick's fields in md2web, a template's in md2pdf).
 */

import { noting, refuse } from "./refusal.js";

// Splits a "--- … ---" header from the body.
// keys: the only ones the engine knows (a Set). Anything else stops the
// build: a misspelt key would otherwise vanish without a word. Each line is
// checked on its own, every refusal added to `noted` (a list the caller
// throws together, ./refusal.js). file: the source, named in a refusal.
// → { meta, body, written }, written: the keys the lines give, refused or
// not.
function header(text, file, keys, noted) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) {
    if (text.startsWith("---")) refuse("frontmatter-not-closed", { file });
    return { meta: {}, body: text, written: new Set() };
  }
  const meta = {};
  const written = new Set();
  for (const line of m[1].split("\n")) noting(noted, () => readLine(line));
  function readLine(line) {
    if (!line.trim()) return;
    const i = line.indexOf(":");
    const key = line.slice(0, i).trim();
    if (i !== -1) written.add(key);
    if (i === -1 || !keys.has(key))
      refuse("unknown-field", {
        file,
        at: line,
        line: line.trim(),
        known: [...keys].join(", "),
      });
    if (key in meta) refuse("field-twice", { file, at: `${key}:`, field: key });
    const val = line.slice(i + 1).trim();
    if (!val) refuse("field-empty", { file, at: `${key}:`, field: key });
    meta[key] = val;
  }
  return { meta, body: text.slice(m[0].length), written };
}

export { header };
