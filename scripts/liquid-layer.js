/**
 * Liquides dans la scène Foundry : le relief exporté avec la carte (drapeau `cadastre.relief`), les
 * liquides qui y coulent (liquid.js), les gouttes et les empreintes. Une scène sans relief a un sol
 * plat, avec les murs de Foundry pour barrages.
 *
 * Le MJ décide de ce qui se passe et l'annonce à tous (socket) ; chaque écran refait le même calcul.
 * Les événements sont gardés dans la scène (drapeau `world.cadastreLiquids`, à part des autres pour
 * ne pas recharger l'eau et l'herbe) et rejoués à l'ouverture.
 */
import { MODULE_ID, log } from "./constants.js";
import { diagLine, diagLoaded } from "./diagnostic.js";
import { defaultResolve } from "./render.js";
import { sunState } from "./sun.js";
import { SURFACE_VERT, QUAD_CORNERS, buildField, sampleInto } from "./water.js";
import { waterField } from "./water-layer.js";
import { MAT, emptyRelief, roughen, fillRings, raiseWall, reliefFromPixels, matAt, coarsen, detailPixels, reliefImage } from "./relief.js";
import { Ground } from "./mud.js";
import { Liquid, LIQUIDS, CHUNK, STEP, MARK, eventMarks } from "./liquid.js";
import {
  FILM_FRAG, MARK_VERT, MARK_FRAG, SOIL_FRAG, MARK_FLOATS, packMarks, kindIndex, colorUniforms, opacities, sunVector, groundLook, groundPixels
} from "./liquid-gl.js";

/** Au-dessus de l'eau et de l'herbe, sous les ombres (1.5), les arbres et les jetons. */
const SORT_LAYER = 100, SORT = 1.2;
const FLAG = "cadastreLiquids";
export const LIQUID_LEVELS = { OFF: 0, STILL: 1, FULL: 2 };
/** Événements et marques gardés par scène : au-delà, les plus anciens s'effacent. */
const MAX_EVENTS = 400, MAX_MARKS = 14000;
/** Temps de rattrapage à l'ouverture d'une scène (secondes simulées), et par image (ms). */
/** La boue faite par une eau évaporée se retrouve à l'ouverture de la scène pendant un jour (secondes). */
const MUD_LASTS = 86400;
const CATCH_UP = 90, SLICE_MS = 5;

let state = null, job = 0, saveTimer = null, saving = null;

const setting = (key, fallback) => { try { return game.settings.get(MODULE_ID, key); } catch { return fallback; } };
// Heure réelle, et non celle de Foundry, qui repart de zéro à chaque lancement du monde : les
// événements enregistrés doivent garder leur âge d'une séance à l'autre.
const clock = () => Date.now();
export const isActiveGM = () => game.users?.activeGM ? game.users.activeGM.isSelf : !!game.user?.isGM;

/* ---------- relief ---------- */

async function loadRelief(flag) {
  const img = await fetch(defaultResolve(flag.src)).then((r) => { if (!r.ok) throw new Error(`${r.status} ${flag.src}`); return r.blob(); });
  const bmp = await createImageBitmap(img, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas");
  c.width = flag.W; c.height = flag.H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const rl = reliefFromPixels(g.getImageData(0, 0, flag.W, flag.H).data, flag);
  c.width = c.height = 0;
  bmp.close();
  return rl;
}

/** Scène sans relief exporté : sol plat, matières lues dans les calques de Cadastre s'il y en a. */
function flatRelief(scene, width, height) {
  const rl = emptyRelief(width, height), kind = { sand: MAT.SAND, desert: MAT.SAND, snow: MAT.SNOW, mud: MAT.MUD, gravel: MAT.GRAVEL, scree: MAT.GRAVEL, savanna: MAT.GRASS, wheat: MAT.GRASS, sandstone: MAT.STONE };
  for (const s of scene.getFlag(MODULE_ID, "soil")?.soils ?? []) fillRings(rl, s.rings, (i) => { rl.m[i] = kind[s.id] ?? MAT.EARTH; });
  fillRings(rl, scene.getFlag(MODULE_ID, "wind")?.zone, (i) => { rl.m[i] = MAT.GRASS; });
  fillRings(rl, scene.getFlag(MODULE_ID, "water")?.rings, (i) => { rl.m[i] = MAT.WATER; rl.h[i] = -0.6; });
  return roughen(rl);
}

/** Murs de la scène ajoutés à la main (ceux de l'export sont déjà dans le relief) : ils barrent. */
function addWalls(rl, scene, exported, size, ox, oy) {
  for (const w of scene.walls ?? []) {
    if (!w.move || w.door || (exported && w.getFlag(MODULE_ID, "generated"))) continue;
    const [ax, ay, bx, by] = w.c;
    raiseWall(rl, [[(ax - ox) / size, (ay - oy) / size], [(bx - ox) / size, (by - oy) / size]]);
  }
}

/** Une ligne d'image d'un octet par point doit avoir une longueur multiple de 4. */
const stride = (w) => Math.ceil(w / 4) * 4;
function padded(px, w) {
  const s = stride(w);
  if (s === w) return px;
  const h = px.length / w, out = new Uint8Array(s * h).fill(128);
  for (let y = 0; y < h; y++) out.set(px.subarray(y * w, (y + 1) * w), y * s);
  return out;
}

/* ---------- calque ---------- */

function teardown() {
  job++;
  if (!state) return;
  canvas.app?.ticker?.remove(state.tick);
  if (!state.root.destroyed) state.root.destroy({ children: true });
  for (const t of state.textures) t.destroy(true);
  state.stats?.remove();
  state = null;
}

const npm = (linear = true) => ({ alphaMode: PIXI.ALPHA_MODES?.NPM ?? 0, scaleMode: linear ? PIXI.SCALE_MODES?.LINEAR ?? 1 : 0, mipmap: PIXI.MIPMAP_MODES?.OFF ?? 0 });

export async function refreshLiquids() {
  // Ce que le MJ n'a pas encore enregistré ne doit pas se perdre au rechargement du calque.
  const mine = ++job;
  await flush();
  if (mine !== job) return;
  teardown();
  const my = job, scene = canvas.scene, start = performance.now(), level = Number(setting("liquidLevel", 2));
  // Une case de plusieurs mètres (scène d'hexagone de l'Atlas) : un jeton n'y laisse pas de trace visible.
  if (!scene || scene.getFlag(MODULE_ID, "progressive")) return;
  // Le MJ garde le calque même coupé chez lui : c'est lui qui suit les liquides pour les autres.
  if (!level && !game.user?.isGM) return;
  const d = canvas.dimensions, size = d.size, ox = d.sceneX ?? d.sceneRect?.x ?? 0, oy = d.sceneY ?? d.sceneRect?.y ?? 0;
  const width = (d.sceneWidth ?? d.sceneRect?.width) / size, height = (d.sceneHeight ?? d.sceneRect?.height) / size;
  const flag = scene.getFlag(MODULE_ID, "relief");
  let rl = null, fine = null;
  if (flag?.src) try { rl = await loadRelief(flag); if (flag.F > 1) { fine = rl; rl = coarsen(fine, flag.F); } } catch (error) { log("Relief illisible, sol plat", error); }
  if (my !== job) return;
  const exported = !!rl;
  rl ??= flatRelief(scene, width, height);
  addWalls(rl, scene, exported, size, ox, oy);

  const root = new PIXI.Container();
  root.eventMode = "none";
  root.vellumIgnore = true;
  root._vellumPatch = true;
  root.visible = level > 0;
  Object.assign(root, { elevation: 0, sortLayer: SORT_LAYER, sort: SORT });
  root.position.set(ox, oy);
  root.scale.set(size);
  const parent = canvas.primary ?? canvas.stage;
  parent.addChild(root);
  parent.sortDirty = true;
  const marksBox = root.addChild(new PIXI.Container()), films = root.addChild(new PIXI.Container());

  const groundBox = root.addChildAt(new PIXI.Container(), 0), detail = PIXI.Texture.fromBuffer(fine ? padded(detailPixels(fine, rl), fine.W) : new Uint8Array(4).fill(128), fine ? stride(fine.W) : 4, fine ? fine.H : 1, { ...npm(), format: PIXI.FORMATS?.LUMINANCE ?? 6409 });
  const me = {
    // Les hauteurs fines ne servent qu'à la vue du relief : inutile de les garder chez les joueurs.
    fine: fine && !game.user?.isGM ? { W: fine.W, H: fine.H, R: fine.R } : fine, detail, groundBox, soilBlocks: new Map(), ground: new Ground(rl, { dry: Math.max(1, Number(setting("liquidDry", 30))) * 60 }), soakIn: 0,
    scene, root, films, marksBox, rl, size, ox, oy, level, textures: new Set(), liquids: new Map(), blocks: new Map(), marks: [],
    store: { ev: [], bl: {} }, delayed: [], last: new Map(), epoch: clock(), jump: 0, acc: 0, catchUp: 0, field: undefined,
    sun: sunVector(sunState()), light: sunState().light, stats: diagLine("Liquides"), dirtyMarks: false, ms: 0, slow: 0
  };
  me.textures.add(detail);
  me.now = () => (clock() - me.epoch) / 1000 + me.jump;
  // Vitesse de l'eau : celle du calque de l'eau, ou refaite s'il est coupé. Lue au premier nuage.
  const buf = new Float64Array(5);
  me.current = (x, y, out) => {
    if (me.field === undefined) { const w = scene.getFlag(MODULE_ID, "water"); me.field = waterField() ?? (w?.rings?.length ? buildField(w) : null); }
    if (!me.field) return;
    sampleInto(me.field, x, y, buf);
    out[0] = buf[1]; out[1] = buf[2];
  };
  me.tick = () => tick(me);
  state = me;
  const saved = scene.getFlag("world", FLAG);
  if (saved?.ev) {
    me.store = { ev: foundry.utils.deepClone(saved.ev), bl: foundry.utils.deepClone(saved.bl ?? {}) };
    for (const ev of me.store.ev) apply(me, ev, true);
    if (me.liquids.size) me.catchUp = CATCH_UP;
    me.away = Math.max(0, ...me.store.ev.map((ev) => me.now() - startOf(me, ev)));
  }
  canvas.app.ticker.add(me.tick);
  diagLoaded("liquides", start);
  Hooks.callAll("cadastreLiquidsReady", scene);
}

function liquidOf(me, id) {
  if (!LIQUIDS[id]) id = "blood";
  let q = me.liquids.get(id);
  if (q) return q;
  const dry = Math.max(1, Number(setting("liquidDry", 30))) * 60;
  q = new Liquid(me.rl, id, { current: me.current, puddle: id === "water" ? null : me.liquids.get("water") ?? null, dry });
  if (id === "water") for (const o of me.liquids.values()) o.puddle = q;
  q.box = new PIXI.Container();
  // L'eau versée passe sous les autres liquides, qui s'y délayent.
  if (id === "water") me.films.addChildAt(q.box, 0); else me.films.addChild(q.box);
  q.shared = {
    ...colorUniforms(id), uMurk: new Float32Array(LIQUIDS[id].murk), uK: LIQUIDS[id].k, uGloss: LIQUIDS[id].gloss, uSwell: 1, uSilt: id === "water" ? 1 : 0, uDetail: me.detail, uSpan: new Float32Array(me.fine ? [me.fine.R / stride(me.fine.W), me.fine.R / me.fine.H] : [1, 1]),
    uSun: me.sun, uLight: me.light, uRes: me.rl.R, uPPC: me.size, uTime: 0
  };
  q.blocks = new Map();
  me.liquids.set(id, q);
  return q;
}

/** Rang d'un événement sur l'horloge du calque : son âge est le plus grand du temps réel et du temps du monde. */
const startOf = (me, ev) => me.now() - Math.max(0, (clock() - ev.t) / 1000, (game.time?.worldTime ?? 0) - (ev.w ?? 0) > 60 ? game.time.worldTime - ev.w : 0);

/** Fait arriver un événement sur le calque. replay : la scène s'ouvre, tout est déjà arrivé. */
function apply(me, ev, replay = false) {
  // En direct, un événement arrive maintenant, même si l'horloge du MJ n'est pas à la même heure.
  const start = replay ? startOf(me, ev) : me.now(), old = replay && me.now() - start > 20;
  if (ev.k === "clean") {
    const all = ev.x === undefined;
    for (const q of me.liquids.values()) if (all) q.clean(); else q.clean(ev.x, ev.y, ev.r);
    me.marks = all ? [] : me.marks.filter((m) => Math.hypot(m.x - ev.x, m.y - ev.y) > ev.r);
    me.delayed = all ? [] : me.delayed.filter((m) => Math.hypot(m.x - ev.x, m.y - ev.y) > ev.r);
    if (all) me.ground.clean(); else me.ground.clean(ev.x, ev.y, ev.r);
    me.dirtyMarks = true;
    return;
  }
  if (ev.k === "drag") { me.ground.drag(ev.pts, ev.r); return; }
  if (ev.k === "walk") me.ground.tread(ev.pts, ev.r);
  if (ev.k === "stop") { for (const q of me.liquids.values()) q.stop(ev.key); return; }
  const liquid = ev.k === "walk" ? null : liquidOf(me, ev.c);
  if (ev.k === "pour") {
    // Évaporé depuis longtemps ; avant cela, il coule encore : la boue qu'il a faite reste un jour.
    if (liquid.kind.vanish && me.now() - start > MUD_LASTS) return;
    liquid.pour(ev.x, ev.y, ev.q, ev.d, { radius: ev.r ?? 0.1, start, key: ev.key ?? null });
    return;
  }
  // Gouttes et empreintes : au sol, une marque ; dans l'eau, un peu de trouble.
  for (const m of eventMarks(ev, me.rl)) {
    if (matAt(me.rl, m.x, m.y) !== MAT.WATER) { m.c = ev.c ?? "mud"; m.t = start + m.at; me.marks.push(m); }
    else if (!old && ev.k === "hit" && m.type === MARK.DROP) me.delayed.push({ x: m.x, y: m.y, t: start + m.at, q: m.w * m.l * 9, c: ev.c });
  }
  if (me.marks.length > MAX_MARKS) me.marks.splice(0, me.marks.length - MAX_MARKS);
  me.dirtyMarks = true;
}

/* ---------- événements du MJ ---------- */

/** Annonce un événement (MJ) : posé ici, envoyé aux joueurs, gardé dans la scène. */
export function emitLiquid(ev) {
  if (!state || !game.user?.isGM) return;
  ev = { t: Math.round(clock()), w: Math.round(game.time?.worldTime ?? 0), s: Math.floor(Math.random() * 1e6), ...ev };
  for (const k of ["x", "y", "a", "p", "r", "q"]) if (typeof ev[k] === "number") ev[k] = Math.round(ev[k] * 1000) / 1000;
  if (ev.pts) ev.pts = ev.pts.map((p) => p.map((v) => Math.round(v * 100) / 100));
  record(ev);
  apply(state, ev);
  game.socket?.emit(`module.${MODULE_ID}`, { liquid: ev, scene: state.scene.id });
}

function record(ev) {
  const { store } = state;
  if (ev.k === "clean") {
    store.ev = ev.x === undefined ? [] : store.ev.filter((e) => {
      const [x, y] = e.pts ? e.pts[Math.floor(e.pts.length / 2)] : [e.x, e.y];
      return Math.hypot(x - ev.x, y - ev.y) > ev.r;
    });
  } else if (ev.k === "stop") {
    // Une plaie refermée : la flaque garde ce qui a déjà coulé.
    for (const e of store.ev) if (e.key === ev.key && e.k === "pour") { const t = Math.min(1, (ev.t - e.t) / 1000 / e.d); e.q *= 1 - (1 - t) ** 2; e.d *= Math.max(0.01, t); delete e.key; }
  } else store.ev.push(ev);
  if (store.ev.length > MAX_EVENTS) store.ev.splice(0, store.ev.length - MAX_EVENTS);
  save();
}

/** Jetons qui saignent : { id du jeton: { p (débit 0..1), c (sang), until (ms, facultatif) } }. */
export const bleeders = () => state?.store.bl ?? {};
export function setBleeder(id, value) {
  if (!state || !game.user?.isGM) return;
  if (value) state.store.bl[id] = value; else if (id in state.store.bl) delete state.store.bl[id]; else return;
  game.socket?.emit(`module.${MODULE_ID}`, { bleeders: state.store.bl, scene: state.scene.id });
  save();
}

function save() {
  if (!isActiveGM()) return;
  saveTimer ??= setTimeout(flush, 2500);
}
/** Enregistre ce qui attend. La scène peut être en train de se fermer : ses données sont prises tout de suite. */
function flush() {
  if (saveTimer && state) {
    const { scene, store } = state, ev = foundry.utils.deepClone(store.ev), bl = foundry.utils.deepClone(store.bl);
    // La liste des jetons est vidée puis réécrite : Foundry fusionne, et un jeton guéri y resterait.
    saving = (async () => {
      try {
        await scene.setFlag("world", FLAG, { v: 1, ev, bl: null });
        if (Object.keys(bl).length) await scene.setFlag("world", FLAG, { bl });
      } catch (error) { log("Liquides non enregistrés", error); }
    })();
  }
  clearTimeout(saveTimer);
  saveTimer = null;
  return saving;
}

/* ---------- à chaque image ---------- */

/** Ce qui colle aux semelles sous un point (cases) : épaisseur et sécheresse du plus épais des sangs, ou la boue. */
export function bloodUnder(x, y) {
  let best = null;
  if (!state) return null;
  const wet = state.ground.muddy(x, y);
  if (wet > 0.3) best = { id: "mud", amount: 0.25 + wet * 0.4, dry: 0 };
  const i = Math.floor(y * state.rl.R) * state.rl.W + Math.floor(x * state.rl.R);
  for (const [id, q] of state.liquids) if (id !== "water" && q.amt[i] > (best?.amount ?? 0)) best = { id, amount: q.amt[i], dry: q.dryness(i, state.now()) };
  return best;
}
export const liquidScene = () => (state ? { rl: state.rl, size: state.size, ox: state.ox, oy: state.oy, scene: state.scene, matAt: (x, y) => matAt(state.rl, x, y), muddy: (x, y) => state.ground.muddy(x, y) } : null);

function tick(me) {
  const t0 = performance.now(), dt = Math.min(0.15, (canvas.app.ticker.deltaMS ?? 16) / 1000), now = me.now();
  // Rattrapage à l'ouverture : les flaques d'avant s'étalent en accéléré, sans figer l'écran.
  if (me.catchUp > 0) {
    while (me.catchUp > 0 && performance.now() - t0 < SLICE_MS) {
      let busy = false;
      for (const q of me.liquids.values()) { q.replay = true; if (q.step(now)) busy = true; }
      soak(me, STEP);
      me.catchUp = busy ? me.catchUp - STEP : 0;
    }
    if (me.catchUp <= 0) {
      for (const q of me.liquids.values()) { q.replay = false; q.age(now); }
      // Ce qui a séché entre-temps laisse une boue sèche.
      me.ground.soak(me.liquids.values(), me.away, Infinity);
    }
  } else {
    me.acc = Math.min(STEP * 3, me.acc + dt);
    while (me.acc >= STEP) {
      me.acc -= STEP;
      for (const q of me.liquids.values()) q.step(now);
      soak(me, STEP);
    }
  }
  if (me.delayed.length) me.delayed = me.delayed.filter((m) => { if (m.t > now) return true; liquidOf(me, m.c).add(m.x, m.y, m.q, 0.05, now); return false; });
  bleedInWater(me, now, dt);

  // Une fois par seconde : séchage, évaporation, soleil.
  me.slow += dt;
  if (me.slow > 1) {
    const sun = sunState();
    me.sun.set(sunVector(sun)); me.light = sun.light;
    for (const q of me.liquids.values()) {
      q.evaporate(me.slow);
      // Le séchage est lent : quelques blocs repeints à la fois suffisent.
      const used = [...q.used];
      for (let k = 0; k < Math.min(4, used.length); k++) q.dirty.add(used[(q.turn = ((q.turn ?? 0) + 1) % used.length)]);
    }
    me.slow = 0;
  }
  if (me.level) draw(me, now);
  me.ms = me.ms * 0.95 + (performance.now() - t0) * 0.05;
  if (me.stats && Math.random() < 0.05) me.stats.textContent = `Liquides : ${me.marks.length} marques · ${[...me.liquids.values()].reduce((s, q) => s + q.film.size + q.murk.size, 0)} blocs actifs · calcul ${me.ms.toFixed(2)} ms`;
}

/** La terre boit quatre fois par seconde : assez pour la voir changer. */
function soak(me, dt) {
  if ((me.soakIn += dt) < 0.25) return;
  me.ground.soak(me.liquids.values(), me.soakIn);
  me.soakIn = 0;
}

/** L'eau se trouble autour d'un jeton qui saigne, et le nuage s'étire derrière lui quand il avance. */
function bleedInWater(me, now, dt) {
  for (const [id, b] of Object.entries(me.store.bl)) {
    if (!b || (b.until && clock() > b.until)) continue;
    const token = canvas.tokens?.get(id);
    if (!token || token.document.hidden || token.document.elevation > 0) { me.last.delete(id); continue; }
    const c = token.center, x = (c.x - me.ox) / me.size, y = (c.y - me.oy) / me.size, p = me.last.get(id) ?? [x, y];
    const L = Math.hypot(x - p[0], y - p[1]);
    me.last.set(id, [x, y]);
    if (L > 3) continue;
    // En mouvement, la plaie se rince : le jeton laisse plus de sang derrière lui.
    const r = token.w / me.size / 2, q = (b.p * dt * 0.11 + b.p * L * 0.1) * (r / 0.5), n = Math.max(1, Math.ceil(L / 0.12));
    for (let k = 1; k <= n; k++) {
      // Un point du corps, jamais tout à fait le même : un pied dans l'eau suffit à la troubler.
      const a = now * 1.7 + k, u = p[0] + ((x - p[0]) * k) / n + Math.cos(a) * r * 0.5, v = p[1] + ((y - p[1]) * k) / n + Math.sin(a * 1.3) * r * 0.5;
      if (matAt(me.rl, u, v) === MAT.WATER) liquidOf(me, b.c).add(u, v, q / n, Math.min(0.45, r * 0.45), now);
    }
  }
}

function draw(me, now) {
  const ppc = me.size * Math.abs(canvas.stage.scale.x) * (canvas.app.renderer.resolution ?? 1);
  const budget = performance.now() + 4;
  for (const q of me.liquids.values()) {
    Object.assign(q.shared, { uTime: me.level > 1 ? now % 3600 : 0, uPPC: ppc, uLight: me.light });
    for (const c of q.dirty) {
      if (performance.now() > budget) break;
      q.dirty.delete(c);
      let b = q.blocks.get(c);
      if (!b) {
        const S = CHUNK + 4, data = new Uint8Array(S * S * 4), tex = PIXI.Texture.fromBuffer(data, S, S, npm());
        const { x0, y0, geo } = blockGeometry(me, c);
        const shader = PIXI.Shader.from(SURFACE_VERT, FILM_FRAG, Object.assign(Object.create(null), q.shared, { uTex: tex, uGround: lookOf(me, c), uOrigin: new Float32Array([x0, y0]) }));
        b = { data, tex, shader, mesh: q.box.addChild(new PIXI.Mesh(geo, shader, undefined, PIXI.DRAW_MODES.TRIANGLE_STRIP)) };
        me.textures.add(tex);
        q.blocks.set(c, b);
      }
      q.pixels(c, now, b.data);
      b.tex.baseTexture.update();
      b.mesh.visible = q.used.has(c);
    }
    for (const b of q.blocks.values()) { const u = b.shader.uniforms; u.uTime = q.shared.uTime; u.uPPC = ppc; u.uLight = me.light; }
  }
  drawGround(me, budget);
  if (me.dirtyMarks) {
    me.dirtyMarks = false;
    drawMarks(me);
  }
  if (me.marksMesh) Object.assign(me.marksMesh.shader.uniforms, { uTime: now, uPPC: ppc, uLight: me.light });
}

/** Aspect du sol d'un bloc, partagé par tout ce qui s'y dessine. */
function lookOf(me, c) {
  let t = me.blocks.get(c);
  if (!t) { t = PIXI.Texture.fromBuffer(groundPixels(me.rl, c, me.ground.cw), CHUNK + 4, CHUNK + 4, npm()); me.blocks.set(c, t); me.textures.add(t); }
  return t;
}

/** Coin et taille d'un bloc, en cases. */
function blockGeometry({ rl, ground }, c) {
  const x0 = ((c % ground.cw) * CHUNK) / rl.R, y0 = (Math.floor(c / ground.cw) * CHUNK) / rl.R, x1 = Math.min(rl.width, x0 + CHUNK / rl.R), y1 = Math.min(rl.height, y0 + CHUNK / rl.R);
  return { x0, y0, geo: new PIXI.Geometry().addAttribute("aVertexPosition", new Float32Array([x0, y0, x1, y0, x0, y1, x1, y1]), 2) };
}

function drawGround(me, budget) {
  for (const c of me.ground.dirty) {
    if (performance.now() > budget) break;
    me.ground.dirty.delete(c);
    let b = me.soilBlocks.get(c);
    if (!b) {
      const S = CHUNK + 4, data = new Uint8Array(S * S * 4), tex = PIXI.Texture.fromBuffer(data, S, S, npm()), { x0, y0, geo } = blockGeometry(me, c);
      const shader = PIXI.Shader.from(SURFACE_VERT, SOIL_FRAG, { uTex: tex, uGround: lookOf(me, c), uOrigin: new Float32Array([x0, y0]), uRes: me.rl.R, uSun: me.sun, uLight: me.light });
      b = { data, tex, shader, mesh: me.groundBox.addChild(new PIXI.Mesh(geo, shader, undefined, PIXI.DRAW_MODES.TRIANGLE_STRIP)) };
      me.textures.add(tex);
      me.soilBlocks.set(c, b);
    }
    me.ground.pixels(c, b.data);
    b.tex.baseTexture.update();
  }
  for (const b of me.soilBlocks.values()) b.shader.uniforms.uLight = me.light;
}

function drawMarks(me) {
  const list = me.marks;
  if (!me.marksMesh && !list.length) return;
  const data = new Float32Array(Math.max(1, list.length) * MARK_FLOATS);
  // Par liquide : les marques gardent leur ordre d'arrivée dans chacun.
  const look = (x, y) => groundLook(matAt(me.rl, x, y));
  let o = 0;
  for (const m of list) { data.set(packMarks([{ ...m, at: m.t }], 0, look, kindIndex(m.c)), o); o += MARK_FLOATS; }
  if (!me.marksMesh) {
    me.marksBuf = new PIXI.Buffer(data, false, false);
    const geo = new PIXI.Geometry().addAttribute("aVertexPosition", new PIXI.Buffer(QUAD_CORNERS, true, false), 2), stride = MARK_FLOATS * 4;
    ["aA", "aB", "aC", "aD"].forEach((name, k) => geo.addAttribute(name, me.marksBuf, 4, false, PIXI.TYPES.FLOAT, stride, k * 16, true));
    geo.instanced = true;
    const shader = PIXI.Shader.from(MARK_VERT, MARK_FRAG, { ...colorUniforms(), uKs: opacities(), uSun: me.sun, uLight: me.light, uTime: 0, uPPC: me.size, uFly: me.level > 1 ? 1 : 0, uDry: Number(setting("liquidDry", 30)) * 60 });
    me.marksMesh = me.marksBox.addChild(new PIXI.Mesh(geo, shader, undefined, PIXI.DRAW_MODES.TRIANGLE_STRIP));
  } else me.marksBuf.update(data);
  me.marksMesh.geometry.instanceCount = Math.max(1, list.length);
  me.marksMesh.visible = list.length > 0;
}

/** Montre ou cache le relief, pour le MJ. */
export function toggleRelief(on) {
  if (!state) return false;
  if (state.reliefMesh) { state.reliefMesh.destroy(); state.reliefMesh = null; }
  if (!on) return false;
  const rl = state.fine?.h ? state.ground.over(state.fine) : state.rl, tex = PIXI.Texture.fromBuffer(reliefImage(rl), rl.W, rl.H, { ...npm(), mipmap: PIXI.MIPMAP_MODES?.ON ?? 2 });
  // Au-dessus du sol abîmé, sous les liquides.
  const sprite = state.reliefMesh = state.root.addChildAt(new PIXI.Sprite(tex), 1);
  sprite.scale.set(1 / rl.R);
  sprite.once("destroyed", () => tex.destroy(true));
  return true;
}

/* ---------- réglages et hooks ---------- */

export function registerLiquids() {
  const reg = (key, o) => game.settings.register(MODULE_ID, key, { name: `CADASTRE.Settings.${key}`, hint: `CADASTRE.Settings.${key}Hint`, config: true, ...o });
  reg("liquidLevel", { scope: "client", type: Number, default: 2, choices: Object.fromEntries([0, 1, 2].map((n) => [n, `CADASTRE.Settings.liquidLevels.${n}`])), onChange: () => refreshLiquids() });
  reg("liquidDry", { scope: "world", type: Number, default: 30, range: { min: 1, max: 480, step: 1 }, onChange: () => refreshLiquids() });
  Hooks.once("ready", () => game.socket?.on(`module.${MODULE_ID}`, (msg, userId) => {
    if (!state || msg?.scene !== state.scene.id || (userId && !game.users.get(userId)?.isGM)) return;
    if (msg.liquid) { if (game.user.isGM) record(msg.liquid); else state.store.ev.push(msg.liquid); apply(state, msg.liquid); }
    if (msg.bleeders) state.store.bl = msg.bleeders;
  }));
  Hooks.on("canvasReady", () => refreshLiquids());
  Hooks.on("canvasTearDown", () => { flush(); teardown(); });
  Hooks.on("updateScene", (scene, changes) => {
    if (scene.id === canvas.scene?.id && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.relief`)) refreshLiquids();
  });
  // Du temps passe dans le monde (repos, voyage) : le sang sèche d'autant.
  Hooks.on("updateWorldTime", (time, delta) => {
    if (!state || !(delta > 60)) return;
    state.jump += delta;
    for (const q of state.liquids.values()) { q.evaporate(delta); for (const c of q.used) q.dirty.add(c); for (const s of q.sources) s.start += delta; }
    state.ground.soak(state.liquids.values(), delta, Infinity);
  });
  Hooks.on("vellumPreload", (scene, add) => { const r = scene.getFlag(MODULE_ID, "relief"); if (r?.src) add(r.src); });
}
