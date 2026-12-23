/** Fabula Ultima: what a character can do, read from its sheet and run through the system's own checks. */
import { L, askNumber } from "../pages.mjs";

const load = (path) => import(foundry.utils.getRoute(`systems/projectfu/module/${path}`));
const FU = () => CONFIG.FU, T = (key) => (key ? game.i18n.localize(key) : "");
let Weapons, Prompt, Effects, Source;

/** The system does not expose these, so take them from its own files (the same module instances). */
export async function setup() {
  [{ WeaponResolver: Weapons }, { CheckPrompt: Prompt }, Effects, { InlineSourceInfo: Source }] = await Promise.all([load("documents/items/skill/weapon-resolver.mjs"), load("checks/check-prompt.mjs"), load("pipelines/effects.mjs"), load("helpers/inline-helper.mjs")]);
}

export const canAct = (actor) => !!actor?.isCharacterType && !!game.projectfu;
export const fights = canAct;

const plain = (html) => { const d = document.createElement("template"); d.innerHTML = html ?? ""; return d.content.textContent.replace(/@\w+\[[^\]]*\](\{([^}]*)\})?/g, "$2").replace(/\s+/g, " ").trim(); };
const tellOf = (item) => { const s = plain(item.system.summary?.value) || plain(item.system.description); return s.length > 100 ? `${s.slice(0, 98).replace(/\s+\S*$/, "")}…` : s; };
const abbr = (a) => T(FU().attributeAbbreviations[a]);

function weapon(item) {
  let note = "", tell = "";
  try {
    const d = Weapons.normalizeData(item);
    if (d?.accuracy?.primary) note = `${abbr(d.accuracy.primary)} + ${abbr(d.accuracy.secondary)}${d.accuracy.bonus ? ` + ${d.accuracy.bonus}` : ""}`;
    if (d?.damage) tell = `${T("FU.HighRollAbbr")} + ${d.damage.value ?? 0} ${T(FU().damageTypes[d.damage.type]).toLowerCase()}${d.type ? `, ${T(FU().weaponTypes?.[d.type]).toLowerCase()}` : ""}`;
  } catch { /* a weapon form the system cannot read: the name is enough */ }
  return { name: item.name, note, tell: tell || tellOf(item) };
}
/** "10 MP", and a warning when there is not enough. Rolling stays possible: costs can be changed by effects. */
function cost(actor, resource, amount, perTarget) {
  const n = Number.parseInt(amount);
  if (!resource || !(n > 0)) return {};
  const unit = T(FU().resourcesAbbr[resource]), have = actor.system.resources?.[resource]?.value;
  return { note: `${n} ${unit}${perTarget ? ` × ${L("Each")}` : ""}`, warn: have != null && have < n ? L("Costs", { n, unit, have }) : null };
}
const named = (a, b) => a.name.localeCompare(b.name);
const listed = (slot, sub, none) => (sub.length ? { ...slot, sub } : { ...slot, off: none });

/** ACTION. `go` runs something after the clicked token has been made the target. */
export function actionPage({ actor, rim }, go, extra) {
  const A = new game.projectfu.ActionHandler(actor), types = FU().actionTypes, roll = (item) => () => go(() => item.roll(), true);
  const of = (...t) => t.flatMap((x) => actor.getItemsByType(x));
  const spells = of("spell").sort(named).map((i) => ({ name: i.name, tell: tellOf(i), ...cost(actor, i.system.cost?.resource, i.system.cost?.amount, i.system.cost?.perTarget), run: roll(i) }));
  const skills = [...of("skill", "miscAbility").filter((i) => !i.system.passive), ...of("classFeature").filter((i) => i.system.data?.constructor?.roll && !/(weapon|armor|support)Module$/i.test(i.system.featureType))]
    .sort(named).map((i) => ({ name: i.name, note: i.system.level?.value ? `SL ${i.system.level.value}` : "", tell: tellOf(i), ...cost(actor, i.system.cost?.resource, i.system.cost?.amount, i.system.cost?.perTarget), run: roll(i) }));
  const items = of("consumable").sort(named).map((i) => ({ name: i.name, tell: tellOf(i), ...cost(actor, "ip", i.system.ipCost?.value), run: roll(i) }));
  const guarding = actor.statuses.has("guard");
  return {
    id: "action", name: L("Page.Action"), rim,
    slots: [
      listed({ name: T(types.attack), icon: "attack" }, Weapons.getEquippedWeapons(actor, true).map((i) => ({ ...weapon(i), run: () => go(() => i.roll(), true) })), L("NoWeapon")),
      listed({ name: T(types.spell), icon: "spell" }, spells, L("NoSpell")),
      listed({ name: T(types.skill), icon: "skill" }, skills, L("NoSkill")),
      listed({ name: T(types.inventory), icon: "item" }, items, L("NoItem")),
      { name: L("Act"), icon: "act", fan: true, sub: [
        // the most used sit in the middle of the ring, nearest the hand
        { name: T("FU.AttributeCheck"), short: L("Attribute"), icon: "check", tell: L("AttributeTell"), run: () => go(() => Prompt.attributeCheck(actor)) },
        { name: T(types.equipment), icon: "equip", tell: L("EquipmentTell"), run: () => go(() => A.handleAction("equipment")) },
        { name: T(types.hinder), icon: "hinder", tell: L("HinderTell"), run: () => go(() => A.handleAction("hinder"), true) },
        { name: T(types.guard), icon: "guard", on: guarding, tell: L(guarding ? "GuardOff" : "GuardTell"), run: () => go(() => A.handleAction("guard")) },
        { name: T(types.study), icon: "study", tell: L("StudyTell"), run: () => go(() => A.handleAction("study"), true) },
        { name: T(types.objective), icon: "clock", tell: L("ObjectiveTell"), run: () => go(() => A.handleAction("objective")) },
        { name: T("FU.OpenCheck"), short: L("Open"), icon: "open", tell: L("OpenTell"), run: () => go(() => Prompt.openCheck(actor)) },
        { name: T("FU.GroupCheck"), short: L("Group"), icon: "party", tell: L("GroupTell"), run: () => go(() => Prompt.groupCheck(actor)) },
      ] },
      extra.token, extra.status, extra.effects,
    ],
  };
}

/* ---- status effects: the everyday ones, and the rest in groups ---- */
const CONDITIONS = ["slow", "dazed", "weak", "shaken", "enraged", "poisoned", "ko"];
/** Everything else, one step deeper. What the system (or a module) adds later lands in Other. */
const GROUPS = [
  ["StatUp", "up", ["mig-up", "dex-up", "ins-up", "wlp-up"]],
  ["StatDown", "down", ["mig-down", "dex-down", "ins-down", "wlp-down"]],
  ["Protect", "guard", ["guard", "cover", "barrier", "aura", "reflect"]],
  ["Boon", "boon", ["regen", "accelerated", "flying", "focus"]],
  ["Trouble", "trouble", ["crisis", "provoked", "sleep", "pressure", "stagger"]],
];
/** actors: everyone it is put on (the clicked token, or the whole selection when it is part of one). Only those the user owns. */
export function statusSlots(actors) {
  const mine = actors.filter((a) => canAct(a) && a.isOwner), name = mine.length > 1 ? L("Many", { n: mine.length }) : (mine[0] ?? actors[0])?.name ?? "";
  const blank = (key, icon) => ({ name: L(key), icon, off: actors.length ? L("NotYours", { name }) : L("NoActor") });
  if (!mine.length) return { status: blank("Status", "status"), effects: blank("Effects", "effect") };
  const set = async (id, want) => { for (const a of mine) if (a.statuses.has(id) !== want) await Effects.toggleStatusEffect(a, id, Source.fromInstance(a)); };
  const entry = (e) => {
    const on = mine.every((a) => a.statuses.has(e.id)), label = T(e.name);
    return { name: label, img: e.img, on, stay: true, tell: L(on ? "StatusOff" : "StatusOn", { status: label, name }), run: () => set(e.id, !on) };
  };
  const all = CONFIG.statusEffects.filter((e) => e.id && e.img), by = (ids) => ids.map((id) => all.find((e) => e.id === id)).filter(Boolean);
  const rest = all.filter((e) => ![...CONDITIONS, ...GROUPS.flatMap((g) => g[2])].includes(e.id)), has = CONDITIONS.some((id) => id !== "ko" && mine.some((a) => a.statuses.has(id)));
  const clear = { name: L("ClearAll"), short: L("Clear"), icon: "clear", stay: true, tell: L("ClearTell", { name }), off: has ? null : L("ClearOff", { name }), run: async () => { for (const id of CONDITIONS) if (id !== "ko") await set(id, false); } };
  const groups = [...GROUPS.map(([key, icon, ids]) => [key, icon, by(ids)]), ["Other", "effect", rest]].filter(([, , list]) => list.length).map(([key, icon, list]) => {
    const sub = list.map(entry), active = sub.filter((e) => e.on).map((e) => e.name);
    return { name: L(key), icon, on: active.length > 0, note: active.join(", "), tell: list.map((e) => T(e.name)).join(", "), sub };
  });
  return {
    status: { name: L("Status"), icon: "status", fan: true, sub: [...by(CONDITIONS).map(entry), clear] },
    effects: { name: L("Effects"), icon: "effect", fan: true, sub: groups },
  };
}

/** HP and MP by hand, for whoever owns the character. */
export function resourceEntries(actor) {
  if (!canAct(actor) || !actor.isOwner) return [];
  const r = actor.system.resources, change = (key, sign, title) => async () => {
    const n = await askNumber(title, T(FU().resources[key])); if (!n) return;
    const now = actor.system.resources[key];
    await actor.update({ [`system.resources.${key}.value`]: Math.max(0, Math.min(now.max, now.value + sign * n)) });
  };
  const row = (key, sign, label, icon) => ({ name: L(label), icon, note: `${r[key].value} / ${r[key].max}`, tell: L("TypeNumber"), run: change(key, sign, `${L(label)} · ${actor.name}`) });
  return [row("hp", -1, "HpLose", "less"), row("hp", 1, "HpGain", "more"), row("mp", -1, "MpLose", "mpless"), row("mp", 1, "MpGain", "mpmore")];
}

export function partySlot() {
  const key = "projectfu.optionActiveParty", party = game.actors.get(game.settings.settings.has(key) ? game.settings.get("projectfu", "optionActiveParty") : null) ?? game.actors.find((a) => a.type === "party" && a.visible);
  return { name: L("Party"), icon: "party", tell: L("PartyTell"), off: party ? null : L("NoParty"), run: () => party.sheet.render(true) };
}
