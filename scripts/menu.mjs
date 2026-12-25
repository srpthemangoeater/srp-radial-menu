/**
 * The menu on screen. Knows nothing about a game system: it draws pages of eight slots and runs what is picked.
 *
 * Slot: { name, icon | img, tell, warn, off, sub: [Slot + note], run }   (null = an empty slot)
 *   An entry of the second ring may have its own `sub`: picking it swaps the ring for that group, with a way back first.
 *   fan: draw `sub` as a second ring (short fixed sets); else it is a list of plates (names from a sheet).
 *   on: switched on now. stay: keep the menu open after use, to pick several. short: label when `name` is long.
 *   tell: what it does. warn: shown instead and printed faint, still usable. off: why it cannot be used.
 */
import { R0, R1, F1, RT, VISIBLE, angleOf, arcPath, bandPath, circlePath, clamp, fanAngle, fanAt, fanPath, headingFor, offAngle, polar, sideOf, slotAt, track, wedgePath } from "./geometry.mjs";
import { palette } from "./colors.mjs";
import { paint } from "./looks.mjs";
import { ICONS } from "./icons.mjs";

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const ROOM = 470;        // what a list needs beside the disc
const EDGE = 260;        // the second ring stays on screen
const textures = new Map();

/** The printed ground of the disc: tonal squares, plusses, pieces of a city plan, hairlines, grain. */
function texture(c) {
  const key = c.fog + c.deep;
  if (textures.has(key)) return textures.get(key);
  const el = document.createElement("canvas"); el.width = el.height = 800;
  const g = el.getContext("2d"); g.scale(2, 2);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = c.fog; g.fillRect(0, 0, 400, 400);
  g.fillStyle = "#46626433";
  for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { g.globalAlpha = [0, 0.25, 0.45, 0.7, 1][Math.floor(rnd() * 5)]; g.fillRect(x * 55 + 20, y * 55 + 20, 55, 55); }
  g.globalAlpha = 0.17; g.fillStyle = c.deep;
  for (let i = 0; i < 34; i++) { const w = 12 + rnd() * 30, h = 8 + rnd() * 22; g.save(); g.translate(rnd() * 400, rnd() * 400); g.rotate(0.26); g.fillRect(0, 0, w, h); if (rnd() > 0.5) g.fillRect(w - 8, h, 8, 9); g.restore(); }
  g.globalAlpha = 0.75; g.strokeStyle = "#fff"; g.beginPath(); g.arc(330, 20, 210, 0, 7); g.moveTo(0, 310); g.lineTo(400, 203); g.moveTo(60, 0); g.lineTo(60, 250); g.lineTo(110, 300); g.lineTo(110, 400); g.stroke();
  g.globalAlpha = 1; g.lineWidth = 1.2; g.beginPath();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const a = x * 55 + 20, b = y * 55 + 20; g.moveTo(a - 3.5, b); g.lineTo(a + 3.5, b); g.moveTo(a, b - 3.5); g.lineTo(a, b + 3.5); }
  g.stroke();
  for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > 0.5 ? "#ffffff38" : "#1e282912"; g.fillRect(rnd() * 400, rnd() * 400, 0.8, 0.8); }
  const url = el.toDataURL();
  if (textures.size > 12) textures.clear();
  textures.set(key, url);
  return url;
}
/** Build the texture of a colour ahead of time, so the first opening is quick. */
export const warmUp = (accent) => texture(palette(accent));

const heading = (n, a) => { const [x, y] = polar(1, a); return `--n:${n};--ux:${x.toFixed(3)};--uy:${y.toFixed(3)}`; };

export class RadialMenu {
  constructor({ onEmpty, emptyTell, onStay, backName }) {
    this.backName = backName;
    this.onEmpty = onEmpty; this.onStay = onStay; this.emptyTell = emptyTell;
    const root = this.root = document.createElement("div");
    root.id = "srp-radial"; root.setAttribute("role", "menu");
    root.innerHTML = `<div class="srm-dim"></div><div class="srm-at">
      <svg class="srm-disc" aria-hidden="true"><defs>
        <pattern id="srm-fog" patternUnits="userSpaceOnUse" x="-200" y="-200" width="400" height="400"><rect width="400" height="400"/><image width="400" height="400"/></pattern>
        <pattern id="srm-hatch" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)"><rect width="2.4" height="7"/></pattern>
        <pattern id="srm-pic" patternUnits="userSpaceOnUse" x="-200" y="-200" width="400" height="400"><image width="400" height="400" preserveAspectRatio="xMidYMid slice"/></pattern>
        <clipPath id="srm-hole"><circle r="${R0 - 6}"/></clipPath></defs><defs class="srm-rpaths"></defs><defs class="srm-fpaths"></defs>
        <g class="srm-cross"></g><g class="srm-base"></g><g class="srm-under"></g><g class="srm-ghost"></g><g class="srm-fan"></g><g class="srm-ring"></g><g class="srm-arc"></g><g class="srm-face"></g><g class="srm-over"></g></svg>
      <div class="srm-plates"></div><div class="srm-page"><span></span></div></div><div class="srm-say" role="status"></div>`;
    document.body.append(root);
    this.timers = {};
  }
  $(s) { return this.root.querySelector(s); }
  get isOpen() { return !!this.m; }
  later(key, ms, fn) { clearTimeout(this.timers[key]); this.timers[key] = setTimeout(fn, this.still ? 0 : ms); }

  /** What is on screen now: m = { x, y, pages, p, hot, item, first, pin }. */
  /**
   * look: { theme: "field"|"wheel", tint (0..1), own: parts set by hand, pic: "theme"|"none"|"image", picPath, picStrength (0..1) }
   */
  open({ x, y, pages, accent, scale = 1, still = false, rim = "", portrait = null, look = {} }) {
    for (const k in this.timers) clearTimeout(this.timers[k]);
    this.still = still; this.scale = scale = Math.min(scale, innerWidth / (EDGE * 2), innerHeight / (EDGE * 2));
    const X = clamp(x, EDGE * scale, Math.max(EDGE * scale, innerWidth - EDGE * scale)), Y = clamp(y, EDGE * scale, Math.max(EDGE * scale, innerHeight - EDGE * scale));
    this.m = { x: X, y: Y, pages, p: 0, hot: null, item: null, first: 0, pin: null, group: null, drawn: null, rim };
    this.last = null;
    this.theme = look.theme ?? "field";
    const c = this.colors = paint(this.theme, accent, look.tint ?? 0.07, look.own ?? {});
    for (const [k, v] of Object.entries(c)) if (typeof v === "string") this.root.style.setProperty(`--srm-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, v);
    const pic = look.pic ?? "theme", strength = look.picStrength ?? 1;
    this.$("#srm-fog image").setAttribute("href", pic === "image" && look.picPath ? look.picPath : pic === "none" || this.theme !== "field" ? "" : texture(c));
    this.$("#srm-fog image").setAttribute("opacity", strength);
    this.$("#srm-pic image").setAttribute("href", pic === "image" && look.picPath ? look.picPath : "");
    this.root.style.setProperty("--srm-pic", pic === "image" && look.picPath && this.theme !== "field" ? strength : 0);
    this.$(".srm-at").style.transform = `translate(${X}px, ${Y}px) scale(${scale})`;
    // pushed in from the edge of the screen, the token is no longer behind the hole: show its picture there
    const moved = Math.hypot(X - x, Y - y) > 12;
    this.$(".srm-face").innerHTML = moved && portrait ? `<circle r="${R0 - 6}"/><image href="${esc(portrait)}" x="-56" y="-56" width="112" height="112" clip-path="url(#srm-hole)"/>` : "";
    const far = Math.max(innerWidth, innerHeight) * 0.6;
    this.$(".srm-cross").innerHTML = [45, 135, 225, 315].map((a, k) => `<path pathLength="1" class="${k === 3 ? "hot" : ""}" d="M${polar(far, a)}L${polar(R0, a)}"/>`).join("");
    this.root.className = `open t-${this.theme}${still ? " still" : ""}`;
    this.drawBase();
    this.drawRing(); this.drawHot(); this.flag(["in"], 620);
  }
  /** Same menu, new contents: keeps the page and what is pointed at. */
  refresh(pages) {
    const { m } = this; if (!m) return;
    m.pages = pages; m.drawn = null; this.root.classList.add("set"); this.drawRing(); this.drawHot();
    requestAnimationFrame(() => requestAnimationFrame(() => this.root.classList.remove("set")));
  }
  flag(names, ms) {
    const d = this.$(".srm-at"); d.classList.remove("in", "turn", "back"); d.getBoundingClientRect(); d.classList.add(...names);
    this.later("flag", ms, () => d.classList.remove(...names));
  }
  /** how: "out" folds it away, "fire" punches the picked slot out. */
  close(how = "out") {
    if (!this.m) return;
    this.m = null; clearTimeout(this.timers.aim);
    this.$(".srm-at").classList.remove("in", "turn", "back");
    this.root.classList.remove("open"); this.root.classList.add(how);
    this.later("close", how === "fire" ? 420 : 270, () => { this.root.classList.remove("out", "fire"); this.$(".srm-plates").replaceChildren(); });
  }
  get of() { return this.slots.length; }
  angle(n) { return angleOf(n, this.of); }
  /** Does this slot open the second ring? */
  fan(n) { return n != null && !!this.slots[n]?.fan && !!this.slots[n].sub; }
  get slots() { return this.m.pages[this.m.p].slots; }
  /** Every choice of a slot; a slot without a list is its own single choice. */
  all(n) {
    const s = this.slots[n], g = n === this.m.hot && this.m.group, sub = g && s?.sub?.[g.k]?.sub;
    if (sub) return [{ name: this.backName, icon: "back", tell: s.name, back: true }, ...sub];
    return !s ? [{ name: this.emptyTell[0], tell: this.emptyTell[1], empty: true }] : s.sub ? s.sub : [s];
  }
  /** The direction the second ring is centred on: its slot, or the group that was picked. */
  mid(n) { return n === this.m.hot && this.m.group ? this.m.group.mid : this.angle(n); }
  /** The part of a list that fits. */
  list(n) { const all = this.all(n); return all.length > VISIBLE && !this.fan(n) ? all.slice(this.m.first, this.m.first + VISIBLE) : all; }
  side(n) { return sideOf(n, this.m.x, innerWidth, ROOM * this.scale, this.of); }
  track(n) { return track(this.list(n).length, n, this.side(n), this.of); }

  /* ---- drawing ---- */
  get themed() { return this.theme === "wheel"; }
  /** What sits under the slots and does not change while the menu is open: the board, the rim, the hub. */
  drawBase() {
    const C = circlePath;
    this.$(".srm-base").innerHTML = this.theme === "wheel" ? `<path class="board" d="${C(170)}"/><path class="rimline" d="${C(174)}"/><path class="hub" d="${C(R0 - 6)}"/>` : "";
  }
  /** The first ring of a theme with its own shape: words along the band, the icon inside. */
  themedSlot(s, n, label) {
    const a = this.angle(n), h = 180 / this.of, w = (label || "").toUpperCase(), [ix, iy] = polar(96, a);
    const art = s?.img ? `<image href="${esc(s.img)}" x="${ix - 15}" y="${iy - 15}" width="30" height="30" preserveAspectRatio="xMidYMid slice"/>` : `<g class="ico" transform="translate(${ix.toFixed(1)} ${iy.toFixed(1)}) scale(.9)">${ICONS[s?.icon ?? "add"] ?? ICONS.macro}</g>`;
    const face = bandPath(R0, 128, a - h, a + h), shape = `<path class="face" d="${face}"/><path class="pic" d="${face}"/><path class="hatch" d="${face}"/><path class="band" d="${bandPath(130, R1, a - h, a + h)}"/>`;
    return { path: `<path id="srm-w${n}" d="${arcPath(148, a, Math.min(h - 1.5, 40))}"/>`, body: `${shape}${art}${s ? `<text class="arcw${w.length > 9 ? " long" : ""}"><textPath href="#srm-w${n}" startOffset="50%">${esc(w.length > 13 ? `${w.slice(0, 12)}…` : w)} ▲</textPath></text>` : ""}` };
  }
  drawRing() {
    const { m } = this, page = m.pages[m.p], { slots, of } = this, dir = (n) => heading(n, this.angle(n));
    if (this.themed) {
      const parts = slots.map((s, n) => this.themedSlot(s, n, s && (s.name.length > 11 ? s.short ?? s.name : s.name)));
      this.$(".srm-rpaths").innerHTML = parts.map((p) => p.path).join("");
      this.$(".srm-ghost").innerHTML = `<g transform="translate(0 5)">${slots.map((s, n) => `<path class="slot" style="${dir(n)}" d="${bandPath(R0, R1, this.angle(n) - 180 / of, this.angle(n) + 180 / of)}"/>`).join("")}</g>`;
      this.$(".srm-ring").innerHTML = parts.map((p, n) => `<g class="slot" style="${dir(n)}"><g class="wedge${!slots[n] ? " empty" : slots[n].off ? " off" : ""}">${p.body}</g></g>`).join("");
      return this.drawLabels(page);
    }
    this.$(".srm-ghost").innerHTML = `<g transform="translate(-8 7)">${slots.map((s, n) => `<path class="slot" style="${dir(n)}" d="${wedgePath(n, s?.sub, of)}"/>`).join("")}</g>`;
    this.$(".srm-ring").innerHTML = slots.map((s, n) => {
      const [x, y] = polar(116, this.angle(n)), d = wedgePath(n, s?.sub, of), short = s && (s.name.length > 11 ? `${s.name.slice(0, 10).trim()}…` : s.name);
      const art = s?.img ? `<image href="${esc(s.img)}" x="${x - 17}" y="${y - 27}" width="34" height="34" preserveAspectRatio="xMidYMid slice"/>` : `<g class="ico" transform="translate(${x} ${y - (s ? 9 : 0)})">${ICONS[s?.icon ?? "add"] ?? ICONS.macro}</g>`;
      return `<g class="slot" style="${dir(n)}"><g class="wedge${!s ? " empty" : s.off ? " off" : ""}"><path class="face" d="${d}"/><path class="hatch" d="${d}"/>${art}${s ? `<text x="${x}" y="${y + 21}"${short.length > 9 ? ' class="long"' : ""}>${esc(short)}</text>` : ""}</g></g>`;
    }).join("");
    this.drawLabels(page);
  }
  drawLabels(page) {
    const { m } = this;
    this.$(".srm-page span").textContent = page.name;
    const line = page.rim ?? m.rim, w = clamp(line.length * 2.5 + 18, 26, 150), p = (r, a) => polar(r, 90 + a);
    this.$(".srm-arc").innerHTML = line ? `<path d="M${p(172, w / 2)}A172 172 0 0 0 ${p(172, -w / 2)}L${p(194, -w / 2 + 6)}A194 194 0 0 1 ${p(194, w / 2 - 6)}Z"/><path id="srm-curve" d="M${p(188, 80)}A188 188 0 0 0 ${p(188, -80)}" fill="none"/><text text-anchor="middle"><textPath href="#srm-curve" startOffset="50%">${esc(line)}</textPath></text>` : "";
  }
  drawHot() {
    const { m } = this, $ = (s) => this.$(s);
    this.root.querySelectorAll(".srm-ring .wedge").forEach((w, n) => { const on = n === m.hot, [x, y] = polar(on && !this.fan(n) && !this.themed ? 9 : 0, this.angle(n)); w.classList.toggle("hot", on); w.style.transform = `translate(${x}px,${y}px)`; });
    $(".srm-over").innerHTML = this.reticle(m.hot);
    this.root.classList.toggle("fanned", this.fan(m.hot));
    if (!this.fan(m.hot)) $(".srm-fan").replaceChildren();
    if (m.hot == null) { $(".srm-under").replaceChildren(); $(".srm-plates").replaceChildren(); $(".srm-say").textContent = ""; m.drawn = null; return; }
    if (this.fan(m.hot)) return this.drawFan();
    const l = this.list(m.hot), all = this.all(m.hot), t = this.track(m.hot), s = this.side(m.hot), a = this.angle(m.hot), first = t[0], end = t[t.length - 1];
    const id = `${m.p}/${m.hot}/${m.first}`, fresh = m.drawn !== id, moved = fresh && m.drawn?.startsWith(`${m.p}/${m.hot}/`), slot = this.slots[m.hot];
    // a lead from the slot out to the circle, along it to the list, one dot per choice
    const near = polar(RT, a), jy = clamp(near[1], first.y, end.y), J = [s * Math.sqrt(RT * RT - jy * jy), jy], sweep = Math.sin(Math.atan2(J[1], J[0]) - Math.atan2(near[1], near[0])) > 0 ? 1 : 0;
    const along = Math.hypot(J[0] - near[0], J[1] - near[1]) > 2 ? `A${RT} ${RT} 0 0 ${sweep} ${J}` : "", quiet = (c) => c.off || c.empty;
    $(".srm-under").innerHTML = `<path class="lead${fresh && !moved ? " draw" : ""}${!slot || slot.off ? " quiet" : ""}" pathLength="1" d="M${polar(R1 - 6, a)}L${near}${along}"/>` +
      (t.length > 1 ? `<path class="run" d="M${first.x} ${first.y}A${RT} ${RT} 0 0 ${s > 0 ? 1 : 0} ${end.x} ${end.y}"/>` : "") +
      t.map((p, k) => { const on = k === m.item; return `<g class="dot${on ? " on" : ""}${quiet(l[k]) ? " quiet" : ""}"><path d="M${p.x} ${p.y}H${p.x + s * 22}"/><circle cx="${p.x}" cy="${p.y}" r="${on ? 9 : 5}"/>${on ? `<circle class="pip" cx="${p.x}" cy="${p.y}" r="3"/>` : ""}</g>`; }).join("");
    if (fresh) {
      $(".srm-plates").innerHTML = t.map((p, k) => `<div class="plate${s < 0 ? " l" : ""}${quiet(l[k]) ? " no" : l[k].warn ? " warn" : ""}${moved ? " set" : ""}" role="menuitem" style="--n:${k};--s:${s};left:${p.x + s * 22}px;top:${p.y}px"><b>${esc(l[k].name)}${l[k].note ? `<small>${esc(l[k].note)}</small>` : ""}</b></div>`).join("") +
        `<div class="tell${s < 0 ? " l" : ""}" style="left:${end.x + s * 22}px;top:${end.y + (t.length > 1 ? 24 : 18)}px"></div>` +
        (all.length > VISIBLE ? `<div class="more${s < 0 ? " l" : ""}" style="left:${first.x + s * 22}px;top:${first.y - 24}px">${m.first + 1}–${m.first + l.length} / ${all.length}</div>` : "");
    }
    this.root.querySelectorAll(".srm-plates .plate").forEach((el, k) => el.classList.toggle("on", k === m.item));
    const c = l[m.item], tell = c ? c.off || c.warn || c.tell || "" : "";
    $(".tell").textContent = tell;
    $(".srm-say").textContent = c ? `${c.name}. ${tell}` : slot?.name ?? this.emptyTell[0];
    m.drawn = id;
  }
  /** The second ring. */
  drawFan() {
    const { m } = this, l = this.all(m.hot), mid = this.mid(m.hot), id = `${m.p}/${m.hot}/fan${m.group?.k ?? ""}`;
    if (m.drawn !== id && this.themed) {
      const n = l.length, step = fanAngle(1, n, 0) - fanAngle(0, n, 0), slot = (k) => `class="slot" style="${heading(k, fanAngle(k, n, mid))}"`;
      this.$(".srm-under").replaceChildren();
      const half = Math.min(step / 2 - 1.5, 40), rw = 228, fit = Math.max(4, Math.floor((2 * half * Math.PI / 180 * rw) / (n > 12 ? 6.4 : 7.2)));
      this.$(".srm-fpaths").innerHTML = l.map((c, k) => `<path id="srm-f${k}" d="${arcPath(rw, fanAngle(k, n, mid), half, 4)}"/>`).join("");
      this.$(".srm-fan").innerHTML = `<g class="print" transform="translate(0 5)">${l.map((_, k) => `<path ${slot(k)} d="${fanPath(k, n, mid)}"/>`).join("")}</g><g>${l.map((c, k) => {
        const a = fanAngle(k, n, mid), [x, y] = polar(194, a), name = (c.short ?? c.name).toUpperCase(), label = name.length > fit ? `${name.slice(0, fit - 1).trim()}…` : name;
        const art = c.img ? `<image href="${esc(c.img)}" x="${x - 10}" y="${y - 10}" width="20" height="20"/>` : `<g class="ico" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(.7)">${ICONS[c.icon] ?? ICONS.macro}</g>`;
        return `<g ${slot(k)}><g class="wedge${c.off ? " off" : c.on ? " lit" : c.warn ? " warn" : ""}"><path class="face" d="${fanPath(k, n, mid)}"/><path class="hatch" d="${fanPath(k, n, mid)}"/>${art}<text class="arcw small${n > 12 ? " dense" : ""}"><textPath href="#srm-f${k}" startOffset="50%">${esc(label)}</textPath></text>${c.sub ? `<path class="deeper" transform="translate(${polar(F1 - 8, a)}) rotate(${a})" d="M-3-5 2 0-3 5Z"/>` : ""}</g></g>`;
      }).join("")}</g>`;
      const low = m.y + (F1 + 84) * this.scale > innerHeight;
      this.$(".srm-plates").innerHTML = `<div class="cap${low ? " up" : ""}" style="top:${low ? -(F1 + 12) : F1 + 16}px"></div>`;
      m.drawn = id;
    }
    if (m.drawn !== id) {
      this.$(".srm-under").replaceChildren();
      const slot = (k) => `class="slot" style="${heading(k, fanAngle(k, l.length, mid))}"`;
      this.$(".srm-fan").innerHTML = `<g class="print" transform="translate(-8 7)">${l.map((_, k) => `<path ${slot(k)} d="${fanPath(k, l.length, mid)}"/>`).join("")}</g><g>${l.map((c, k) => {
        const [x, y] = polar(212, fanAngle(k, l.length, mid)), d = fanPath(k, l.length, mid), name = c.short ?? c.name, label = name.length > 12 ? `${name.slice(0, 11).trim()}…` : name;
        const art = c.img ? `<image href="${esc(c.img)}" x="${x - 14}" y="${y - 24}" width="28" height="28"/>` : `<g class="ico" transform="translate(${x} ${y - 9})">${ICONS[c.icon] ?? ICONS.macro}</g>`;
        return `<g ${slot(k)}><g class="wedge${c.off ? " off" : c.on ? " lit" : c.warn ? " warn" : ""}"><path class="face" d="${d}"/><path class="hatch" d="${d}"/>${art}<text class="small${l.length > 17 ? " dense" : label.length > 9 ? " long" : ""}" x="${x}" y="${y + 20}">${esc(label)}</text>${c.sub ? `<path class="deeper" transform="translate(${polar(F1 - 8, fanAngle(k, l.length, mid))}) rotate(${fanAngle(k, l.length, mid)})" d="M-3-5 2 0-3 5Z"/>` : ""}</g></g>`;
      }).join("")}</g>`;
      const low = m.y + (F1 + 84) * this.scale > innerHeight;   // the caption keeps one place: under the ring, or over it near the bottom edge
      this.$(".srm-plates").innerHTML = `<div class="cap${low ? " up" : ""}" style="top:${low ? -(F1 + 12) : F1 + 16}px"></div>`;
      m.drawn = id;
    }
    this.$(".srm-fan").lastElementChild.querySelectorAll(".wedge").forEach((w, k) => { const on = k === m.item, [x, y] = polar(on ? 8 : 0, fanAngle(k, l.length, mid)); w.classList.toggle("hot", on); w.style.transform = `translate(${x}px,${y}px)`; });
    const c = l[m.item], tell = c ? c.off || c.warn || c.tell || "" : "";
    this.$(".cap").innerHTML = c ? `<b class="${c.off ? "no" : ""}">${esc(c.name)}${c.note ? `<small>${esc(c.note)}</small>` : ""}</b>${tell ? `<p>${esc(tell)}</p>` : ""}` : "";
    this.$(".srm-say").textContent = c ? `${c.name}. ${tell}` : this.slots[m.hot].name;
  }
  reticle(n) {
    if (this.theme === "wheel") return `<g class="pin"><circle r="9"/><circle class="pinhole" r="3.5"/></g>`;
    let s = `<circle r="${R0 - 6}"/>`;
    for (let d = 0; d < 360; d += 15) s += `<path d="M${polar(R0 - 6, d)}L${polar(R0 - (d % 45 ? 10 : 14), d)}"/>`;
    if (n == null) return s;
    const a = this.angle(n), slot = this.slots[n];
    return `${s}<path class="tip${!slot || slot.off ? " quiet" : ""}" d="M${polar(R0 + 2, a)}L${polar(R0 - 16, a - 13)}L${polar(R0 - 21, a)}L${polar(R0 - 16, a + 13)}Z"/>`;
  }

  /* ---- pointing and picking ---- */
  local(cx, cy) { return [(cx - this.m.x) / this.scale, (cy - this.m.y) / this.scale]; }
  onPlate(dx, dy) {
    if (this.m.hot == null) return false;
    if (this.fan(this.m.hot)) { const r = Math.hypot(dx, dy); return r > R1 + 4 && r < F1 + 10 && fanAt(dx, dy, this.all(this.m.hot).length, this.mid(this.m.hot)) != null; }
    const s = this.side(this.m.hot);
    return this.track(this.m.hot).some((p) => Math.abs(dy - p.y) < 21 && s * (dx - p.x) > -22 && s * (dx - p.x) < 330);
  }
  /** Does a click here belong to the menu? */
  covers(cx, cy) { const [x, y] = this.local(cx, cy); return Math.hypot(x, y) < R1 + 8 || this.onPlate(x, y); }
  aim(cx, cy, settled = false) {
    const { m } = this;
    clearTimeout(this.timers.aim);
    const at = this.local(cx, cy), from = this.last ?? at, [dx, dy] = at, r = Math.hypot(dx, dy); this.last = at;
    // a slot that was clicked open stays open while the pointer crosses the disc, even the hole, to reach its choices
    if (!settled && m.pin != null && m.pin === m.hot && this.all(m.hot).length > 1 && r < R1 + 4) { if (m.item != null) { m.item = null; this.drawHot(); } return; }
    // on the way to the open list across a neighbour: keep the slot unless the pointer rests there
    if (!settled && this.fan(m.hot)) {
      if (r > R0 && r < R1 + 4 && slotAt(dx, dy, this.of) !== m.hot) {
        const out = r - Math.hypot(...from), step = Math.hypot(dx - from[0], dy - from[1]);
        if (step && out > step * 0.35) { this.timers.aim = setTimeout(() => this.m && this.aim(cx, cy, true), 160); return; }
      }
    } else if (!settled && m.hot != null && this.all(m.hot).length > 1 && r > R0 && r < RT + 30 && !this.onPlate(dx, dy)) {
      if (m.pin === m.hot) return;
      if (slotAt(dx, dy, this.of) !== m.hot && headingFor(this.track(m.hot), this.side(m.hot), from, at)) { this.timers.aim = setTimeout(() => this.m && this.aim(cx, cy, true), 160); return; }
    }
    let hot = m.hot, item = null;
    if (r < R0 - 6) hot = null;
    else {
      const n = slotAt(dx, dy, this.of), inFan = (h) => fanAt(dx, dy, this.all(h).length, this.mid(h));
      if (r < R1 + 4 || hot == null) hot = n;
      else if (this.fan(hot)) { if (inFan(hot) == null && m.pin !== hot) hot = n; }
      else if (!this.onPlate(dx, dy) && offAngle(dx, dy, hot, this.of) > 48) hot = n;
      if (hot !== m.hot) { m.first = 0; m.group = null; }
      if (this.fan(hot)) item = r > R1 + 4 ? inFan(hot) : null;
      else if (this.all(hot).length === 1) item = 0;
      else if (r > R1 + 4) { const t = this.track(hot); item = t.reduce((b, p, k) => (Math.abs(dy - p.y) < Math.abs(dy - t[b].y) ? k : b), 0); }
    }
    if (hot !== m.hot) m.pin = null;
    if (hot !== m.hot || item !== m.item) { m.hot = hot; m.item = item; this.drawHot(); }
  }
  /** The choice under the pointer, if any. */
  pointed() { const { m } = this; return m?.hot != null && m.item != null ? this.list(m.hot)[m.item] ?? null : null; }
  /** Wheel: moves a long list when the pointer is on it, else turns the page. */
  wheel(d) {
    const { m } = this;
    if (m.hot != null && !this.fan(m.hot) && (m.item != null || m.pin === m.hot) && this.all(m.hot).length > VISIBLE) {
      const next = clamp(m.first + d, 0, this.all(m.hot).length - VISIBLE);
      if (next !== m.first) { m.first = next; this.drawHot(); }
      return;
    }
    if (m.pages.length < 2) return;
    m.p = (m.p + d + m.pages.length) % m.pages.length; m.hot = m.item = m.pin = m.group = m.drawn = m.keyed = null; m.first = 0;
    this.drawRing(); this.drawHot(); this.flag(d > 0 ? ["turn"] : ["turn", "back"], 280);
  }
  /** Number keys: a slot first, then a place in its list. */
  key(k) {
    const { m } = this;
    if ((m.keyed == null || m.keyed !== m.hot) && k >= this.of) return;
    if (m.keyed != null && m.keyed === m.hot) { if (this.list(m.hot)[k]) { m.item = k; this.drawHot(); this.pick(); } return; }
    m.hot = k; m.first = 0; m.group = null; m.item = this.all(k).length === 1 ? 0 : null; this.drawHot();
    if (m.item === 0) this.pick(); else { m.keyed = m.pin = k; }
  }
  /** Use what is pointed at. flick: the button was held and let go, so the menu always closes. */
  pick(flick = false) {
    const { m } = this;
    if (m.hot == null) return this.close();
    if (m.item == null) { m.pin = m.hot; if (m.group) { m.group = null; this.drawHot(); } return; }
    const c = this.list(m.hot)[m.item], n = m.hot;
    if (!c) return;
    if (c.empty) { this.close(); return this.onEmpty(n); }
    if (c.off) return;
    if (c.back || (c.sub && this.fan(n))) {
      m.group = c.back ? null : { k: m.item, mid: fanAngle(m.item, this.all(n).length, this.angle(n)) };
      m.pin = n; m.item = null; return this.drawHot();
    }
    if (c.stay && !flick) {
      const w = this.$(".srm-fan").lastElementChild?.querySelectorAll(".wedge")[m.item];
      w?.classList.remove("press"); w?.getBoundingClientRect(); w?.classList.add("press");
      Promise.resolve(c.run?.()).then(() => { if (this.m === m) this.onStay(); });
      return;
    }
    if (this.fan(n)) for (const g of this.$(".srm-fan").children) g.children[m.item].classList.add("pick");
    for (const g of [".srm-ring", ".srm-ghost > g"]) this.$(g).children[n].classList.add("pick");
    this.close("fire");
    c.run?.();
  }
}
