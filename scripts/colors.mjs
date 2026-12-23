/** Every colour of the menu comes from one accent: the colour of the acting character. */
export const FOE = "#f9273c";
/** Named colours of SRP HUD Theme, so a colour picked there is used here. */
const NAMED = { red: "#c4312a", blue: "#1f6fb8", green: "#1f8a4c", yellow: "#f5c84a", purple: "#6a46c2", white: "#c9d3e3", black: "#2b2f36" };

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
/** a with `t` (0..1) of b mixed in. */
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };

export function luminance(color) {
  const [r, g, b] = rgb(color).map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** "#rgb", "#rrggbb" or a colour name as "#rrggbb", else null. */
export function normalize(value) {
  const v = String(value ?? "").trim().toLowerCase();
  if (NAMED[v]) return NAMED[v];
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  return /^#[0-9a-f]{3}$/.test(v) ? "#" + [...v.slice(1)].map((c) => c + c).join("") : null;
}

function isYellow(color) {
  const [r, g, b] = rgb(color), max = Math.max(r, g, b), min = Math.min(r, g, b);
  return max - min > 70 && r > 150 && g > 120 && b < 110 && r >= g;
}

/**
 * hot: the slot under the pointer; onHot: text on it; deep: prints behind things, the explaining line;
 * fog, stone: the disc; link: the page name and the line through a list.
 */
export function palette(value, tint = 0.07) {
  let hot = normalize(value) ?? FOE;
  while (luminance(hot) > (isYellow(hot) ? 0.55 : 0.42)) hot = mix(hot, "#000000", 0.08);   // must stand out from the pale disc
  while (luminance(hot) < 0.03) hot = mix(hot, "#ffffff", 0.08);   // and from the black rim
  let deep = mix(hot, "#1e2829", 0.35);
  while (luminance(deep) > 0.13) deep = mix(deep, "#000000", 0.08);
  return { hot, onHot: luminance(hot) > 0.26 ? "#111111" : "#ffffff", deep, fog: mix("#e1e6e7", hot, tint), stone: mix("#c7cfd0", hot, tint + 0.03), link: isYellow(hot) ? "#ffffff" : "#fdd428" };
}

/** The accent of an actor: its own theme colour, else its player's colour, else red for foes. */
export function accentFor(actor, users, me) {
  if (!actor) return normalize(me?.color?.css ?? me?.color) ?? FOE;
  const own = normalize(actor.flags?.["srp-hud-theme"]?.color);
  if (own) return own;
  const players = users.filter((u) => !u.isGM);
  const player = players.find((u) => u.character?.id === actor.id) ?? players.find((u) => actor.ownership?.[u.id] === 3);
  const color = normalize(player?.color?.css ?? player?.color);
  if (color) return color;
  return actor.type === "npc" ? FOE : normalize(me?.color?.css ?? me?.color) ?? FOE;
}
