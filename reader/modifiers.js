/* modifiers.js — the words inside {…} that follow an object of a text (an
 * image, a video, a fence's name), checked against what the designer
 * declared.
 *
 * The declaration is { layouts: { name: { kind } }, modifiers: { name: { on,
 * value?, layout } } }: a modifier says which objects it applies to (on), a
 * layout brings its own HTML and takes an image alone, a modifier that takes
 * a value says the shape of it. The reader knows the shapes, never a
 * modifier's name; what each word does is the CSS's.
 */

import { refuse } from "./refusal.js";

// The shapes of value a modifier may take, as the client writes them, and
// what its CSS is handed (--name: …): the reader knows these shapes, never a
// modifier's name.
const VALUE_SHAPES = {
  // {4:5}
  ratio: { pattern: /^([1-9]\d*):([1-9]\d*)$/, css: (m) => `${m[1]} / ${m[2]}`, example: "4:5" },
  // {8%}
  percent: { pattern: /^(\d+(?:\.\d+)?)%$/, css: (m) => `${m[1]}%`, example: "8%" },
};

// The words inside {…}, one by one, as the reader takes them for an object
// (image, video, or a fence's name): each is a modifier of the declaration
// that applies to it ("on"), by its name, or, for one that takes a value, by
// that value's shape ({4:5}). A layout brings its own HTML; any other is a
// class, a value its --name too.
// → [{ word, name, kind: "layout" | "class" | "value" | null, css }]
function modifierWords(mods, declaration, object) {
  const own = Object.entries(declaration.modifiers).filter(([, m]) => m.on.includes(object));
  return (mods || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((word) => {
      for (const [name, { value, layout }] of own) {
        const match = value && word.match(VALUE_SHAPES[value].pattern);
        if (match) return { word, name, kind: "value", css: VALUE_SHAPES[value].css(match) };
        if (!value && word === name) return { word, name, kind: layout ? "layout" : "class" };
      }
      return { word, name: null, kind: null, css: null };
    });
}

// The modifiers an object takes, as a refusal lists them: "{4:5}, {invert}",
// a value by an example of its shape, a layout by its name; "—" when it takes
// none.
function modifiersOf(declaration, object) {
  const words = Object.entries(declaration.modifiers)
    .filter(([, m]) => m.on.includes(object))
    .map(([name, { value }]) => `{${value ? VALUE_SHAPES[value].example : name}}`);
  return words.join(", ") || "—";
}

// What an object's {…} makes of it: its layout, if one, the classes of its
// modifiers and the --name: value of those that take one. Anything else is
// refused, a fence's name included: those are picked by "::: name" only, and
// a misspelt word would otherwise vanish. here: what was written, which a
// refusal points to. refusal: the id of the one for a word that is no
// modifier of the object; an engine that takes fewer words than an image
// (its list's thumbnails, which take no layout) hands it a declaration
// without them and its own refusal.
// → { layout, classes, style }
function modifiers(mods, declaration, here, object, refusal = "image-modifier") {
  let layout;
  const classes = new Set();
  const styles = new Map();
  for (const { word, name, kind, css } of modifierWords(mods, declaration, object)) {
    if (kind === "layout") {
      if (layout) refuse("image-two-layouts", { ...here, first: layout, second: word });
      layout = name;
    } else if (kind === "class" || kind === "value") {
      classes.add(name);
      if (css) styles.set(name, `--${name}: ${css}`);
    } else {
      refuse(refusal, { ...here, modifier: word, known: modifiersOf(declaration, object) });
    }
  }
  return {
    layout,
    classes: [...classes],
    style: [...styles.values()].join("; ") || null,
  };
}

export { modifiers, modifierWords, VALUE_SHAPES };
