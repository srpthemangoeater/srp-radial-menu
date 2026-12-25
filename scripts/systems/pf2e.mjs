/** Pathfinder 2e (pf2e 8.x): strikes with their MAP, spells from the spellcasting entries, actions, skill actions. Everything runs through the system's own rolls and cards. */
import { L, askNumber, brief } from "../pages.mjs";

const T = (key) => (key ? game.i18n.localize(key) : "");
const sign = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `${n}`);
const named = (a, b) => a.name.localeCompare(b.name);
const listed = (slot, sub, none) => (sub.length ? { ...slot, sub } : { ...slot, off: none });

export async function setup() {}

export const canAct = (actor) => !!actor?.isOfType?.("character", "npc");
export const fights = canAct;
/** Items on a MACRO slot: used like the system's own item macros (actions and feats post their card, frequency included). */
export const useItem = (item) => (item.isOfType("consumable") ? item.consume() : game.pf2e.rollItemMacro(item.uuid));

/** "◆◆", "reaction", "free" from an action cost. */
function cost(item) {
  const t = item.system.actionType?.value ?? item.system.time?.value, n = item.system.actions?.value;
  if (t === "reaction") return L("Reaction");
  if (t === "free") return L("Free");
  if (n) return "◆".repeat(n);
  return /^[123]$/.test(t ?? "") ? "◆".repeat(+t) : t ?? "";
}
/** "1/1" when it has a frequency, and a warning when it is used up. */
function frequency(item) {
  const f = item.system.frequency;
  return f?.max ? { note: `${f.value ?? 0}/${f.max}`, warn: (f.value ?? 0) < 1 ? L("NoUses", { name: item.name }) : null } : {};
}

/* ---- spells: every castable one, from each spellcasting entry ---- */
const ordinal = (rank) => (rank ? L("Rank", { n: rank }) : L("Cantrip"));
/**
 * The ranks a spell can be cast at from a spontaneous or flexible entry, the way pf2e's own sheet lists them: its own rank,
 * and a signature spell also at every rank from its base up that has slots. A flexible caster casts only what is in the
 * day's collection, which pf2e marks as signature too.
 */
export function ranksOf(spell, entry) {
  const signature = !!spell.system.location?.signature, own = spell.rank;
  if (!signature) return entry.isFlexible ? [] : [own];
  const open = Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => n >= spell.baseRank && entry.system.slots?.[`slot${n}`]?.max > 0);
  return entry.isFlexible || open.includes(own) ? open : [own, ...open].sort((a, b) => a - b);
}
function spells(actor, go) {
  const out = [], focus = actor.system.resources?.focus;
  for (const entry of actor.spellcasting?.contents ?? []) {
    if (entry.isRitual || entry.category === "items" || !entry.spells) continue;
    const cast = (spell, rank, slotId) => () => go(() => entry.cast(spell, { rank, slotId }), true);
    const tell = (s) => brief(s.system.description?.value);
    if (entry.isPrepared && !entry.isFlexible) {
      for (const [key, slot] of Object.entries(entry.system.slots ?? {})) {
        const rank = Number(key.replace("slot", ""));
        (slot.prepared ?? []).forEach((p, i) => {
          const s = p.id && entry.spells.get(p.id); if (!s) return;
          if (s.isCantrip || rank === 0) return out.push({ name: s.name, rank: 0, note: ordinal(0), tell: tell(s), run: cast(s, s.rank, i) });
          out.push({ name: s.name, rank, note: ordinal(rank), tell: tell(s), warn: p.expended ? L("Expended", { name: s.name }) : null, run: cast(s, rank, i) });
        });
      }
      continue;
    }
    for (const s of entry.spells.contents) {
      const rank = s.isCantrip ? 0 : s.rank, base = { name: s.name, rank, note: ordinal(rank), tell: tell(s), run: cast(s, rank) };
      if (s.isCantrip || s.atWill) { out.push(base); continue; }
      if (entry.isFocusPool || s.isFocusSpell) { out.push({ ...base, note: L("Focus"), warn: (focus?.value ?? 0) < 1 ? L("NoFocus") : null }); continue; }
      if (entry.isInnate) { const u = s.system.location?.uses; out.push({ ...base, note: u?.max ? `${ordinal(rank)} · ${u.value}/${u.max}` : base.note, warn: u?.max && u.value < 1 ? L("NoUses", { name: s.name }) : null }); continue; }
      for (const n of ranksOf(s, entry)) {
        const slot = entry.system.slots?.[`slot${n}`];
        out.push({ ...base, rank: n, note: slot?.max ? `${ordinal(n)} · ${slot.value}/${slot.max}` : ordinal(n), warn: slot?.max && slot.value < 1 ? L("NoSlots", { level: ordinal(n) }) : null, run: cast(s, n) });
      }
    }
  }
  return out.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

/**
 * Why there are no strikes. pf2e builds none at all when one item breaks its data preparation;
 * the usual cause is a property rune the weapon list does not know (an armour rune put on a weapon).
 */
function strikesMissing(actor) {
  if (Array.isArray(actor.system.actions)) return L("NoWeapon");
  // pf2e names every weapon property rune under PF2E.WeaponPropertyRune.<slug>; one without a name there is not a weapon rune
  const known = (r) => game.i18n.has(`PF2E.WeaponPropertyRune.${r}.Name`);
  for (const w of actor.itemTypes.weapon) {
    const bad = (w.system.runes?.property ?? []).find((r) => r && !known(r));
    if (bad) return L("BadRune", { item: w.name, rune: bad });
  }
  return L("StrikesBroken", { name: actor.name });
}

/** ACTION. `go` runs something after the clicked token has been made the target. */
export function actionPage({ actor, rim }, go, extra) {
  // a strike opens its own ring: the three attacks with their MAP, then damage and critical
  const strikes = (actor.system.actions ?? []).filter((s) => s.type === "strike" && s.visible !== false).map((s) => {
    const wield = s.ready === false ? L("NotHeld", { name: s.label }) : null;
    return { name: s.label, img: s.item?.img, note: s.variants?.[0]?.label ?? "", tell: s.variants?.map((v) => v.label).join(" / "), warn: wield, sub: [
      ...(s.variants ?? []).map((v, k) => {
        const bonus = v.label.replace(/\s*\(.*\)/, ""), map = Number(v.label.match(/-\s*(\d+)\s*\)/)?.[1] ?? 0);
        return { name: L(`Strike${k + 1}`), short: map ? `${bonus} MAP −${map}` : `${bonus} ${L("NoMap")}`, icon: `strike${k + 1}`, note: map ? `${bonus} (MAP −${map})` : bonus,
          tell: map ? L("MapTell", { n: L(`Nth${k + 1}`), map }) : L("FirstTell"), warn: wield, run: () => go(() => v.roll({}), true) };
      }),
      { name: L("Damage"), icon: "fight", tell: L("DamageTell"), run: () => go(() => s.damage?.({}), true) },
      { name: L("Critical"), icon: "boon", tell: L("CriticalTell"), run: () => go(() => s.critical?.({}), true) },
    ] };
  });
  const acts = [...actor.itemTypes.action, ...actor.itemTypes.feat].filter((i) => !["passive", undefined].includes(i.system.actionType?.value)).sort(named)
    .map((i) => { const c = cost(i), f = frequency(i); return { name: i.name, tell: brief(i.system.description?.value), note: [c, f.note].filter(Boolean).join(" · "), warn: f.warn, run: () => go(() => game.pf2e.rollItemMacro(i.uuid), true) }; });
  const items = actor.itemTypes.consumable.filter((i) => !["ammo"].includes(i.category)).sort(named).map((i) => {
    const q = i.quantity ?? 1, u = i.uses;
    return { name: i.name, note: `×${q}${u?.max > 1 ? ` · ${u.value}/${u.max}` : ""}`, tell: brief(i.system.description?.value), warn: q < 1 ? L("NoneLeft", { name: i.name }) : null, run: () => go(() => i.consume(), true) };
  });
  return {
    id: "action", name: L("Page.Action"), rim,
    slots: [
      listed({ name: L("Strike"), icon: "attack", fan: true }, strikes, strikesMissing(actor)),
      listed({ name: L("Spell"), icon: "spell" }, spells(actor, go), L("NoSpell")),
      listed({ name: L("Action"), icon: "skill" }, acts, L("NoFeature")),
      listed({ name: L("Item"), icon: "item" }, items, L("NoItem")),
      actSlot(actor, go),
      extra.token, extra.status, extra.effects,
    ],
  };
}

/* ---- skill actions, skills, saves, perception, recovery ---- */
/**
 * The Act ring, by skill like PF2e Convenient Actions: each skill opens its check and its actions.
 * [label key or skill slug, icon, skills rolled as plain checks, actions]
 */
const ACT = [
  ["Basic", "stride", [], ["stride", "step", "stand", "take-cover", "drop-prone", "interact", "aid", "point-out", "ready", "delay", "sustain", "release"]],
  ["athletics", "athletics", ["athletics"], ["trip", "grapple", "shove", "disarm", "reposition", "force-open", "climb", "swim", "high-jump", "long-jump"]],
  ["acrobatics", "acrobatics", ["acrobatics"], ["tumble-through", "balance", "escape", "maneuver-in-flight", "squeeze", "grab-an-edge", "arrest-a-fall"]],
  ["intimidation", "demoralize", ["intimidation"], ["demoralize", "coerce"]],
  ["deception", "lie", ["deception"], ["feint", "create-a-diversion", "lie", "impersonate"]],
  ["diplomacy", "request", ["diplomacy"], ["request", "make-an-impression", "gather-information", "encouraging-words"]],
  ["stealth", "hide", ["stealth"], ["hide", "sneak", "avoid-notice", "conceal-an-object"]],
  ["thievery", "pick-a-lock", ["thievery"], ["steal", "palm-an-object", "disable-device", "pick-a-lock"]],
  ["medicine", "medicine", ["medicine"], ["administer-first-aid", "treat-wounds", "treat-poison", "treat-disease"]],
  ["Perception", "seek", [], ["seek", "sense-motive"]],
  ["Knowledge", "recall-knowledge", ["arcana", "crafting", "occultism", "religion", "society", "lore"], ["recall-knowledge", "identify-magic", "identify-alchemy", "decipher-writing", "learn-a-spell"]],
  ["OtherSkills", "nature", ["nature", "survival", "performance"], ["command-an-animal", "track", "sense-direction", "subsist"]],
];
/** Actions that need the skill trained (the list PF2e Convenient Actions uses). */
const TRAINED = new Set(["maneuver-in-flight", "squeeze", "decipher-writing", "identify-magic", "learn-a-spell", "disarm", "disable-device", "feint", "treat-disease", "treat-poison", "treat-wounds", "create-forgery", "track", "pick-a-lock"]);
/** Actions that take the skill they are opened from; others choose their own (Escape takes the best). */
const OWN_SKILL = new Set(["recall-knowledge", "identify-magic", "decipher-writing", "learn-a-spell"]);
function actSlot(actor, go) {
  const skills = Object.values(actor.skills ?? {}).filter((s) => s.slug), skill = (slug) => actor.skills?.[slug];
  const check = (s) => ({ name: L("CheckOf", { skill: s.label }), short: s.label, icon: "d20", note: sign(s.mod), tell: L("SkillCheckTell"), run: () => go(() => s.roll()) });
  /** One entry per action; an action with a few ways to do it (Create a Diversion) gets one entry for each. */
  const actions = (slug) => {
    const a = game.pf2e.actions.get(slug); if (!a) return [];
    const base = { icon: slug, note: a.cost === "reaction" ? L("Reaction") : a.cost === "free" ? L("Free") : a.cost ? "◆".repeat(a.cost) : "", tell: brief(T(a.description), 90) };
    // untrained: printed faint with the reason, still usable (a feat may allow it)
    const stats = [a.statistic].flat().filter((x) => x && actor.skills?.[x]);
    if (TRAINED.has(slug) && actor.isOfType("character") && stats.length && stats.every((x) => (actor.skills[x].rank ?? 0) < 1)) base.warn = L("NeedTrained", { skill: stats.map((x) => actor.skills[x].label).join(" / ") });
    const aim = ["attack"].some((t) => a.traits?.includes(t)) || ["demoralize", "feint", "create-a-diversion", "seek", "sense-motive", "request", "coerce", "steal", "palm-an-object", "administer-first-aid", "treat-poison", "treat-disease", "command-an-animal", "recall-knowledge"].includes(slug);
    const vs = a.variants?.size ? [...a.variants] : [];
    if (vs.length > 1 && vs.length <= 3) return vs.map((v) => ({ ...base, name: `${T(a.name)}: ${T(v.name)}`, short: T(v.name), run: () => go(() => v.use({ actors: [actor] }), aim) }));
    return [{ ...base, name: T(a.name), run: () => go(() => a.use({ actors: [actor] }), aim) }];
  };
  const groups = ACT.map(([key, icon, rolls, slugs]) => {
    const own = skill(key), checks = rolls.flatMap((r) => (r === "lore" ? skills.filter((s) => s.lore) : [skill(r)])).filter(Boolean);
    const sub = [...checks.map(check), ...(key === "Perception" && actor.perception ? [{ name: L("CheckOf", { skill: actor.perception.label }), short: actor.perception.label, icon: "d20", note: sign(actor.perception.mod), tell: L("PerceptionTell"), run: () => go(() => actor.perception.roll()) }, ...(actor.initiative ? [{ name: L("Initiative"), icon: "turn", tell: L("InitiativeTell"), run: () => go(() => actor.initiative.roll()) }] : [])] : []), ...slugs.flatMap(actions)];
    const name = own?.label ?? L(key), mod = own?.mod ?? (key === "Perception" ? actor.perception?.mod : null);
    return sub.length ? { name, icon, note: mod != null ? sign(mod) : "", tell: sub.map((x) => x.short ?? x.name).join(", "), sub } : null;
  }).filter(Boolean);
  const dying = actor.getCondition?.("dying")?.value ?? 0;
  const saves = [...Object.values(actor.saves ?? {}).map((s) => ({ name: s.label, icon: "guard", note: sign(s.mod), run: () => go(() => s.roll()) })),
    { name: L("Recovery"), short: L("RecoveryShort"), icon: "trouble", tell: L("RecoveryTell"), off: dying ? null : L("RecoveryOff", { name: actor.name }), run: () => go(() => actor.rollRecovery()) }];
  return { name: L("Act"), icon: "act", fan: true, sub: [...groups, { name: L("Save"), icon: "guard", tell: L("SaveTell"), sub: saves }] };
}

/* ---- conditions: the everyday ones, and the rest in groups; ones with a value go up and down ---- */
const CONDITIONS = ["off-guard", "prone", "frightened", "grabbed", "restrained", "sickened", "slowed", "stunned", "unconscious"];
const GROUPS = [
  ["Senses", "view", ["blinded", "dazzled", "deafened", "concealed", "hidden", "invisible", "undetected", "unnoticed", "observed"]],
  ["Body", "down", ["clumsy", "drained", "enfeebled", "stupefied", "fatigued", "immobilized", "paralyzed", "petrified", "quickened"]],
  ["Mind", "study", ["confused", "controlled", "fascinated", "fleeing"]],
  ["Dying", "trouble", ["dying", "wounded", "doomed"]],
];
/** Not for the menu: attitudes, conditions that need data, and ones only the system sets. */
const SKIP = ["persistent-damage", "friendly", "helpful", "hostile", "indifferent", "unfriendly", "broken", "encumbered", "cursebound", "malevolence"];
const valueOf = (a, slug) => a.getCondition?.(slug)?.value ?? (a.hasCondition?.(slug) ? 1 : 0);
const valued = (slug) => !!CONFIG.PF2E.conditionTypes?.[slug]?.value || ["clumsy", "doomed", "drained", "dying", "enfeebled", "frightened", "sickened", "slowed", "stunned", "stupefied", "wounded"].includes(slug);

/** actors: everyone it is put on (the clicked token, or the whole selection when it is part of one). Only those the user owns. */
export function statusSlots(actors) {
  const mine = actors.filter((a) => canAct(a) && a.isOwner), name = mine.length > 1 ? L("Many", { n: mine.length }) : (mine[0] ?? actors[0])?.name ?? "";
  const blank = (key, icon) => ({ name: L(key), icon, off: actors.length ? L("NotYours", { name }) : L("NoActor") });
  if (!mine.length) return { status: blank("Status", "status"), effects: blank("Effects", "effect") };
  const set = async (slug, want) => { for (const a of mine) if (a.hasCondition(slug) !== want) await a.toggleCondition(slug, { active: want }); };
  const up = async (slug) => { for (const a of mine) await a.increaseCondition(slug); };
  const down = async (slug) => { for (const a of mine) if (a.hasCondition(slug)) await a.decreaseCondition(slug); };
  const effects = Object.values(CONFIG.statusEffects).filter((e) => e.id && e.img && !SKIP.includes(e.id) && CONFIG.PF2E.conditionTypes?.[e.id] !== undefined);
  const entry = (e) => {
    const text = T(e.name);
    if (valued(e.id)) {
      const lvl = Math.max(...mine.map((a) => valueOf(a, e.id)));
      return { name: text, img: e.img, on: lvl > 0, note: lvl ? `${lvl}` : "", stay: true, tell: L("LevelTell", { status: text, name }), run: () => up(e.id), less: lvl > 0 ? () => down(e.id) : null };
    }
    const on = mine.every((a) => a.hasCondition(e.id));
    return { name: text, img: e.img, on, stay: true, tell: L(on ? "StatusOff" : "StatusOn", { status: text, name }), run: () => set(e.id, !mine.every((a) => a.hasCondition(e.id))) };
  };
  const by = (ids) => ids.map((id) => effects.find((e) => e.id === id)).filter(Boolean);
  const rest = effects.filter((e) => ![...CONDITIONS, ...GROUPS.flatMap((g) => g[2])].includes(e.id)), has = CONDITIONS.some((id) => mine.some((a) => a.hasCondition(id)));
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

/** HP through the system (temporary HP first, dying and wounded handled by it), and temporary HP. */
export function resourceEntries(actor) {
  if (!canAct(actor) || !actor.isOwner || !actor.system.attributes?.hp) return [];
  const hp = actor.system.attributes.hp, note = `${hp.value} / ${hp.max}${hp.temp ? ` +${hp.temp}` : ""}`, token = () => actor.getActiveTokens(false, true)[0] ?? actor.prototypeToken;
  const ask = (key, fn) => async () => { const n = await askNumber(`${L(key)} · ${actor.name}`, "HP"); if (n) await fn(n); };
  return [
    { name: L("HpLose"), icon: "less", note, tell: L("TypeNumber"), run: ask("HpLose", (n) => actor.applyDamage({ damage: n, token: token(), final: true })) },
    { name: L("HpGain"), icon: "more", note, tell: L("TypeNumber"), run: ask("HpGain", (n) => actor.applyDamage({ damage: -n, token: token(), final: true })) },
    { name: L("TempHp"), icon: "guard", note: hp.temp ? `+${hp.temp}` : "", tell: L("TempHpTell"), run: ask("TempHp", (n) => (n > (hp.temp ?? 0) ? actor.update({ "system.attributes.hp.temp": n }) : null)) },
  ];
}

export function partySlot() {
  const party = game.actors.party;
  return { name: L("Party"), icon: "party", tell: L("PartyTell"), off: party ? null : L("NoParty"), run: () => party.sheet.render(true) };
}
