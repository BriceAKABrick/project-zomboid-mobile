export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential approach. */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export type Rng = () => number;
/** mulberry32: every procedural thing in the game is seeded so the world is deterministic. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise; `period` makes it tile. */
export function vnoise(x: number, y: number, s = 0, period = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const w = (n: number) => (period ? ((n % period) + period) % period : n);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(w(xi), w(yi), s), b = hash2(w(xi + 1), w(yi), s);
  const c = hash2(w(xi), w(yi + 1), s), d = hash2(w(xi + 1), w(yi + 1), s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export type Mat4 = Float32Array;
export const ident = (): Mat4 => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
/** Column-major a*b. */
export function mul(a: Mat4, b: Mat4, o: Mat4 = new Float32Array(16)): Mat4 {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
export function trans(x: number, y: number, z: number): Mat4 { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; }
/** Rotation Y * X * Z (radians). */
export function rotYXZ(y: number, x: number, z: number): Mat4 {
  const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z);
  const m = ident();
  m[0] = cy * cz + sy * sx * sz; m[1] = cx * sz; m[2] = -sy * cz + cy * sx * sz;
  m[4] = -cy * sz + sy * sx * cz; m[5] = cx * cz; m[6] = sy * sz + cy * sx * cz;
  m[8] = sy * cx; m[9] = -sx; m[10] = cy * cx;
  return m;
}
export type V3 = [number, number, number];
/** Orthographic view-projection for an arbitrary right/up/forward basis. */
export function ortho(r: V3, u: V3, f: V3, c: V3, hw: number, hh: number, near: number, far: number): Mat4 {
  const m = new Float32Array(16);
  const d = 2 / (far - near);
  m[0] = r[0] / hw; m[4] = r[1] / hw; m[8] = r[2] / hw;
  m[1] = u[0] / hh; m[5] = u[1] / hh; m[9] = u[2] / hh;
  m[2] = f[0] * d; m[6] = f[1] * d; m[10] = f[2] * d;
  m[12] = -(r[0] * c[0] + r[1] * c[1] + r[2] * c[2]) / hw;
  m[13] = -(u[0] * c[0] + u[1] * c[1] + u[2] * c[2]) / hh;
  m[14] = -(f[0] * c[0] + f[1] * c[1] + f[2] * c[2]) * d - 1 - near * d;
  m[15] = 1;
  return m;
}
