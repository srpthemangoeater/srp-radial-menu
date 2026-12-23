/** Sizes and angles of the disc. Everything is in menu units, centred on 0,0; slot 0 points up and they run clockwise. `of` = slots in the ring. */
export const R0 = 62, R1 = 166, F0 = 173, F1 = 252, RT = 206, ROW = 41, VISIBLE = 8;
const GAP = 2.2, DEG = 180 / Math.PI;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angleOf = (n, of = 8) => (n * 360) / of - 90;
export const polar = (r, deg) => [r * Math.cos(deg / DEG), r * Math.sin(deg / DEG)];
const pt = (p) => p.map((v) => +v.toFixed(2)).join(" ");

/** One slot. A slot that opens a list has its outer corner cut at an angle. */
export function wedgePath(n, cut, of = 8) {
  const a = angleOf(n, of), h = 180 / of, d0 = Math.asin(GAP / R0) * DEG, d1 = Math.asin(GAP / R1) * DEG;
  const A = polar(R0, a - h + d0), B = polar(R1, a - h + d1), C = polar(R1, a + h - d1), D = polar(R0, a + h - d0);
  const end = cut ? `${pt(polar(R1, a + h - 6.5 - d1))}L${pt(polar(R1 - 19, a + h - d1 * 1.15))}` : pt(C);
  return `M${pt(A)}L${pt(B)}A${R1} ${R1} 0 0 1 ${end}L${pt(D)}A${R0} ${R0} 0 0 0 ${pt(A)}Z`;
}

/** The slot a direction falls in. */
export const slotAt = (dx, dy, of = 8) => ((Math.round(((Math.atan2(dy, dx) * DEG + 90) * of) / 360) % of) + of) % of;

/** Degrees between a direction and the middle of a slot, 0 to 180. */
export function offAngle(dx, dy, n, of = 8) {
  const d = (Math.atan2(dy, dx) * DEG - angleOf(n, of)) % 360;
  return Math.abs(((d + 540) % 360) - 180);
}

/** Where the plates of a list sit along the outer circle. side: 1 right, -1 left. */
export function track(count, n, side, of = 8) {
  const tall = (count - 1) * ROW, y0 = clamp(polar(RT, angleOf(n, of))[1] - tall / 2, 14 - RT, RT - 14 - tall);
  return Array.from({ length: count }, (_, k) => { const y = y0 + k * ROW; return { x: side * Math.sqrt(RT * RT - y * y), y }; });
}

/** Which side the list opens on, flipped when that side of the screen has no room. */
export function sideOf(n, x, width, room, of = 8) {
  const s = n < of / 2 ? 1 : -1;
  if (s > 0 && x + room > width) return -1;
  if (s < 0 && x - room < 0) return 1;
  return s;
}

/** Is a pointer moving from `from` to `to` on its way to the list? */
export function headingFor(list, side, from, to) {
  const vx = to[0] - from[0], vy = to[1] - from[1], far = side * (RT + 40) - to[0];
  if (vx * side <= 0 || far * side <= 0) return false;
  const y = to[1] + vy * (far / vx);
  return y > list[0].y - 60 && y < list[list.length - 1].y + 60;
}

/* ---- the second ring: a fan of slots around the chosen one, all the way round when there are many ---- */
const fanStep = (count) => Math.min(21.5, 360 / count);
export const fanAngle = (k, count, mid) => mid + (k - (count - 1) / 2) * fanStep(count);
export function fanPath(k, count, mid) {
  const a = fanAngle(k, count, mid), h = fanStep(count) / 2, d0 = Math.asin(GAP / F0) * DEG, d1 = Math.asin(GAP / F1) * DEG;
  return `M${pt(polar(F0, a - h + d0))}L${pt(polar(F1, a - h + d1))}A${F1} ${F1} 0 0 1 ${pt(polar(F1, a + h - d1))}L${pt(polar(F0, a + h - d0))}A${F0} ${F0} 0 0 0 ${pt(polar(F0, a - h + d0))}Z`;
}
/** Which slot of the fan a direction falls in, or null beside it. */
export function fanAt(dx, dy, count, mid) {
  const d = (((Math.atan2(dy, dx) * DEG - mid) % 360) + 540) % 360 - 180, k = Math.round(d / fanStep(count) + (count - 1) / 2);
  if (k >= 0 && k < count) return k;
  return count * fanStep(count) > 359 ? (k + count) % count : null;
}

/** A band between two radii from angle a0 to a1, with the same small gap as the slots. */
export function bandPath(r0, r1, a0, a1) {
  const d0 = Math.asin(GAP / r0) * DEG, d1 = Math.asin(GAP / r1) * DEG;
  return `M${pt(polar(r0, a0 + d0))}L${pt(polar(r1, a0 + d1))}A${r1} ${r1} 0 0 1 ${pt(polar(r1, a1 - d1))}L${pt(polar(r0, a1 - d0))}A${r0} ${r0} 0 0 0 ${pt(polar(r0, a0 + d0))}Z`;
}
/** A path for text along a circle, centred on angle a; on the lower half it runs the other way so the words stay upright. */
export function arcPath(r, a, half, lift = 5) {
  const low = Math.sin(a / DEG) > 0.2, rr = low ? r + lift : r - lift;
  return low ? `M${pt(polar(rr, a + half))}A${rr} ${rr} 0 0 0 ${pt(polar(rr, a - half))}` : `M${pt(polar(rr, a - half))}A${rr} ${rr} 0 0 1 ${pt(polar(rr, a + half))}`;
}
export const circlePath = (r) => `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0Z`;
