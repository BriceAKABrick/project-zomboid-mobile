import { CAM_F, CAM_R, CAM_U, viewX, viewY } from './camera';
import { Mesh, Program, type GL } from './gl';
import type { Bounds } from './mesh';
import { BLIT_FS, DEPTH_FS, MAX_LIGHTS, POST_FS, QUAD_VS, SKIN_VS, WORLD_FS, WORLD_VS } from './shaders';
import { mul, ortho, type Mat4, type V3 } from '../core/math';
import { paintAll, LAYER_COUNT, TS, type Tex } from '../art/textures';
import { iconPage } from '../art/icons';
import { humanTexture, zombieLook } from '../art/human';

export interface Light { x: number; y: number; z: number; r: number; color: V3; /** under a roof: lights the ground but shows no halo */ covered?: boolean; room?: [number, number, number, number] }
export interface BuildingView { solid: Mesh; furn: Mesh; roof: Mesh; dyn: Mesh; glass: Mesh; roofFade: number; cut: number }
export interface SkinView { mesh: Mesh; bones: Float32Array; inside: boolean; x: number; z: number; alpha?: number; flash?: number }
export interface Sky { sunDir: V3; sunCol: V3; sky: V3; bounce: V3; ambIn: V3; fogCol: V3; night: number }
export interface FrameInput {
  chunks: Mesh[]; fx: Mesh[]; /** built structures: drawn and casting shadows */ cast: Mesh[]; hurt: number; buildings: BuildingView[]; skins: SkinView[]; lights: Light[]; sky: Sky;
  cam: { x: number; y: number; z: number; ppm: number };
  player: { x: number; y: number; z: number; inside: number };
  vis: Float32Array; flash: { x: number; z: number; k: number };
  time: number; wind: number; wet: number; /** snow in the air, snow on the ground, leaf color and bare branches, all 0..1 */ flakes: number; snow: number; green: number; bare: number; rain: number; fog: number; lightning: number; sight: number; fade: number;
}
export type Quality = 'low' | 'medium' | 'high';
export type PixelSize = 'fine' | 'standard' | 'chunky';

const FAR = 160;

export class Renderer {
  gl: GL; w = 0; h = 0; scale = 1;
  stats = { draws: 0, tris: 0 };
  quality: Quality = 'high'; pixel: PixelSize = 'standard';
  private world: Program; private skin: Program; private dw: Program; private ds: Program; private post: Program; private blit: Program;
  private tex: WebGLTexture; private visTex: WebGLTexture; private shTex!: WebGLTexture; private shFbo!: WebGLFramebuffer; private shSize = 0;
  private fbo!: WebGLFramebuffer; private fboGlass!: WebGLFramebuffer; private col!: WebGLTexture; private nrm!: WebGLTexture; private dep!: WebGLTexture;
  private pFbo!: WebGLFramebuffer; private pCol!: WebGLTexture;
  private empty: WebGLVertexArrayObject; private visN = 0;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available on this device.');
    this.gl = gl;
    this.world = new Program(gl, WORLD_VS, WORLD_FS); this.skin = new Program(gl, SKIN_VS, WORLD_FS);
    this.dw = new Program(gl, WORLD_VS, DEPTH_FS); this.ds = new Program(gl, SKIN_VS, DEPTH_FS);
    this.post = new Program(gl, QUAD_VS, POST_FS); this.blit = new Program(gl, QUAD_VS, BLIT_FS);
    this.empty = gl.createVertexArray()!;
    this.tex = gl.createTexture()!; this.visTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, TS, TS, LAYER_COUNT);
    paintAll((i, t) => this.setLayer(i, t, false), { items: iconPage, zombie: v => humanTexture(zombieLook(v), { stage: v % 3, seed: 40 + v }) });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }
  setLayer(i: number, t: Tex, mips = true) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TS, TS, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(t.d.buffer));
    if (mips) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  private t2d(ifmt: number, fmt: number, type: number, w: number, h: number) {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  /** Picks an integer device-pixel size per art pixel so the art is never blurred or uneven. */
  resize(cssW: number, cssH: number, dpr: number) {
    const gl = this.gl, W = Math.max(2, Math.round(cssW * dpr)), H = Math.max(2, Math.round(cssH * dpr));
    const target = this.pixel === 'fine' ? 560 : this.pixel === 'chunky' ? 270 : 400;
    const scale = Math.max(1, Math.round(Math.min(W, H) / target));
    const w = Math.ceil(W / scale) + 2, h = Math.ceil(H / scale) + 2;
    if (w === this.w && h === this.h && this.canvas.width === W && this.canvas.height === H) return;
    this.canvas.width = W; this.canvas.height = H; this.w = w; this.h = h; this.scale = scale;
    for (const t of [this.col, this.nrm, this.dep, this.pCol]) if (t) gl.deleteTexture(t);
    for (const f of [this.fbo, this.fboGlass, this.pFbo]) if (f) gl.deleteFramebuffer(f);
    this.col = this.t2d(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, w, h); this.nrm = this.t2d(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, w, h);
    this.dep = this.t2d(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, w, h); this.pCol = this.t2d(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, w, h);
    const mk = (c: WebGLTexture, n: WebGLTexture | null, d: WebGLTexture | null) => {
      const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0);
      if (n) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, n, 0);
      if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
      gl.drawBuffers(n ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]);
      return f;
    };
    this.fbo = mk(this.col, this.nrm, this.dep); this.fboGlass = mk(this.col, null, this.dep); this.pFbo = mk(this.pCol, null, null);
  }
  private shadowTarget(size: number) {
    if (size === this.shSize) return; const gl = this.gl;
    if (this.shTex) { gl.deleteTexture(this.shTex); gl.deleteFramebuffer(this.shFbo); }
    this.shSize = size; this.shTex = this.t2d(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.shFbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  }
  private static inView(b: Bounds, cx: number, cy: number, hw: number, hh: number) {
    const xs = viewX(b.x0, b.z1), xe = viewX(b.x1, b.z0), yl = viewY(b.x1, b.y0, b.z1), yh = viewY(b.x0, b.y1, b.z0);
    return xe > cx - hw && xs < cx + hw && yh > cy - hh && yl < cy + hh;
  }

  render(fr: FrameInput) {
    const gl = this.gl, { w, h } = this, { ppm } = fr.cam;
    this.stats.draws = 0; this.stats.tris = 0;
    const draw = (m: Mesh) => { const n = m.draw(); if (n) { this.stats.draws++; this.stats.tris += n / 3; } };
    // ---- camera, snapped to the art-pixel grid; the remainder is applied in the final blit so scrolling stays smooth
    const vx = viewX(fr.cam.x, fr.cam.z) * ppm, vy = viewY(fr.cam.x, fr.cam.y, fr.cam.z) * ppm;
    const sx = Math.floor(vx), sy = Math.floor(vy), fx = vx - sx, fy = vy - sy;
    const cvx = sx / ppm, cvy = sy / ppm;
    const eye: V3 = [0, 0, 0];
    const back = FAR / 2, base: V3 = [fr.cam.x, fr.cam.y, fr.cam.z], bf = CAM_F[0] * base[0] + CAM_F[1] * base[1] + CAM_F[2] * base[2] - back;
    for (let i = 0; i < 3; i++) eye[i] = CAM_R[i] * cvx + CAM_U[i] * cvy + CAM_F[i] * bf;
    const hw = w / 2 / ppm, hh = h / 2 / ppm;
    const vp = ortho(CAM_R, CAM_U, CAM_F, eye, hw, hh, 0, FAR);

    // ---- sun shadow map
    const S = fr.sky.sunDir, size = this.quality === 'low' ? 1024 : 2048; this.shadowTarget(size);
    const sunOn = fr.sky.sunCol[0] + fr.sky.sunCol[1] + fr.sky.sunCol[2] > 0.004;
    const ext = Math.min(46, Math.hypot(hw, hh * 2) * 0.86 + 3);
    let sunVP: Mat4 = new Float32Array(16);
    {
      const f: V3 = [-S[0], -S[1], -S[2]], hl = Math.hypot(S[0], S[2]) || 1, r: V3 = [S[2] / hl, 0, -S[0] / hl];
      const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      const tx = (2 * ext) / size, dot = (a: V3) => a[0] * fr.cam.x + a[2] * fr.cam.z;
      const a = Math.round(dot(r) / tx) * tx, b = Math.round(dot(u) / tx) * tx, d = dot(f) - 60;
      sunVP = ortho(r, u, f, [r[0] * a + u[0] * b + f[0] * d, r[1] * a + u[1] * b + f[1] * d, r[2] * a + u[2] * b + f[2] * d], ext, ext, 0, 120);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    if (sunOn) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.viewport(0, 0, size, size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      const near = (b: Bounds) => b.x1 > fr.cam.x - ext - 8 && b.x0 < fr.cam.x + ext + 8 && b.z1 > fr.cam.z - ext - 8 && b.z0 < fr.cam.z + ext + 8;
      const p = this.dw.use(); p.m('uVP', sunVP).f('uTime', fr.time).f('uWind', fr.wind).i('uTex', 0);
      for (const m of fr.chunks) if (near(m.bounds)) draw(m); for (const m of fr.cast) draw(m);
      for (const b of fr.buildings) if (near(b.roof.bounds)) { draw(b.solid); draw(b.furn); draw(b.roof); draw(b.dyn); }
      const q = this.ds.use(); q.m('uVP', sunVP).i('uTex', 0);
      for (const s of fr.skins) if ((s.alpha ?? 1) > .5 && Math.abs(s.x - fr.cam.x) + Math.abs(s.z - fr.cam.z) < ext * 1.5) { gl.uniformMatrix4fv(q.u('uB'), false, s.bones); draw(s.mesh); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    // ---- sight map
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.visTex);
    if (this.visN !== fr.vis.length) {
      this.visN = fr.vis.length; gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, this.visN, 1, 0, gl.RED, gl.FLOAT, fr.vis);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.visN, 1, gl.RED, gl.FLOAT, fr.vis);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shTex);

    // ---- world pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, w, h);
    gl.clearBufferfv(gl.COLOR, 0, [0.02, 0.025, 0.02, 1]); gl.clearBufferfv(gl.COLOR, 1, [0.5, 1, 0.5, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
    const lights = fr.lights.map(l => ({ l, d: Math.hypot(l.x - fr.cam.x, l.z - fr.cam.z) - l.r })).filter(o => o.d < 26).sort((a, b) => a.d - b.d).slice(0, MAX_LIGHTS).map(o => o.l);
    const LP = new Float32Array(MAX_LIGHTS * 4), LC = new Float32Array(MAX_LIGHTS * 4), LB = new Float32Array(MAX_LIGHTS * 4);
    lights.forEach((l, i) => { LP.set([l.x, l.y, l.z, l.r], i * 4); LC.set([...l.color, l.room ? 1 : 0], i * 4); if (l.room) LB.set(l.room, i * 4); });
    const lk = fr.lightning, add = (a: V3, k: number): V3 => [a[0] + k * 0.9, a[1] + k * 0.95, a[2] + k * 1.1];
    const common = (p: Program) => {
      p.use(); p.m('uVP', vp).m('uSunVP', sunVP).i('uTex', 0).i('uShadow', 1).i('uVis', 2).f('uShadowPx', 1 / size)
        .v3('uSunDir', S).v3('uSunCol', fr.sky.sunCol).v3('uSky', add(fr.sky.sky, lk * 0.8)).v3('uBounce', add(fr.sky.bounce, lk * 0.4)).v3('uAmbIn', add(fr.sky.ambIn, lk * 0.12))
        .v3('uToCam', [-CAM_F[0], -CAM_F[1], -CAM_F[2]]).v3('uCamR', CAM_R).v3('uCamU', CAM_U)
        .v3('uPlayer', [fr.player.x, fr.player.y, fr.player.z]).f('uTime', fr.time).f('uWind', fr.wind)
        .f('uWet', fr.wet).f('uRain', fr.rain).f('uSight', fr.sight).f('uInsideP', fr.player.inside).f('uFlash', fr.flash.x, fr.flash.z, fr.flash.k, 0).i('uLN', lights.length)
        .f('uCut', 0).f('uRoof', 1).f('uSkin', 1, 0).v3('uSeason', p === this.skin ? [0, 0, 0] : [fr.green, fr.bare, fr.snow]);
      gl.uniform4fv(p.u('uLP'), LP); gl.uniform4fv(p.u('uLC'), LC); gl.uniform4fv(p.u('uLB'), LB);
      return p;
    };
    const skin = common(this.skin); gl.enable(gl.CULL_FACE);
    for (const s of fr.skins) { skin.f('uInside', s.inside ? 1 : 0).f('uSkin', s.alpha ?? 1, s.flash ?? 0); gl.uniformMatrix4fv(skin.u('uB'), false, s.bones); draw(s.mesh); }
    const wp = common(this.world);
    const vis = fr.buildings.filter(b => Renderer.inView(b.roof.bounds, cvx, cvy, hw, hh));
    gl.disable(gl.CULL_FACE);
    for (const b of vis) { wp.f('uCut', b.cut).f('uRoof', b.roofFade); draw(b.solid); draw(b.furn); draw(b.dyn); if (b.roofFade > 0.02) draw(b.roof); }
    gl.enable(gl.CULL_FACE); wp.f('uCut', 0).f('uRoof', 1);
    for (const m of fr.chunks) if (Renderer.inView(m.bounds, cvx, cvy, hw, hh)) draw(m);
    for (const m of fr.cast) draw(m); for (const m of fr.fx) draw(m);
    // glass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboGlass); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    for (const b of vis) { wp.f('uCut', b.cut).f('uRoof', b.roofFade); draw(b.glass); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);

    // ---- post at art resolution
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pFbo); gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.col); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.nrm); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.dep);
    this.post.use().i('uCol', 3).i('uNrm', 4).i('uDep', 5).f('uRes', w, h).f('uPPM', ppm).f('uFar', FAR).f('uTime', fr.time).f('uFog', fr.fog).f('uRain', fr.rain).f('uFlakes', fr.flakes)
      .f('uFlashL', fr.lightning * 0.55).f('uNight', fr.sky.night).f('uFade', fr.fade).f('uHurt', fr.hurt).f('uAO', this.quality === 'low' ? 0 : 1).v3('uR', CAM_R).v3('uU', CAM_U).v3('uFw', CAM_F).v3('uEye', eye).v3('uFogCol', fr.sky.fogCol).v3('uPlayer', [fr.player.x, fr.player.y, fr.player.z]);
    const halo = lights.filter(l => !l.room && !l.covered).slice(0, 8), HP = new Float32Array(24), HC = new Float32Array(24); // soft bloom around lamps outdoors
    halo.forEach((l, i) => { HP.set([w / 2 + (viewX(l.x, l.z) - cvx) * ppm, h / 2 + (viewY(l.x, l.y + (l.y < 1 ? .05 : .3), l.z) - cvy) * ppm, l.r * .17 * ppm], i * 3); const m = Math.max(...l.color); HC.set(l.color.map(v => v / Math.max(1, m)), i * 3); });
    gl.uniform3fv(this.post.u('uHP'), HP); gl.uniform3fv(this.post.u('uHC'), HC); this.post.i('uHN', halo.length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // ---- integer upscale
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.pCol);
    this.blit.use().i('uCol', 3).f('uOff', fx + 0.5, fy + 0.5).f('uScale', this.scale, this.scale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
export { mul };
