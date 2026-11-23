// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// A drawing printed in inverted colours, for a dark page: what CSS's
// `filter: invert(1) hue-rotate(180deg)` draws, which WeasyPrint does not.
// Black is white, white is black, and a hue stays itself: a red arrow stays
// red. The colours are rewritten where the SVG writes them; a picture it holds
// inside itself is left as it is.

// The properties that take a colour.
const COLOR_PROPERTIES = "fill|stroke|stop-color|flood-color|lighting-color|color";

// `fill="#000"`: a colour written as an attribute (`bordercolor=` is not one).
const COLOR_ATTRIBUTE = new RegExp(`(\\s(?:${COLOR_PROPERTIES})\\s*=\\s*)(["'])(.*?)\\2`, "g");

// `fill:#000`: a colour declared in a style, up to its `;`, its `}` or its end.
const COLOR_DECLARATION = new RegExp(
  `((?:^|[;{\\s])(?:${COLOR_PROPERTIES})\\s*:\\s*)([^;}]*)`,
  "g",
);

// Where declarations are: `style="…"`, and `<style>…</style>`.
const STYLE_ATTRIBUTE = /(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/g;
const STYLE_ELEMENT = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g;

// What a colour value may hold: a reference to a paint server, kept, or a
// colour (`#000`, `rgb(…)`, `hsl(…)`, a name), turned.
const COLOR_TOKEN = /url\([^)]*\)|#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)|\b[a-z]+\b/gi;

// The root's opening tag, and whether it sets a property.
const ROOT = /<svg\b[^>]*>/;
const SETS = (property: string) => new RegExp(`\\s${property}\\s*=`);

// The matrix of hue-rotate(180deg), from Filter Effects 1, for a colour in sRGB
// from 0 to 1.
const HALF_TURN = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856],
];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const hex = (value: number) =>
  Math.round(value * 255)
    .toString(16)
    .padStart(2, "0");

// One colour as the filter draws it, or null for what is no colour (`none`,
// `inherit`, `currentColor`, which follows `color`, itself turned).
export function invertColor(written: string): string | null {
  const color = Bun.color(written, "{rgba}");
  if (color === null || typeof color !== "object") return null;
  const inverted = [color.r, color.g, color.b].map((channel) => 1 - channel / 255);
  const [r, g, b] = HALF_TURN.map((row) =>
    clamp(row.reduce((sum, weight, i) => sum + weight * (inverted[i] as number), 0)),
  ) as [number, number, number];
  const rgb = `#${hex(r)}${hex(g)}${hex(b)}`;
  return color.a === 1 ? rgb : `${rgb}${hex(color.a)}`;
}

function invertValue(value: string): string {
  return value.replace(COLOR_TOKEN, (token) =>
    token.toLowerCase().startsWith("url(") ? token : (invertColor(token) ?? token),
  );
}

function invertDeclarations(css: string): string {
  return css.replace(COLOR_DECLARATION, (_, property, value) => property + invertValue(value));
}

// What draws in the default black, a shape with no fill or text with no
// colour, draws in its inverse: the root is given it when it sets none.
function withDefaults(svg: string): string {
  const root = svg.match(ROOT)?.[0];
  if (root === undefined) return svg;
  const black = invertColor("black") as string;
  const defaults = ["fill", "color"]
    .filter((property) => !SETS(property).test(root))
    .map((property) => ` ${property}="${black}"`)
    .join("");
  return svg.replace(ROOT, `<svg${defaults}${root.slice("<svg".length)}`);
}

// An SVG's text, its colours inverted.
export function invertDrawing(svg: string): string {
  const turned = svg
    .replace(STYLE_ELEMENT, (_, open, css, close) => open + invertDeclarations(css) + close)
    .replace(
      STYLE_ATTRIBUTE,
      (_, name, quote, css) => `${name}${quote}${invertDeclarations(css)}${quote}`,
    )
    .replace(
      COLOR_ATTRIBUTE,
      (_, name, quote, value) => `${name}${quote}${invertValue(value)}${quote}`,
    );
  return withDefaults(turned);
}
