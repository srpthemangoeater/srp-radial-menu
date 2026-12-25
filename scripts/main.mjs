import { RadialMenu, warmUp } from "./menu.mjs";
import { accentFor } from "./colors.mjs";
import { ID, L, chooseMacro, dropMacro, gmTable, macroPage, playerTable, setMacro, tokenSlot } from "./pages.mjs";
import * as projectfu from "./systems/projectfu.mjs";
import * as dnd5e from "./systems/dnd5e.mjs";
import * as pf2e from "./systems/pf2e.mjs";
import { DEFAULT_LOOK, colourOf, currentLook, triggerFor } from "./looks.mjs";
import { Studio } from "./studio.mjs";

/** One file per game system; the menu itself knows none of them. */
const SYSTEMS = { projectfu, dnd5e, pf2e };
let system;
const get = (key) => game.settings.get(ID, key);
const TAP = 14;          // pixels a click may wander and still be a click
let menu, opened = null, pointer = [0, 0], press = null, pressButton = null, swallow = false;
/** The saved look; while the studio is open, `preview` holds the one being made. */
let look = DEFAULT_LOOK, preview = null;
const active = () => preview?.look ?? look;
/** Does this press open the menu, with this look's button? */
function fires(e, l = look) {
  const t = triggerFor(l, !!game.keybindings.get(ID, "open")?.length);
  return (t === "middle" && e.button === 1) || (t === "right" && e.button === 2 && !e.altKey) || (t === "shift" && e.button === 0 && e.shiftKey) || (t === "back" && e.button === 3) || (t === "forward" && e.button === 4);
}
/** A saved look as the menu takes it. */
/** A saved look as the menu takes it, with the acting character's colour. Returns [base colour, look]. */
const forMenu = (l, character) => { const c = colourOf(l, l.theme, character); return [c.base, { theme: l.theme, tint: l.tint / 100, own: c.own, pic: l.pic, picPath: l.picPath, picStrength: l.picStrength / 100 }]; };

/* ---- what is under the pointer ---- */
const clashStage = () => { const s = game.modules.get("srp-clash-map")?.api?.ClashStage?.current; return s?.root?.isConnected && !s.root.classList.contains("flat") ? s : null; };
const onBoard = (el) => !!el?.closest && (el.id === "board" || !!el.closest(".srp-clash-stage"));
function tokenAt(x, y, el) {
  const stage = clashStage();
  if (stage) return canvas.tokens.get(el?.closest?.("[data-token-id]")?.dataset.tokenId) ?? null;
  const p = canvas.canvasCoordinatesFromClient({ x, y });
  return canvas.tokens.placeables.filter((t) => t.visible && t.bounds.contains(p.x, p.y)).sort((a, b) => b.document.sort - a.document.sort)[0] ?? null;
}
/** Middle and size of a token on screen. */
function onScreen(token) {
  const stage = clashStage();
  if (stage) { const r = stage.root.querySelector(`.scm-hit[data-token-id="${token.id}"]`)?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width } : null; }
  const p = canvas.clientCoordinatesFromCanvas(token.center);
  return { x: p.x, y: p.y, size: token.w * canvas.stage.scale.x };
}

/**
 * Who acts, and on whom. Your own token acts for itself; opened on somebody else, your character acts on them.
 * A GM with one token selected acts with it on the token they open on, else the clicked token acts.
 */
function cast(clicked) {
  const controlled = canvas.tokens.controlled.filter((t) => t.isOwner && system.canAct(t.actor)), other = controlled.length === 1 && controlled[0] !== clicked ? controlled[0] : null;
  if (clicked && clicked.isOwner && !(game.user.isGM && other) && system.canAct(clicked.actor)) return { token: clicked, actor: clicked.actor, target: null };
  const mine = other ?? (game.user.character ? canvas.tokens.placeables.find((t) => t.document.actorId === game.user.character.id) : null);
  if (mine) return { token: mine, actor: mine.actor, target: clicked && clicked !== mine ? clicked : null };
  const actor = game.user.character;
  return { token: null, actor: actor ?? null, target: clicked };
}

function pagesFor(clicked, at) {
  const ctx = { ...cast(clicked), clicked, at }, { actor, token, target } = ctx, gm = game.user.isGM, extra = { party: system.partySlot(), fights: system.fights };
  /** Aim at the clicked token when asked, run, and say so if it fails. */
  const go = async (fn, aim = false) => {
    if (aim && target && !target.destroyed && !(target.isTargeted && game.user.targets.has(target))) target.setTarget(true, { releaseOthers: true });
    return fn();
  };
  const pages = [], canAct = actor?.isOwner && system.canAct(actor), rim = actor ? `${token?.document.name ?? actor.name}${target ? ` >> ${target.document.name}` : ""}` : "";
  // status, effects and the token itself are about the clicked token; on the empty map, about your character
  const about = clicked ?? (gm ? null : token), body = about?.actor ?? (gm ? null : actor), picked = canvas.tokens.controlled;
  const several = about && picked.length > 1 && picked.includes(about) ? picked.map((t) => t.actor).filter(Boolean) : [body].filter(Boolean);
  Object.assign(extra, system.statusSlots(several), { token: tokenSlot(ctx, about, body, system.resourceEntries(body)) });
  const action = canAct ? system.actionPage({ ...ctx, rim }, go, extra) : null, table = gm ? gmTable(ctx, extra) : playerTable(ctx, extra), macro = macroPage({ ...ctx, useItem: system.useItem });
  if (clicked && action) pages.push(action, table, macro);
  else if (clicked && gm) pages.push({ id: "token", name: L("Page.Token"), rim: clicked.document.name, slots: extra.token.sub }, table, macro);
  else pages.push(table, macro, ...(action && !gm ? [action] : []));
  // anything that throws is reported instead of lost
  const guard = (s) => s && { ...s, run: s.run && (() => Promise.resolve().then(s.run).catch((e) => { if (/cancel/i.test(e?.message ?? e)) return; console.error(`${ID} |`, e); ui.notifications.error(L("Failed", { name: s.name })); })), sub: s.sub?.map(guard) };
  return { ctx, rim, pages: pages.map((p) => ({ ...p, slots: p.slots.map(guard) })) };
}

const still = (l = active()) => l.motion === "off" || (l.motion === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches);
function openAt(x, y, el) {
  if (!canvas?.ready || !game.user) return false;
  const clicked = tokenAt(x, y, el), spot = clicked && onScreen(clicked), at = clashStage() ? null : canvas.canvasCoordinatesFromClient({ x, y });
  opened = [clicked, at];
  const { ctx, rim, pages } = pagesFor(clicked, at), src = clicked?.document.texture.src;
  const [accent, mlook] = forMenu(look, accentFor(clicked || !game.user.isGM ? ctx.actor : null, game.users, game.user));
  if (preview) endPreview();
  menu.open({ x: spot?.x ?? x, y: spot?.y ?? y, pages, rim, accent, scale: look.size / 100, still: still(look), look: mlook, portrait: src && !/\.(webm|mp4|m4v)$/i.test(src) ? src : clicked?.actor?.img });
  return true;
}

/* ---- input: window capture, so the canvas never sees what the menu takes ---- */
const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
function release(x, y) {   // hold, flick, let go; a plain click leaves it open
  const [sx, sy] = press; press = null; pressButton = null;
  if (menu.isOpen && (active().hold || Math.hypot(x - sx, y - sy) >= TAP)) { menu.aim(x, y, true); menu.m.hot == null ? menu.close() : menu.pick(true); }
}
/** Is this event the menu's? A window lying over the menu keeps its own. */
const ours = (e) => { const el = e.target; return !(el.closest?.("dialog, .application, .window-app") && !el.closest("#interface, .srm-stage")) && menu.covers(e.clientX, e.clientY); };
function listen() {
  const on = (type, fn, o = { capture: true }) => window.addEventListener(type, fn, o);
  on("pointerdown", (e) => {
    pointer = [e.clientX, e.clientY];
    // the chosen button opens it; the middle button (or the chosen side button) closes it again
    if (menu.isOpen && (e.button === 1 || (fires(e, active()) && e.button > 2))) { eat(e); swallow = true; return menu.close(); }
    if (!menu.isOpen && fires(e)) {
      if (!onBoard(e.target)) return;
      eat(e); swallow = true;
      if (openAt(e.clientX, e.clientY, e.target)) { press = pointer; pressButton = e.button; }
      return;
    }
    if (!menu.isOpen) { swallow = false; return; }
    const inside = ours(e);
    if (!inside && !onBoard(e.target)) return;   // windows and sidebars keep working beside an open menu
    eat(e); swallow = true;
    if (e.button === 2) return clearSlot(e) || lessen(e) || menu.close();
    if (!inside) return menu.close();
    menu.m.pin = null; menu.aim(e.clientX, e.clientY, true); menu.pick();
  });
  on("pointermove", (e) => {
    pointer = [e.clientX, e.clientY];
    if (!menu.isOpen) return;
    if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < TAP) return;
    if (press || onBoard(e.target) || ours(e)) menu.aim(e.clientX, e.clientY);
  });
  // the click that follows is ours too; after that, let go (Enter in a dialog is also a "click")
  on("pointerup", (e) => { if (swallow) { eat(e); setTimeout(() => { swallow = false; }, 60); } if (press && e.button === pressButton) release(e.clientX, e.clientY); });
  for (const type of ["mousedown", "mouseup", "click", "auxclick", "contextmenu", "dblclick"]) on(type, (e) => { if (swallow) eat(e); });
  on("wheel", (e) => {
    if (!menu.isOpen || !(onBoard(e.target) || ours(e))) return;
    eat(e); if (e.deltaY) menu.wheel(e.deltaY > 0 ? 1 : -1);
  }, { capture: true, passive: false });
  on("keydown", (e) => {
    if (!menu.isOpen || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, select, [contenteditable=true], prose-mirror")) return;
    if (e.key === "Escape") { eat(e); menu.close(); }
    else if (/^(Digit|Numpad)[1-8]$/.test(e.code)) { eat(e); if (!e.repeat) menu.key(+e.code.slice(-1) - 1); }
  });
  // a macro or an item dragged onto the MACRO page
  const slotUnder = (e) => { if (!menu.isOpen || menu.m.pages[menu.m.p].id !== "macro" || !ours(e)) return null; menu.aim(e.clientX, e.clientY, true); return menu.m.hot; };
  on("dragover", (e) => { if (slotUnder(e) != null) eat(e); });
  on("drop", async (e) => {
    const n = slotUnder(e); if (n == null) return;
    eat(e); let data; try { data = JSON.parse(e.dataTransfer.getData("text/plain")); } catch { /* not ours */ }
    if (!dropMacro(n, data)) ui.notifications.warn(L("Macro.Wrong"));
  });
  on("resize", () => menu.isOpen && menu.close());
  on("blur", () => { press = null; });
}
/** Right click on a filled macro slot empties it. */
function clearSlot(e) {
  if (menu.m.pages[menu.m.p].id !== "macro") return false;
  menu.aim(e.clientX, e.clientY, true);
  const n = menu.m.hot; if (n == null || !menu.slots[n]) return false;
  setMacro(n, null); return true;
}
/** Right click on a condition with levels takes one level off; the menu stays. */
function lessen(e) {
  menu.aim(e.clientX, e.clientY, true);
  const c = menu.pointed(); if (!c?.less) return false;
  Promise.resolve(c.less()).then(() => menu.isOpen && menu.refresh(pagesFor(...opened).pages)).catch((err) => console.error(`${ID} |`, err));
  return true;
}
/** Draw the MACRO page again after it changed. */
function refreshMacros() { if (menu?.isOpen && !preview && opened && menu.m.pages[menu.m.p].id === "macro") menu.refresh(pagesFor(...opened).pages); }

/* ---- the studio's preview: the same menu, over its stage, with the look being made ---- */
function showPreview({ x, y, look: l, accent, pages, still: quiet, button }) {
  preview = { look: l, pages };
  menu.root.style.zIndex = "100000";
  const [base, mlook] = forMenu(l, accent);
  menu.open({ x, y, pages: pages(), rim: "", accent: base, scale: l.size / 100, still: quiet || still(l), look: mlook });
  menu.root.classList.add("preview");
  if (button != null) { press = [x, y]; pressButton = button; swallow = true; }
}
function endPreview() { if (!preview) return; preview = null; menu.close(); setTimeout(() => { if (!preview) menu.root.style.zIndex = ""; }, 400); }

Hooks.once("init", () => {
  system = SYSTEMS[game.system.id];
  if (!system) return;
  const reg = (key, o) => game.settings.register(ID, key, { scope: "client", config: true, name: `SRM.Settings.${key}`, hint: `SRM.Settings.${key}Hint`, ...o });
  const reload = () => { if (game.ready) look = currentLook(); };
  game.settings.register(ID, "look", { scope: "client", config: false, type: Object, default: null, onChange: reload });
  game.settings.register(ID, "lookDefault", { scope: "world", config: false, type: Object, default: DEFAULT_LOOK, onChange: reload });
  game.settings.register(ID, "playersChoose", { scope: "world", config: false, type: Boolean, default: true, onChange: reload });
  game.settings.registerMenu(ID, "studio", { name: "SRM.Studio.Menu", label: "SRM.Studio.Open", hint: "SRM.Studio.MenuHint", icon: "fa-solid fa-circle-dot", type: Studio, restricted: false });
  game.keybindings.register(ID, "open", {
    name: "SRM.Settings.key", hint: "SRM.Settings.keyHint", editable: [],
    onDown: () => { if (!menu) return false; if (menu.isOpen) menu.close(); else if (openAt(...pointer, document.elementFromPoint(...pointer))) press = pointer; return true; },
    onUp: () => { if (press) release(...pointer); return true; },
  });
});
Hooks.once("ready", async () => {
  if (!system) return;
  try { await system.setup(); } catch (e) { console.error(`${ID} |`, e); return ui.notifications.error(L("BadSystem", { system: game.system.title })); }
  look = currentLook();
  menu = new RadialMenu({ onEmpty: chooseMacro, backName: L("Back"), onStay: () => menu.refresh(preview ? preview.pages() : pagesFor(...opened).pages), emptyTell: [L("Macro.Empty"), L("Macro.EmptyTell")] });
  listen();
  Hooks.on("updateUser", (u) => { if (u.isSelf) refreshMacros(); });
  Hooks.on("canvasTearDown", () => menu.close());
  Hooks.on("canvasPan", () => menu.close());
  game.modules.get(ID).api = { menu, open: (x, y) => openAt(x, y, document.elementFromPoint(x, y)), fires, preview: showPreview, endPreview, studio: () => new Studio().render(true),
    accentNow: () => accentFor(game.user.isGM ? null : game.user.character, game.users, game.user) };
  setTimeout(() => warmUp(forMenu(look, accentFor(game.user.isGM ? null : game.user.character, game.users, game.user))[0]), 1500);
});
