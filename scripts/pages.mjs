/** Pages that work in any system: macros and table tools. ctx = { actor, token, target, clicked, at } */
export const ID = "srp-radial-menu";
export const L = (key, data) => (data ? game.i18n.format(`SRM.${key}`, data) : game.i18n.localize(`SRM.${key}`));
const D2 = () => foundry.applications.api.DialogV2;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
/** Rich text from a sheet as one short plain line. */
export function brief(html, max = 100) {
  const d = document.createElement("template"); d.innerHTML = html ?? "";
  const s = d.content.textContent.replace(/@\w+\[[^\]]*\](\{([^}]*)\})?/g, "$2").replace(/\[\[[^\]]*\]\]/g, "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 2).replace(/\s+\S*$/, "")}…` : s;
}

/* ---- macros: the user's own eight, or hotbar 1 to 8 until they change one ---- */
function macroIds() {
  const saved = game.user.getFlag(ID, "macros");
  if (Array.isArray(saved)) return Array.from({ length: 8 }, (_, i) => saved[i] ?? null);
  const bar = game.user.getHotbarMacros(1);
  return Array.from({ length: 8 }, (_, i) => bar.find((b) => b.slot === i + 1)?.macro?.uuid ?? null);
}
export async function setMacro(n, uuid) {
  const ids = macroIds(); ids[n] = uuid;
  await game.user.setFlag(ID, "macros", ids);
}
/** Use a dropped Macro or Item. Returns false when it is neither. */
export function dropMacro(n, data) {
  if (!["Macro", "Item"].includes(data?.type) || !data.uuid) return false;
  setMacro(n, data.uuid); return true;
}
export async function chooseMacro(n) {
  const macros = game.macros.filter((m) => m.canExecute).sort((a, b) => a.name.localeCompare(b.name));
  if (!macros.length) return ui.notifications.info(L("Macro.None"));
  const uuid = await D2().prompt({
    window: { title: L("Macro.Choose"), icon: "fa-solid fa-code" },
    content: `<div class="form-group"><label>${L("Macro.One")}</label><div class="form-fields"><select name="uuid" autofocus>${macros.map((m) => `<option value="${m.uuid}">${esc(m.name)}</option>`).join("")}</select></div></div>`,
    ok: { label: L("Macro.Put"), callback: (_e, b) => b.form.elements.uuid.value }, rejectClose: false,
  });
  if (uuid) await setMacro(n, uuid);
}
async function runMacro(uuid, ctx) {
  const doc = await fromUuid(uuid);
  if (doc instanceof Item) return !doc.actor ? doc.sheet.render(true) : ctx.useItem ? ctx.useItem(doc) : doc.roll();
  return doc?.execute({ actor: ctx.actor, token: ctx.token });
}
export function macroPage(ctx) {
  return {
    id: "macro", name: L("Page.Macro"),
    slots: macroIds().map((uuid) => {
      if (!uuid) return null;
      let doc = null; try { doc = fromUuidSync(uuid); } catch { /* a deleted compendium */ }
      if (!doc) return { name: L("Macro.Lost"), icon: "macro", off: L("Macro.LostTell") };
      const plain = !doc.img || /dice-target|item-bag|mystery/.test(doc.img);
      return { name: doc.name, icon: "macro", img: plain ? null : doc.img, tell: L("Macro.Clear"), run: () => runMacro(uuid, ctx) };
    }),
  };
}

/* ---- table tools ---- */
const pingSlot = ({ at }) => ({ name: L("Ping"), icon: "ping", tell: L("PingTell"), off: at ? null : L("NoPoint"), run: () => canvas.ping(at) });
const rulerSlot = () => ({ name: L("Measure"), icon: "ruler", tell: L("MeasureTell"), run: () => ui.controls.activate({ control: "tokens", tool: "ruler" }) });

function playerTurn({ actor }) {
  const base = { name: L("Turn"), icon: "turn" }, combat = game.combat;
  if (!combat?.started) return { ...base, off: L("TurnNoCombat") };
  const mine = combat.combatants.filter((c) => c.actor && (actor ? c.actor.uuid === actor.uuid : c.isOwner)), now = mine.find((c) => c === combat.combatant);
  if (now) return { ...base, name: L("TurnEnd"), tell: L("TurnEndTell"), run: () => (combat.endTurn ? combat.endTurn(now) : combat.nextTurn()) };
  const next = mine.find((c) => combat.currentRoundTurnsLeft?.includes(c));
  if (next && !combat.combatant && combat.startTurn) return { ...base, name: L("TurnStart"), tell: L("TurnStartTell"), run: () => combat.startTurn(next) };
  return { ...base, off: L("TurnNotYou") };
}

/** Where everybody looks. */
function viewSlot(ctx) {
  const gm = game.user.isGM, { token } = ctx;
  return { name: L("View"), icon: "view", fan: true, sub: [
    pingSlot(ctx),
    ...(gm ? [{ name: L("Pull"), icon: "pull", tell: L("PullTell"), off: ctx.at ? null : L("NoPoint"), run: () => canvas.ping(ctx.at, { pull: true, style: CONFIG.Canvas.pings.types.PULL }) }] : []),
    rulerSlot(),
    { name: L("Untarget"), icon: "clear", tell: L("UntargetTell"), off: game.user.targets.size ? null : L("UntargetOff"), run: () => canvas.tokens.setTargets([], { mode: "replace" }) },
    ...(gm ? [] : [{ name: L("FindMe"), icon: "token", tell: L("FindMeTell"), off: token ? null : L("NoToken"), run: () => { token.control(); canvas.animatePan({ ...token.center, duration: 400 }); } }]),
  ] };
}

/**
 * The token itself. `extra` is what the system adds in front (HP and MP).
 * Entries follow the permission of whoever opens the menu; what only a GM can do is left out for players.
 */
export function tokenSlot(ctx, clicked, actor, extra = []) {
  const doc = clicked?.document, name = doc?.name ?? actor?.name ?? "", gm = game.user.isGM, fighting = doc?.inCombat, see = actor?.testUserPermission(game.user, "LIMITED");
  return { name: L("Token"), icon: "token", fan: true, sub: [
    ...(gm && clicked ? [
      { name: L("Combat"), icon: "fight", on: fighting, tell: L(fighting ? "CombatRemove" : "CombatAdd"), run: () => doc.toggleCombatant({ active: !fighting }) },
      { name: L("Hide"), icon: "hide", on: doc.hidden, tell: L(doc.hidden ? "RevealTell" : "HideTell"), run: () => doc.update({ hidden: !doc.hidden }) },
    ] : []),
    ...(clicked ? [{ name: L("Target"), icon: "target", on: clicked.isTargeted, tell: L(clicked.isTargeted ? "TargetOff" : "TargetOn"), run: () => clicked.setTarget(!clicked.isTargeted, { releaseOthers: false }) }] : []),
    ...extra,
    { name: L("Sheet"), icon: "sheet", tell: L("SheetTell", { name }), off: !actor ? L("NoActor") : see ? null : L("NotYours", { name }), run: () => actor.sheet.render(true) },
    ...(gm && clicked ? [
      { name: L("ShowArt"), icon: "show", tell: L("ShowArtTell"), off: actor?.img ? null : L("NoActor"), run: () => { const pop = new foundry.applications.apps.ImagePopout({ src: actor.img, uuid: actor.uuid, window: { title: name } }); pop.render(true); pop.shareImage({ image: actor.img, title: name }); } },
      { name: L("Pull"), icon: "pull", tell: L("PullTell"), run: () => canvas.ping(clicked.center, { pull: true, style: CONFIG.Canvas.pings.types.PULL }) },
    ] : []),
    ...(!gm && actor?.isOwner ? [playerTurn({ actor })] : []),
  ] };
}

export function playerTable(ctx, extra) {
  return { id: "table", name: L("Page.Table"), slots: [viewSlot(ctx), playerTurn(ctx), extra.party, ...(ctx.actor ? [extra.token, extra.status, extra.effects] : [])].filter(Boolean) };
}

function combatSlot(extra) {
  const combat = game.combat, sub = [];
  const picked = canvas.tokens.controlled.length ? canvas.tokens.controlled : canvas.tokens.placeables.filter((t) => !t.document.hidden);
  const tokens = picked.filter((t) => t.actor && (extra.fights?.(t.actor) ?? true));
  if (!combat) {
    sub.push({ name: L("CombatStart"), note: L("CombatCount", { n: tokens.length }), tell: L(canvas.tokens.controlled.length ? "CombatStartPicked" : "CombatStartAll"), off: tokens.length ? null : L("NoTokens"), run: async () => {
      const made = await getDocumentClass("Combat").create({ scene: canvas.scene.id, active: true });
      await made.createEmbeddedDocuments("Combatant", tokens.map((t) => ({ tokenId: t.id, sceneId: canvas.scene.id, actorId: t.document.actorId, hidden: t.document.hidden })));
      await made.startCombat();
    } });
  } else {
    if (!combat.started) sub.push({ name: L("CombatBegin"), tell: L("CombatBeginTell"), off: combat.combatants.size ? null : L("NoTokens"), run: () => combat.startCombat() });
    else {
      const now = combat.combatant;
      sub.push({ name: L("TurnEnd"), note: now?.name, tell: L("TurnEndTell"), off: now ? null : L("TurnNobody"), run: () => (combat.endTurn ? combat.endTurn(now) : combat.nextTurn()) });
      sub.push({ name: L("RoundNext"), note: L("Round", { n: combat.round }), tell: L("RoundNextTell"), run: () => combat.nextRound() });
    }
    sub.push({ name: L("CombatEnd"), tell: L("CombatEndTell"), run: () => combat.endCombat() });
  }
  return { name: L("Combat"), icon: "fight", sub };
}
function lightSlot() {
  const now = canvas.scene.environment.darknessLevel;
  return { name: L("Light"), icon: "light", fan: true, sub: [["Day", 0, "light"], ["Dusk", 0.5, "dusk"], ["Night", 1, "night"]].map(([k, v, icon]) => ({
    name: L(`Light${k}`), icon, on: Math.abs(now - v) < 0.05, tell: L(`Light${k}Tell`), run: () => canvas.scene.update({ "environment.darknessLevel": v }, { animateDarkness: 3000 }) })) };
}
function musicSlot() {
  const on = game.playlists.playing, rest = game.playlists.filter((p) => !p.playing && p.sounds.size).sort((a, b) => a.name.localeCompare(b.name));
  const sub = [...on.map((p) => ({ name: p.name, note: L("Playing"), tell: L("MusicStop"), run: () => p.stopAll() })), ...rest.map((p) => ({ name: p.name, tell: L("MusicPlay"), run: () => p.playAll() }))];
  return sub.length ? { name: L("Music"), icon: "music", sub } : { name: L("Music"), icon: "music", off: L("MusicNone") };
}
export function gmTable(ctx, extra) {
  return {
    id: "table", name: L("Page.Table"), rim: game.user.name,
    slots: [
      combatSlot(extra), viewSlot(ctx), lightSlot(), musicSlot(), extra.party,
      { name: L(game.paused ? "Resume" : "Pause"), icon: "pause", tell: L(game.paused ? "ResumeTell" : "PauseTell"), run: () => game.togglePause(!game.paused, { broadcast: true }) },
    ].filter(Boolean),
  };
}

export async function askNumber(title, label) {
  const v = await D2().prompt({
    window: { title }, rejectClose: false,
    content: `<div class="form-group"><label>${esc(label)}</label><div class="form-fields"><input type="number" name="n" min="0" step="1" autofocus></div></div>`,
    ok: { label: L("Apply"), callback: (_e, b) => b.form.elements.n.valueAsNumber },
  });
  return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
}
