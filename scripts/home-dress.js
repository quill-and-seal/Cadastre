/**
 * Mobilier d'un bâtiment d'agglomération, selon son rôle. Tout est fait d'objets ordinaires,
 * retouchables à la main. Repère de la pièce : x le long de la façade, y vers le fond (en cases).
 */
import { PROP_BY_ID } from "./catalog.js";
import * as M from "./model.js";

const pick = (list, rand) => list[Math.floor(rand() * list.length)];
/** Écart entre un meuble et le milieu du mur. */
const GAP = 0.2;

/** Pièce rectangulaire [x0, y0, x1, y1] : pose des meubles sans qu'ils se touchent, passages libres. */
function room(map, f, [x0, y0, x1, y1], rand, clear) {
  const taken = clear.map((q) => [...q]), hit = (q, m = 0.04) => taken.some((o) => q[0] < o[2] - m && q[2] > o[0] + m && q[1] < o[3] - m && q[3] > o[1] + m);
  const rect = (type, x, y, turn, k) => { const d = PROP_BY_ID.get(type), side = Math.abs(turn) % 180 === 90, w = (side ? d.h : d.w) * k / 2, h = (side ? d.w : d.h) * k / 2; return [x - w, y - h, x + w, y + h]; };
  const put = (type, x, y, turn = 0, { k = 1, flat = false, tilt = 0, tuck = 0.04, seed = Math.floor(rand() * 997) } = {}) => {
    const q = rect(type, x, y, turn, k);
    if (q[0] < x0 + 0.1 || q[1] < y0 + 0.1 || q[2] > x1 - 0.1 || q[3] > y1 - 0.1 || (!flat && hit(q, tuck))) return null;
    if (!flat) taken.push(q);
    const [u, v] = f.local(x, y);
    return M.addProp(map, type, u, v, f.angle + turn + (rand() - 0.5) * tilt, k, seed);
  };
  /** Contre un mur : back (fond), left, right, front. at : place le long du mur, de 0 à 1 ; sinon au hasard. */
  const wall = (type, sides, { k = 1, at = null, tilt = 0, tries = 7 } = {}) => {
    const d = PROP_BY_ID.get(type), w = d.w * k, h = d.h * k;
    for (const side of [sides].flat()) {
      const long = side === "back" || side === "front", a = (long ? x0 : y0) + GAP + w / 2, b = (long ? x1 : y1) - GAP - w / 2;
      if (b < a - 0.01) continue;
      for (let t = 0; t < (at === null ? tries : 1); t++) {
        const s = a + (b - a) * (at === null ? rand() : at), o = GAP + h / 2;
        const p = side === "back" ? put(type, s, y1 - o, 180, { k, tilt }) : side === "front" ? put(type, s, y0 + o, 0, { k, tilt }) : side === "left" ? put(type, x0 + o, s, -90, { k, tilt }) : put(type, x1 - o, s, 90, { k, tilt });
        if (p) return p;
      }
    }
    return null;
  };
  return { put, wall, w: x1 - x0, d: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, x0, y0, x1, y1, hit, rect };
}
const SIDES = ["back", "left", "right"];
const shuffle = (list, rand) => list.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);

/** Table et ses sièges, au milieu ou près de (x, y). */
function dine(R, type, x, y, turn, k, rand, seat = "chair") {
  if (!R.put(type, x, y, turn, { k })) return false;
  const d = PROP_BY_ID.get(type), n = Math.max(1, Math.floor((d.w * k) / 0.85)), sk = seat === "chair" ? 0.72 : 0.85;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    if (rand() < 0.12) continue;
    const u = ((i + 0.5) / n - 0.5) * d.w * k * 0.92, v = s * ((d.h * k) / 2 + 0.3), [dx, dy] = Math.abs(turn) % 180 === 90 ? [v, u] : [u, v];
    // Le dossier regarde vers l'extérieur de la table.
    R.put(seat, x + dx, y + dy, Math.abs(turn) % 180 === 90 ? (s > 0 ? 90 : -90) : s > 0 ? 180 : 0, { k: sk, tilt: 22, tuck: 0.2 });
  }
  return true;
}

/**
 * @param {object} map
 * @param {object} f  rectangle du bâtiment (town.js, frame) : w, d, angle, local(x, y)
 * @param {string} role  house, inn, temple, hall ou forge
 * @param {{door:number, doorW:number, split:number|null, pass:number}} o  porte (le long de la façade), cloison et son passage
 */
export function furnishHome(map, f, role, rand, { door, doorW, split = null, pass = 0 }) {
  const { w, d } = f, entry = [door - doorW / 2 - 0.1, 0, door + doorW / 2 + 0.1, Math.min(1.5, d * 0.3)];
  const front = room(map, f, [0, 0, w, split ?? d], rand, [entry, ...(split ? [[pass - 0.6, split - 1.1, pass + 0.6, split]] : [])]);
  const back = split ? room(map, f, [0, split, w, d], rand, [[pass - 0.6, split, pass + 0.6, split + 1]]) : null;
  const R = front, sides = shuffle(SIDES, rand);
  if (role === "house") {
    const small = Math.min(0.85, Math.max(0.6, Math.min(w, d) / 6));
    R.wall("ihearth", sides, { k: small, at: 0.5 }) || R.wall("ihearth", sides, { k: 0.6 });
    // Lit dans un coin du fond, la tête au mur.
    const corner = rand() < 0.5 ? 0 : 1, bk = 0.9;
    R.wall("bed", "back", { k: bk, at: corner }) || R.wall("bed", "back", { k: bk, at: 1 - corner }) || R.wall("bed", sides, { k: 0.8 });
    if (w * d > 34 && rand() < 0.6) R.wall("bed", "back", { k: 0.8 });
    const tx = R.cx + (door < R.cx ? 0.35 : -0.35), ty = R.cy - 0.1, turn = rand() < 0.5 ? 0 : 90;
    if (rand() < 0.6) R.put("irug", tx, ty, turn, { k: Math.min(0.95, Math.min(w, d) / 5.5), flat: true, tilt: 5 });
    dine(R, rand() < 0.3 ? "iround" : "table", tx, ty, turn, 0.8, rand) || dine(R, "table", tx, ty, 90 - turn, 0.7, rand) || dine(R, "iround", R.cx, R.cy, 0, 0.75, rand, "istool");
    R.wall("chest", sides, { k: 0.75 });
    for (const [type, k, p] of shuffle([["ishelf", 0.75, 0.8], ["iwardrobe", 0.85, 0.65], ["idesk", 0.8, 0.25], ["iworkbench", 0.75, 0.3], ["hsacks", 0.5, 0.35]], rand)) if (rand() < p) R.wall(type, [...sides, "front"], { k });
    for (let n = 1 + Math.floor(rand() * 2); n--;) R.wall(pick(["barrel", "crate"], rand), ["front", ...sides], { k: 0.7, tilt: 12 });
    return;
  }
  if (role === "inn") {
    // Comptoir devant la cloison, étagères derrière, tabourets devant.
    const bk = Math.min(1, (w - 3.2) / 4), bx = pass > w / 2 ? 0.5 + 2 * bk : w - 0.5 - 2 * bk, by = R.y1 - 1.5;
    if (bk > 0.4 && R.put("ibar", bx, by, 180, { k: bk })) {
      for (let s = -1.4; s <= 1.5; s += 0.95) R.put("istool", bx + s * bk, by - 0.8 * Math.max(0.8, bk), 0, { k: 0.85, tilt: 90 });
      for (const s of [-1, 1]) R.put("ishelf", bx + s * bk, R.y1 - 0.4, 180, { k: 0.85 * bk });
    }
    const warm = pass > w / 2 ? ["right", "left"] : ["left", "right"];
    R.wall("ihearth", warm, { k: 1, at: 0.4 }) || R.wall("ihearth", warm, { k: 0.8, at: 0.1 }) || R.wall("ihearth", warm, { k: 0.7 });
    // Tables en quinconce : on essaie des places de plus en plus serrées.
    for (let n = 0, t = 0; t < 90 && n < (w * R.d) / 9; t++) {
      const x = 1.3 + rand() * (w - 2.6), y = 1.2 + rand() * Math.max(0.1, by - 2.6);
      if (R.hit([x - 1.15, y - 1, x + 1.15, y + 1])) continue;
      n++;
      if (rand() < 0.32) dine(R, "iround", x + 0.2, y, 0, 0.9, rand, "istool");
      else if (R.put("table", x, y, 90, { k: 0.95 })) for (const s of [-1, 1]) R.put("vbench", x + s * 0.75, y, 90, { k: 1.05, tuck: 0.12 });
    }
    R.wall("irack", ["front", "left", "right"], { k: 0.8 });
    for (let n = 3; n--;) R.wall(pick(["barrel", "crate"], rand), ["front", "left", "right"], { k: 0.75, tilt: 10 });
    const B = back;
    B.wall("ikegs", ["back", "right", "left"], { k: 0.9, at: 0.03 });
    B.wall("ihearth", ["back", "left", "right"], { k: 0.8 });
    B.put("table", B.cx + 0.3, B.cy, 0, { k: 0.75 });
    B.wall("icauldron", ["left", "right", "back"], { k: 0.8 });
    for (const [t, k] of [["ishelf", 0.8], ["hsacks", 0.6], ["barrel", 0.8], ["crate", 0.75], ["barrel", 0.75], ["crate", 0.7]]) B.wall(t, ["back", "left", "right", "front"], { k, tilt: 6 });
    return;
  }
  if (role === "temple") {
    const top = d - 1.9, cloth = Math.floor(rand() * 997);
    for (let y = 1.8, L = 0; y + 1.2 < top; y += 2.8, L++) if (L < 8) R.put("irug", w / 2, y + 0.1, 90, { k: 0.95, flat: true, seed: cloth });
    R.wall("istatue", "back", { k: Math.min(0.75, w / 8), at: 0.5 });
    R.put("ialtar", w / 2, top - 0.35, 180, { k: 1 });
    for (const s of [-1, 1]) R.put("icandles", w / 2 + s * 1.75, top - 0.35, 0, { k: 1.1 });
    // Des colonnes dans un temple large ; dans un petit, la place va aux bancs.
    const nave = w > 8.5;
    if (nave) for (let y = 2.6; y < d - 2.5; y += 2.6) for (const x of [1.0, w - 1.0]) R.put("pillar", x, y, 0, { k: 0.8 });
    const span = w / 2 - 1.1 - (nave ? 1.55 : 0.35);
    if (span > 0.7) for (let y = 2.1; y < top - 1.9; y += 1.05) for (const s of [-1, 1]) R.put("vbench", w / 2 + s * (1.1 + span / 2), y, 180, { k: Math.min(1.4, span / 1.55) });
    R.wall("chest", ["left", "right"], { k: 0.75 }); R.wall("ishelf", ["left", "right"], { k: 0.8 });
    return;
  }
  if (role === "hall") {
    R.wall("ihearth", ["left", "right"], { k: 1.05, at: 0.5 });
    const turn = w > R.d ? 0 : 90;
    R.put("irug", R.cx, R.cy, turn, { k: Math.min(1.6, R.w / 4, R.d / 3), flat: true });
    dine(R, "ilongtable", R.cx, R.cy, turn, 1, rand) || dine(R, "table", R.cx, R.cy, turn, 1, rand);
    for (const [t, k] of [["irack", 0.9], ["ishelf", 0.9], ["chest", 0.8]]) R.wall(t, ["front", "left", "right"], { k });
    for (const x of [0.6, w - 0.6]) R.put("icandles", x, 0.6, 0, { k: 1 });
    const B = back;
    B.wall("idesk", "back", { k: 1, at: 0.5 }); B.put("chair", B.cx, d - 1.5, 0, { k: 0.75, tilt: 20 });
    for (const [t, k] of [["ishelf", 1], ["chest", 0.85], ["chest", 0.85], ["ishelf", 0.9], ["iwardrobe", 0.9]]) B.wall(t, ["back", "left", "right"], { k });
    return;
  }
  if (role === "forge") {
    R.wall("iforge", "back", { k: Math.min(1, w / 5.2), at: 0.35 }) || R.wall("iforge", sides, { k: 0.75 });
    R.put("vanvil", R.cx + 0.1, R.cy - 0.4, 20, { k: 1 }) || R.put("vanvil", R.cx - 1, R.cy - 0.6, -20, { k: 0.9 });
    for (const [t, k] of [["iworkbench", 0.9], ["irack", 0.9], ["vtrough", 0.7], ["barrel", 0.75], ["crate", 0.75], ["ishelf", 0.7], ["vwoodpile", 0.6], ["crate", 0.65]]) R.wall(t, ["left", "right", "back", "front"], { k, tilt: 3 });
  }
}
