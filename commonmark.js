/* commonmark.js — the base of the Markdown: CommonMark, read by markdown-it
 * (./vendor/), the spec and nothing more: headings, paragraphs, lists,
 * quotes, code, emphasis, links. What it writes is HTML, a block { html }.
 *
 * On top of the spec, only what an engine turns on, each borrowed from an
 * existing flavour: a table (GFM), a footnote (PHP Markdown Extra, Pandoc,
 * GFM), a superscript (Pandoc). What it leaves off is refused, never read
 * another way.
 *
 * Around it, what the ecosystem's Markdown refuses: raw HTML, and an image
 * inside a sentence, where CommonMark would take it. A link's address is the
 * engine's to say (the link hook), the reader only hands each one over.
 *
 * options, here and in ./read.js, are the engine's:
 *   where(at)       where a refusal points: { file, at, block, text }, `at`
 *                   being what was written, `text` the source when it is no
 *                   file (./refusal.js)
 *   link(href, at)  the address a link leads to, as the engine writes it
 *   noted           a list: each refusal is added to it and the reading goes
 *                   on, so a text tells every one at once, as header() does;
 *                   the engine throws them together. Without it, the first
 *                   refusal is thrown.
 *   extensions      what the engine turns on: "table", "superscript",
 *                   "footnote" (a note at the end of the text) or
 *                   { footnote: "call" } (each note's text at its call)
 *   headings        the deepest level of heading the engine takes, 1 to 6;
 *                   a deeper one is refused, as an extension left off is.
 *                   None: CommonMark's six levels.
 *   lang            the text's language, a tag (fr, fr-CA): its quotes and
 *                   its spaces are set (./typography.js). None: the text
 *                   as typed.
 * All are optional: a text read with none is named "a text", its links as
 * written, nothing on top of CommonMark.
 */

import { noting, refuse } from "./refusal.js";
import { quotesOf, setSpaces, typesetTokens } from "./typography.js";
import MarkdownIt from "./vendor/markdown-it/markdown-it.js";
import footnote from "./vendor/markdown-it-footnote/markdown-it-footnote.mjs";
import superscript from "./vendor/markdown-it-sup/markdown-it-sup.mjs";

// The CommonMark preset, the spec and nothing more; void tags written the
// HTML way (<br>, <hr>), as in the rest of the page.
//
// Then every extension of the closed set, whichever an engine turns on: a
// text is always read with all of them, and the tokens of those the engine
// left off are refused. A table left off read as a few lines of pipes, a
// note as a lost reference, would be a text read another way. So one
// instance serves every engine, and the engine's set decides what is refused
// (refuseExtensions) and where a note goes (inCalls), never how a text is
// parsed.
const md = new MarkdownIt("commonmark", { xhtmlOut: false });
md.enable("table").use(footnote).use(superscript);
// Quotes and apostrophes, by markdown-it's smartquotes, each text read with
// its language's pair (inLanguage). Its other replacements ((c) to ©, -- to
// a dash) stay off: a text keeps what its writer typed.
md.core.ruler.enable("smartquotes");
md.core.ruler.disable("replacements");
// The plugin also reads Pandoc's inline note, ^[…], a second syntax for a
// note. A text that writes a pattern such as ^[a-z] would be read as a note
// with no warning: only [^1] and [^1]: are a note here.
md.inline.ruler.disable("footnote_inline");
// A call whose note is nowhere: the plugin leaves it as text, which would
// read it another way. It is a token of its own, so that refuseExtensions can
// refuse it.
const UNNAMED_CALL = /\[\^[^\s\]]+\]/y;
md.inline.ruler.after("footnote_ref", "footnote_unnamed", (state, silent) => {
  UNNAMED_CALL.lastIndex = state.pos;
  const call = UNNAMED_CALL.exec(state.src)?.[0];
  if (!call || state.pos + call.length > state.posMax) return false;
  if (!silent) state.push("footnote_unnamed", "", 0).meta = { label: call.slice(2, -1) };
  state.pos += call.length;
  return true;
});
// Between tags, HTML needs only &, < and > escaped; a quote matters inside an
// attribute alone, so in a text it stays as typed and the page reads as written.
md.renderer.rules.text = (tokens, i) =>
  tokens[i].content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The closed set of extensions, and where a footnote may go. A name outside
// them is the engine's mistake, an Error, not a refusal.
const EXTENSIONS = ["table", "footnote", "superscript"];
const FOOTNOTES = ["end", "call"];

// What an engine turned on, from its list: a name, or { footnote: "end" | "call" }
// (a plain "footnote" is "end").
/** @typedef {(string | Record<string, string>)[]} ExtensionList */
/** @typedef {{ table: boolean, superscript: boolean, footnote: false | "end" | "call" }} Extensions */
/** @param {ExtensionList} list @returns {Extensions} */
function extensionsOf(list) {
  /** @type {Extensions} */
  const on = { table: false, superscript: false, footnote: false };
  for (const item of list) {
    /** @type {[string, string | undefined][]} */
    const pairs = typeof item === "string" ? [[item, undefined]] : Object.entries(item);
    if (pairs.length !== 1)
      throw new Error(
        `commonmark.js: an extension is a name or { name: how }, not ${JSON.stringify(item)}`,
      );
    const [name, how] = pairs[0];
    if (!EXTENSIONS.includes(name))
      throw new Error(`commonmark.js: no extension "${name}", only ${EXTENSIONS.join(", ")}`);
    if (on[name]) throw new Error(`commonmark.js: the extension "${name}" is named twice`);
    if (name === "footnote") {
      const place = how ?? "end";
      if (!FOOTNOTES.includes(place))
        throw new Error(
          `commonmark.js: no place "${place}" for a footnote, only ${FOOTNOTES.join(", ")}`,
        );
      on.footnote = /** @type {"end" | "call"} */ (place);
    } else if (how !== undefined) {
      throw new Error(`commonmark.js: the extension "${name}" takes no option`);
    } else on[name] = true;
  }
  return on;
}

// CommonMark has six levels of heading, and no limit is the deepest of them.
const LEVELS = 6;

// The deepest level an engine takes: an integer from 1 to 6, the engine's
// mistake, an Error, when it is anything else.
/** @param {unknown} level @returns {number} */
function deepestOf(level) {
  const taken =
    typeof level === "number" && Number.isInteger(level) && level >= 1 && level <= LEVELS;
  if (!taken)
    throw new Error(
      `commonmark.js: headings is the deepest level taken, an integer from 1 to ${LEVELS}, not ${JSON.stringify(level)}`,
    );
  return level;
}

// The options, with what an engine leaves out filled in: nothing declared,
// a text read from no file, links as written, no extension, every level of
// heading.
/** @typedef {{ declaration?: any, where?: (at: string) => Record<string, unknown>, link?: (href: string, at: string) => string, extensions?: ExtensionList | Extensions, headings?: number, lang?: string, noted?: import("./refusal.js").Refusal[] }} ReaderOptions */
/** @param {ReaderOptions} [options] */
function settle({
  declaration = { layouts: {}, modifiers: {} },
  where = (at) => ({ file: "a text", at }),
  link = (href) => href,
  extensions = [],
  headings = LEVELS,
  lang,
  noted,
} = {}) {
  // An engine's list, or what this made of it already: read hands its own
  // options on to inline.
  return {
    declaration,
    where,
    link,
    extensions: Array.isArray(extensions) ? extensionsOf(extensions) : extensions,
    headings: deepestOf(headings),
    lang,
    noted,
  };
}

// fn(), which may refuse: with a list noted, its refusal is added to it and
// the reading goes on; without, it is thrown. → fn's value, or undefined.
function tell(here, fn) {
  return here.noted ? noting(here.noted, fn) : fn();
}

// Every token of these and every child of theirs, in the order of the text.
const every = (tokens) => tokens.flatMap((token) => [token, ...(token.children ?? [])]);

// The extensions an engine left off are refused, with the line, as HTML is:
// what the text writes is not read another way, nor passed over. Of those it
// turned on, only what is wrong is refused: a call with no note, a note no
// call names. `lines` are the lines that were parsed, where a table is found;
// env holds what the footnote plugin found of the notes.
function refuseExtensions(tokens, env, here, lines) {
  const { where, extensions } = here;
  const say = (id, values) => tell(here, () => refuse(id, values));
  const all = every(tokens);
  for (const [i, token] of all.entries()) {
    if (token.type === "table_open" && !extensions.table) {
      const first = lines[token.map[0]].trim();
      say("table-in-text", { ...where(first), table: first });
    }
    if (token.type === "sup_open" && !extensions.superscript) {
      const written = `^${all[i + 1].content}^`;
      say("superscript-in-text", { ...where(written), superscript: written });
    }
    if (token.type === "footnote_ref" || token.type === "footnote_unnamed") {
      const call = `[^${token.meta.label}]`;
      if (!extensions.footnote) say("footnote-in-text", { ...where(call), note: call });
      if (token.type === "footnote_unnamed") say("footnote-no-note", { ...where(call), call });
    }
  }
  // A note is registered when it is read, -1 until a call names it. The notes
  // of a whole text (notesApart) are handed to each stretch: a note no call of
  // this stretch names may be another's, so the text tells it, once.
  for (const [key, id] of Object.entries(env.footnotes?.refs ?? {})) {
    const call = `[^${key.slice(1)}]`;
    if (!extensions.footnote) say("footnote-in-text", { ...where(`${call}:`), note: `${call}:` });
    if (here.notes && id >= 0) here.notes.called.add(key.slice(1));
    else if (!here.notes && id < 0) say("footnote-no-call", { ...where(`${call}:`), call });
  }
}

// A heading deeper than the engine takes is refused, with its line, as a
// table left off is: it is never read as a shallower one. ATX (####) or
// setext (underlined), in a quote, a list or a box alike. The level is
// markdown-it's tag, h1 to h6; the line is the one the heading starts on.
function refuseHeadings(tokens, here, lines) {
  const { where, headings: deepest } = here;
  for (const token of tokens) {
    if (token.type !== "heading_open") continue;
    const level = Number(token.tag.slice(1));
    if (level <= deepest) continue;
    const written = lines[token.map[0]].trim();
    tell(here, () =>
      refuse("heading-level", {
        ...where(written),
        level,
        marks: "#".repeat(level),
        deepest,
        deepestMarks: "#".repeat(deepest),
      }),
    );
  }
}

// The notes of a text, wherever they are written, as Pandoc and PHP Markdown
// Extra know them: taken out of the stretches of prose (each line of a note
// left blank, so its neighbours stay apart), to be handed to every stretch.
// A note written twice is refused. pieces: as read.js cuts the text.
// → { pieces, notes: the notes' lines, labels: those written }
function notesApart(pieces, here) {
  const written = new Map();
  const apart = pieces.map((piece) => {
    // A box's lines are Markdown, its notes the text's as any stretch's.
    if (piece.group && here.declaration.layouts[piece.group]?.kind !== "box") return piece;
    const tokens = [];
    md.block.parse(piece.lines.join("\n"), md, {}, tokens);
    const lines = [...piece.lines];
    let label = null;
    let range = [Infinity, -1];
    for (const token of tokens) {
      if (token.type === "footnote_reference_open" && token.level === 0) {
        label = token.meta.label;
        range = [Infinity, -1];
      } else if (token.type === "footnote_reference_close" && label !== null) {
        const [from, to] = range;
        const call = `[^${label}]`;
        if (written.has(label))
          tell(here, () => refuse("footnote-twice", { ...here.where(`${call}:`), call }));
        else if (to >= 0) written.set(label, piece.lines.slice(from, to));
        for (let k = from; k < to; k++) lines[k] = "";
        label = null;
      } else if (label !== null && token.map) {
        range = [Math.min(range[0], token.map[0]), Math.max(range[1], token.map[1])];
      }
    }
    return { ...piece, lines };
  });
  const notes = [...written.values()].flatMap((lines) => ["", ...lines]);
  return { pieces: apart, notes, labels: [...written.keys()] };
}

// A copy of a token and of its children: a note put at two calls is two
// pieces of the page, which the engine's hooks may each change.
function copy(token) {
  const clone = new token.constructor(token.type, token.tag, token.nesting);
  return Object.assign(clone, token, {
    attrs: token.attrs?.map((pair) => [...pair]) ?? null,
    children: token.children?.map(copy) ?? null,
  });
}

// The notes the plugin glued to the end of the text, label → the inline tokens
// of each. At its call a note is a line of inline text, as a block's line is:
// one paragraph, no list, no quote, no code, no call of another note.
function notesOf(tail, here) {
  const { where } = here;
  const notes = new Map();
  let label = "";
  let content = [];
  for (const token of tail) {
    if (token.type === "footnote_open") [label, content] = [token.meta.label, []];
    else if (token.type === "footnote_close") {
      const [open, text, close, ...more] = content;
      const line =
        open?.type === "paragraph_open" &&
        text?.type === "inline" &&
        close?.type === "paragraph_close" &&
        !more.length &&
        !text.children.some((child) => child.type === "footnote_ref");
      const call = `[^${label}]`;
      if (!line) tell(here, () => refuse("footnote-too-long", { ...where(`${call}:`), call }));
      // A note refused and noted is put nowhere: the text is refused anyway.
      notes.set(label, line ? text.children : []);
    } else if (!token.type.startsWith("footnote_block") && token.type !== "footnote_anchor")
      content.push(token);
  }
  return notes;
}

// Each note's text at its call, <span class="footnote">…</span>, the way print
// places them, and the numbered list at the end of the text gone. The tokens
// come out of the plugin as it writes them for the end of the text.
function inCalls(tokens, here) {
  const tail = tokens.findIndex((token) => token.type === "footnote_block_open");
  if (tail === -1) return tokens;
  const notes = notesOf(tokens.slice(tail), here);
  const body = tokens.slice(0, tail);
  for (const token of body) {
    token.children = token.children?.flatMap((child) => {
      if (child.type !== "footnote_ref") return [child];
      const open = Object.assign(new child.constructor("span_open", "span", 1), {
        attrs: [["class", "footnote"]],
      });
      const close = new child.constructor("span_close", "span", -1);
      return [open, ...notes.get(child.meta.label).map(copy), close];
    });
  }
  return body;
}

// The tokens of a text, every extension read, then the engine's choice
// applied: what it left off refused, the headings it does not take refused, a
// note put where it asked, the text set in its language. env is the plugin's notebook, the same one the
// renderer is given.
function parse(text, here, env = {}) {
  const tokens = inLanguage(here.lang, () => md.parse(text, env));
  const lines = text.split("\n");
  refuseExtensions(tokens, env, here, lines);
  refuseHeadings(tokens, here, lines);
  typesetTokens(tokens, here.lang);
  return here.extensions.footnote === "call" ? inCalls(tokens, here) : tokens;
}
const render = (tokens, env = {}) => md.renderer.render(tokens, md.options, env);

// HTML written in a text, which CommonMark would pass on as it is, is
// refused: a text is Markdown, the designer's theme makes the HTML. A tag,
// a comment, a block, all of it. Checked before an engine puts in its own
// HTML. "\<" writes the sign itself.
// A closing tag whose opening was just told is the same mistake, not told
// twice: <b>x</b> is one refusal, a </b> alone is one too.
const TAG_NAME = /^<\/?([a-z][\w-]*)/i;
function refuseHtml(tokens, here) {
  const opened = new Set();
  for (const html of every(tokens).filter((t) => t.type.startsWith("html_"))) {
    const [first] = html.content.trim().split("\n");
    const name = first.match(TAG_NAME)?.[1]?.toLowerCase();
    if (first.startsWith("</") && opened.delete(name)) continue;
    if (name && !first.startsWith("</")) opened.add(name);
    tell(here, () => refuse("html-in-text", { ...here.where(first), html: first }));
  }
}

// An image stands alone on its line, or in a group: inside a text, where
// CommonMark would take it, it is refused.
function refuseImages(tokens, here) {
  for (const image of every(tokens).filter((t) => t.type === "image")) {
    const written = `![${image.content}](${image.attrGet("src")})`;
    tell(here, () =>
      refuse("image-in-text", { ...here.where(image.attrGet("src")), image: written }),
    );
  }
}

// Every link of these tokens, its href as the engine says it.
function readLinks(tokens, { link }) {
  for (const token of tokens) {
    for (const t of [token, ...(token.children ?? [])]) {
      if (t.type === "link_open") {
        const href = t.attrGet("href") ?? "";
        t.attrSet("href", link(href, href));
      }
    }
  }
}

// What markdown-it reads, with the quotes of a language: its one instance
// serves every text, so the pair is set for the time of a reading. A language
// with none reads its quotes as typed.
/** @template T @param {string | undefined} lang @param {() => T} reading @returns {T} */
function inLanguage(lang, reading) {
  const quotes = quotesOf(lang);
  md.set({ typographer: Boolean(quotes), quotes: quotes ?? md.options.quotes });
  try {
    return reading();
  } finally {
    md.set({ typographer: false });
  }
}

// Every ASCII punctuation but the quotes, escaped: a line read as its
// characters, never as Markdown.
const MARKUP = /[!#$%&()*+,\-./:;<=>?@[\\\]^_`{|}~]/g;

// A line that is no Markdown (a value of a header) set in its language: its
// quotes, then its spaces.
/** @param {string} text @param {string | undefined} lang */
function typeset(text, lang) {
  if (!quotesOf(lang)) return setSpaces(text, lang);
  const [line] = inLanguage(lang, () => md.parseInline(text.replace(MARKUP, "\\$&"), {}));
  const quoted = (line?.children ?? []).map((token) => token.content).join("");
  return setSpaces(quoted, lang);
}

// A line of text, as CommonMark reads it inside a paragraph, set in its language.
function inlineTokens(text, here) {
  const env = {};
  const tokens = inLanguage(here.lang, () => md.parseInline(text, env));
  refuseExtensions(tokens, env, here, [text]);
  refuseHtml(tokens, here);
  readLinks(tokens, here);
  refuseImages(tokens, here);
  return typesetTokens(tokens, here.lang);
}

// A line as HTML.
/** @param {string} text @param {ReaderOptions} [options] */
function inline(text, options) {
  return render(inlineTokens(text, settle(options)));
}

// A line as plain text, its tags gone: what an attribute holds (an image's
// alt), so the Markdown of the brackets goes through the same reading.
/** @param {string} text @param {ReaderOptions} [options] */
function plain(text, options) {
  const tokens = inlineTokens(text, settle(options));
  return md.renderer
    .renderInlineAsText(tokens[0].children ?? [], md.options, {})
    .replace(/<[^>]+>/g, "");
}

export {
  inline,
  notesApart,
  parse,
  plain,
  readLinks,
  refuseHtml,
  refuseImages,
  render,
  settle,
  tell,
  typeset,
};
