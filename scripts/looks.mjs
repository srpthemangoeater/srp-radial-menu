/**
 * How the menu looks: two themes, their colours worked out from one colour, and the saved look.
 * A look: { theme, mode: "char"|"one", one, tint, adv: { [theme]: { part: hex } }, pic: "theme"|"none"|"image", picPath, picStrength,
 *           size, motion, trigger, hold }
 */
import { luminance, mix, normalize, palette } from "./colors.mjs";

export const THEMES = {
  field: { name: "Field", font: "display" },
  wheel: { name: "Paper Wheel", font: "condensed" },
};
export const DEFAULT_LOOK = { theme: "field", palettes: { field: "default", wheel: "default" }, one: "#1f6fb8", tint: 7, adv: {}, pic: "theme", picPath: "", picStrength: 100, size: 100, motion: "on", trigger: "middle", hold: false };
/** The button that opens the menu for this person. A GM's "key" look comes without the key, so the middle button stays until one is set. */
export const triggerFor = (look, hasKey) => (look.trigger === "key" && !hasKey ? "middle" : look.trigger);
export const TRIGGERS = ["middle", "right", "shift", "back", "forward", "key"];
/**
 * Colour sets per theme. "default" follows the acting character; "custom" is one colour of your own; the rest are fixed sets.
 * A set: [id, name, base colour, parts it sets beyond what the base gives].
 */
export const PALETTES = {
  field: [
    ["fog", "Fog and teal", "#177b76", { fog: "#dde6e7", stone: "#c5d0d1", deep: "#1e2829", link: "#fdd428" }],
    ["sand", "Sand", "#c4562a", { fog: "#ece3cf", stone: "#d8cbb0", deep: "#3d2b1f", link: "#f2c14e" }],
    ["ice", "Ice", "#1f6fb8", { fog: "#e6eef6", stone: "#cbd9e8", deep: "#16263a", link: "#9fd3ff" }],
    ["rose", "Rose", "#c4566f", { fog: "#f3e6ea", stone: "#e2cbd2", deep: "#3a1d27", link: "#ffd1dc" }],
    ["moss", "Moss", "#4f7d3a", { fog: "#e5ebdc", stone: "#cdd8c0", deep: "#1f2b18", link: "#f2d14a" }],
    ["ember", "Ember", "#d9733a", { fog: "#f1e7df", stone: "#dccbbd", deep: "#3a2417", link: "#ffe08a" }],
  ],
  wheel: [
    ["print", "Red print", "#d22831", { ground: "#ece3cf", ink: "#272928", window: "#faf6ec" }],
    ["navy", "Navy print", "#1f4e8c", { ground: "#e9e4d6", ink: "#1b2230", window: "#f7f4ea" }],
    ["forest", "Forest", "#2f6b3a", { ground: "#e6e3cf", ink: "#1f2a20", window: "#f6f4e6" }],
    ["teal", "Teal", "#177b76", { ground: "#e3e6dc", ink: "#1e2829", window: "#f4f6ef" }],
    ["plum", "Plum", "#5c3a7a", { ground: "#ebe4e9", ink: "#24192b", window: "#f8f3f6" }],
    ["night", "Night", "#c99a2e", { ground: "#2b3040", ink: "#e8e2d0", window: "#3a4156", glyph: "#e8e2d0", word: "#1b1d26" }],
  ],
};
/** The base colour and the parts of a look for one theme: the character's colour, one colour, or a set; then what was set by hand. */
export function colourOf(look, theme, character) {
  const id = look.palettes?.[theme] ?? "default", set = PALETTES[theme]?.find((p) => p[0] === id), adv = look.adv?.[theme] ?? {};
  if (set) return { base: set[2], own: { ...set[3], ...adv } };
  return { base: id === "custom" ? look.one : character, own: adv };
}
export const PRESETS = [["Sage", "#6f8f5a"], ["Teal", "#177b76"], ["Red", "#f9273c"], ["Rose", "#c4566f"], ["Ocean", "#1f6fb8"], ["Plum", "#6a46c2"], ["Ember", "#d9733a"], ["Gold", "#c99a2e"], ["Moss", "#4f7d3a"], ["Night", "#2b3157"], ["Clay", "#9c5b45"], ["Slate", "#4a5a66"]];
/** Parts a person may set by hand, per theme: [key, label key]. */
export const PARTS = {
  field: [["hot", "Hot"], ["fog", "Disc"], ["deep", "Shadow"], ["link", "PageTag"]],
  wheel: [["band", "RingBand"], ["ground", "Board"], ["ink", "BlackInk"], ["window", "Window"], ["glyphHot", "ChosenIcon"], ["word", "RingLabels"]],
};
const into = (c, lo, hi) => { let x = c, i = 0; while (luminance(x) > hi && i++ < 40) x = mix(x, "#000000", 0.07); while (luminance(x) < lo && i++ < 80) x = mix(x, "#ffffff", 0.07); return x; };
const onOf = (c) => (luminance(c) > 0.26 ? "#111111" : "#ffffff");

/**
 * Every colour of a theme from one colour (the acting character's, or the one picked), then the parts set by hand.
 * Always returns the six the menu has always used (hot, onHot, deep, fog, stone, link) plus the theme's own.
 */
export function paint(theme, base, tint = 0.07, own = {}) {
  const b = normalize(base) ?? "#f9273c";
  if (theme === "wheel") {
    const band = into(b, 0.06, 0.3), ground = mix("#ece3cf", b, tint * 0.6);
    const c = { band, ground, ink: "#272928", window: "#faf6ec", glyphHot: band, glyph: "#272928", word: "#ffffff", lit: mix(ground, "#272928", 0.15), ...own };
    return { ...c, hot: c.ink, onHot: onOf(c.ink), deep: c.band, fog: c.ground, stone: c.lit, link: c.ground, onBand: onOf(c.band) };
  }
  const p = palette(b, tint);
  return { ...p, ...own, onHot: own.hot ? onOf(own.hot) : p.onHot };
}

/* ---- saving: each person's own look, the GM's default for everyone, and whether players may choose ---- */
const ID = "srp-radial-menu";
const clean = (l) => {
  const o = l && typeof l === "object" ? { ...l } : {}, palettes = { ...DEFAULT_LOOK.palettes, ...(o.palettes ?? {}) };
  if (!o.palettes && o.mode === "one") for (const k in palettes) palettes[k] = "custom";   // looks saved by 0.5.0
  if (!THEMES[o.theme]) delete o.theme;   // a theme this version does not have
  return { ...DEFAULT_LOOK, ...o, palettes, adv: { ...(o.adv ?? {}) } };
};
/** What applies to this user now. */
export function currentLook() {
  const world = game.settings.get(ID, "lookDefault"), mine = game.settings.get(ID, "look"), free = game.settings.get(ID, "playersChoose");
  return clean(game.user.isGM || free ? (mine?.theme ? mine : world) : world);
}
export const worldLook = () => clean(game.settings.get(ID, "lookDefault"));
export async function saveLook(look, forEveryone) {
  if (forEveryone && game.user.isGM) { await game.settings.set(ID, "lookDefault", clean(look)); await game.settings.set(ID, "look", null); }
  else await game.settings.set(ID, "look", clean(look));
}
export { clean as cleanLook };
