/** D&D 5e (dnd5e 6.x): what a creature can do, read from its sheet and run through the system's own dialogs and cards. */
import { L, askNumber, brief } from "../pages.mjs";

const DND = () => CONFIG.DND5E, T = (key) => (key ? game.i18n.localize(key) : "");
const label = (x) => T(x?.label ?? x);
const sign = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `${n}`);

export async function setup() {}

export const canAct = (actor) => ["character", "npc"].includes(actor?.type);
export const fights = canAct;
/** Items on a MACRO slot are used like on the sheet. */
export const useItem = (item) => item.use();

const named = (a, b) => a.name.localeCompare(b.name);
const listed = (slot, sub, none) => (sub.length ? { ...slot, sub } : { ...slot, off: none });
const uses = (item) => { const u = item.system.uses; return u?.max ? { value: u.value, max: u.max } : null; };

/** "2/3" when it has uses, and a warning when they are gone. Using it stays possible: the system has the last word. */
function used(item) {
  const u = uses(item);
  if (item.isOnCooldown) return { note: L("Recharge"), warn: L("Recharging", { name: item.name }) };
  if (!u) return { note: item.labels?.activation ?? "" };
  return { note: `${u.value}/${u.max}`, warn: u.value < 1 ? L("NoUses", { name: item.name }) : null };
}

function weapon(item) {
  const hit = item.labels?.modifier ?? item.labels?.attacks?.[0]?.modifier, dmg = item.labels?.damages?.[0]?.label;
  return { name: item.name, note: hit != null && hit !== "" ? `${sign(Number.parseInt(hit) || 0)}` : "", tell: dmg ?? brief(item.system.description?.value) };
}

/** A spell with slots: a warning when no slot of its level or higher is left. */
function spell(actor, item) {
  const lvl = item.system.level ?? 0, out = { name: item.name, note: T(DND().spellLevels[lvl]), tell: brief(item.system.description?.value) };
  if (lvl > 0 && item.system.canScale) {
    const left = Object.values(actor.system.spells ?? {}).some((s) => (s.level ?? 0) >= lvl && s.max > 0 && s.value > 0);
    if (!left) out.warn = L("NoSlots", { level: out.note });
  }
  const u = uses(item); if (u) { out.note = `${out.note} · ${u.value}/${u.max}`; if (u.value < 1) out.warn = L("NoUses", { name: item.name }); }
  return out;
}
/** Spells that can be cast now: cantrips, prepared ones, and ones that need no preparing. */
const castable = (item) => (item.system.level ?? 0) === 0 || !item.system.canPrepare || item.system.prepared > 0;

/** ACTION. `go` runs something after the clicked token has been made the target. */
export function actionPage({ actor, rim }, go, extra) {
  const use = (item, aim) => () => go(() => item.use(), aim), of = (type) => actor.itemTypes[type] ?? [], npc = actor.type === "npc";
  const weapons = of("weapon").filter((i) => npc || i.system.equipped).sort(named).map((i) => ({ ...weapon(i), run: use(i, true) }));
  const spells = of("spell").filter(castable).sort((a, b) => (a.system.level - b.system.level) || named(a, b)).map((i) => ({ ...spell(actor, i), run: use(i, true) }));
  const feats = of("feat").filter((i) => i.isActive && i.system.activities?.size).sort(named).map((i) => ({ name: i.name, tell: brief(i.system.description?.value), ...used(i), run: use(i, true) }));
  const items = of("consumable").filter((i) => i.system.activities?.size).sort(named).map((i) => {
    const q = i.system.quantity ?? 1;
    return { name: i.name, note: `×${q}`, tell: brief(i.system.description?.value), warn: q < 1 ? L("NoneLeft", { name: i.name }) : null, run: use(i, true) };
  });
  return {
    id: "action", name: L("Page.Action"), rim,
    slots: [
      listed({ name: L("Attack"), icon: "attack" }, weapons, L("NoWeapon")),
      listed({ name: L("Spell"), icon: "spell" }, spells, L("NoSpell")),
      listed({ name: L("Feature"), icon: "skill" }, feats, L("NoFeature")),
      listed({ name: L("Item"), icon: "item" }, items, L("NoItem")),
      actSlot(actor, go),
      extra.token, extra.status, extra.effects,
    ],
  };
}

/* ---- checks, saves, skills, initiative, rests ---- */
/** Skills by what they lean on, so no ring holds all eighteen. */
const SKILL_GROUPS = [["SkillBody", "attack", ["str", "dex"]], ["SkillMind", "study", ["int"]], ["SkillSense", "view", ["wis"]], ["SkillSocial", "party", ["cha"]]];
function actSlot(actor, go) {
  const sys = actor.system, abilities = Object.entries(DND().abilities).filter(([k]) => sys.abilities?.[k]);
  const ability = (k, c) => ({ name: label(c), icon: "check", short: T(c.abbreviation).toUpperCase(), note: sign(sys.abilities[k].mod), run: () => go(() => actor.rollAbilityCheck({ ability: k })) });
  const save = (k, c) => ({ name: label(c), icon: "guard", short: T(c.abbreviation).toUpperCase(), note: sign(sys.abilities[k].save?.value ?? sys.abilities[k].mod), run: () => go(() => actor.rollSavingThrow({ ability: k })) });
  const skills = Object.entries(DND().skills).filter(([k]) => sys.skills?.[k]).map(([k, c]) => ({ k, c, ab: sys.skills[k].ability ?? c.ability }));
  const group = ([key, icon, abs]) => {
    const sub = skills.filter((s) => abs.includes(s.ab)).sort((a, b) => label(a.c).localeCompare(label(b.c)))
      .map(({ k, c }) => ({ name: label(c), icon, note: sign(sys.skills[k].total ?? sys.skills[k].mod), run: () => go(() => actor.rollSkill({ skill: k })) }));
    return sub.length ? { name: L(key), icon, tell: sub.map((s) => s.name).join(", "), sub } : null;
  };
  const hp = sys.attributes?.hp, dying = hp && hp.value <= 0, pc = actor.type === "character";
  return { name: L("Act"), icon: "act", fan: true, sub: [
    { name: L("Check"), icon: "check", tell: L("CheckTell"), sub: abilities.map(([k, c]) => ability(k, c)) },
    { name: L("Save"), icon: "guard", tell: L("SaveTell"), sub: abilities.map(([k, c]) => save(k, c)) },
    ...SKILL_GROUPS.map(group).filter(Boolean),
    { name: L("Initiative"), icon: "turn", note: sign(sys.attributes?.init?.total ?? 0), tell: L("InitiativeTell"), run: () => go(() => actor.rollInitiativeDialog()) },
    ...(pc ? [{ name: L("DeathSave"), short: L("Death"), icon: "trouble", tell: L("DeathSaveTell"), off: dying ? null : L("DeathSaveOff", { name: actor.name }), run: () => go(() => actor.rollDeathSave()) }] : []),
    { name: L("ShortRest"), short: L("Short"), icon: "dusk", tell: L("ShortRestTell"), run: () => go(() => actor.shortRest()) },
    { name: L("LongRest"), short: L("Long"), icon: "night", tell: L("LongRestTell"), run: () => go(() => actor.longRest()) },
  ] };
}

/* ---- conditions: the everyday ones, and the rest in groups ---- */
const CONDITIONS = ["prone", "grappled", "restrained", "frightened", "poisoned", "blinded", "stunned", "unconscious"];
/** Everything else, one step deeper. What the system (or a module) adds later lands in Other. */
const GROUPS = [
  ["Conditions", "trouble", ["charmed", "deafened", "incapacitated", "invisible", "paralyzed", "petrified", "exhaustion"]],
  ["Fighting", "guard", ["concentrating", "dodging", "hiding", "marked", "surprised", "coverHalf", "coverThreeQuarters", "coverTotal"]],
  ["Moving", "up", ["flying", "hovering", "burrowing", "ethereal"]],
  ["Harm", "down", ["bleeding", "burning", "cursed", "diseased", "silenced", "sleeping", "falling", "suffocation"]],
];
const levels = (id) => Number.isFinite(DND().conditionTypes[id]?.levels);
const levelOf = (actor, id) => (id === "exhaustion" ? actor.system.attributes?.exhaustion ?? 0 : actor.effects.get(dnd5e.utils.staticID(`dnd5e${id}`))?.system?.level ?? 0);

/** actors: everyone it is put on (the clicked token, or the whole selection when it is part of one). Only those the user owns. */
export function statusSlots(actors) {
  const mine = actors.filter((a) => canAct(a) && a.isOwner), name = mine.length > 1 ? L("Many", { n: mine.length }) : (mine[0] ?? actors[0])?.name ?? "";
  const blank = (key, icon) => ({ name: L(key), icon, off: actors.length ? L("NotYours", { name }) : L("NoActor") });
  if (!mine.length) return { status: blank("Status", "status"), effects: blank("Effects", "effect") };
  const set = async (id, want) => { for (const a of mine) if (a.statuses.has(id) !== want) await a.toggleStatusEffect(id, { active: want }); };
  // a condition with levels (exhaustion): a click adds one, right click takes one off
  const step = async (id, by) => { for (const a of mine) if (by > 0 || a.statuses.has(id)) await a.toggleStatusEffect(id, { levels: by }); };
  const entry = (e) => {
    const on = mine.every((a) => a.statuses.has(e.id)), text = T(e.name);
    if (levels(e.id)) {
      const lvl = Math.max(...mine.map((a) => levelOf(a, e.id))), max = DND().conditionTypes[e.id].levels;
      return { name: text, img: e.img, on: lvl > 0, note: lvl ? `${lvl}/${max}` : "", stay: true, tell: L("LevelTell", { status: text, name }), off: lvl >= max ? L("LevelMax", { status: text }) : null, run: () => step(e.id, 1), less: lvl > 0 ? () => step(e.id, -1) : null };
    }
    return { name: text, img: e.img, on, stay: true, tell: L(on ? "StatusOff" : "StatusOn", { status: text, name }), run: () => set(e.id, !mine.every((a) => a.statuses.has(e.id))) };
  };
  const all = CONFIG.statusEffects.filter((e) => e.id && e.img && e.hud !== false), by = (ids) => ids.map((id) => all.find((e) => e.id === id)).filter(Boolean);
  const rest = all.filter((e) => ![...CONDITIONS, ...GROUPS.flatMap((g) => g[2])].includes(e.id)), has = CONDITIONS.some((id) => mine.some((a) => a.statuses.has(id)));
  const clear = { name: L("ClearAll"), short: L("Clear"), icon: "clear", stay: true, tell: L("ClearTell", { name }), off: has ? null : L("ClearOff", { name }), run: async () => { for (const id of CONDITIONS) await set(id, false); } };
  const groups = [...GROUPS.map(([key, icon, ids]) => [key, icon, by(ids)]), ["Other", "effect", rest]].filter(([, , list]) => list.length).map(([key, icon, list]) => {
    const sub = list.map(entry), active = sub.filter((e) => e.on).map((e) => (e.note ? `${e.name} ${e.note}` : e.name));
    return { name: L(key), icon, on: active.length > 0, note: active.join(", "), tell: list.map((e) => T(e.name)).join(", "), sub };
  });
  return {
    status: { name: L("Status"), icon: "status", fan: true, sub: [...by(CONDITIONS).map(entry), clear] },
    effects: { name: L("Effects"), icon: "effect", fan: true, sub: groups },
  };
}

/** HP and temporary HP by hand, through the system (temporary HP soaks damage first). */
export function resourceEntries(actor) {
  if (!canAct(actor) || !actor.isOwner || !actor.system.attributes?.hp) return [];
  const hp = actor.system.attributes.hp, note = `${hp.value} / ${hp.max}${hp.temp ? ` +${hp.temp}` : ""}`;
  const ask = (key, fn) => async () => { const n = await askNumber(`${L(key)} · ${actor.name}`, "HP"); if (n) await fn(n); };
  return [
    { name: L("HpLose"), icon: "less", note, tell: L("TypeNumber"), run: ask("HpLose", (n) => actor.applyDamage(n)) },
    { name: L("HpGain"), icon: "more", note, tell: L("TypeNumber"), run: ask("HpGain", (n) => actor.applyDamage(-n)) },
    { name: L("TempHp"), icon: "guard", note: hp.temp ? `+${hp.temp}` : "", tell: L("TempHpTell"), run: ask("TempHp", (n) => actor.applyTempHP(n)) },
  ];
}

export function partySlot() {
  const party = game.actors.party ?? game.actors.find((a) => a.type === "group" && a.visible);
  return { name: L("Party"), icon: "party", tell: L("PartyTell"), off: party ? null : L("NoParty"), run: () => party.sheet.render(true) };
}
