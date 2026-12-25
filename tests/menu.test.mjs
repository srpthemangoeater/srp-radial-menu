import test from "node:test";
import assert from "node:assert/strict";
import { RadialMenu } from "../scripts/menu.mjs";

test("after a page turn a number key opens a slot, it does not use the old one's list", () => {
  const used = [], menu = Object.create(RadialMenu.prototype);
  const slot = (n) => ({ name: n, sub: [1, 2, 3].map((k) => ({ name: `${n}${k}`, run: () => used.push(`${n}${k}`) })) });
  const page = (p) => ({ id: p, slots: Array.from({ length: 6 }, (_, k) => slot(`${p}${k}-`)) });
  menu.m = { pages: [page("a"), page("b")], p: 0, hot: 2, item: null, pin: 2, first: 0, group: null, keyed: 2 };
  for (const f of ["drawRing", "drawHot", "flag"]) menu[f] = () => {};
  menu.wheel(1);
  menu.m.hot = 2;   // the pointer rests on the same place of the new page
  menu.key(0);
  assert.deepEqual(used, []);
  assert.equal(menu.m.hot, 0);
});
