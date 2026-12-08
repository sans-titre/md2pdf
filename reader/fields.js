/* fields.js — what a header's field may be, shared by every engine: md2web
 * declares a brick's fields with these types, md2pdf a template's keys. What
 * a type makes of a value that needs a site (an image prepared, an entry
 * found) stays the engine's; what a value says on its own is read here.
 */

import { refuse } from "./refusal.js";

// The types a field may have (docs/bricks.md): what the client's file gives
// it.
//   text       a line of the header, translated (title: …, title_de: …)
//   date       a year, 2026, or a year and a month, 2026-01
//   image      a picture's file name, beside the text
//   markdown   the text under the header; its field is always "text"
//   entries    pages of a folder of content/, the one the field is named
//              after, picked by their file names (people: anna, luca)
//   inverse    nothing: the entries of the folder the field is named after
//              that picked this page
//   folder     nothing: every entry of the folder the field is named after
//   computed   nothing: a value the site's build.js computes
// and, for a brick a text names with "::: name", what is between the fences:
//   images     a list of images, one per line, each as an image is handed
//   lines      a list of lines of text, each { text }, its Markdown inline
//   pairs      a list of lines cut at their first colon, each { label, value }
const FIELD_TYPES = [
  "text",
  "date",
  "image",
  "markdown",
  "entries",
  "inverse",
  "folder",
  "computed",
  "images",
  "lines",
  "pairs",
];

// A date field: "2026" or "2026-01". The month only orders lists, a page
// shows the year. A year without a month comes after the dated ones of the
// same year. file: the source, named in a refusal.
// → { year, date }, date as written; {} for no value.
function readYear(value, file) {
  if (value === undefined) return {};
  const m = String(value).match(/^(\d{4})(?:-(0[1-9]|1[0-2]))?$/);
  if (!m) refuse("year-format", { file, at: value, value });
  return { year: Number(m[1]), date: m[2] ? `${m[1]}-${m[2]}` : m[1] };
}

export { FIELD_TYPES, readYear };
