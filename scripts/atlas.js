/**
 * Atlas : sur une scène de carte monde (grille hexagonale ou carrée réglée dans Foundry), on peint
 * un biome par case, à la main ou d'après les couleurs de l'image, puis on génère la carte Cadastre
 * (et sa scène) d'une case. Données : drapeau « atlas » de la scène monde.
 *   { v, key, rows, cols, i0, j0, ids: [biome par code], cells: base64 (un octet par case),
 *     rules: [[couleur, code]], tol, gen: { "i,j": [{ map, scene, entry }] } }
 * key : nom de l'atlas, le même dans tous les mondes qui le partagent (synchro, graines).
 */
import { MODULE_ID } from "./constants.js";
import { BIOMES, applyBiome } from "./biomes.js";
import { mulberry32 } from "./catalog.js";
import { createMap, isEmpty } from "./model.js";
import { createMapEntry, saveMap, readMap } from "./storage.js";
import { exportMap } from "./export.js";

/** Codes des cases : 0 rien, 1 eau, puis les biomes de Cadastre. */
export const ATLAS_IDS = [null, "water", ...BIOMES.map((b) => b.id)];
const COLORS = { water: "#2f63a0", broadleaf: "#4f8a38", conifer: "#1f5a3c", marsh: "#6b7a3c", jungle: "#1d8a3a" };
const DEFAULT_RULES = [["#2f63a0", 1], ["#224e84", 1], ["#4f8a38", 2], ["#1f5a3c", 3], ["#6b7a3c", 4], ["#1d8a3a", 5]];

/* -------------------------------------------- */
/*  Données (pures, testées)                    */
/* -------------------------------------------- */

export function encodeCells(cells) {
  let s = "";
  for (let k = 0; k < cells.length; k += 0x8000) s += String.fromCharCode(...cells.subarray(k, k + 0x8000));
  return btoa(s);
}

export function decodeCells(b64, n) {
  const out = new Uint8Array(n);
  if (!b64) return out;
  const s = atob(b64);
  for (let k = 0; k < Math.min(n, s.length); k++) out[k] = s.charCodeAt(k);
  return out;
}

/** Remplit la zone d'un même code autour de i (voisins donnés par neighbors(i)). */
export function floodFill(cells, i, to, neighbors) {
  const from = cells[i];
  if (from === to) return;
  const stack = [i];
  cells[i] = to;
  while (stack.length) for (const n of neighbors(stack.pop())) if (cells[n] === from) { cells[n] = to; stack.push(n); }
}

/** Code du biome le plus proche d'une couleur [r, g, b], ou 0 au-delà de la tolérance. */
export function nearestRule(rgb, rules, tol) {
  let best = 0, bd = tol;
  for (const [hex, code] of rules) {
    const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    const d = Math.hypot(rgb[0] - c[0], (rgb[1] - c[1]) * 1.2, rgb[2] - c[2]);
    if (d < bd) { bd = d; best = code; }
  }
  return best;
}

/** Nom d'atlas : lettres, chiffres et tirets (nom de fichier dans le dépôt partagé). */
export const atlasKey = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "atlas";

/** Graine stable d'un lieu d'une case : la même dans tous les mondes qui partagent l'atlas. */
export function placeSeed(key, i, j, n) {
  let h = 2166136261;
  for (const ch of `${key}:${i},${j}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Grille d'après une distance mesurée sur l'image : px pixels font km kilomètres, une case fait caseKm.
 * Sous la taille minimale de Foundry, la scène est agrandie d'autant (scale), l'image garde ses proportions.
 */
export function gridFromMeasure(px, km, caseKm, minSize = 20) {
  const size = (px / km) * caseKm;
  const scale = size < minSize ? minSize / size : 1;
  return { size: Math.round(size * scale), scale };
}

/** Nouvel atlas : une scène avec l'image de référence et sa grille à l'échelle, ouverte puis éditée. */
async function newAtlasDialog() {
  const { DialogV2 } = foundry.applications.api, G = CONST.GRID_TYPES;
  const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  const useCurrent = canvas.ready && canvas.scene && !canvas.scene.getFlag(MODULE_ID, "atlas");
  const content = `<div class="cad-atlas-new">
    <label>${esc(t("CADASTRE.Atlas.New.Name"))} <input type="text" name="name" value="${esc(t("CADASTRE.Atlas.New.DefaultName"))}"></label>
    <label>${esc(t("CADASTRE.Atlas.New.Image"))} <span class="cad-atlas-pick"><input type="text" name="src" placeholder="worlds/…/carte.webp"><button type="button" data-pick><i class="fa-solid fa-file-image"></i></button></span></label>
    <label>${esc(t("CADASTRE.Atlas.New.Grid"))} <select name="grid">
      <option value="${G.HEXODDR}">${esc(t("CADASTRE.Atlas.New.HexRows"))}</option>
      <option value="${G.HEXODDQ}">${esc(t("CADASTRE.Atlas.New.HexCols"))}</option>
      <option value="${G.SQUARE}">${esc(t("CADASTRE.Atlas.New.Square"))}</option></select></label>
  </div>`;
  const buttons = [{ action: "create", label: t("CADASTRE.Atlas.New.Create"), icon: "fa-solid fa-earth-europe", default: true, callback: (e, b) => Object.fromEntries(new FormData(b.form)) }];
  if (useCurrent) buttons.push({ action: "current", label: t("CADASTRE.Atlas.New.UseCurrent"), icon: "fa-solid fa-map" });
  const res = await DialogV2.wait({
    window: { title: t("CADASTRE.Atlas.New.Title"), icon: "fa-solid fa-earth-europe" },
    position: { width: 460 },
    content, buttons, rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element ?? dialog;
      root.querySelector("[data-pick]")?.addEventListener("click", () => {
        const input = root.querySelector("[name=src]");
        new FP({ type: "image", current: input.value, callback: (path) => { input.value = path; } }).render(true);
      });
    }
  });
  if (res === "current") return AtlasApp.openHere();
  if (!res || typeof res !== "object") return;
  const src = String(res.src ?? "").trim(), grid = Number(res.grid);
  if (!src) return ui.notifications.warn(t("CADASTRE.Atlas.New.NoImage"));
  const img = await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  if (!img?.naturalWidth) return ui.notifications.error(t("CADASTRE.Atlas.New.BadImage"));
  // Grille provisoire (une quarantaine de cases en largeur) : l'échelle se règle ensuite dans l'Atlas.
  const size = Math.max(CONST.GRID_MIN_SIZE ?? 20, Math.round(img.naturalWidth / 40));
  const name = String(res.name ?? "").trim() || t("CADASTRE.Atlas.New.DefaultName");
  const scene = await Scene.implementation.create({
    name, width: img.naturalWidth, height: img.naturalHeight, padding: 0.05, background: { src },
    grid: { type: grid, size, distance: 5, units: "km" }, tokenVision: false,
    flags: { [MODULE_ID]: { atlas: { key: atlasKey(name) } } }
  });
  await scene.view();
  if (canvas.scene?.id !== scene.id) await new Promise((ok) => Hooks.once("canvasReady", ok));
  AtlasApp.openHere({ scaleFirst: true });
}

/* -------------------------------------------- */
/*  Atlas d'une scène                           */
/* -------------------------------------------- */

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const esc = (s) => foundry.utils.escapeHTML?.(String(s)) ?? String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const biomeName = (code) => (code === 1 ? t("CADASTRE.Atlas.Water") : code ? t(`CADASTRE.Biomes.${ATLAS_IDS[code]}`) : t("CADASTRE.Atlas.None"));
const colorOf = (code) => Number.parseInt((COLORS[ATLAS_IDS[code]] ?? "#888888").slice(1), 16);

class Atlas {
  constructor(scene) {
    this.scene = scene;
    const sr = canvas.dimensions.sceneRect, g = canvas.grid;
    const a = g.getOffset({ x: sr.x, y: sr.y }), b = g.getOffset({ x: sr.x + sr.width - 1, y: sr.y + sr.height - 1 });
    this.i0 = a.i - 1; this.j0 = a.j - 1;
    this.rows = b.i - a.i + 3; this.cols = b.j - a.j + 3;
    const f = scene.getFlag(MODULE_ID, "atlas") ?? {};
    const same = f.rows === this.rows && f.cols === this.cols && f.i0 === this.i0 && f.j0 === this.j0;
    // Codes enregistrés avec une autre liste de biomes : remis dans l'ordre actuel.
    const remap = (f.ids ?? ATLAS_IDS).map((id) => Math.max(0, ATLAS_IDS.indexOf(id)));
    this.cells = same ? decodeCells(f.cells, this.rows * this.cols).map((c) => remap[c] ?? 0) : new Uint8Array(this.rows * this.cols);
    this.key = f.key ?? atlasKey(scene.name);
    this.rules = f.rules ?? DEFAULT_RULES.map((r) => [...r]);
    this.tol = f.tol ?? 70;
    this.gen = f.gen ?? {};
    this.undo = [];
  }

  index(i, j) {
    const r = i - this.i0, c = j - this.j0;
    return r < 0 || c < 0 || r >= this.rows || c >= this.cols ? -1 : r * this.cols + c;
  }

  offset(k) {
    return { i: this.i0 + Math.floor(k / this.cols), j: this.j0 + (k % this.cols) };
  }

  neighbors = (k) => canvas.grid.getAdjacentOffsets(this.offset(k)).map(({ i, j }) => this.index(i, j)).filter((n) => n >= 0);

  within(k, radius) {
    const seen = new Set([k]);
    let ring = [k];
    for (let r = 0; r < radius; r++) {
      const next = [];
      for (const q of ring) for (const n of this.neighbors(q)) if (!seen.has(n)) { seen.add(n); next.push(n); }
      ring = next;
    }
    return [...seen];
  }

  pushUndo() {
    this.undo.push(this.cells.slice());
    if (this.undo.length > 30) this.undo.shift();
  }

  save() {
    return this.scene.setFlag(MODULE_ID, "atlas", {
      v: 1, key: this.key, rows: this.rows, cols: this.cols, i0: this.i0, j0: this.j0, ids: ATLAS_IDS,
      cells: encodeCells(this.cells), rules: this.rules, tol: this.tol, gen: this.gen
    });
  }

  /** Couleurs de l'image de fond, échantillonnées autour du centre de chaque case. */
  async detect() {
    const src = this.scene.background?.src;
    if (!src) throw new Error(t("CADASTRE.Atlas.NoBackground"));
    const img = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    const sr = canvas.dimensions.sceneRect, sx = c.width / sr.width, sy = c.height / sr.height;
    const k = canvas.grid.size * 0.25;
    this.pushUndo();
    for (let n = 0; n < this.cells.length; n++) {
      const p = canvas.grid.getCenterPoint(this.offset(n));
      let r = 0, gg = 0, b = 0, m = 0;
      for (const [dx, dy] of [[0, 0], [k, 0], [-k, 0], [0, k], [0, -k]]) {
        const px = Math.round((p.x + dx - sr.x) * sx), py = Math.round((p.y + dy - sr.y) * sy);
        if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
        const o = (py * c.width + px) * 4;
        r += data[o]; gg += data[o + 1]; b += data[o + 2]; m++;
      }
      this.cells[n] = m ? nearestRule([r / m, gg / m, b / m], this.rules, this.tol) : 0;
    }
  }

  /** Génère la carte d'une case (un nouveau lieu si la case en a déjà un). */
  async generate(k) {
    const code = this.cells[k], { i, j } = this.offset(k), key = `${i},${j}`;
    if (code === 1) throw new Error(t("CADASTRE.Atlas.WaterCell"));
    const places = this.gen[key] ?? [];
    const n = places.length;
    const map = createMap({
      name: `${this.scene.name} — ${i}·${j}${n ? ` (${n + 1})` : ""}`,
      width: game.settings.get(MODULE_ID, "atlasMapWidth"),
      height: game.settings.get(MODULE_ID, "atlasMapHeight")
    });
    if (code) applyBiome(map, ATLAS_IDS[code], mulberry32(placeSeed(this.key, i, j, n)));
    if (isEmpty(map)) throw new Error(t("CADASTRE.Atlas.NoBiome"));
    const entry = await createMapEntry(map);
    const { scene } = await exportMap(map, { sourceId: entry.id });
    const stored = readMap(entry);
    stored.sceneId = scene.id;
    await saveMap(entry, stored);
    this.gen[key] = [...places, { scene: scene.id, entry: entry.id }];
    await this.save();
    return scene;
  }
}

/* -------------------------------------------- */
/*  Calque : cases peintes sur la scène         */
/* -------------------------------------------- */

class AtlasOverlay {
  constructor(atlas) {
    this.atlas = atlas;
    this.alpha = 0.5;
    this.gfx = new PIXI.Graphics();
    this.gfx.eventMode = "none";
    canvas.interface.addChild(this.gfx);
    this.verts = new Map();
  }

  poly(k) {
    let v = this.verts.get(k);
    if (!v) { v = canvas.grid.getVertices(this.atlas.offset(k)).flatMap((p) => [p.x, p.y]); this.verts.set(k, v); }
    return v;
  }

  /** Tout redessiner (détection, pot, annuler) ; ks : seulement ces cases, par-dessus. */
  draw(ks = null) {
    const { cells, gen } = this.atlas, g = this.gfx;
    if (!ks) g.clear();
    for (const k of ks ?? cells.keys()) {
      if (!cells[k]) continue;
      g.beginFill(colorOf(cells[k]), this.alpha).drawPolygon(this.poly(k)).endFill();
    }
    if (!ks) {
      // Cases générées : un point doré ; case choisie : contour.
      for (const key of Object.keys(gen)) {
        const [i, j] = key.split(",").map(Number), p = canvas.grid.getCenterPoint({ i, j });
        g.beginFill(0xd6a84a, 1).drawCircle(p.x, p.y, canvas.grid.size * 0.15).endFill();
      }
      if (this.selected >= 0) g.lineStyle(4, 0xd6a84a, 1).drawPolygon(this.poly(this.selected)).lineStyle(0);
      // Distance mesurée pour l'échelle : un trait rouge entre les deux clics.
      const [a, b] = this.measure ?? [];
      if (a) g.beginFill(0xd03030, 1).drawCircle(a.x, a.y, 6).endFill();
      if (b) g.lineStyle(3, 0xd03030, 1).moveTo(a.x, a.y).lineTo(b.x, b.y).lineStyle(0).beginFill(0xd03030, 1).drawCircle(b.x, b.y, 6).endFill();
    }
  }

  destroy() {
    if (!this.gfx.destroyed) this.gfx.destroy();
  }
}

/* -------------------------------------------- */
/*  Fenêtre                                     */
/* -------------------------------------------- */

// Hors de Foundry (tests), une classe vide suffit.
const ApplicationV2 = globalThis.foundry?.applications.api.ApplicationV2 ?? class {};

export class AtlasApp extends ApplicationV2 {
  static instance = null;

  // Champs privés : ApplicationV2 a déjà ses propres _tearDown, etc. (un même nom casse sa fermeture).
  #tearDownHook; #down; #move; #up;

  static DEFAULT_OPTIONS = {
    id: "cadastre-atlas",
    classes: ["cadastre-atlas"],
    window: { title: "CADASTRE.Atlas.Title", icon: "fa-solid fa-earth-europe", resizable: true },
    position: { width: 340, height: 760 },
    actions: {
      tool: AtlasApp.#onTool,
      biome: AtlasApp.#onBiome,
      delRule: AtlasApp.#onDelRule,
      detect: AtlasApp.#onDetect,
      undo: AtlasApp.#onUndo,
      generate: AtlasApp.#onGenerate,
      applyScale: AtlasApp.#onApplyScale,
      newAtlas: async function () { await this.close(); return newAtlasDialog(); },
      openPlace: AtlasApp.#onOpenPlace
    }
  };

  /** Atlas de la scène affichée si elle en a un ; sinon, en créer un (image de référence et échelle). */
  static open() {
    if (!game.user.isGM) return ui.notifications.warn(t("CADASTRE.GMOnly"));
    if (this.instance?.rendered) return this.instance.bringToFront();
    if (!canvas.ready || !canvas.scene?.getFlag(MODULE_ID, "atlas")) return newAtlasDialog();
    return this.openHere();
  }

  /** Atlas sur la scène affichée, telle qu'elle est. */
  static openHere({ scaleFirst = false } = {}) {
    if (!canvas.ready || !canvas.scene) return ui.notifications.warn(t("CADASTRE.Atlas.NoScene"));
    if (this.instance?.rendered) return this.instance.bringToFront();
    this.instance = new this();
    if (scaleFirst) this.instance.tool = "measure";
    return this.instance.render({ force: true });
  }

  constructor(options = {}) {
    super(options);
    this.atlas = new Atlas(canvas.scene);
    this.overlay = new AtlasOverlay(this.atlas);
    this.overlay.selected = -1;
    this.overlay.draw();
    this.tool = "brush";
    this.paint = 2;
    this.radius = 1;
    this.#listen();
    this.#tearDownHook = Hooks.on("canvasTearDown", () => this.close());
  }

  /** Clic gauche sur la scène : peindre, remplir, prendre une couleur ou choisir une case. */
  #listen() {
    const view = canvas.app.view;
    let painting = false, stroke = new Set();
    const at = (e) => {
      const p = canvas.canvasCoordinatesFromClient({ x: e.clientX, y: e.clientY });
      const { i, j } = canvas.grid.getOffset(p);
      return [this.atlas.index(i, j), p];
    };
    const paintAt = (k) => {
      if (k < 0) return;
      const ks = this.atlas.within(k, this.radius).filter((n) => !stroke.has(n));
      for (const n of ks) { stroke.add(n); this.atlas.cells[n] = this.tool === "erase" ? 0 : this.paint; }
      if (this.tool === "erase") this.overlay.draw(); else this.overlay.draw(ks);
    };
    this.#down = async (e) => {
      if (e.button !== 0) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const [k, p] = at(e);
      if (this.tool === "measure") {
        const m = this.overlay.measure;
        this.overlay.measure = !m || m.length === 2 ? [{ x: p.x, y: p.y }] : [m[0], { x: p.x, y: p.y }];
        this.overlay.draw();
        return this.render();
      }
      if (this.tool === "select") { this.overlay.selected = k; this.overlay.draw(); return this.render(); }
      if (this.tool === "pick") return this.#pick(p);
      if (k < 0) return;
      this.atlas.pushUndo();
      if (this.tool === "fill") { floodFill(this.atlas.cells, k, this.paint, this.atlas.neighbors); this.overlay.draw(); return this.#save(); }
      painting = true; stroke = new Set(); paintAt(k);
    };
    this.#move = (e) => { if (painting) { e.stopImmediatePropagation(); paintAt(at(e)[0]); } };
    this.#up = () => { if (painting) { painting = false; this.overlay.draw(); this.#save(); } };
    view.addEventListener("pointerdown", this.#down, { capture: true });
    view.addEventListener("pointermove", this.#move, { capture: true });
    window.addEventListener("pointerup", this.#up, { capture: true });
  }

  #save = foundry.utils.debounce(() => this.atlas.save(), 600);

  async #pick(p) {
    // Pipette : la couleur de l'image de fond sous le curseur devient une règle (biome à peindre).
    const src = this.atlas.scene.background?.src;
    if (!src) return ui.notifications.warn(t("CADASTRE.Atlas.NoBackground"));
    const img = await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
    const sr = canvas.dimensions.sceneRect, c = document.createElement("canvas");
    c.width = c.height = 1;
    c.getContext("2d").drawImage(img, ((p.x - sr.x) / sr.width) * img.naturalWidth, ((p.y - sr.y) / sr.height) * img.naturalHeight, 1, 1, 0, 0, 1, 1);
    const d = c.getContext("2d").getImageData(0, 0, 1, 1).data;
    this.atlas.rules.push([`#${[0, 1, 2].map((k) => d[k].toString(16).padStart(2, "0")).join("")}`, this.paint]);
    this.#save(); this.render();
  }

  async close(options) {
    const v = canvas.app?.view;
    v?.removeEventListener("pointerdown", this.#down, { capture: true });
    v?.removeEventListener("pointermove", this.#move, { capture: true });
    window.removeEventListener("pointerup", this.#up, { capture: true });
    Hooks.off("canvasTearDown", this.#tearDownHook);
    this.overlay.destroy();
    AtlasApp.instance = null;
    return super.close(options);
  }

  async _renderHTML() {
    const a = this.atlas, k = this.overlay.selected;
    const tools = ["brush", "fill", "erase", "pick", "select"].map((id) =>
      `<button type="button" data-action="tool" data-tool="${id}" class="${id === this.tool ? "active" : ""}">${esc(t(`CADASTRE.Atlas.Tools.${id}`))}</button>`).join("");
    const biomes = ATLAS_IDS.map((id, code) => code ? `<button type="button" data-action="biome" data-code="${code}" class="cad-atlas-bio ${code === this.paint ? "active" : ""}"><span style="background:${COLORS[id] ?? "#888"}"></span>${esc(biomeName(code))}</button>` : "").join("");
    const opts = (sel) => ATLAS_IDS.map((id, code) => `<option value="${code}" ${code === sel ? "selected" : ""}>${esc(biomeName(code))}</option>`).join("");
    const rules = a.rules.map(([c, code], n) => `<div class="cad-atlas-rule"><input type="color" name="ruleColor" data-n="${n}" value="${esc(c)}"><select name="ruleBiome" data-n="${n}">${opts(code)}</select><button type="button" data-action="delRule" data-n="${n}">×</button></div>`).join("");
    let cell = `<p class="cad-note">${esc(t("CADASTRE.Atlas.PickCell"))}</p>`;
    if (k >= 0) {
      const { i, j } = a.offset(k), places = a.gen[`${i},${j}`] ?? [], multi = game.settings.get(MODULE_ID, "atlasMultiPlaces");
      const around = {};
      for (const n of a.neighbors(k)) { const name = biomeName(a.cells[n]); around[name] = (around[name] ?? 0) + 1; }
      cell = `<p><b>${i}·${j}</b> — ${esc(biomeName(a.cells[k]))}</p>
        <p class="cad-note">${esc(t("CADASTRE.Atlas.Neighbors"))} ${esc(Object.entries(around).map(([nm, c]) => `${nm} ×${c}`).join(", "))}</p>
        ${places.map((pl, n) => `<button type="button" data-action="openPlace" data-key="${i},${j}" data-n="${n}"><i class="fa-solid fa-map"></i> ${esc(game.scenes.get(pl.scene)?.name ?? game.journal.get(pl.entry)?.name ?? t("CADASTRE.Atlas.Deleted"))}</button>`).join("")}
        ${!places.length || multi ? `<button type="button" data-action="generate" class="cad-atlas-go" ${this.busy ? "disabled" : ""}><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t(places.length ? "CADASTRE.Atlas.GenerateMore" : "CADASTRE.Atlas.Generate"))}</button>` : ""}`;
    }
    const root = document.createElement("div");
    root.className = "cad-atlas";
    root.innerHTML = `
      <button type="button" data-action="newAtlas"><i class="fa-solid fa-plus"></i> ${esc(t("CADASTRE.Atlas.New.Button"))}</button>
      <label class="cad-atlas-row" title="${esc(t("CADASTRE.Atlas.KeyHint"))}">${esc(t("CADASTRE.Atlas.Key"))} <input type="text" name="key" value="${esc(a.key)}"></label>
      ${this.#scaleHTML()}
      <h3>${esc(t("CADASTRE.Atlas.ToolsTitle"))}</h3>
      <div class="cad-atlas-tools">${tools}<button type="button" data-action="undo">${esc(t("CADASTRE.Atlas.Undo"))}</button></div>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Radius"))} <input type="range" name="radius" min="0" max="8" value="${this.radius}"></label>
      <div class="cad-atlas-biomes">${biomes}</div>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Opacity"))} <input type="range" name="alpha" min="0" max="100" value="${Math.round(this.overlay.alpha * 100)}"></label>
      <h3>${esc(t("CADASTRE.Atlas.DetectTitle"))}</h3>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.DetectHint"))}</p>
      ${rules}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Tolerance"))} <input type="range" name="tol" min="10" max="160" value="${a.tol}"></label>
      <button type="button" data-action="detect" class="cad-atlas-go">${esc(t("CADASTRE.Atlas.Detect"))}</button>
      <h3>${esc(t("CADASTRE.Atlas.GenTitle"))}</h3>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.MapSize"))} <input type="number" name="mapW" min="10" max="200" value="${game.settings.get(MODULE_ID, "atlasMapWidth")}"> × <input type="number" name="mapH" min="10" max="200" value="${game.settings.get(MODULE_ID, "atlasMapHeight")}"></label>
      <label class="cad-atlas-row"><input type="checkbox" name="multi" ${game.settings.get(MODULE_ID, "atlasMultiPlaces") ? "checked" : ""}> ${esc(t("CADASTRE.Atlas.Multi"))}</label>
      <h3>${esc(t("CADASTRE.Atlas.CellTitle"))}</h3>
      <div class="cad-atlas-cell">${cell}</div>`;
    return root;
  }

  /** Échelle : mesurer une distance connue sur l'image, dire combien de km elle fait, et la taille d'une case. */
  #scaleHTML() {
    const g = canvas.scene.grid, m = this.overlay.measure, px = m?.length === 2 ? Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y) : 0;
    const caseKm = g.units === "km" ? g.distance : 5;
    return `<h3>${esc(t("CADASTRE.Atlas.Scale.Title"))}</h3>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.Scale.Now", { distance: g.distance, units: g.units || "?", size: g.size }))}</p>
      <button type="button" data-action="tool" data-tool="measure" class="${this.tool === "measure" ? "active" : ""}"><i class="fa-solid fa-ruler"></i> ${esc(t("CADASTRE.Atlas.Scale.Measure"))}</button>
      ${this.tool === "measure" ? `<p class="cad-note">${esc(t(px ? "CADASTRE.Atlas.Scale.Measured" : "CADASTRE.Atlas.Scale.Hint", { px: Math.round(px) }))}</p>` : ""}
      ${px ? `<label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Scale.Km"))} <input type="number" name="scaleKm" min="0.01" step="any" value="${esc(this.scaleKm ?? "")}"></label>` : ""}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Scale.Case"))} <input type="number" name="caseKm" min="0.01" step="any" value="${esc(this.caseKm ?? caseKm)}"></label>
      ${px ? `<button type="button" data-action="applyScale" class="cad-atlas-go">${esc(t("CADASTRE.Atlas.Scale.Apply"))}</button>` : ""}`;
  }

  /** Nouvelle grille : la scène est redessinée (l'Atlas se ferme), puis l'Atlas se rouvre dessus. */
  static async #onApplyScale() {
    const m = this.overlay.measure, px = Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y);
    const km = Number(this.scaleKm), caseKm = Number(this.caseKm ?? (canvas.scene.grid.units === "km" ? canvas.scene.grid.distance : 5));
    if (!(km > 0) || !(caseKm > 0) || !(px > 0)) return ui.notifications.warn(t("CADASTRE.Atlas.Scale.Bad"));
    if (this.atlas.cells.some((c) => c)) {
      const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: t("CADASTRE.Atlas.Scale.Title") }, content: `<p>${esc(t("CADASTRE.Atlas.Scale.Erase"))}</p>` });
      if (!ok) return;
    }
    const scene = canvas.scene, { size, scale } = gridFromMeasure(px, km, caseKm, CONST.GRID_MIN_SIZE ?? 20);
    const update = { "grid.size": size, "grid.distance": caseKm, "grid.units": "km", [`flags.${MODULE_ID}.atlas.rows`]: 0 };
    if (scale > 1) Object.assign(update, { width: Math.round(scene.width * scale), height: Math.round(scene.height * scale) });
    await this.close();
    await scene.update(update);
    if (!canvas.ready || canvas.scene?.id !== scene.id || canvas.grid.size !== size) await new Promise((ok) => Hooks.once("canvasReady", ok));
    AtlasApp.openHere();
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onRender() {
    this.element.querySelector(".cad-atlas")?.addEventListener("change", (e) => this.#onChange(e.target));
  }

  async #onChange(el) {
    const a = this.atlas, n = Number(el.dataset.n);
    if (el.name === "radius") this.radius = Number(el.value);
    else if (el.name === "scaleKm") this.scaleKm = el.value;
    else if (el.name === "caseKm") this.caseKm = el.value;
    else if (el.name === "alpha") { this.overlay.alpha = Number(el.value) / 100; this.overlay.draw(); }
    else if (el.name === "tol") a.tol = Number(el.value);
    else if (el.name === "key") { a.key = atlasKey(el.value); el.value = a.key; }
    else if (el.name === "ruleColor") a.rules[n][0] = el.value;
    else if (el.name === "ruleBiome") a.rules[n][1] = Number(el.value);
    else if (el.name === "mapW") await game.settings.set(MODULE_ID, "atlasMapWidth", Number(el.value));
    else if (el.name === "mapH") await game.settings.set(MODULE_ID, "atlasMapHeight", Number(el.value));
    else if (el.name === "multi") { await game.settings.set(MODULE_ID, "atlasMultiPlaces", el.checked); this.render(); }
    if (["tol", "ruleColor", "ruleBiome", "key"].includes(el.name)) this.#save();
  }

  static #onTool(event, target) {
    this.tool = target.dataset.tool;
    if (this.tool !== "measure" && this.overlay.measure) { this.overlay.measure = null; this.overlay.draw(); }
    this.render();
  }
  static #onBiome(event, target) { this.paint = Number(target.dataset.code); this.render(); }
  static #onDelRule(event, target) { this.atlas.rules.splice(Number(target.dataset.n), 1); this.#save(); this.render(); }

  static async #onDetect() {
    try {
      await this.atlas.detect();
      this.overlay.draw();
      await this.atlas.save();
    } catch (error) {
      ui.notifications.error(error.message);
    }
  }

  static #onUndo() {
    const prev = this.atlas.undo.pop();
    if (!prev) return;
    this.atlas.cells = prev;
    this.overlay.draw();
    this.#save();
  }

  static async #onGenerate() {
    const k = this.overlay.selected;
    if (k < 0 || this.busy) return;
    this.busy = true; this.render();
    try {
      const scene = await this.atlas.generate(k);
      ui.notifications.info(t("CADASTRE.Atlas.Generated", { name: scene.name }));
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
      this.overlay.draw();
      this.render();
    }
  }

  /** Ouvre la scène d'un lieu ; un lieu reçu d'un autre monde n'a que sa carte : on l'exporte d'abord. */
  static async #onOpenPlace(event, target) {
    const place = this.atlas.gen[target.dataset.key]?.[Number(target.dataset.n)];
    let scene = game.scenes.get(place?.scene);
    const entry = game.journal.get(place?.entry);
    if (!scene && entry) {
      const map = readMap(entry);
      ({ scene } = await exportMap(map, { sourceId: entry.id }));
      map.sceneId = scene.id;
      await saveMap(entry, map);
      place.scene = scene.id;
      await this.atlas.save();
    }
    scene?.view();
  }
}

export function registerAtlas() {
  game.settings.register(MODULE_ID, "atlasMapWidth", { scope: "world", config: false, type: Number, default: 40 });
  game.settings.register(MODULE_ID, "atlasMapHeight", { scope: "world", config: false, type: Number, default: 30 });
  game.settings.register(MODULE_ID, "atlasMultiPlaces", { scope: "world", config: false, type: Boolean, default: false });
}
