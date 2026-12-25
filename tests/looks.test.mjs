import test from "node:test";
import assert from "node:assert/strict";
import { contrast } from "../scripts/colors.mjs";
import { PALETTES, PRESETS, THEMES, cleanLook, colourOf, paint, triggerFor } from "../scripts/looks.mjs";

const bases = [...PRESETS.map((p) => p[1]), "#2fbf71", "#ffd42a", "#ffffff", "#000000", "#f9273c"];
test("every theme gives the six colours the menu has always used", () => {
  for (const t of ["field", "wheel"]) { const c = paint(t, "#1f6fb8"); for (const k of ["hot", "onHot", "deep", "fog", "stone", "link"]) assert.match(c[k], /^#[0-9a-f]{6}$/, `${t} ${k}`); }
});
test("Paper Wheel: labels stay readable on the ring, ink on the board", () => {
  for (const b of bases) { const c = paint("wheel", b); assert.ok(contrast(c.word, c.band) >= 3, `${b} ring ${contrast(c.word, c.band)}`); assert.ok(contrast(c.ink, c.ground) >= 7, `${b} board`); }
});
test("a part set by hand wins", () => { assert.equal(paint("wheel", "#6f8f5a", 0.07, { band: "#123456" }).band, "#123456"); assert.equal(paint("field", "#6f8f5a", 0.07, { hot: "#123456" }).hot, "#123456"); });
test("every colour set stays readable", () => {
  for (const t of ["field", "wheel"]) for (const [id] of PALETTES[t]) {
    const c0 = colourOf({ palettes: { [t]: id }, adv: {} }, t, "#2fbf71"), c = paint(t, c0.base, 0.07, c0.own);
    assert.ok(contrast(c.hot, c.onHot) >= 3, `${t} ${id} hot`);
    if (t === "wheel") { assert.ok(contrast(c.word, c.band) >= 3, `${t} ${id} ring ${contrast(c.word, c.band)}`); assert.ok(contrast(c.ink, c.ground) >= 7, `${t} ${id} board`); }
  }
});
test("Default follows the character, My own colour follows the picked one", () => {
  assert.equal(colourOf({ palettes: { wheel: "default" }, adv: {} }, "wheel", "#2fbf71").base, "#2fbf71");
  assert.equal(colourOf({ palettes: { wheel: "custom" }, one: "#123456", adv: {} }, "wheel", "#2fbf71").base, "#123456");
});
test("a saved look with a theme that is gone falls back to Field", () => { assert.equal(cleanLook({ theme: "gone", size: 80 }).theme, "field"); assert.equal(cleanLook({ theme: "gone", size: 80 }).size, 80); assert.equal(cleanLook({ theme: "wheel" }).theme, "wheel"); assert.deepEqual(Object.keys(THEMES), Object.keys(PALETTES)); });
test("the key trigger falls back to the middle button for someone with no key set", () => {
  assert.equal(triggerFor({ trigger: "key" }, false), "middle");
  assert.equal(triggerFor({ trigger: "key" }, true), "key");
  assert.equal(triggerFor({ trigger: "right" }, false), "right");
});
