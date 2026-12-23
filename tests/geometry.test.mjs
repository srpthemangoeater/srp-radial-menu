import test from "node:test";
import assert from "node:assert/strict";
import { RT, ROW, VISIBLE, fanAngle, fanAt, headingFor, offAngle, sideOf, slotAt, track } from "../scripts/geometry.mjs";

test("slot 0 is up and slots run clockwise", () => {
  assert.deepEqual([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, y]) => slotAt(x, y)), [0, 1, 2, 3, 4, 5, 6, 7]);
});
test("angle away from a slot", () => {
  assert.equal(Math.round(offAngle(0, -1, 0)), 0);
  assert.equal(Math.round(offAngle(0, 1, 0)), 180);
  assert.equal(Math.round(offAngle(-1, -1, 0)), 45);
});
test("plates stay on the circle, one row apart, for every slot and length", () => {
  for (let n = 0; n < 8; n++) for (let c = 1; c <= VISIBLE; c++) for (const s of [1, -1]) {
    const t = track(c, n, s);
    for (const [k, p] of t.entries()) { assert.ok(Math.abs(Math.hypot(p.x, p.y) - RT) < 1e-6); assert.ok(p.x * s > 0); if (k) assert.ok(Math.abs(p.y - t[k - 1].y - ROW) < 1e-9); }
  }
});
test("a list flips to the side with room", () => {
  assert.equal(sideOf(2, 600, 1440, 470), 1); assert.equal(sideOf(2, 1300, 1440, 470), -1); assert.equal(sideOf(6, 100, 1440, 470), 1);
});
test("moving toward the list keeps it, moving away does not", () => {
  const t = track(3, 0, 1);
  assert.ok(headingFor(t, 1, [0, -120], [20, -121])); assert.ok(!headingFor(t, 1, [0, -120], [-20, -120])); assert.ok(!headingFor(t, 1, [0, -120], [5, -60]));
});
test("a ring of six", () => { assert.deepEqual([[0, -1], [1, -0.5], [1, 0.5], [0, 1], [-1, 0.5], [-1, -0.5]].map(([x, y]) => slotAt(x, y, 6)), [0, 1, 2, 3, 4, 5]); });
test("the fan finds its own slots, and nothing beside them", () => {
  for (const count of [3, 8, 12, 18, 20]) for (const mid of [-90, 0, 135, 225]) for (let k = 0; k < count; k++) { const a = (fanAngle(k, count, mid) * Math.PI) / 180; assert.equal(fanAt(Math.cos(a), Math.sin(a), count, mid), k, `${count} ${mid} ${k}`); }
  assert.equal(fanAt(0, 1, 3, -90), null); assert.notEqual(fanAt(0, 1, 18, -90), null);
});
