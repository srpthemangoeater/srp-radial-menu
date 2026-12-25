/** The studio: one window to choose the look and the button, with the menu to try on the right. */
import { ID, L } from "./pages.mjs";
import { DEFAULT_LOOK, PALETTES, PARTS, THEMES, TRIGGERS, cleanLook, colourOf, currentLook, paint, saveLook, triggerFor } from "./looks.mjs";
import { FOE, normalize } from "./colors.mjs";

const { ApplicationV2 } = foundry.applications.api;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const hex6 = (v) => normalize(v) ?? "#000000";

/** Pages to try the menu on: nothing in them touches the game. */
function demoPages(say) {
  const tell = (name) => () => say(L("Studio.Used", { name }));
  const fan = (names, icon, stay) => names.map((n) => ({ name: n, icon, stay, tell: L("Studio.DemoTell"), run: tell(n) }));
  const list = (names) => names.map((n, k) => ({ name: n, note: ["◆", "◆◆", "", "×2"][k % 4], tell: L("Studio.DemoTell"), run: tell(n) }));
  let lit = { Prone: true };
  const status = () => ["Off-Guard", "Prone", "Frightened", "Grabbed", "Slowed", "Stunned"].map((n) => ({ name: n, icon: "status", on: !!lit[n], stay: true, tell: L("Studio.DemoTell"), run: () => { lit = { ...lit, [n]: !lit[n] }; } }));
  return () => [{
    id: "action", name: L("Page.Action"), rim: L("Studio.Me"),
    slots: [
      { name: L("Strike"), icon: "attack", fan: true, sub: [...fan(["+15", "+11 MAP −4", "+7 MAP −8"], "strike1"), ...fan([L("Damage"), L("Critical")], "fight")] },
      { name: L("Spell"), icon: "spell", sub: list(["Bullhorn", "Guidance", "Sanctuary", "Dispel Magic", "Knock"]) },
      { name: L("Action"), icon: "skill", sub: list(["Battle Medicine", "Divine Wings", "Delay"]) },
      { name: L("Item"), icon: "item", sub: list(["Healing Potion", "Elixir", "Chalk"]) },
      { name: L("Act"), icon: "act", fan: true, sub: fan(["Basic", "Athletics", "Acrobatics", "Intimidation", "Deception", "Perception", "Knowledge", "Save"], "act") },
      { name: L("Token"), icon: "token", fan: true, sub: fan([L("HpLose"), L("HpGain"), L("Target"), L("Sheet")], "token") },
      { name: L("Status"), icon: "status", fan: true, sub: status() },
      { name: L("Effects"), icon: "effect", fan: true, sub: fan(["Senses", "Body", "Mind", "Dying"], "effect") },
    ],
  }, {
    id: "table", name: L("Page.Table"), rim: L("Studio.Me"),
    slots: [{ name: L("View"), icon: "view", sub: list(["Ping", "Measure"]) }, { name: L("Turn"), icon: "turn", run: tell(L("Turn")) }, { name: L("Party"), icon: "party", run: tell(L("Party")) }, null, null, null],
  }];
}

export class Studio extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "srm-studio", classes: ["srm-studio"], window: { title: "SRM.Studio.Title", icon: "fa-solid fa-circle-dot", resizable: true }, position: { width: 1120, height: 780 } };
  constructor(options) {
    super(options);
    this.draft = cleanLook(currentLook());
    this.forEveryone = false; this.free = game.settings.get(ID, "playersChoose"); this.who = "me"; this.advOpen = false;
  }
  get api() { return game.modules.get(ID).api; }

  async _renderHTML() {
    const d = this.draft, gm = game.user.isGM, th = d.theme, pal = d.palettes[th] ?? "default";
    const seg = (key, opts, cur) => `<div class="srm-seg">${opts.map(([v, label]) => `<button type="button" data-set="${key}" data-value="${v}" class="${String(cur) === String(v) ? "active" : ""}" aria-pressed="${String(cur) === String(v)}">${esc(label)}</button>`).join("")}</div>`;
    const group = (label, field, hint = "") => `<div class="form-group"><label>${label}</label><div class="form-fields">${field}</div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
    const range = (key, min, max, step, v) => `<input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${v}"><span class="range-value">${v}%</span>`;
    const col = colourOf(d, th, this.accent()), colors = paint(th, col.base, d.tint / 100, col.own), own = d.adv[th] ?? {};
    const strip = (c) => [c.fog, c.hot, c.deep, c.link, c.band ?? c.stone].map((x) => `<i style="background:${x}"></i>`).join("");
    const card = (id, name, c) => `<button type="button" class="srm-pal${pal === id ? " active" : ""}" data-palette="${id}" aria-pressed="${pal === id}"><span class="strip">${strip(c)}</span><span>${esc(name)}</span></button>`;
    const cards = [card("default", L("Studio.PalDefault"), paint(th, this.accent(), d.tint / 100)), ...PALETTES[th].map(([id, n, base, o]) => card(id, n, paint(th, base, d.tint / 100, o ?? {}))), card("custom", L("Studio.PalCustom"), paint(th, d.one, d.tint / 100))];
    const bound = game.keybindings.get(ID, "open")?.map((b) => b.key.replace(/^Key|^Digit/, "")).join(", "), keys = bound || L("Studio.NoKey"), opens = triggerFor(d, !!bound), locked = !gm && !game.settings.get(ID, "playersChoose");
    const el = document.createElement("div");
    el.className = "srm-studio-body";
    el.innerHTML = `
      <div class="controls standard-form">
        <fieldset><legend>${L("Studio.OpenWith")}</legend>
          ${group(L("Studio.Button"), `<select data-set="trigger">${TRIGGERS.map((t) => `<option value="${t}" ${d.trigger === t ? "selected" : ""}>${L(`Studio.Trigger.${t}`)}</option>`).join("")}</select>`)}
          ${d.trigger === "key" ? group(L("Studio.Key"), `<input type="text" readonly class="keycap" value="${esc(keys)}" title="${L("Studio.KeyHint")}">`) : ""}
          ${seg("hold", [[false, L("Studio.Click")], [true, L("Studio.Hold")]], d.hold)}</fieldset>
        <fieldset><legend>${L("Studio.Theme")}</legend>${seg("theme", Object.keys(THEMES).map((id) => [id, L(`Studio.ThemeName.${id}`)]), th)}</fieldset>
        <fieldset><legend>${L("Studio.Colour")}</legend>
          <div class="srm-pals">${cards.join("")}</div>
          ${pal === "custom" ? group(L("Studio.OneColour"), `<input type="color" data-set="one" value="${hex6(d.one)}"><input type="text" data-set="one" value="${esc(d.one)}">`) : ""}
          ${group(L("Studio.Tint"), range("tint", 0, 30, 1, d.tint))}
          <button type="button" class="srm-adv" data-action-adv aria-expanded="${this.advOpen}"><i class="fa-solid fa-caret-${this.advOpen ? "down" : "right"}"></i> ${L("Studio.Advanced")}<span>${Object.keys(own).length ? L("Studio.ByHand", { n: Object.keys(own).length }) : L("Studio.AllAuto")}</span></button>
          ${this.advOpen ? `<div class="srm-parts">${PARTS[th].map(([k, n]) => `<div class="srm-part"><input type="color" data-part="${k}" value="${hex6(colors[k])}"><span>${L(`Studio.Part.${n}`)}</span><em>${own[k] ? L("Studio.SetByHand") : L("Studio.Auto")}</em><button type="button" data-auto="${k}">${L("Studio.Auto")}</button></div>`).join("")}
            <div class="srm-row"><button type="button" data-allauto>${L("Studio.AllBack")}</button></div></div>` : ""}</fieldset>
        <fieldset><legend>${L("Studio.Picture")}</legend>
          ${seg("pic", [["theme", L("Studio.PicTheme")], ["none", L("Studio.PicNone")], ["image", L("Studio.PicImage")]], d.pic)}
          ${d.pic === "image" ? group(L("Studio.PicImage"), `<input type="text" data-set="picPath" value="${esc(d.picPath)}" placeholder="worlds/…/image.webp"><button type="button" data-browse class="icon fa-solid fa-file-import" title="${L("Studio.Browse")}"></button>`) : ""}
          ${group(L("Studio.Strength"), range("picStrength", 0, 100, 1, d.picStrength))}</fieldset>
        <fieldset><legend>${L("Studio.SizeMotion")}</legend>
          ${group(L("Settings.size"), range("size", 70, 140, 5, d.size))}
          ${group(L("Settings.motion"), `<select data-set="motion">${["on", "system", "off"].map((m) => `<option value="${m}" ${d.motion === m ? "selected" : ""}>${L(`Settings.motion${m[0].toUpperCase()}${m.slice(1)}`)}</option>`).join("")}</select>`)}</fieldset>
        ${gm ? `<fieldset><legend>${L("Studio.SaveFor")}</legend>${seg("everyone", [[false, L("Studio.JustMe")], [true, L("Studio.Everyone")]], this.forEveryone)}
          <div class="form-group"><label class="checkbox"><input type="checkbox" data-free ${this.free ? "checked" : ""}> ${L("Studio.PlayersChoose")}</label></div></fieldset>` : ""}
      </div>
      <div class="try">
        <div class="tabs">${seg("who", [["me", L("Studio.AsMe")], ["foe", L("Studio.AsFoe")]], this.who)}<button type="button" data-again><i class="fa-solid fa-rotate-right"></i> ${L("Studio.Again")}</button></div>
        <div class="srm-stage" tabindex="0"><p class="hint">${L("Studio.StageHint", { how: opens === "key" ? L("Studio.PressKey", { key: keys }) : L(`Studio.Trigger.${opens}`) })}</p><p class="said"></p></div>
        <footer class="form-footer"><button type="button" data-reset><i class="fa-solid fa-arrow-rotate-left"></i> ${L("Studio.Reset")}</button>${locked ? `<p class="hint">${L("Studio.Locked")}</p>` : ""}<button type="button" data-save ${locked ? "disabled" : ""}><i class="fa-solid fa-floppy-disk"></i> ${L("Studio.Save")}</button></footer>
      </div>`;
    return el;
  }
  _replaceHTML(result, content) { content.replaceChildren(result); }

  accent() { return this.who === "foe" ? FOE : this.api.accentNow(); }
  set(patch) { this.draft = cleanLook({ ...this.draft, ...patch }); this.render(); }

  _onRender() {
    const root = this.element, d = this.draft;
    const val = (el) => (el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value);
    root.querySelectorAll("[data-set]").forEach((el) => {
      if (el.tagName === "BUTTON") return el.addEventListener("click", () => {
        const key = el.dataset.set, v = el.dataset.value, value = v === "true" ? true : v === "false" ? false : v;
        if (key === "everyone") { this.forEveryone = value; return this.render(); }
        if (key === "who") { this.who = value; return this.render(); }
        this.set({ [key]: value });
      });
      const live = el.type === "range" || el.type === "color";
      el.addEventListener(live ? "input" : "change", () => {
        const key = el.dataset.set, value = val(el);
        if (live) { this.draft = cleanLook({ ...this.draft, [key]: value }); el.nextElementSibling?.tagName === "SPAN" && (el.nextElementSibling.textContent = `${value}%`); this.preview(true); }
        else this.set({ [key]: value });
      });
      if (live) el.addEventListener("change", () => this.render());
    });
    root.querySelectorAll("[data-palette]").forEach((el) => el.addEventListener("click", () => this.set({ palettes: { ...d.palettes, [d.theme]: el.dataset.palette } })));
    root.querySelectorAll("[data-part]").forEach((el) => {
      const put = () => { const n = this.draft; this.draft = cleanLook({ ...n, adv: { ...n.adv, [n.theme]: { ...(n.adv[n.theme] ?? {}), [el.dataset.part]: el.value } } }); this.preview(true); };
      el.addEventListener("input", put); el.addEventListener("change", () => this.render());
    });
    root.querySelectorAll("[data-auto]").forEach((el) => el.addEventListener("click", () => { const own = { ...(d.adv[d.theme] ?? {}) }; delete own[el.dataset.auto]; this.set({ adv: { ...d.adv, [d.theme]: own } }); }));
    root.querySelector("[data-allauto]")?.addEventListener("click", () => this.set({ adv: { ...d.adv, [d.theme]: {} } }));
    root.querySelector("[data-action-adv]")?.addEventListener("click", () => { this.advOpen = !this.advOpen; this.render(); });
    root.querySelector("[data-free]")?.addEventListener("change", (e) => { this.free = e.target.checked; });
    root.querySelector("[data-browse]")?.addEventListener("click", () => new foundry.applications.apps.FilePicker.implementation({ type: "image", current: d.picPath, callback: (path) => this.set({ picPath: path }) }).render(true));
    root.querySelector(".keycap")?.addEventListener("keydown", async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!e.code || e.code === "Escape" || /Shift|Control|Alt|Meta/.test(e.code)) return;
      await game.keybindings.set(ID, "open", [{ key: e.code, modifiers: [] }]); this.render();
    });
    root.querySelector("[data-again]")?.addEventListener("click", () => this.preview(false));
    root.querySelector("[data-reset]")?.addEventListener("click", () => { this.draft = cleanLook({ ...DEFAULT_LOOK, trigger: d.trigger, hold: d.hold }); this.render(); });
    root.querySelector("[data-save]")?.addEventListener("click", async () => {
      await saveLook(this.draft, this.forEveryone);
      if (game.user.isGM) await game.settings.set(ID, "playersChoose", this.free);
      ui.notifications.info(L(this.forEveryone ? "Studio.SavedAll" : "Studio.Saved")); this.close();
    });
    // the stage: the chosen button opens the menu where it is pressed
    const stage = root.querySelector(".srm-stage");
    stage.addEventListener("contextmenu", (e) => e.preventDefault());
    stage.addEventListener("pointerdown", (e) => { if (this.api.fires(e, this.draft)) { e.preventDefault(); this.preview(false, e.clientX, e.clientY, e.button); } });
    stage.addEventListener("keydown", (e) => { if (d.trigger === "key" && game.keybindings.get(ID, "open")?.some((b) => b.key === e.code)) { e.preventDefault(); this.preview(false); } });
    requestAnimationFrame(() => this.preview(true));
  }
  /** Open the menu over the stage with the look being made. still: no opening animation (a value changed). */
  preview(still, x, y, button) {
    const stage = this.element?.querySelector(".srm-stage"); if (!stage) return;
    const r = stage.getBoundingClientRect();
    if (r.width < 80 || r.height < 80) { clearTimeout(this.wait); this.wait = setTimeout(() => this.preview(still, x, y, button), 120); return; }
    this.pages ??= demoPages((text) => { const said = this.element?.querySelector(".srm-stage .said"); if (said) said.textContent = text; });
    this.api.preview({ x: x ?? r.left + r.width / 2, y: y ?? r.top + r.height / 2 - 20, look: this.draft, accent: this.accent(), pages: this.pages, still, button });
  }
  async close(options) { this.api.endPreview(); return super.close(options); }
}
