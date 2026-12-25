/**
 * Sang des jetons : le MJ suit leurs points de vie. Une perte fait gicler le sang à l'opposé du
 * coup ; sous la moitié, le jeton saigne en marchant (et trouble l'eau qu'il traverse) ; à zéro, une
 * flaque s'étend sous lui ; qui marche dans une flaque fraîche laisse des empreintes. Tout le reste
 * (où ça coule, ce que le sol boit) vient du relief : liquid-layer.js.
 */
import { MODULE_ID } from "./constants.js";
import { MAT } from "./relief.js";
import { BLOODS, POURABLE } from "./liquid.js";
import { emitLiquid, setBleeder, bleeders, bloodUnder, liquidScene, isActiveGM, toggleRelief } from "./liquid-layer.js";

const t = (k) => game.i18n.localize(`CADASTRE.Blood.${k}`);
const setting = (key) => game.settings.get(MODULE_ID, key);
/** Points de vie connus : id du jeton → { v, max }. */
const known = new Map();

/* ---------- lecture des fiches ---------- */

const asPair = (o) => {
  if (o && typeof o === "object" && Number.isFinite(Number(o.value)) && o.value !== null) return { v: Number(o.value), max: Number(o.max) || 0 };
  return typeof o === "number" ? { v: o, max: 0 } : null;
};

/**
 * Vie d'un jeton, en part restante (0..1). path : attribut choisi dans les réglages, sinon les
 * endroits habituels, puis la première barre ; counter : cet attribut compte les blessures (il
 * monte). Sans rien de tout cela, seul l'état « vaincu » compte.
 */
export function lifeOf(doc, path = "", counter = false) {
  const actor = doc.actor, get = (p) => foundry.utils.getProperty(actor ?? {}, p);
  let q = path ? asPair(get(path)) ?? asPair(get(`system.${path}`)) : null;
  if (!q && !path) for (const p of ["system.attributes.hp", "system.hp", "system.health", "system.attribs.hp", "system.status.wounds"]) if ((q = asPair(get(p)))) break;
  if (!q && !path) { const bar = doc.getBarAttribute?.("bar1"); q = bar && bar.max ? { v: bar.value, max: bar.max } : null; }
  if (!q) return doc.hasStatusEffect?.(CONFIG.specialStatusEffects?.DEFEATED ?? "dead") ? 0 : 1;
  // Marqueurs de sang de Trench Crusade : 6 au plus quand la fiche ne donne pas de maximum.
  if (counter) return Math.max(0, 1 - q.v / (q.max || 6));
  if (!q.max) { const top = Math.max(q.v, known.get(doc.id)?.top ?? 0, 1); known.set(doc.id, { ...known.get(doc.id), top }); q.max = top; }
  return Math.max(0, Math.min(1, q.v / q.max));
}

/** Sang d'une créature : choisi sur l'acteur, sinon d'après son type. "none" : ne saigne pas. */
export function bloodOf(actor) {
  const set = actor?.getFlag?.(MODULE_ID, "blood");
  if (set) return set;
  const s = actor?.system ?? {}, type = s.details?.type, words = [type?.value ?? type, type?.subtype, ...(Array.isArray(s.traits?.value) ? s.traits.value : [])].filter((w) => typeof w === "string").join(" ").toLowerCase();
  if (/construct|elemental|artificiel|élémentaire/.test(words)) return "none";
  if (/undead|mort-vivant|fiend|demon|devil|fiélon|démon/.test(words)) return "black";
  if (/plant|ooze|fungus|vase|plante/.test(words)) return "green";
  if (/celestial|céleste/.test(words)) return "gold";
  return "blood";
}

/* ---------- blessures ---------- */

const place = (doc) => {
  const s = liquidScene(), token = doc?.object ?? doc, c = token?.center;
  return s && c ? { x: (c.x - s.ox) / s.size, y: (c.y - s.oy) / s.size, r: Math.max(0.2, Math.min(3, (doc.document ?? doc).width / 2)) } : null;
};

/** D'où vient le coup : le combattant dont c'est le tour, sinon qui vise le jeton. */
function blowAngle(doc, at) {
  const active = game.combat?.combatant?.token;
  let from = active && active.id !== doc.id && active.parent?.id === doc.parent?.id ? place(active) : null;
  if (!from) for (const user of doc.object?.targeted ?? []) {
    const tk = user.character?.getActiveTokens?.()[0];
    if (tk && tk.id !== doc.id) { from = place(tk.document); break; }
  }
  return from && Math.hypot(at.x - from.x, at.y - from.y) > 0.1 ? Math.atan2(at.y - from.y, at.x - from.x) : null;
}

/**
 * Blesse un jeton. p : part de sa vie perdue (0..1) ; dead : il s'effondre ; bleed : débit du
 * saignement ensuite (0..1, null : inchangé).
 */
export function wound(token, p = 0.3, { dead = false, angle, bleed = null } = {}) {
  const doc = token?.document ?? token, at = place(doc), amount = Number(setting("bloodAmount")), c = bloodOf(doc?.actor);
  if (!at || !amount || !game.user.isGM || c === "none") return;
  const force = Math.min(1, (0.08 + p * 1.1) * amount), high = doc.elevation > 0;
  emitLiquid({ k: "hit", x: at.x, y: at.y, r: at.r, a: angle !== undefined ? angle : blowAngle(doc, at), p: force, c });
  if (dead) {
    // Une flaque à la mesure du corps, qui s'étend près d'une minute.
    if (!high) emitLiquid({ k: "pour", x: at.x, y: at.y, q: 3.4 * at.r * at.r * amount, d: 50, r: at.r * 0.3, c, key: doc.id });
    setBleeder(doc.id, { p: 1, c, until: Date.now() + 120000 });
  } else {
    if (force > 0.3 && !high) emitLiquid({ k: "pour", x: at.x + (Math.random() - 0.5) * at.r, y: at.y + (Math.random() - 0.5) * at.r, q: 0.22 * force * at.r, d: 6, r: 0.06, c });
    if (bleed) setBleeder(doc.id, { p: Math.min(1, bleed * amount), c });
  }
}

export function stopBleeding(token) {
  const id = (token?.document ?? token)?.id;
  if (!id || !game.user.isGM) return;
  setBleeder(id, null);
  emitLiquid({ k: "stop", key: id });
}

/** Verse un liquide en un point de la scène (pixels). q : volume, en cases carrées de flaque. */
export function pourAt(liquid, px, py, q = 1) {
  const s = liquidScene();
  if (!s || !game.user.isGM || !POURABLE.includes(liquid)) return;
  emitLiquid({ k: "pour", x: (px - s.ox) / s.size, y: (py - s.oy) / s.size, q, d: 1.5 + q * 1.5, r: 0.12 + 0.1 * Math.sqrt(q), c: liquid });
}

let queued = false;
/** Compare la vie de tous les jetons à la dernière connue. Une seule fois par rafale de changements. */
function check() {
  if (queued || !isActiveGM()) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    if (!liquidScene() || !setting("bloodAuto")) return;
    const path = setting("bloodPath").trim(), counter = setting("bloodCounter");
    for (const doc of canvas.scene.tokens) {
      const life = lifeOf(doc, path, counter), was = known.get(doc.id)?.life;
      known.set(doc.id, { ...known.get(doc.id), life });
      if (was === undefined || life === was || doc.hidden) continue;
      if (life < was) wound(doc, was - life, { dead: life <= 0, bleed: life < 0.5 ? 0.25 + (0.5 - life) * 1.3 : null });
      else if (life >= 0.5) { if (bleeders()[doc.id]) stopBleeding(doc); }
      else if (was <= 0) { emitLiquid({ k: "stop", key: doc.id }); const c = bloodOf(doc.actor); setBleeder(doc.id, c === "none" ? null : { p: 0.25 + (0.5 - life) * 1.3, c }); }
    }
  }, 60);
}

/** La vie actuelle sert de départ : ouvrir une scène ne blesse personne. */
function learn() {
  known.clear();
  if (!isActiveGM()) return;
  const path = setting("bloodPath").trim(), counter = setting("bloodCounter");
  for (const doc of canvas.scene?.tokens ?? []) known.set(doc.id, { ...known.get(doc.id), life: lifeOf(doc, path, counter) });
}

/* ---------- déplacements ---------- */

const JUMPS = new Set(["blink", "displace"]);

/** Sols où un corps traîné laisse un sillon. */
const DIGS = new Set([MAT.EARTH, MAT.SAND, MAT.MUD, MAT.SNOW, MAT.GRASS, MAT.GRAVEL]);

/** Morceaux d'un trajet où test(x, y) est vrai, longs d'au moins 0,3 case. */
function crossing(pts, test) {
  const out = [];
  let run = null, L = 0;
  const end = () => { if (run && L > 0.3) out.push(run); run = null; L = 0; };
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(d / 0.25));
    let mine = false; // le dernier point du morceau est au milieu de ce segment : le suivant le remplace
    for (let j = k ? 1 : 0; j <= n; j++) {
      const p = [ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n];
      if (!test(...p)) { end(); mine = false; continue; }
      if (!run) { run = [p]; continue; }
      L += d / n;
      if (mine) run[run.length - 1] = p; else run.push(p);
      mine = true;
    }
  }
  end();
  return out;
}

function moved(doc, movement) {
  if (!isActiveGM() || doc.hidden || doc.parent?.id !== canvas.scene?.id) return;
  const s = liquidScene();
  if (!s) return;
  const steps = [movement?.origin, ...(movement?.passed?.waypoints ?? []), ...(movement?.passed?.waypoints?.length ? [] : [movement?.destination])].filter(Boolean);
  if (steps.length < 2 || steps.slice(1).some((w) => JUMPS.has(w.action))) return;
  const half = [(doc.width * s.size) / 2, (doc.height * s.size) / 2], pts = [];
  for (const w of steps) {
    const c = doc.getCenterPoint?.(w) ?? { x: w.x + half[0], y: w.y + half[1] }, p = [(c.x - s.ox) / s.size, (c.y - s.oy) / s.size], last = pts.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.02) pts.push(p);
  }
  if (pts.length < 2) return;
  const r = Math.max(0.2, Math.min(3, doc.width / 2)), b = bleeders()[doc.id], life = lifeOf(doc, setting("bloodPath").trim(), setting("bloodCounter")) ?? 1;
  // Un corps : plus de vie, ou « Mort » choisi sur le jeton.
  const dead = life <= 0 || !!b?.until || !!doc.hasStatusEffect?.(CONFIG.specialStatusEffects?.DEFEATED ?? "dead"), bleeds = b && !(b.until && Date.now() > b.until);
  const high = steps.at(-1).elevation > 0;
  if (dead && !high && crossing(pts, (x, y) => DIGS.has(s.matAt(x, y))).length) emitLiquid({ k: "drag", pts, r });
  if (bleeds) emitLiquid({ k: "drip", pts, p: b.p, r, v: 6, c: b.c, ...(dead && !high ? { drag: 1 } : {}) });
  if (high || (dead && bleeds)) return;
  // Des pas dans la boue la creusent.
  if (!dead) for (const run of crossing(pts, (x, y) => s.muddy(x, y) > 0.35)) emitLiquid({ k: "walk", pts: run, r, v: 6 });
  // Dernier point du trajet où le jeton marche dans du sang encore frais : ses pas partent de là.
  let from = null, k0 = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.15));
    for (let j = 0; j <= n; j++) {
      const x = ax + ((bx - ax) * j) / n, y = ay + ((by - ay) * j) / n;
      if (s.matAt(x, y) === MAT.WATER) { from = null; continue; } // l'eau rince les semelles
      const q = bloodUnder(x, y);
      if (q && q.amount > 0.2 && q.dry < 0.3) { from = { x, y, c: q.id, p: Math.min(1, 0.45 + q.amount * 0.5) }; k0 = k; }
    }
  }
  if (!from) return;
  const rest = [[from.x, from.y], ...pts.slice(k0 + 1)], L = rest.slice(1).reduce((q, p, k) => q + Math.hypot(p[0] - rest[k][0], p[1] - rest[k][1]), 0);
  if (L > 0.4) emitLiquid({ ...(dead ? { k: "drip", drag: 1 } : { k: "step" }), pts: rest, p: from.p, r, v: 6, c: from.c });
}

/* ---------- commandes du MJ ---------- */

/** Bouton « goutte » sur le jeton sélectionné : blesser à la main, choisir son sang. */
function hud(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0], doc = app.document ?? app.object?.document;
  if (!root || !doc || !game.user.isGM || !Number(setting("bloodAmount")) || root.querySelector(".cadastre-blood")) return;
  const box = document.createElement("div");
  box.className = "cadastre-blood";
  const kind = doc.actor?.getFlag(MODULE_ID, "blood") ?? "";
  box.innerHTML = `<button type="button" class="control-icon" data-cad="menu" data-tooltip="${t("Hud")}"><i class="fa-solid fa-droplet"></i></button>
    <div class="cadastre-blood-menu" hidden>${["scratch", "wound", "grave", "death", "stop", "wipe"].map((k) => `<button type="button" data-cad="${k}">${t(k)}</button>`).join("")}
    ${doc.actor ? `<label>${t("Kind")}<select data-cad="kind"><option value="">${t("Auto")}</option>${[...BLOODS, "none"].map((k) => `<option value="${k}" ${k === kind ? "selected" : ""}>${t(`Liquids.${k}`)}</option>`).join("")}</select></label>` : ""}</div>`;
  const menu = box.querySelector(".cadastre-blood-menu");
  // Rien ne doit atteindre la fenêtre du jeton : elle a ses propres boutons.
  for (const type of ["click", "pointerdown", "change", "contextmenu"]) box.addEventListener(type, (e) => e.stopPropagation());
  box.addEventListener("click", (e) => {
    const k = e.target.closest("button")?.dataset.cad;
    if (k === "menu") menu.hidden = !menu.hidden;
    else if (k === "scratch") wound(doc, 0.08);
    else if (k === "wound") wound(doc, 0.35, { bleed: 0.4 });
    else if (k === "grave") wound(doc, 0.7, { bleed: 0.8 });
    else if (k === "death") wound(doc, 0.9, { dead: true });
    else if (k === "stop") stopBleeding(doc);
    else if (k === "wipe") { const at = place(doc); if (at) emitLiquid({ k: "clean", x: at.x, y: at.y, r: at.r + 1.5 }); }
  });
  box.querySelector("select")?.addEventListener("change", (e) => (e.target.value ? doc.actor.setFlag(MODULE_ID, "blood", e.target.value) : doc.actor.unsetFlag(MODULE_ID, "blood")));
  (root.querySelector(".col.right") ?? root).append(box);
}

let panel = null;
const closePanel = () => { panel?.off?.(); panel?.el.remove(); panel = null; toggleRelief(false); };

/** Panneau « Liquides » : verser, éponger, tout nettoyer, voir le relief. */
export function liquidPanel() {
  if (panel) return closePanel();
  if (!liquidScene()) return ui.notifications?.warn(t("NoScene"));
  const el = document.createElement("div");
  el.className = "cadastre-liquids";
  el.innerHTML = `<header><i class="fa-solid fa-droplet"></i> ${t("Panel")}<button type="button" data-cad="close" aria-label="${t("Close")}"><i class="fa-solid fa-xmark"></i></button></header>
    <div class="cadastre-liquids-row"><button type="button" data-mode="pour" class="active">${t("Pour")}</button><button type="button" data-mode="wipe">${t("Sponge")}</button></div>
    <label>${t("Liquid")}<select>${POURABLE.map((k) => `<option value="${k}">${t(`Liquids.${k}`)}</option>`).join("")}</select></label>
    <label>${t("Quantity")}<input type="range" min="0.1" max="8" step="0.1" value="1.5"></label>
    <p>${t("PanelHint")}</p>
    <div class="cadastre-liquids-row"><button type="button" data-cad="relief"><i class="fa-solid fa-mountain"></i> ${t("Relief")}</button><button type="button" data-cad="all"><i class="fa-solid fa-broom"></i> ${t("CleanAll")}</button></div>`;
  document.body.append(el);
  panel = { el, mode: "pour", relief: false };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.mode) { panel.mode = b.dataset.mode; for (const o of el.querySelectorAll("[data-mode]")) o.classList.toggle("active", o === b); }
    else if (b.dataset.cad === "close") closePanel();
    else if (b.dataset.cad === "relief") b.classList.toggle("active", (panel.relief = toggleRelief(!panel.relief)));
    else if (b.dataset.cad === "all" && await foundry.applications.api.DialogV2.confirm({ window: { title: t("CleanAll") }, content: `<p>${t("CleanAllConfirm")}</p>` })) {
      emitLiquid({ k: "clean" });
      for (const id of Object.keys(bleeders())) setBleeder(id, null);
    }
  });
  // Clic gauche sur la scène, tant que le panneau est ouvert : verse ou éponge, sans rien sélectionner.
  const view = canvas.app.view ?? canvas.app.canvas;
  const down = (e) => {
    if (e.button !== 0 || !panel) return;
    e.stopPropagation(); e.preventDefault();
    const p = canvas.canvasCoordinatesFromClient({ x: e.clientX, y: e.clientY }), s = liquidScene(), q = Number(el.querySelector("input").value);
    if (!s) return;
    if (panel.mode === "pour") pourAt(el.querySelector("select").value, p.x, p.y, q);
    else emitLiquid({ k: "clean", x: (p.x - s.ox) / s.size, y: (p.y - s.oy) / s.size, r: 0.4 + Math.sqrt(q) * 0.7 });
  };
  view.addEventListener("pointerdown", down, true);
  panel.off = () => view.removeEventListener("pointerdown", down, true);
}

export function registerBlood() {
  const reg = (key, o) => game.settings.register(MODULE_ID, key, { name: `CADASTRE.Settings.${key}`, hint: `CADASTRE.Settings.${key}Hint`, scope: "world", config: true, ...o });
  reg("bloodAmount", { type: Number, default: 1, choices: Object.fromEntries([0, 0.5, 1, 1.8].map((n) => [n, `CADASTRE.Settings.bloodAmounts.${String(n).replace(".", "_")}`])) });
  reg("bloodAuto", { type: Boolean, default: true, onChange: () => learn() });
  reg("bloodPath", { type: String, default: "", onChange: () => learn() });
  reg("bloodCounter", { type: Boolean, default: false, onChange: () => learn() });
  for (const h of ["updateActor", "updateActorDelta", "updateToken", "createActiveEffect", "deleteActiveEffect", "updateItem"]) Hooks.on(h, check);
  Hooks.on("createToken", (doc) => { if (doc.parent?.id === canvas.scene?.id) check(); });
  Hooks.on("deleteToken", (doc) => { known.delete(doc.id); if (isActiveGM() && bleeders()[doc.id]) setBleeder(doc.id, null); });
  Hooks.on("cadastreLiquidsReady", learn);
  Hooks.on("canvasTearDown", closePanel);
  Hooks.on("moveToken", moved);
  Hooks.on("renderTokenHUD", hud);
  Hooks.on("getSceneControlButtons", (controls) => {
    if (!game.user.isGM || !controls.tokens?.tools) return;
    controls.tokens.tools.cadastreLiquids = { name: "cadastreLiquids", title: "CADASTRE.Blood.Panel", icon: "fa-solid fa-droplet", order: 90, button: true, onChange: () => liquidPanel() };
  });
}
