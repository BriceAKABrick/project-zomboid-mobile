import { CAM_R, CAM_U } from './camera';
import { L, ALPHA_LAYERS } from '../data/layers';

/** Fragment categories understood by the world shader. */
export const Cat = { Ground: 0, Prop: 1, WallZ: 2, WallX: 3, Roof: 4, Foliage: 5, Decal: 6 } as const;
const INTERIOR = 8, OCCLUDER = 16;
export const STRIDE = 32;
export const TEX_M = 4; // one 128px layer covers 4 metres => 32 texels per metre

export interface MatOpt { tint?: number; faces?: number; glow?: number; sway?: number; ao?: number; uo?: number; rot?: boolean; tv?: number[] }
export const F = { XP: 1, XN: 2, YP: 4, YN: 8, ZP: 16, ZN: 32, ALL: 55, SIDES: 51 };
type P = [number, number, number];
export type Rect = [number, number, number, number]; // pixels within a 128 layer
export interface Bounds { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }

/** Accumulates world-space triangles. Every prop, wall and tree in the game goes through here. */
export class MeshBuilder {
  buf = new ArrayBuffer(1 << 16);
  f32 = new Float32Array(this.buf);
  u8 = new Uint8Array(this.buf);
  i8 = new Int8Array(this.buf);
  n = 0;
  bounds: Bounds = { x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 };
  // current transform: yaw rotation then translation
  ox = 0; oy = 0; oz = 0; c = 1; s = 0;
  cat: number = Cat.Prop; interior = false; occluder = false;

  at(x: number, y: number, z: number, deg: number, fn: () => void) {
    const { ox, oy, oz, c, s } = this;
    const a = (deg * Math.PI) / 180, c2 = Math.cos(a), s2 = Math.sin(a);
    this.ox = ox + x * c + z * s; this.oy = oy + y; this.oz = oz - x * s + z * c;
    this.c = c * c2 - s * s2; this.s = s * c2 + c * s2;
    fn();
    Object.assign(this, { ox, oy, oz, c, s });
  }
  with(o: Partial<Pick<MeshBuilder, 'cat' | 'interior' | 'occluder'>>, fn: () => void) {
    const { cat, interior, occluder } = this;
    Object.assign(this, o); fn(); Object.assign(this, { cat, interior, occluder });
  }
  private grow() {
    const nb = new ArrayBuffer(this.buf.byteLength * 2);
    new Uint8Array(nb).set(this.u8);
    this.buf = nb; this.f32 = new Float32Array(nb); this.u8 = new Uint8Array(nb); this.i8 = new Int8Array(nb);
  }
  private vert(p: P, nx: number, ny: number, nz: number, sway: number, u: number, v: number, layer: number, tint: number, ao: number, glow: number) {
    if ((this.n + 1) * STRIDE > this.buf.byteLength) this.grow();
    const x = this.ox + p[0] * this.c + p[2] * this.s, y = this.oy + p[1], z = this.oz - p[0] * this.s + p[2] * this.c;
    const i = this.n * 8, b = this.n * STRIDE;
    this.f32[i] = x; this.f32[i + 1] = y; this.f32[i + 2] = z;
    this.i8[b + 12] = (nx * this.c + nz * this.s) * 127; this.i8[b + 13] = ny * 127; this.i8[b + 14] = (-nx * this.s + nz * this.c) * 127; this.i8[b + 15] = sway * 127;
    this.f32[i + 4] = u; this.f32[i + 5] = v;
    this.u8[b + 24] = tint >> 16; this.u8[b + 25] = tint >> 8; this.u8[b + 26] = tint; this.u8[b + 27] = ao * 255;
    this.u8[b + 28] = layer; this.u8[b + 29] = this.cat | (this.interior ? INTERIOR : 0) | (this.occluder ? OCCLUDER : 0); this.u8[b + 30] = glow * 255; this.u8[b + 31] = 0;
    const B = this.bounds;
    if (x < B.x0) B.x0 = x; if (x > B.x1) B.x1 = x; if (y < B.y0) B.y0 = y; if (y > B.y1) B.y1 = y; if (z < B.z0) B.z0 = z; if (z > B.z1) B.z1 = z;
    this.n++;
  }
  /** Quad a-b-c-d (any winding; it is fixed up against the normal). uv given per corner. */
  quad(a: P, b: P, c: P, d: P, n: P, uv: number[], layer: number, o: MatOpt = {}, ns?: P[]) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    const t = o.tint ?? 0xffffff, ao = o.ao ?? 1, g = o.glow ?? 0;
    const P4 = [a, b, c, d];
    const idx = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of idx) {
      const m = ns ? ns[k] : n;
      // sway only moves the upper vertices of a card
      const sw = o.sway ? (P4[k][1] > a[1] + 0.01 || P4[k][1] > c[1] + 0.01 ? o.sway : 0) : 0;
      this.vert(P4[k], m[0], m[1], m[2], sw, uv[k * 2], uv[k * 2 + 1], layer, o.tv ? o.tv[k] : t, ao, g);
    }
  }
  tri(a: P, b: P, c: P, n: P, uv: number[], layer: number, o: MatOpt = {}) {
    this.quad(a, b, c, c, n, [...uv, uv[4], uv[5]], layer, o); this.n -= 3;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, layer: number, o: MatOpt = {}) {
    const f = o.faces ?? F.ALL, k = 1 / TEX_M, q = o.uo ?? 0;
    const R = (u0: number, v0: number, u1: number, v1: number) => o.rot
      ? [v0 * k + q, u0 * k, v0 * k + q, u1 * k, v1 * k + q, u1 * k, v1 * k + q, u0 * k]
      : [u0 * k + q, v0 * k, u1 * k + q, v0 * k, u1 * k + q, v1 * k, u0 * k + q, v1 * k];
    if (f & 1) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], R(-z1, -y0, -z0, -y1), layer, o);
    if (f & 2) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], R(z0, -y0, z1, -y1), layer, o);
    if (f & 4) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], R(x0, z1, x1, z0), layer, o);
    if (f & 8) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], R(x0, z0, x1, z1), layer, o);
    if (f & 16) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], R(x0, -y0, x1, -y1), layer, o);
    if (f & 32) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], R(-x1, -y0, -x0, -y1), layer, o);
  }
  /** Box given by centre-bottom and size: convenient for furniture parts. */
  cb(x: number, y: number, z: number, w: number, h: number, d: number, layer: number, o: MatOpt = {}) {
    this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, layer, o);
  }
  private static uv(r: Rect) { return [r[0] / 128, r[3] / 128, r[2] / 128, r[3] / 128, r[2] / 128, r[1] / 128, r[0] / 128, r[1] / 128]; }
  /** Fitted picture facing +z. */
  front(x0: number, y0: number, x1: number, y1: number, z: number, layer: number, r: Rect, o: MatOpt = {}) {
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], MeshBuilder.uv(r), layer, o);
  }
  back(x0: number, y0: number, x1: number, y1: number, z: number, layer: number, r: Rect, o: MatOpt = {}) {
    this.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], [0, 0, -1], MeshBuilder.uv(r), layer, o);
  }
  right(z0: number, y0: number, z1: number, y1: number, x: number, layer: number, r: Rect, o: MatOpt = {}) {
    this.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], [1, 0, 0], MeshBuilder.uv(r), layer, o);
  }
  left(z0: number, y0: number, z1: number, y1: number, x: number, layer: number, r: Rect, o: MatOpt = {}) {
    this.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], [-1, 0, 0], MeshBuilder.uv(r), layer, o);
  }
  /** Fitted picture lying flat. */
  top(x0: number, z0: number, x1: number, z1: number, y: number, layer: number, r: Rect, o: MatOpt = {}) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], MeshBuilder.uv(r), layer, o);
  }
  cyl(x: number, z: number, y0: number, y1: number, r0: number, r1: number, seg: number, layer: number, o: MatOpt = {}, cap = true) {
    const k = 1 / TEX_M;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const u0 = a * Math.max(r0, 0.1) * k, u1 = b * Math.max(r0, 0.1) * k;
      this.quad([x + ca * r0, y0, z + sa * r0], [x + cb * r0, y0, z + sb * r0], [x + cb * r1, y1, z + sb * r1], [x + ca * r1, y1, z + sa * r1],
        [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], [u0, -y0 * k, u1, -y0 * k, u1, -y1 * k, u0, -y1 * k], layer, o,
        [[ca, 0, sa], [cb, 0, sb], [cb, 0, sb], [ca, 0, sa]]);
      if (cap && r1 > 0.005) this.tri([x, y1, z], [x + ca * r1, y1, z + sa * r1], [x + cb * r1, y1, z + sb * r1], [0, 1, 0],
        [0, 0, ca * r1 * k, sa * r1 * k, cb * r1 * k, sb * r1 * k], layer, o);
    }
  }
  /** Horizontal cylinder along local x (wheels, logs, tanks). */
  hcyl(x0: number, x1: number, y: number, z: number, r: number, seg: number, layer: number, o: MatOpt = {}, capLayer = layer, capOpt = o) {
    const k = 1 / TEX_M;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      const ya = y + Math.sin(a) * r, za = z + Math.cos(a) * r, yb = y + Math.sin(b) * r, zb = z + Math.cos(b) * r;
      const na: P = [0, Math.sin(a), Math.cos(a)], nb: P = [0, Math.sin(b), Math.cos(b)];
      this.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], [0, (na[1] + nb[1]) / 2, (na[2] + nb[2]) / 2],
        [x0 * k, a * r * k, x1 * k, a * r * k, x1 * k, b * r * k, x0 * k, b * r * k], layer, o, [na, na, nb, nb]);
      for (const [x, nx] of [[x0, -1], [x1, 1]] as const)
        this.tri([x, y, z], [x, ya, za], [x, yb, zb], [nx, 0, 0], [0, 0, ya * k, za * k, yb * k, zb * k], capLayer, capOpt);
    }
  }
  /** Thin beam between two arbitrary points (wires, branches, bike frames). */
  beam(a: P, b: P, w: number, layer: number, o: MatOpt = {}) {
    const d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
    const t: P = [d[0] / l, d[1] / l, d[2] / l];
    const h: P = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let p: P = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]];
    const pl = Math.hypot(...p); p = [p[0] / pl, p[1] / pl, p[2] / pl];
    const q: P = [t[1] * p[2] - t[2] * p[1], t[2] * p[0] - t[0] * p[2], t[0] * p[1] - t[1] * p[0]];
    const r = w / 2, off = (P: P, i: number, j: number): P => [P[0] + p[0] * i * r + q[0] * j * r, P[1] + p[1] * i * r + q[1] * j * r, P[2] + p[2] * i * r + q[2] * j * r];
    const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], k = 1 / TEX_M;
    for (let i = 0; i < 4; i++) {
      const [i0, j0] = C[i], [i1, j1] = C[(i + 1) % 4], ni = (i0 + i1) / 2, nj = (j0 + j1) / 2;
      this.quad(off(a, i0, j0), off(a, i1, j1), off(b, i1, j1), off(b, i0, j0),
        [p[0] * ni + q[0] * nj, p[1] * ni + q[1] * nj, p[2] * ni + q[2] * nj], [0, 0, w * k, 0, w * k, l * k, 0, l * k], layer, o);
    }
  }
  /** Alpha card squarely facing the fixed camera. (cx,cy,cz) is its centre. */
  card(cx: number, cy: number, cz: number, w: number, h: number, layer: number, r: Rect, n: P, o: MatOpt = {}, upright = false) {
    // keep the card camera-facing even inside a rotated prop
    const X = this.ox + cx * this.c + cz * this.s, Y = this.oy + cy, Z = this.oz - cx * this.s + cz * this.c;
    const save = { ox: this.ox, oy: this.oy, oz: this.oz, c: this.c, s: this.s };
    Object.assign(this, { ox: 0, oy: 0, oz: 0, c: 1, s: 0 });
    const R = CAM_R, U: P = upright ? [0, 1, 0] : CAM_U, a = w / 2, b = h / 2;
    const pt = (i: number, j: number): P => [X + R[0] * i * a + U[0] * j * b, Y + R[1] * i * a + U[1] * j * b, Z + R[2] * i * a + U[2] * j * b];
    const A = pt(-1, -1), B = pt(1, -1), C = pt(1, 1), D = pt(-1, 1);
    // wind it toward the camera regardless of the shading normal
    this.quadFixed(A, B, C, D, n, MeshBuilder.uv(r), layer, o);
    Object.assign(this, save);
  }
  private quadFixed(a: P, b: P, c: P, d: P, n: P, uv: number[], layer: number, o: MatOpt) {
    const P4 = [a, b, c, d], sw = o.sway ?? 0;
    for (const k of [0, 1, 2, 0, 2, 3]) this.vert(P4[k], n[0], n[1], n[2], sw, uv[k * 2], uv[k * 2 + 1], layer, o.tint ?? 0xffffff, o.ao ?? 1, o.glow ?? 0);
  }
  data() { return new Uint8Array(this.buf, 0, this.n * STRIDE); }
}

export { L, ALPHA_LAYERS };
