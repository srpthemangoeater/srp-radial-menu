import test from "node:test";
import assert from "node:assert/strict";
import { FOE, accentFor, contrast, normalize, palette } from "../scripts/colors.mjs";

test("text is readable on every accent", () => {
  for (const h of ["#000000", "#ffffff", "#ffff00", "#0000ff", "#f9273c", "#2fbf71", "#808080", "#ff00ff", "#4fb8ff", "#7a1fa2"]) {
    const c = palette(h);
    assert.ok(contrast(c.hot, c.onHot) >= 3, `${h} hot ${contrast(c.hot, c.onHot)}`);
    assert.ok(contrast(c.deep, "#ffffff") >= 4.5, `${h} deep`);
    for (const g of [c.fog, c.stone]) assert.ok(contrast(g, "#1e2829") >= 7, `${h} disc`);
  }
});
test("a yellow character gets a white line, so the two do not merge", () => { assert.equal(palette("#ffd42a").link, "#ffffff"); assert.equal(palette("#2fbf71").link, "#fdd428"); });
test("colour names and short hex", () => { assert.equal(normalize("Blue"), "#1f6fb8"); assert.equal(normalize("#abc"), "#aabbcc"); assert.equal(normalize("red; x"), null); });
test("accent: theme colour, then the player, then red for foes", () => {
  const gm = { id: "g", isGM: true, color: { css: "#111111" } }, p = { id: "p", isGM: false, character: { id: "a" }, color: { css: "#2fbf71" } }, q = { id: "q", isGM: false, color: { css: "#4455ff" } }, users = [gm, q, p];
  assert.equal(accentFor({ id: "a", type: "character", flags: { "srp-hud-theme": { color: "#123456" } } }, users, gm), "#123456");
  assert.equal(accentFor({ id: "a", type: "character", ownership: { q: 3 } }, users, gm), "#2fbf71");
  assert.equal(accentFor({ id: "b", type: "character", ownership: { q: 3 } }, users, gm), "#4455ff");
  assert.equal(accentFor({ id: "c", type: "npc" }, users, gm), FOE);
  assert.equal(accentFor(null, users, p), "#2fbf71");
});
