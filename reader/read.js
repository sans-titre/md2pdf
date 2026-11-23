/* read.js — a text, read: the CommonMark base and the layer on top of it, as
 * blocks. Data and no HTML of a theme: an engine makes the page from them.
 *
 * The base is CommonMark (./commonmark.js); what it writes is a block { html }.
 * The layer is the ecosystem's own, on top, and it is read, not prepared:
 *
 *   an image alone on its line, ![alt](src "caption"){mods}, maybe wrapped in
 *   a link, is a block { image, lead, inGroup }: what was read. The reader
 *   does not tell a video's address from a file's, and touches no file: the
 *   engine finds, prepares and lays out what each one names, once the text
 *   is read.
 *
 *   "::: name" … ":::" is a block of the kind its name has in the declaration:
 *     a group, its lines images      { brick, images: [the same], values, modifiers }
 *     a block of text, its lines     { brick, values: { lines }, modifiers }
 *     a block of pairs, "label: v"   { brick, values: { pairs }, modifiers }
 *     a box, its lines Markdown      { brick, blocks: [as the text's], values, modifiers }
 *   a line of text or of a pair being inline Markdown, the fence's own {…}
 *   words in values.class and values.style.
 *
 * An image read: { alt, src, srcRaw, caption, href, mods }. src is the
 * address and srcRaw what was between the parentheses, caption the title in
 * its quotes as inline HTML, href the address of the link around it, as the
 * engine says it (the link hook), mods what was between the braces. lead: the
 * text opens on it, so an engine may load it first.
 *
 * Inside a code block none of this is looked for (./code-fences.js).
 */

import { codeLines } from "./code-fences.js";
import {
  inline,
  notesApart,
  parse,
  readLinks,
  refuseHtml,
  refuseImages,
  render,
  settle,
  tell,
} from "./commonmark.js";
import { modifiers } from "./modifiers.js";
import { refuse } from "./refusal.js";

// A caption in its quotes: the straight ones CommonMark knows, and those a
// plain editor puts in their place as it is typed, by language (macOS's
// smart quotes): “…”, «…», „…“. That place holds nothing but a caption, so
// no text changes meaning; a straight quote may then stand inside it.
// Shared with an engine that reads the same line again.
const QUOTED = String.raw`"[^"]*"|“[^”]*”|«[^»]*»|„[^“]*“`;
// "Caption", « Légende » → the caption, its quotes and the spaces inside
// them gone.
const unquote = (quoted) => quoted.slice(1, -1).trim();

// src "Caption" → { src, title }.
function parseSrcTitle(s) {
  const m = s.trim().match(new RegExp(String.raw`^(\S+)(?:\s+(${QUOTED}))?$`));
  return m ? { src: m[1], title: m[2] && unquote(m[2]) } : { src: s.trim(), title: undefined };
}

// What an image holds between its parentheses: its address, then maybe a
// caption in quotes, where any character but a quote goes, ")" included.
// Its {…} follows, glued to it or after a space.
const IMAGE_TARGET = String.raw`\(((?:[^)"“«„]|${QUOTED})+?)\)`;
const IMAGE_LINE = new RegExp(String.raw`^!\[([^\]]*)\]${IMAGE_TARGET}(?:[ \t]*\{([^}]*)\})?$`);

// A line that is an image and nothing else, ![alt](src "caption"){mods},
// maybe wrapped in a link: [![…](…)](/works/x). → { alt, srcRaw, mods, href }, or null.
function imageLine(line) {
  const link = line.match(/^\[(.+)\]\(([^)\s]+)\)$/);
  const m = (link ? link[1] : line).match(IMAGE_LINE);
  return m && { alt: m[1], srcRaw: m[2], mods: m[3], href: link?.[2] };
}

// One image line, read: the link around it as the engine says it, its
// address and its caption (inline Markdown). Nothing of the file it names.
// → { image, lead, inGroup }; inGroup: it is one of a group's, which lays
// them out itself.
function readImage({ alt, srcRaw, mods, href: written }, here, lead, inGroup) {
  const href = written && here.link(written, written);
  const { src, title } = parseSrcTitle(srcRaw);
  const caption = title && inline(title, here);
  return { image: { alt, src, srcRaw, caption, href, mods }, lead, inGroup };
}

// A fence's {…}: its modifiers, as an image's, with no layout (none applies
// to a fence). → { values, modifiers }: the class and style its brick is
// handed, and the modifiers it uses.
function fenceModifiers(name, mods, here) {
  const { classes, style } = modifiers(
    mods,
    here.declaration,
    here.where(`::: ${name}`),
    name,
    "fence-modifier",
  );
  return { values: { class: classes.join(" "), style }, modifiers: classes };
}

// The brick "::: name" names, of that kind (a group, a block, a box).
function fence(name, kind, here) {
  const { layouts } = here.declaration;
  if (layouts[name]?.kind === kind) return layouts[name];
  const known = Object.keys(layouts).filter((n) => layouts[n].kind !== "layout");
  const at = here.where(`::: ${name}`);
  if (!known.length) refuse("group-none", { ...at, name });
  refuse("group-unknown", { ...at, name, known: known.join(", ") });
}

// "::: name" … ":::", a group: its lines, images, each one read.
// lead: the text opens on it.
function group(name, mods, lines, here, lead) {
  fence(name, "group", here);
  const own = fenceModifiers(name, mods, here);
  const images = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const image = imageLine(line);
      if (!image) refuse("group-not-image", { ...here.where(line), name, line });
      return image;
    })
    .map((image, k) => readImage(image, here, lead && k === 0, true));
  return { brick: name, images, values: own.values, modifiers: own.modifiers };
}

// "::: name" … ":::", a block of text: its lines, each one inline Markdown.
function textBlock(name, mods, lines, here) {
  fence(name, "block", here);
  const own = fenceModifiers(name, mods, here);
  const items = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => ({ text: inline(line, here) }));
  return { brick: name, values: { lines: items, ...own.values }, modifiers: own.modifiers };
}

// "::: name" … ":::", a box: what is between the fences is Markdown, read
// as the text around it is (paragraphs, headings, lists, tables, images, the
// text's notes), its own blocks. A box holds no other: its fences would cut
// it.
function box(name, mods, lines, here, piece) {
  fence(name, "box", here);
  const own = fenceModifiers(name, mods, here);
  const inner = lines.find((line) => FENCE_OPEN.test(line));
  if (inner) refuse("box-in-box", { ...here.where(inner.trim()), name, inner: inner.trim() });
  const blocks = prose(lines, here, piece, false);
  return { brick: name, blocks, values: own.values, modifiers: own.modifiers };
}

// A line of a block of pairs: a label, a colon and a space, a value; the
// French " : " too. Cut at the first such colon, so a value may hold others.
const PAIR = /^(.+?)\s?:\s(.+)$/;

// "::: name" … ":::", a block of pairs: each line cut at its first colon,
// each half inline Markdown. A line with no such colon is refused.
function pairsBlock(name, mods, lines, here) {
  fence(name, "pairs", here);
  const own = fenceModifiers(name, mods, here);
  const pairs = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const pair = line.match(PAIR);
      if (!pair) refuse("pair-no-colon", { ...here.where(line), name, line });
      return { label: inline(pair[1], here), value: inline(pair[2], here) };
    });
  return { brick: name, values: { pairs, ...own.values }, modifiers: own.modifiers };
}

// A group's or a block's fences: "::: name" opens it, maybe with its
// modifiers, "::: name {wide}"; ":::" closes it.
const FENCE_OPEN = /^:::[ \t]*([\w-]+)[ \t]*(?:\{([^}]*)\})?[ \t]*$/;
const FENCE_CLOSE = /^:::[ \t]*$/;
// Either fence line, for an engine that writes the Markdown again and drops
// them.
const FENCE_LINE = /^:::[^\n]*(?:\n|$)/gm;

// The text cut around each group or block, the rest left whole for
// CommonMark. → [{ lines }, { group, mods, lines }, …], the lines as written.
function split(text, here) {
  /** @type {{ lines: string[], group?: string, mods?: string }[]} */
  const out = [];
  /** @type {string[]} */
  let lines = [];
  /** @type {{ group: string, mods?: string, lines: string[] } | null} */
  let open = null;
  const flush = () => {
    if (lines.length) out.push({ lines });
    lines = [];
  };
  const all = text.trim().split("\n");
  // Inside a code block, a fence line is text (./code-fences.js).
  const code = codeLines(all);
  for (const [i, line] of all.entries()) {
    if (code.has(i) && !open) {
      lines.push(line);
      continue;
    }
    const opening = !open && line.match(FENCE_OPEN);
    if (opening) {
      flush();
      open = { group: opening[1], mods: opening[2], lines: [] };
    } else if (open && FENCE_CLOSE.test(line)) {
      out.push(open);
      open = null;
    } else if (open) {
      open.lines.push(line);
    } else lines.push(line);
  }
  if (open) {
    const { group: name } = open;
    tell(here, () => refuse("group-not-closed", { ...here.where(`::: ${name}`), name }));
  }
  flush();
  return out;
}

// A text between fences, read by CommonMark. A paragraph made of images only,
// one per line, is the layer's: an image alone is a block of its own, not a
// <p>; several together go in a group, which says how they are laid out. The
// text is cut around such a paragraph: what CommonMark writes before it, a
// block of its own, then the next. → blocks.
// piece: the order of this text between the fences, which gives its notes ids
// of their own. opens: the text opens on it (the first piece, not a box), so
// its first block may be the lead image.
function prose(written, here, piece, opens = piece === 0) {
  const lead = opens;
  // The text's notes come after its own lines, so a line is where it was.
  const lines = here.notes ? [...written, ...here.notes.lines] : written;
  // The notes of a stretch are numbered in that stretch, as a link's reference
  // is known in it alone; a later one has its own ids, so none is twice in a page.
  const env = piece === 0 ? {} : { docId: String(piece) };
  const tokens = parse(lines.join("\n"), here, env);
  refuseHtml(tokens, here);
  readLinks(tokens, here);
  const blocks = [];
  let run = [];
  const flush = () => {
    refuseImages(run, here);
    const html = render(run, env).trim();
    if (html) blocks.push({ html });
    run = [];
  };
  for (let k = 0; k < tokens.length; k++) {
    const token = tokens[k];
    const images =
      token.type === "paragraph_open" && token.level === 0
        ? lines.slice(...(token.map ?? [0, 0])).map((l) => imageLine(l.trim()))
        : [];
    if (!images.length || !images.every(Boolean)) {
      run.push(token);
      continue;
    }
    if (images.length > 1) {
      const at = here.where(images[0].srcRaw);
      tell(here, () => refuse("images-together", { ...at, count: images.length }));
    }
    flush();
    blocks.push(readImage(images[0], here, lead && k === 0, false));
    k += 2;
  }
  flush();
  return blocks;
}

// A text, piece by piece: what CommonMark reads, an image, a group, a block
// of text or of pairs. → its blocks, in order.
// options: the declaration (what the designer declares: the bricks "::: name"
// may name, the modifiers each object takes), where, link, extensions, noted
// (./commonmark.js). With noted, each piece is read on its own: a refusal
// that stops a piece (an unknown "::: name", a line that is no image) is
// added and the next piece is read.
/** @param {string} text @param {import("./commonmark.js").ReaderOptions} [options] */
function read(text, options) {
  const here = settle(options);
  const cut = split(text, here);
  // With notes turned on, a note is the whole text's: called in one stretch,
  // written in another, as notes are written at the end.
  const apart = here.extensions.footnote ? notesApart(cut, here) : null;
  if (apart) here.notes = { lines: apart.notes, called: new Set() };
  const pieces = apart?.pieces ?? cut;
  const blocks = pieces.flatMap((piece, i) => tell(here, () => readPiece(piece, i, here)) ?? []);
  for (const label of apart?.labels ?? []) {
    if (here.notes.called.has(label)) continue;
    const call = `[^${label}]`;
    tell(here, () => refuse("footnote-no-call", { ...here.where(`${call}:`), call }));
  }
  return blocks;
}

// One piece of a text, the i-th: a stretch of prose, a group, a block.
function readPiece(piece, i, here) {
  if (!piece.group) return prose(piece.lines, here, i);
  const kind = here.declaration.layouts[piece.group]?.kind;
  if (kind === "block") return [textBlock(piece.group, piece.mods, piece.lines, here)];
  if (kind === "pairs") return [pairsBlock(piece.group, piece.mods, piece.lines, here)];
  if (kind === "box") return [box(piece.group, piece.mods, piece.lines, here, i)];
  return [group(piece.group, piece.mods, piece.lines, here, i === 0)];
}

export { FENCE_LINE, QUOTED, read, unquote };
