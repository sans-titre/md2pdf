/* code-fences.js — which lines of a text are inside a code block, as
 * CommonMark draws them: a fence of three backticks or tildes or more, up to
 * three spaces in, closed by a line of the same character, at least as long.
 * What is found line by line before CommonMark reads the text ("::: name",
 * ./read.js; an engine's own, as md2web's "+++ xx" languages) is text there,
 * shown as written: a page can explain the syntax. An indented code block
 * is not looked for: a line of four spaces is no "+++" or ":::" line either
 * way.
 */

// A fence: its character and its length, the rest of the line an info
// string (```js), which a closing fence does not have.
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

// lines: the text, line by line. → a Set of the indexes of the lines inside
// a code block, its fences included. A block never closed runs to the end,
// as CommonMark has it.
/** @param {string[]} lines @returns {Set<number>} */
function codeLines(lines) {
  const inside = new Set();
  /** @type {string | null} */
  let open = null;
  lines.forEach((line, i) => {
    const fence = line.match(FENCE);
    if (open === null) {
      // A backtick fence's info string holds no backtick.
      if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) {
        open = fence[1];
        inside.add(i);
      }
      return;
    }
    inside.add(i);
    if (fence && fence[1][0] === open[0] && fence[1].length >= open.length && !fence[2].trim())
      open = null;
  });
  return inside;
}

// text, with fn applied to each run of lines outside a code block, the code
// left as it is. fn: (run) => run, a run being whole lines joined by "\n".
/** @param {string} text @param {(run: string) => string} fn */
function outsideCode(text, fn) {
  const lines = text.split("\n");
  const inside = codeLines(lines);
  const out = [];
  /** @type {string[]} */
  let run = [];
  const flush = () => {
    if (run.length) out.push(fn(run.join("\n")));
    run = [];
  };
  lines.forEach((line, i) => {
    if (inside.has(i)) {
      flush();
      out.push(line);
    } else run.push(line);
  });
  flush();
  return out.join("\n");
}

export { codeLines, outsideCode };
