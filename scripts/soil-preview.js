/**
 * Sols au vent dans l'éditeur : un canevas WebGL au-dessus du sol dessiné et sous l'eau animée,
 * qui redessine les sols naturels (soil.js). Le bouton du vent (barre du haut) les anime ; sinon
 * ils restent figés, sans répétition visible de la tuile.
 */
import { soilFlag, soilTile, soilMask, soilUniforms, ringsBox, boxTriangles, SOIL_FRAG } from "./soil.js";
import { SURFACE_VERT } from "./water.js";
import { log } from "./constants.js";

const UNIFORMS = ["projectionMatrix", "translationMatrix", "uTex", "uMask", "uMapSize", "uWind", "uGrain",
  "uKind", "uTime", "uI", "uForce", "uSpeed", "uPPC", "uTile", "uThin", "uSway", "uDetail"];

export class SoilPreview {
  constructor(editor) {
    this.editor = editor;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "cad-wind cad-soil-gl";
    // Sous l'eau animée, l'herbe, les chemins, objets et murs.
    editor.el.viewport.insertBefore(this.canvas, editor.el.svgMid ?? editor.el.svgTop ?? null);
    this.soils = [];
    this.time = 0;
    this._key = "";
    this._shape = null;
    this._job = 0;
    try {
      const gl = this.canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true });
      if (!gl) throw new Error("WebGL indisponible");
      this.gl = gl;
      this.prog = program(gl, SURFACE_VERT, SOIL_FRAG);
      this.u = Object.fromEntries(UNIFORMS.map((k) => [k, gl.getUniformLocation(this.prog, k)]));
      this.aPos = gl.getAttribLocation(this.prog, "aVertexPosition");
    } catch (error) {
      log("Sols au vent indisponibles (WebGL)", error);
      this.gl = null;
      this.canvas.hidden = true;
      return;
    }
    this.rebuild();
    this._loop();
  }

  get enabled() { return !!this.editor.windPreview?.enabled; }

  /** La carte a changé : les sols seront revus un peu plus tard (pas à chaque coup de pinceau). */
  invalidate() {
    if (!this.gl) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.rebuild(), 250);
  }

  async rebuild() {
    const job = ++this._job, flag = soilFlag(this.editor.map);
    const shape = flag ? JSON.stringify(flag) : "";
    if (shape === this._shape) return;
    try {
      const gl = this.gl, soils = [];
      for (const { id, rings } of flag?.soils ?? []) {
        // Tuile : la même pour un sol et un vent donnés, gardée d'une retouche à l'autre.
        const tileKey = `${id}|${flag.wind.dir}`;
        const old = this.soils.find((s) => s.tileKey === tileKey);
        const tile = old?.tile ?? await soilTile(id, flag.wind);
        if (job !== this._job) return;
        soils.push({
          id, tileKey, tile,
          tex: old?.tex ?? texture(gl, tile, true),
          mask: texture(gl, soilMask(rings, flag.width, flag.height), false),
          tri: boxTriangles(ringsBox(rings)),
          u: soilUniforms(id, tile.tile, flag.wind, flag.width, flag.height)
        });
      }
      for (const s of this.soils) {
        gl.deleteTexture(s.mask);
        if (!soils.some((n) => n.tex === s.tex)) gl.deleteTexture(s.tex);
      }
      this.soils = soils;
      this._shape = shape;
      this._key = "";
    } catch (error) {
      log("Sols au vent : préparation impossible", error);
    }
  }

  _loop() {
    let last = performance.now();
    const step = (now) => {
      this._frame = requestAnimationFrame(step);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!document.hidden) this.draw(dt);
    };
    this._frame = requestAnimationFrame(step);
  }

  draw(dt) {
    const vp = this.editor.el.viewport.getBoundingClientRect();
    if (!vp.width || !vp.height) return;
    const dpr = window.devicePixelRatio || 1, { s, tx, ty } = this.editor.view;
    const key = `${vp.width}|${vp.height}|${dpr}|${s}|${tx}|${ty}|${this.soils.length}|${this._shape}`;
    // Figé et vue inchangée : l'image d'avant est encore bonne.
    if (this.enabled && this.soils.length) this.time += dt;
    else if (key === this._key) return;
    this._key = key;
    const gl = this.gl, W = Math.round(vp.width * dpr), H = Math.round(vp.height * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.soils.length) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);
    gl.uniformMatrix3fv(this.u.translationMatrix, false, [s * dpr, 0, 0, 0, s * dpr, 0, tx * dpr, ty * dpr, 1]);
    gl.uniformMatrix3fv(this.u.projectionMatrix, false, [2 / W, 0, 0, 0, -2 / H, 0, -1, 1, 1]);
    if (!this.buf) this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(this.aPos);
    for (const soil of this.soils) {
      const u = { ...soil.u, uTime: this.time, uPPC: s * dpr };
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, soil.tex); gl.uniform1i(this.u.uTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, soil.mask); gl.uniform1i(this.u.uMask, 1);
      for (const [k, v] of Object.entries(u)) {
        if (v instanceof Float32Array) (v.length === 3 ? gl.uniform3fv : gl.uniform2fv).call(gl, this.u[k], v);
        else gl.uniform1f(this.u[k], v);
      }
      gl.bufferData(gl.ARRAY_BUFFER, soil.tri, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  destroy() {
    if (this._frame) cancelAnimationFrame(this._frame);
    clearTimeout(this._timer);
    this._job++;
    this.canvas.remove();
  }
}

function program(gl, vs, fs) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

/** Tuile (pixels bruts, répétée, avec ses niveaux de détail) ou masque (canevas, bords fixes). */
function texture(gl, src, tile) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (tile) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.size, src.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const wrap = tile ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (tile) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, tile ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  return t;
}
