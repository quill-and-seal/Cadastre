/**
 * Toits, dans Foundry : posés au-dessus des jetons au sol, chacun s'efface chez le joueur dont un
 * jeton entre dans la maison, et revient quand il en sort. Pour le MJ : un jeton sélectionné, ou la
 * souris au-dessus de la maison, sinon il ne verrait plus ce qu'il a caché dedans.
 * Les murs coupent la vue au ras des façades : un toit dont on voit un bord est donc ajouté à ce que
 * le joueur voit, sinon il resterait dans le noir. Ce qui est dans la maison reste caché dessous.
 */
import { MODULE_ID, log } from "./constants.js";

/** Au-dessus des jetons (700), sous la météo (1000), à élévation égale. */
const SORT_LAYER = 800;
const FADE = 6;

/** Point dans un contour [[x, y], …]. */
export function inRing(ring, x, y) {
  let inside = false;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const [ax, ay] = ring[j], [bx, by] = ring[k];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
/** Points juste devant chaque façade : voir l'un d'eux, c'est voir le toit. */
export function eavePoints(ring, gap = 0.2) {
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  return ring.flatMap((a, k) => {
    const b = ring[(k + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.3) return [];
    let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    return [0.15, 0.5, 0.85].map((t) => [a[0] + (b[0] - a[0]) * t + nx * gap, a[1] + (b[1] - a[1]) * t + ny * gap]);
  });
}

let state = null;
const loadTex = (src) => (foundry.canvas?.loadTexture ?? globalThis.loadTexture)(src);

/** Jetons qui ouvrent les toits pour cet utilisateur, en cases. */
function openers(me) {
  const list = canvas.tokens?.placeables ?? [], own = game.user.isGM ? list.filter((t) => t.controlled) : list.filter((t) => t.isOwner);
  const pts = own.map((t) => t.center);
  if (game.user.isGM && canvas.mousePosition) pts.push(canvas.mousePosition);
  return pts.map((p) => ({ x: (p.x - me.ox) / me.size, y: (p.y - me.oy) / me.size }));
}

function teardown() {
  if (!state) return;
  state.dead = true;
  if (state.tick) canvas.app?.ticker?.remove(state.tick);
  if (state.sight && !state.sight.destroyed) state.sight.destroy();
  if (state.root && !state.root.destroyed) state.root.destroy({ children: true });
  state = null;
}

async function refresh() {
  teardown();
  const data = canvas.scene?.getFlag(MODULE_ID, "roofs");
  if (!data?.items?.length) return;
  const me = state = { dead: false };
  try {
    const pages = await Promise.all(data.pages.map(loadTex));
    if (me.dead) return;
    for (const t of pages) if (t?.baseTexture) { t.baseTexture.mipmap = PIXI.MIPMAP_MODES?.ON ?? 1; t.baseTexture.update?.(); }
    const d = canvas.dimensions, size = d.size, ox = d.sceneX ?? d.sceneRect?.x ?? 0, oy = d.sceneY ?? d.sceneRect?.y ?? 0;
    Object.assign(me, { size, ox, oy });
    const root = me.root = new PIXI.Container();
    root.eventMode = "none";
    root.vellumIgnore = true;
    root._vellumPatch = true;
    Object.assign(root, { elevation: 0, sortLayer: SORT_LAYER, sort: 0 });
    const parent = canvas.primary ?? canvas.stage;
    parent.addChild(root);
    parent.sortDirty = true;
    const k = size / data.ppc;
    me.roofs = data.items.filter((q) => pages[q.p]).map((q) => {
      const sp = new PIXI.Sprite(new PIXI.Texture(pages[q.p].baseTexture ?? pages[q.p], new PIXI.Rectangle(q.u, q.v, q.w, q.h)));
      sp.position.set(ox + q.x * size, oy + q.y * size);
      sp.scale.set(k);
      root.addChild(sp);
      const xs = q.ring.map((p) => p[0]), ys = q.ring.map((p) => p[1]);
      return { sp, ring: q.ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], eave: eavePoints(q.ring), open: false };
    });
    me.tick = () => {
      const tokens = openers(me), step = Math.min(1, ((canvas.app.ticker.deltaMS ?? 16) / 1000) * FADE);
      let changed = false;
      for (const r of me.roofs) {
        const open = tokens.some((t) => t.x > r.box[0] && t.x < r.box[2] && t.y > r.box[1] && t.y < r.box[3] && inRing(r.ring, t.x, t.y));
        if (open !== r.open) { r.open = open; changed = true; }
        const to = open ? 0 : 1, a = r.sp.alpha;
        if (a !== to) { r.sp.alpha = Math.abs(to - a) < 0.02 ? to : a + (to - a) * step; r.sp.visible = r.sp.alpha > 0; }
      }
      if (changed) reveal();
    };
    me.tick();
    canvas.app.ticker.add(me.tick);
    reveal();
  } catch (error) {
    log("Toits non affichés", error);
    if (state === me) teardown();
  }
}

/** Ajoute à la vue du joueur les toits dont il voit un bord. */
function reveal() {
  const me = state, sight = canvas.visibility?.vision?.sight;
  if (!me?.roofs || me.noSight || !sight?.addChild || !canvas.visibility.testVisibility) return;
  try {
    if (!me.sight || me.sight.destroyed || me.sight.parent !== sight) me.sight = sight.addChild(new (PIXI.LegacyGraphics ?? PIXI.Graphics)());
    const g = me.sight;
    g.clear();
    if (!canvas.effects?.visionSources?.size) return;
    g.beginFill(0xff0000);
    for (const r of me.roofs) {
      if (r.open || !r.eave.some(([x, y]) => canvas.visibility.testVisibility({ x: me.ox + x * me.size, y: me.oy + y * me.size }, { tolerance: 0 }))) continue;
      g.drawPolygon(r.ring.flatMap(([x, y]) => [me.ox + x * me.size, me.oy + y * me.size]));
    }
    g.endFill();
  } catch (error) {
    me.noSight = true;
    log("Toits laissés hors de la vue des joueurs", error);
  }
}

export function registerRoofs() {
  Hooks.on("canvasReady", () => refresh());
  Hooks.on("canvasTearDown", () => teardown());
  Hooks.on("sightRefresh", () => reveal());
  Hooks.on("updateScene", (scene, changes) => {
    if (scene.id === canvas.scene?.id && (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.roofs`) || foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.-=roofs`))) refresh();
  });
  Hooks.on("vellumPreload", (scene, add) => { for (const src of scene.getFlag(MODULE_ID, "roofs")?.pages ?? []) add(src); });
}
