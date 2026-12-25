import test from "node:test";
import assert from "node:assert/strict";
import { PROPS } from "../scripts/catalog.js";
import { renderSVG } from "../scripts/render.js";
import { normalizeMap } from "../scripts/model.js";
import { cast } from "../scripts/finish/ink.js";
import { harbor } from "../tools/pilot-harbor.mjs";

test("objets du port : deux états dessinés sans erreur", () => {
  for (const p of PROPS.filter((q) => q.harbor)) for (const s of [0, 1, 7, 2 ** 20]) for (const hurt of [false, true]) assert.ok(!/NaN|undefined/.test(p.make(s, hurt, 30)), `${p.id} ${s} ${hurt}`);
});

test("scène pilote : intacte et attaquée, stable après enregistrement", () => {
  for (const war of [false, true]) {
    const map = harbor(war), svg = renderSVG(map);
    assert.ok(!/NaN|undefined/.test(svg));
    assert.equal(renderSVG(normalizeMap(JSON.parse(JSON.stringify(map)))), svg);
    assert.equal(map.finish.fires.length > 0, war);
  }
});

test("ombre portée : du même côté quelle que soit la rotation de l'objet", () => {
  const far = (rot) => { const n = cast("M0 0L1 0L1 1L0 1Z", 2, rot).match(/d="M(\S+) (\S+?)L/).slice(1).map(Number), a = (rot * Math.PI) / 180; return [n[0] * Math.cos(a) - n[1] * Math.sin(a), n[0] * Math.sin(a) + n[1] * Math.cos(a)]; };
  const [x, y] = far(0), [u, v] = far(180);
  assert.ok(Math.abs(x - u) < 0.01 && Math.abs(y - v) < 0.01);
});
