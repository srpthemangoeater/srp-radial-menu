import test from "node:test";
import assert from "node:assert/strict";
import { ranksOf } from "../scripts/systems/pf2e.mjs";

const slots = (o) => ({ system: { slots: Object.fromEntries(Object.entries(o).map(([n, max]) => [`slot${n}`, { max, value: max }])) } });
const spell = (baseRank, signature, rank = baseRank) => ({ baseRank, rank, system: { location: { signature } } });
const sorcerer = slots({ 1: 4, 2: 4, 3: 4, 4: 4, 5: 3 });

test("a signature spell can be cast at every rank with slots, from its own up", () => assert.deepEqual(ranksOf(spell(3, true), sorcerer), [3, 4, 5]));
test("any other spontaneous spell only at its own", () => assert.deepEqual(ranksOf(spell(3, false), sorcerer), [3]));
test("a signature spell learned at a higher rank can still be cast at its base", () => assert.deepEqual(ranksOf(spell(1, true, 3), sorcerer), [1, 2, 3, 4, 5]));
test("ranks without slots are left out, its own never is", () => assert.deepEqual(ranksOf(spell(2, true), slots({ 1: 2, 4: 1 })), [2, 4]));
test("a flexible caster gets the day's collection only", () => {
  const wizard = { ...sorcerer, isFlexible: true };
  assert.deepEqual(ranksOf(spell(4, true), wizard), [4, 5]);
  assert.deepEqual(ranksOf(spell(4, false), wizard), []);
});
