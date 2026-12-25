import { Cat, F, L, type MeshBuilder } from '../render/mesh';
import { shade, type PropDef } from './furniture';
import { SIGN } from './textures';
import type { Rng } from '../core/math';
const pick = <T>(r: Rng, a: readonly T[]) => a[(r() * a.length) | 0];

// ---------------------------------------------------------------- trees and undergrowth
const MAPLE = [0xc8742c, 0xd8942f, 0xb8522a, 0xc9a63a, 0xa8442a], OAK = [0x8a6a34, 0x9a7a3a, 0x7a5a30, 0x86783c], GREEN = [0x7a8a44, 0x6c7d3e, 0x8a9450];
const quarter = (i: number): [number, number, number, number] => [(i & 1) * 64, (i >> 1) * 64, (i & 1) * 64 + 64, (i >> 1) * 64 + 64];

/** Broadleaf tree: real trunk and limbs, crown built from camera-facing leaf clusters with spherical normals. */
export function broadleaf(b: MeshBuilder, r: Rng, kind: 'maple' | 'oak' | 'green', s = 1) {
  const H = (2.1 + r() * 0.7) * s, R = (1.55 + r() * 0.5) * s, tr = 0.17 * s, lean = (r() - 0.5) * 0.3;
  const col = pick(r, kind === 'maple' ? MAPLE : kind === 'oak' ? OAK : GREEN);
  b.with({ occluder: true }, () => {
    b.with({ occluder: false }, () => { b.cyl(0, 0, 0, 0.22, tr * 1.7, tr * 1.12, 8, L.bark, {}, false); for (let i = 0; i < 4; i++) { const a = r() * 6.28; b.beam([Math.cos(a) * tr, 0.12, Math.sin(a) * tr], [Math.cos(a) * tr * 2.6, -0.03, Math.sin(a) * tr * 2.6], tr * 0.6, L.bark); } });
    b.cyl(0, 0, 0.2, H * 0.75, tr * 1.12, tr * 0.8, 8, L.bark, {}, false);
    b.beam([0, H * 0.7, 0], [lean, H + 0.9 * s, lean * 0.5], tr * 1.25, L.bark);
    for (let i = 0; i < 5; i++) { const a = i * 1.256 + r(), l = R * (0.6 + r() * 0.3); b.beam([0, H * (0.62 + r() * 0.2), 0], [Math.cos(a) * l, H + (0.3 + r() * 0.7) * s, Math.sin(a) * l], tr * 0.6, L.bark); }
    b.with({ cat: Cat.Foliage }, () => {
      const cy = H + R * 0.62, n = 30;
      for (let i = 0; i < n; i++) {
        // points spread through an ellipsoid, denser at the shell
        const u = r() * 2 - 1, a = r() * 6.283, d = 0.45 + 0.55 * Math.pow(r(), 0.5), q = Math.sqrt(1 - u * u);
        const x = Math.cos(a) * q * d * R, y = u * d * R * 0.78, z = Math.sin(a) * q * d * R, w = (1.15 + r() * 0.55) * s;
        const l = Math.hypot(x, y * 1.3 + R * 0.22, z) || 1, deep = 0.72 + 0.28 * ((y / R + 0.8) / 1.6);
        b.card(x + lean, cy + y, z, w, w, L.leaf, quarter((r() * 4) | 0), [x / l, (y * 1.3 + R * 0.22) / l, z / l], { tint: shade(col, 0.86 + r() * 0.26), sway: 0.5, ao: deep });
      }
    });
  });
  return { r: tr * 1.3, crown: R, col };
}
export function conifer(b: MeshBuilder, r: Rng, s = 1) {
  const H = (4.6 + r() * 1.8) * s, col = pick(r, [0x5c6e42, 0x52663f, 0x667648]);
  b.with({ occluder: true }, () => {
    b.cyl(0, 0, 0, H * 0.9, 0.15 * s, 0.03, 7, L.bark, {}, false);
    b.with({ cat: Cat.Foliage }, () => {
      const tiers = 9;
      for (let i = 0; i < tiers; i++) { const t = i / (tiers - 1), y = 0.75 + (H - 1.0) * t, w = (2.5 * (1 - t) + 0.55) * s;
        for (let k = 0; k < 3; k++) { const a = r() * 6.28, o = w * 0.16; b.card(Math.cos(a) * o, y + (r() - 0.5) * 0.2, Math.sin(a) * o, w, w * 0.92, L.pine, quarter((r() * 4) | 0), [Math.cos(a) * 0.55, 0.62, Math.sin(a) * 0.55], { tint: shade(col, 0.78 + t * 0.3 + r() * 0.14), sway: 0.16 + 0.3 * t, ao: 0.65 + 0.35 * t }); } }
    });
  });
  return { r: 0.22 * s };
}
export function deadTree(b: MeshBuilder, r: Rng, s = 1) {
  const H = (3 + r() * 1.5) * s;
  b.with({ occluder: true }, () => {
    b.cyl(0, 0, 0, H, 0.17 * s, 0.07, 7, L.bark, { tint: 0xb8b0a4 }, false);
    const br = (x: number, y: number, z: number, a: number, l: number, w: number, d: number) => { const nx = x + Math.cos(a) * l, ny = y + l * (0.5 + r() * 0.6), nz = z + Math.sin(a) * l; b.beam([x, y, z], [nx, ny, nz], w, L.bark, { tint: 0xb8b0a4 }); if (d) for (let i = 0; i < 2; i++) br(nx, ny, nz, a + (r() - 0.5) * 2.2, l * 0.65, w * 0.6, d - 1); };
    for (let i = 0; i < 6; i++) br(0, H * (0.45 + 0.5 * (i / 6)), 0, i * 2.1 + r(), 0.75 * s, 0.09, 2);
  });
  return { r: 0.22 * s };
}
export function bush(b: MeshBuilder, r: Rng, s = 1, col = pick(r, [0x66753c, 0x75803f, 0x8a6a38, 0xa0552e])) {
  b.with({ cat: Cat.Foliage }, () => {
    for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = r() * 0.42 * s, x = Math.cos(a) * d, z = Math.sin(a) * d, y = (0.24 + r() * 0.42) * s, w = (0.62 + r() * 0.3) * s; const l = Math.hypot(x, y, z); b.card(x, y, z, w, w, L.leaf, quarter((r() * 4) | 0), [x / l * 0.9, 0.75 * y / l + 0.2, z / l * 0.9], { tint: shade(col, 0.8 + r() * 0.3), sway: 0.16, ao: 0.55 + 0.45 * (y / (0.66 * s)) }); }
  });
}
/** Clipped hedge block. */
export function hedge(b: MeshBuilder, r: Rng, len: number) {
  b.box(-len / 2, 0, -0.26, len / 2, 0.8, 0.26, L.grass, { tint: 0x8a9468 });
  b.with({ cat: Cat.Foliage }, () => { for (let x = -len / 2 + 0.15; x < len / 2; x += 0.24) for (let k = 0; k < 4; k++) { const y = 0.2 + r() * 0.65, z = (r() - 0.3) * 0.6; b.card(x + (r() - 0.5) * 0.2, y, z, 0.55, 0.55, L.leaf, quarter((r() * 4) | 0), [0.3, y > 0.6 ? 0.85 : 0.35, z > 0 ? 0.75 : -0.4], { tint: shade(0x5e6c38, 0.85 + r() * 0.3), sway: 0.05, ao: 0.6 + y * 0.45 }); } });
}
export function tuft(b: MeshBuilder, r: Rng, x: number, z: number, row: number, s = 1) {
  const i = (r() * 4) | 0; b.with({ cat: Cat.Foliage }, () => b.card(x, 0.34 * s, z, 0.85 * s, 0.8 * s, L.tufts, [i * 32, row * 32, i * 32 + 32, row * 32 + 32], [0, 1, 0], { tint: shade(0xffffff, 0.86 + r() * 0.14), sway: 0.25 }, true));
}

// ---------------------------------------------------------------- vehicles
export interface CarOpt { color: number; kind: 'sedan' | 'wagon' | 'pickup' | 'van'; wreck?: number; hood?: boolean; doors?: boolean; hazard?: boolean; livery?: 'police' | 'ambulance'; /** driving only: front wheel angle in degrees, lamps burning, flat tires (fl fr rl rr) */ steer?: number; lamps?: boolean; brake?: boolean; flats?: boolean[]; smashed?: boolean }
/** Cars are built nose toward +z from swept cross-sections, 4.5-5.2 m long. */
export function car(b: MeshBuilder, r: Rng, o: CarOpt) {
  const W = o.kind === 'pickup' || o.kind === 'van' ? 0.96 : 0.88, c = o.color, dk = shade(c, 0.72), lt = shade(c, 1.12), body = (o.wreck ?? 0) > 0.6 ? L.rust : L.metal;
  const Lh = o.kind === 'van' ? 2.45 : o.kind === 'pickup' ? 2.6 : 2.3, base = o.kind === 'pickup' ? 0.42 : 0.32, belt = o.kind === 'pickup' ? 1.0 : 0.88;
  // side profile polyline (z, y) from tail to nose along the beltline
  const hoodY = belt - 0.04, tailY = belt + (o.kind === 'sedan' ? 0.02 : 0);
  const wz = [-Lh + 0.88, Lh - 0.86], wr = o.kind === 'pickup' ? 0.4 : 0.34;
  const q = (a: [number, number, number], d: [number, number, number], e: [number, number, number], f: [number, number, number], n: [number, number, number], t: number, layer = body) => { const u = Math.abs(n[0]) > 0.5 ? [a[2], -a[1], d[2], -d[1], e[2], -e[1], f[2], -f[1]] : [a[0], a[2] + a[1], d[0], d[2] + d[1], e[0], e[2] + e[1], f[0], f[2] + f[1]]; b.quad(a, d, e, f, n, u.map(v => v / 4), layer, { tint: t }); };
  // lower body with tucked sills and a shoulder crease; wheel wells are cut by splitting the flank
  for (const s of [-1, 1]) {
    const cuts: [number, number, number][] = []; let z = -Lh;
    for (const w of wz) { cuts.push([z, w - wr - 0.07, base]); cuts.push([w - wr - 0.07, w + wr + 0.07, base + wr + 0.08]); z = w + wr + 0.07; } cuts.push([z, Lh, base]);
    for (const [a, d, y] of cuts) { const x = s * W, xi = s * (W - 0.05); if (y < 0.62) q([xi, y, a], [xi, y, d], [x, 0.62, d], [x, 0.62, a], [s, -0.25, 0], dk); const y2 = Math.max(0.62, y); q([x, y2, a], [x, y2, d], [xi, belt, d], [xi, belt, a], [s, 0.22, 0], c); }
    for (const w of wz) b.box(Math.min(s * W, s * (W - 0.3)), base, w - wr - 0.07, Math.max(s * W, s * (W - 0.3)) - (s > 0 ? 0.02 : 0), base + wr + 0.08, w + wr + 0.07, L.plain, { tint: 0x121212, faces: F.ZP | F.ZN | F.YN });
    b.box(Math.min(s * W, s * (W + 0.02)), 0.6, -Lh + 0.1, Math.max(s * W, s * (W + 0.02)), 0.65, Lh - 0.1, L.plain, { tint: 0x2a2a2a });
  }
  const X = W - 0.05;
  q([-X, base, Lh], [X, base, Lh], [X, hoodY - 0.08, Lh], [-X, hoodY - 0.08, Lh], [0, 0, 1], c); q([-X, base, -Lh], [X, base, -Lh], [X, tailY, -Lh], [-X, tailY, -Lh], [0, 0, -1], c);
  // bumpers, lamps, plates
  for (const s of [-1, 1]) b.cb(0, base + 0.02, s * (Lh + 0.05), W * 2 - 0.04, 0.17, 0.14, L.metal, { tint: 0x9a9890 });
  b.front(-X + 0.05, hoodY - 0.36, X - 0.05, hoodY - 0.12, Lh + 0.006, L.art, [64, 96, 96, 106]);
  for (const s of [-1, 1]) { const g = o.hazard || o.lamps ? 0.95 : 0; b.front(s * (X - 0.19) - 0.16, hoodY - 0.36, s * (X - 0.19) + 0.16, hoodY - 0.11, Lh + 0.012, L.art, [64, 106, 74, 114], { glow: g }); b.back(s * (X - 0.17) - 0.15, tailY - 0.34, s * (X - 0.17) + 0.15, tailY - 0.12, -Lh - 0.008, L.art, [74, 106, 84, 114], { glow: o.brake ? 1 : g * 0.6 }); }
  b.back(-0.2, tailY - 0.33, 0.2, tailY - 0.16, -Lh - 0.01, L.art, [84, 106, 96, 112]);
  // glasshouse
  const cab = (z0: number, z1: number, z2: number, z3: number, top: number) => { // rear base, rear top, front top, front base
    const T = X - 0.13, y0 = belt;
    q([-X, y0, z3], [X, y0, z3], [T, top, z2], [-T, top, z2], [0, 0.55, 0.83], lt); q([-X, y0, z0], [X, y0, z0], [T, top, z1], [-T, top, z1], [0, 0.45, -0.89], c);
    for (const s of [-1, 1]) q([s * X, y0, z0], [s * X, y0, z3], [s * T, top, z2], [s * T, top, z1], [s, 0.2, 0], c);
    q([-T, top, z1], [T, top, z1], [T, top, z2], [-T, top, z2], [0, 1, 0], lt);
    // glass inset a hair above the metal
    const e = 0.012, gq = (a: [number, number, number], d: [number, number, number], f: [number, number, number], g: [number, number, number], n: [number, number, number], crack = false) => { b.quad(a, d, f, g, n, crack ? [0.02, 0.98, 0.48, 0.98, 0.48, 0.52, 0.02, 0.52] : [0.72, 0.1, 0.9, 0.1, 0.9, 0.02, 0.72, 0.02], crack ? L.decalA : L.art, { tint: crack ? 0xc8d0d0 : 0xb0c4c8 }); };
    const m = (a: number, d: number, t: number) => a + (d - a) * t;
    gq([-m(X, T, .1) + .09, m(y0, top, .1), m(z3, z2, .1) + e], [m(X, T, .1) - .09, m(y0, top, .1), m(z3, z2, .1) + e], [m(X, T, .9) - .08, m(y0, top, .9), m(z3, z2, .9) + e], [-m(X, T, .9) + .08, m(y0, top, .9), m(z3, z2, .9) + e], [0, 0.5, 0.86]);
    if (o.wreck) b.quad([-0.5, m(y0, top, .12), m(z3, z2, .12) + e * 2], [0.5, m(y0, top, .12), m(z3, z2, .12) + e * 2], [0.5, m(y0, top, .88), m(z3, z2, .88) + e * 2], [-0.5, m(y0, top, .88), m(z3, z2, .88) + e * 2], [0, .5, .86], [.02, .98, .48, .98, .48, .52, .02, .52], L.decalA, { tint: 0xffffff });
    gq([-X + .1, m(y0, top, .14), m(z0, z1, .14) - e], [X - .1, m(y0, top, .14), m(z0, z1, .14) - e], [T - .08, m(y0, top, .88), m(z0, z1, .88) - e], [-T + .08, m(y0, top, .88), m(z0, z1, .88) - e], [0, .4, -.9]);
    for (const s of [-1, 1]) { const mid = (z1 + z2) / 2 + 0.05, xb = s * (m(X, T, .12) + e), xt = s * (m(X, T, .88) + e), yb = m(y0, top, .12), yt = m(y0, top, .88);
      if (o.kind !== 'van') gq([xb, yb, m(z0, z1, .3) + 0.12], [xb, yb, mid - .05], [xt, yt, mid - .05], [xt, yt, z1 + 0.1], [s, .2, 0]); gq([xb, yb, mid + .05], [xb, yb, m(z3, z2, .2) - 0.12], [xt, yt, z2 - 0.06], [xt, yt, mid + .05], [s, .2, 0]);
      // door seams and handle
      for (const zz of [mid, m(z3, z2, .1) - 0.02]) b.box(Math.min(s * W, s * (W + .008)), base + .1, zz - .012, Math.max(s * W, s * (W + .008)), belt - .02, zz + .012, L.plain, { tint: shade(c, .45) });
      b.box(Math.min(s * W, s * (W + .03)), belt - .16, mid + .1, Math.max(s * W, s * (W + .03)), belt - .12, mid + .24, L.metal); b.cb(s * (W + .08), belt + .02, z3 - .28, .14, .12, .06, L.plain, { tint: c }); }
  };
  const deck = (z0: number, z1: number, y0: number, y1: number, t: number) => q([-X, y0, z0], [X, y0, z0], [X, y1, z1], [-X, y1, z1], [0, 1, 0], t);
  if (o.kind === 'sedan') { cab(-1.62, -1.02, 0.42, 1.12, 1.42); deck(-Lh, -1.62, tailY, belt, lt); }
  if (o.kind === 'wagon') { cab(-2.22, -1.98, 0.42, 1.12, 1.45); deck(-Lh, -2.22, tailY, belt, lt); for (const s of [-1, 1]) b.box(s * .6 - .02, 1.45, -1.8, s * .6 + .02, 1.5, .2, L.metal); }
  if (o.kind === 'van') { cab(-2.42, -2.36, 1.18, 1.82, 2.02); }
  if (o.kind === 'pickup') { cab(-0.62, -0.5, 0.5, 1.12, 1.72);
    b.box(-X + .06, .62, -Lh + .06, X - .06, .66, -.66, L.metal, { tint: shade(c, .6) }); for (const s of [-1, 1]) { b.box(Math.min(s * (X - .07), s * X), .62, -Lh, Math.max(s * (X - .07), s * X), belt + .02, -.62, L.metal, { tint: lt }); } b.box(-X, .62, -Lh, X, belt, -Lh + .06, L.metal, { tint: lt }); b.box(-X, .62, -.68, X, belt, -.62, L.metal, { tint: dk });
    b.cb(-.3, .66, -1.3, .5, .34, .45, L.plain, { tint: 0xa87c4a }); b.at(.35, .66, -1.7, 20, () => { b.cb(0, 0, 0, .3, .4, .2, L.plain, { tint: 0xa8352a }); b.cb(0, .4, 0, .1, .06, .1, L.plain, { tint: 0x222222 }); }); b.beam([.6, .74, -.8], [.1, .74, -2.3], .08, L.grain, { tint: 0xb89a6a }); }
  const hz = o.kind === 'van' ? 1.82 : 1.12;
  if (o.hood) { deck(hz, Lh, belt - .2, hoodY - .24, 0x1c1c1c); b.cb(-.2, belt - .24, (hz + Lh) / 2, .6, .16, .5, L.metal, { tint: 0x55524c }); b.cyl(.4, (hz + Lh) / 2, belt - .24, belt - .08, .14, .14, 9, L.plain, { tint: 0x2a2a2c }); q([-X, belt, hz], [X, belt, hz], [X, belt + .85, hz + .42], [-X, belt + .85, hz + .42], [0, .45, .9], dk); q([-X, belt, hz], [X, belt, hz], [X, belt + .85, hz + .4], [-X, belt + .85, hz + .4], [0, -.45, -.9], c); }
  else { deck(hz, Lh, belt, hoodY - .08, lt); for (const s of [-1, 1]) b.box(s * .5 - .012, belt - .03, hz + .1, s * .5 + .012, belt + .003, Lh - .15, L.plain, { tint: shade(c, .6) }); }
  wz.forEach((wc, wi) => { for (const s of [-1, 1]) { const roll = (o.wreck ?? 0) > .3 && r() < .5, flat = o.flats ? o.flats[(wi ? 0 : 2) + (s < 0 ? 0 : 1)] : roll, y = flat ? wr - .05 : wr, w = 0; b.at(0, 0, wc, wi && o.steer ? o.steer : 0, () => { b.hcyl(s > 0 ? W - .2 : -W - .01, s > 0 ? W + .01 : -W + .2, y, w, wr, 12, L.plain, { tint: 0x1c1c1d }, L.plain, { tint: 0x222223 }); b.hcyl(s > 0 ? W : -W - .02, s > 0 ? W + .02 : -W, y, w, wr * .58, 10, L.metal, { tint: 0x8a8a86 }, L.metal, { tint: 0x9c9a94 }); b.hcyl(s > 0 ? W : -W - .035, s > 0 ? W + .035 : -W, y, w, wr * .2, 6, L.metal, { tint: 0x55544f }); }); } });
  b.box(-W + .15, .18, -Lh + .2, W - .15, base + .08, Lh - .2, L.plain, { tint: 0x141414 });
  if (o.livery === 'police') { for (const s of [-1, 1]) { b.box(Math.min(s * W, s * (W + .012)), .66, -.8, Math.max(s * W, s * (W + .012)), belt - .04, .95, L.plain, { tint: 0xe4e2da }); b.box(Math.min(s * (W + .012), s * (W + .018)), .7, -.12, Math.max(s * (W + .012), s * (W + .018)), .82, .12, L.plain, { tint: 0xc8a030 }); } b.cb(0, 1.42, -.1, 1.1, .05, .26, L.plain, { tint: 0x2a2c2e }); b.cb(-.3, 1.46, -.1, .42, .12, .22, L.plain, { tint: 0xb02c24 }); b.cb(.3, 1.46, -.1, .42, .12, .22, L.plain, { tint: 0x2c4a94 }); }
  if (o.livery === 'ambulance') { for (const s of [-1, 1]) { b.box(Math.min(s * W, s * (W + .012)), .78, -2.3, Math.max(s * W, s * (W + .012)), .94, 1.6, L.plain, { tint: 0xb8382c }); const x = s * (W - .1); b.box(Math.min(x, x + s * .05), 1.22, -1.14, Math.max(x, x + s * .05), 1.34, -.76, L.plain, { tint: 0xb8382c }); b.box(Math.min(x, x + s * .05), 1.09, -1.01, Math.max(x, x + s * .05), 1.47, -.89, L.plain, { tint: 0xb8382c }); } b.cb(-.4, 2.02, .8, .5, .12, .2, L.plain, { tint: 0xb02c24 }); b.cb(.4, 2.02, .8, .5, .12, .2, L.plain, { tint: 0xd8d4c8 }); }
  // grime and fallen leaves settle on whatever has been standing longest
  b.with({ cat: Cat.Decal }, () => { const top = o.kind === 'van' ? 2.03 : o.kind === 'pickup' ? 1.73 : 1.43; if (!o.hood) b.top(-.7, hz + .1, .7, hz + 1.1, belt + .012, L.decalA, [64, 0, 128, 64]); b.top(-.6, -.6, .6, .3, top, L.decalA, [64, 0, 128, 64]); });
  return { hx: W + .04, hz: Lh + .1, h: 1.4 };
}

// ---------------------------------------------------------------- street and yard furniture
export const OUTDOOR: Record<string, PropDef> = {
  mailbox: { w: .3, d: .5, h: 1.15, tint: [0x4a5a68, 0x8a3a30, 0x55585a, 0xc8c4b8], build: (b, _r, t) => { b.cb(0, 0, 0, .1, .95, .1, L.grain, { tint: 0x8a6a48 }); b.cb(0, .95, 0, .22, .16, .46, L.metal, { tint: t }); b.cb(0, 1.11, 0, .16, .06, .46, L.metal, { tint: shade(t, 1.15) }); b.cb(.13, 1.02, -.08, .02, .16, .05, L.plain, { tint: 0xb23b2a }); } },
  hydrant: { w: .36, d: .36, h: .75, build: b => { const t = 0xb8402c; b.cyl(0, 0, 0, .06, .17, .17, 9, L.metal, { tint: t }); b.cyl(0, 0, .06, .52, .11, .11, 9, L.metal, { tint: t }); b.cyl(0, 0, .52, .68, .14, .06, 9, L.metal, { tint: shade(t, 1.15) }); b.cyl(0, 0, .68, .74, .03, .03, 5, L.metal, { tint: 0xc8b070 }); b.hcyl(-.19, .19, .4, 0, .06, 7, L.metal, { tint: 0xc8b070 }); } },
  bin: { w: .62, d: .68, h: 1.05, tint: [0x3a4a3c, 0x3c4654, 0x54504a], build: (b, r, t) => { b.cb(0, .08, 0, .56, .84, .58, L.plain, { tint: t }); b.cb(0, .92, .02, .62, .07, .68, L.plain, { tint: shade(t, 1.25) }); b.cb(0, .86, -.33, .5, .05, .06, L.plain, { tint: shade(t, .7) }); b.hcyl(-.3, -.22, .1, -.26, .1, 8, L.plain, { tint: 0x1c1c1c }); b.hcyl(.22, .3, .1, -.26, .1, 8, L.plain, { tint: 0x1c1c1c }); void r; } },
  bag: { w: .5, d: .5, h: .45, solid: false, build: (b, r) => { b.cyl(0, 0, 0, .26, .2, .25, 7, L.plain, { tint: 0x26282a }); b.cyl(0, 0, .26, .42, .25, .05, 7, L.plain, { tint: 0x33363a }); b.cyl(0, 0, .42, .5, .03, .07, 5, L.plain, { tint: 0x33363a }); void r; } },
  streetlight: { w: .3, d: .3, h: 6, light: { y: 4.6, r: 9.5, k: 1 }, build: b => { b.cyl(0, 0, 0, .3, .14, .12, 8, L.metal, { tint: 0x7a7c78 }); b.cyl(0, 0, .3, 5, .065, .05, 7, L.metal, { tint: 0x8a8c88 }); b.beam([0, 4.95, 0], [0, 5.2, 1.3], .07, L.metal, { tint: 0x8a8c88 }); b.at(0, 5.12, 1.45, 0, () => { b.cb(0, 0, 0, .24, .1, .55, L.metal, { tint: 0x6a6c68 }); }); } },
  pole: { w: .34, d: .34, h: 8, build: b => { b.with({ occluder: true }, () => { b.cyl(0, 0, 0, 7.6, .15, .1, 8, L.bark, { tint: 0xe8d8c0 }); b.cb(0, 6.9, 0, .12, .14, 2.2, L.grain, { tint: 0x7a6248 }); for (const z of [-1, -.35, .35, 1]) b.cyl(0, z, 7.04, 7.18, .035, .03, 5, L.plain, { tint: 0x7a9a94 }); b.cyl(.24, 0, 5.7, 6.5, .17, .17, 9, L.metal, { tint: 0x8a8c8a }); }); b.at(0, 1.45, .155, 0, () => b.front(-.13, 0, .13, .34, 0, L.signs, [...SIGN.watch])); } },
  stopsign: { w: .12, d: .12, h: 2.4, build: b => { b.cb(0, 0, 0, .05, 2.5, .05, L.metal, { tint: 0x8a8c88 }); b.front(-.36, 1.7, .36, 2.42, .035, L.signs, [...SIGN.stop]); b.back(-.36, 1.7, .36, 2.42, .02, L.signs, [...SIGN.stop], { tint: 0x8a8c88 }); b.box(-.5, 2.48, -.01, .5, 2.68, .01, L.plain, { tint: 0x2f5c3c }); b.front(-.5, 2.48, .5, 2.68, .015, L.signs, [...SIGN.street]); } },
  speed: { w: .1, d: .1, h: 2, build: b => { b.cb(0, 0, 0, .05, 2.05, .05, L.metal, { tint: 0x8a8c88 }); b.front(-.24, 1.35, .24, 2, .03, L.signs, [...SIGN.speed]); b.back(-.24, 1.35, .24, 2, .02, L.metal, [0, 0, 16, 20], { tint: 0x9a9c98 }); } },
  quarantine: { w: 1.2, d: .5, h: 1.3, build: b => { for (const s of [-1, 1]) { b.beam([s * .5, 0, .25], [s * .5, 1.15, 0], .05, L.grain, { tint: 0x9a7a50 }); b.beam([s * .5, 0, -.25], [s * .5, 1.15, 0], .05, L.grain, { tint: 0x9a7a50 }); } b.box(-.6, .4, .05, .6, 1.24, .08, L.plain, { tint: 0xd2a82c }); b.front(-.6, .4, .6, 1.24, .085, L.signs, [...SIGN.quar]); } },
  barricade: { w: 2.2, d: .55, h: 1.1, build: b => { for (const s of [-1, 1]) { b.beam([s * .9, 0, .25], [s * .9, 1.05, 0], .06, L.metal, { tint: 0x9a9890 }); b.beam([s * .9, 0, -.25], [s * .9, 1.05, 0], .06, L.metal, { tint: 0x9a9890 }); } for (const y of [.45, .8]) { b.box(-1.1, y, .02, 1.1, y + .22, .06, L.plain, { tint: 0xe0d8c4 }); b.front(-1.1, y, 1.1, y + .22, .064, L.signs, [...SIGN.barr]); b.back(-1.1, y, 1.1, y + .22, .016, L.signs, [...SIGN.barr]); } b.cyl(.9, .03, 1.05, 1.17, .07, .06, 8, L.plain, { tint: 0xe8a030, glow: .5 }); } },
  jersey: { w: 2.4, d: .62, h: .85, build: b => { const e = 1.2, k = L.concrete, t = { tint: 0xd8d4c8 }; const prof: [number, number][] = [[.31, 0], [.31, .1], [.17, .34], [.1, .85]]; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const [a, y0] = prof[i], [c, y1] = prof[i + 1]; b.quad([-e, y0, s * a], [e, y0, s * a], [e, y1, s * c], [-e, y1, s * c], [0, (a - c) / (y1 - y0) * .6, s], [0, -y0 / 4, .6, -y0 / 4, .6, -y1 / 4, 0, -y1 / 4], k, t); } b.box(-e, .85, -.1, e, .851, .1, k, t); for (const s of [-1, 1]) { b.box(Math.min(s * e, s * (e - .01)), 0, -.17, Math.max(s * e, s * (e - .01)), .34, .17, k, t); b.box(Math.min(s * e, s * (e - .01)), .34, -.11, Math.max(s * e, s * (e - .01)), .85, .11, k, t); } } },
  picnic: { w: 1.7, d: 1.5, h: .75, build: b => { const t = 0xa88a62; b.cb(0, .7, 0, 1.7, .05, .75, L.planks, { tint: t, rot: true }); for (const s of [-1, 1]) { b.cb(0, .42, s * .62, 1.7, .05, .26, L.planks, { tint: t, rot: true }); b.beam([s * .6, 0, .55], [s * .6, .7, -.22], .08, L.grain, { tint: shade(t, .8) }); b.beam([s * .6, 0, -.55], [s * .6, .7, .22], .08, L.grain, { tint: shade(t, .8) }); b.cb(s * .6, .36, 0, .06, .07, 1.35, L.grain, { tint: shade(t, .8) }); } } },
  bench: { w: 1.6, d: .6, h: .85, build: b => { const t = 0x7a8a5c; for (let i = 0; i < 3; i++) { b.cb(0, .44, -.08 + i * .15, 1.6, .04, .12, L.grain, { tint: t }); b.cb(0, .56 + i * .13, -.24, 1.6, .1, .04, L.grain, { tint: t }); } for (const s of [-1, 1]) { b.cb(s * .65, 0, .16, .06, .44, .06, L.metal, { tint: 0x4a4c48 }); b.cb(s * .65, 0, -.24, .06, .95, .05, L.metal, { tint: 0x4a4c48 }); } } },
  grill: { w: .8, d: .55, h: 1, build: b => { b.cb(0, .1, 0, .6, .5, .42, L.metal, { tint: 0x3a3a3c }); b.cb(0, .62, 0, .66, .14, .46, L.metal, { tint: 0x4a4a4c }); b.hcyl(-.33, .33, .78, 0, .22, 10, L.metal, { tint: 0x2c2c2e }); b.cb(.48, .72, 0, .28, .03, .42, L.grain, { tint: 0xa88a62 }); b.cb(0, .84, .22, .34, .03, .03, L.metal); b.cyl(-.15, -.1, .1, .45, .12, .12, 8, L.plain, { tint: 0xd8d4c8 }); } },
  lawnchair: { w: .6, d: .65, h: .85, tint: [0x5a8a7a, 0xb85a3c, 0xc8b04a], build: (b, _r, t) => { for (const s of [-1, 1]) { b.beam([s * .27, 0, .26], [s * .27, .55, -.2], .03, L.metal); b.beam([s * .27, 0, -.26], [s * .27, .55, .2], .03, L.metal); b.cb(s * .27, .56, 0, .05, .03, .5, L.plain, { tint: 0xe8e4d8 }); } b.cb(0, .38, .02, .5, .03, .46, L.fabric, { tint: t }); b.quad([-.25, .4, -.2], [.25, .4, -.2], [.25, .88, -.34], [-.25, .88, -.34], [0, .28, .96], [0, .12, .12, .12, .12, 0, 0, 0], L.fabric, { tint: t }); b.quad([-.25, .4, -.21], [.25, .4, -.21], [.25, .88, -.35], [-.25, .88, -.35], [0, -.28, -.96], [0, .12, .12, .12, .12, 0, 0, 0], L.fabric, { tint: t }); } },
  swing: { w: 3.2, d: 1.8, h: 2.3, build: b => { const t = { tint: 0x8a4a3a }; for (const s of [-1, 1]) { b.beam([s * 1.6, 0, .85], [s * 1.5, 2.25, 0], .07, L.metal, t); b.beam([s * 1.6, 0, -.85], [s * 1.5, 2.25, 0], .07, L.metal, t); } b.beam([-1.55, 2.25, 0], [1.55, 2.25, 0], .08, L.metal, t); for (const [x, dz] of [[-.7, .12], [.6, -.08]]) { for (const s of [-1, 1]) b.beam([x + s * .2, 2.22, 0], [x + s * .2, .5, dz], .018, L.metal, { tint: 0x8a8a86 }); b.cb(x, .47, dz, .46, .04, .2, L.plain, { tint: 0x2a2c2e }); } } },
  slide: { w: .9, d: 2.9, h: 1.7, build: b => { b.quad([-.25, 1.5, -.5], [.25, 1.5, -.5], [.25, .3, 1.2], [-.25, .3, 1.2], [0, .8, .57], [0, 0, .12, 0, .12, .5, 0, .5], L.metal, { tint: 0xc8c4ba }); for (const s of [-1, 1]) { b.beam([s * .27, 1.6, -.5], [s * .27, .4, 1.2], .07, L.metal, { tint: 0xc05a38 }); b.beam([s * .25, 0, -1.2], [s * .25, 1.6, -.95], .05, L.metal, { tint: 0x4a6a80 }); b.beam([s * .27, 0, -.45], [s * .27, 2.1, -.5], .05, L.metal, { tint: 0x4a6a80 }); b.beam([s * .25, 0, 1.05], [s * .25, .4, 1.05], .05, L.metal, { tint: 0x4a6a80 }); } b.cb(0, 1.48, -.72, .5, .04, .46, L.metal, { tint: 0x9a9890 }); for (let i = 0; i < 5; i++) b.cb(0, .25 + i * .27, -1.16 + i * .045, .48, .035, .06, L.metal, { tint: 0x9a9890 }); } },
  trampoline: { w: 3, d: 3, h: .8, build: b => { b.cyl(0, 0, .68, .72, 1.5, 1.5, 18, L.plain, { tint: 0x35506a }); b.cyl(0, 0, .72, .725, 1.24, 1.24, 18, L.fabric, { tint: 0x222426 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; b.cb(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4, .05, .7, .05, L.metal, { tint: 0x8a8a86 }); } } },
  birdbath: { w: .6, d: .6, h: .8, build: b => { b.cyl(0, 0, 0, .1, .22, .16, 9, L.concrete); b.cyl(0, 0, .1, .62, .08, .1, 8, L.concrete); b.cyl(0, 0, .62, .76, .14, .33, 11, L.concrete, {}, false); b.cyl(0, 0, .7, .71, .3, .3, 11, L.plain, { tint: 0x3a4a48 }); } },
  woodpile: { w: 1.7, d: .55, h: .9, build: (b, r) => { for (let y = 0; y < 5; y++) for (let x = 0; x < 9 - (y > 3 ? 3 : 0); x++) b.at(-.76 + x * .185 + (y & 1) * .07, .1 + y * .165, 0, 90, () => b.hcyl(-.24 - r() * .04, .24 + r() * .04, 0, 0, .09, 7, L.bark, {}, L.grain, { tint: 0xc8a070 })); } },
  shed: { w: 2.6, d: 2.2, h: 2.5, tall: true, tint: [0x8a4a38, 0x7a8068, 0xa89878], build: (b, r, t) => { b.with({ occluder: true }, () => { b.cb(0, 0, 0, 2.5, 1.9, 2.0, L.planks, { tint: t }); b.box(-.7, .04, 1.0, .7, 1.78, 1.03, L.planks, { tint: shade(t, 1.2) }); for (const x of [-.72, 0, .68]) b.box(x, .04, 1.03, x + .06, 1.78, 1.05, L.grain, { tint: 0xe0dccc }); b.box(-.72, 1.76, 1.0, .74, 1.84, 1.06, L.grain, { tint: 0xe0dccc }); for (const [x, z] of [[-1.25, 1], [1.25, 1], [1.25, -1]]) b.cb(x, 0, z, .1, 1.9, .1, L.grain, { tint: 0xe0dccc }); for (const s of [-1, 1]) { b.quad([s * 1.42, 1.86, 1.15], [s * 1.42, 1.86, -1.15], [0, 2.56, -1.15], [0, 2.56, 1.15], [s * .45, .89, 0], [.0, .4, .58, .4, .58, 0, 0, 0], L.shingle, { tint: 0x6a625a }); } b.tri([-1.25, 1.9, 1], [1.25, 1.9, 1], [0, 2.5, 1], [0, 0, 1], [0, .15, .6, .15, .3, 0], L.planks, { tint: t }); }); void r; } },
  doghouse: { w: .9, d: 1.1, h: .95, build: b => { b.cb(0, 0, 0, .8, .55, 1, L.planks, { tint: 0xa86a48 }); b.box(-.2, .02, .5, .2, .46, .506, L.plain, { tint: 0x14100d }); for (const s of [-1, 1]) b.quad([s * .5, .5, .6], [s * .5, .5, -.6], [0, .95, -.6], [0, .95, .6], [s * .67, .74, 0], [0, .2, .3, .2, .3, 0, 0, 0], L.shingle, { tint: 0x5a5450 }); b.tri([-.4, .55, .5], [.4, .55, .5], [0, .9, .5], [0, 0, 1], [0, .1, .2, .1, .1, 0], L.planks, { tint: 0xa86a48 }); } },
  tent: { w: 2.2, d: 2.4, h: 1.4, build: b => { for (const s of [-1, 1]) b.quad([s * 1.05, 0, 1.2], [s * 1.05, 0, -1.2], [0, 1.4, -1.1], [0, 1.4, 1.1], [s * .8, .6, 0], [0, .4, .6, .4, .6, 0, 0, 0], L.fabric, { tint: 0x6a7450 }); b.tri([-1.05, 0, 1.2], [1.05, 0, 1.2], [0, 1.4, 1.1], [0, .1, 1], [0, .35, .5, .35, .25, 0], L.fabric, { tint: 0x4e5a3c }); b.tri([-.3, 0, 1.215], [.35, 0, 1.215], [0, 1.1, 1.13], [0, .1, 1], [0, .1, .1, .1, .05, 0], L.plain, { tint: 0x15170f }); } },
  bike: { w: 1.6, d: .5, h: .3, solid: false, build: b => { const wheel = (x: number) => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, c = (i + 1) / 12 * 6.283; b.beam([x + Math.cos(a) * .3, .06, Math.sin(a) * .3], [x + Math.cos(c) * .3, .06, Math.sin(c) * .3], .04, L.plain, { tint: 0x202022 }); } for (let i = 0; i < 3; i++) { const a = i * 1.05; b.beam([x + Math.cos(a) * .28, .06, Math.sin(a) * .28], [x - Math.cos(a) * .28, .06, -Math.sin(a) * .28], .012, L.metal); } }; wheel(-.5); wheel(.5); const c = { tint: 0xb23b34 }; b.beam([-.5, .08, 0], [-.05, .1, -.4], .04, L.plain, c); b.beam([-.05, .1, -.4], [.38, .1, -.42], .04, L.plain, c); b.beam([-.05, .1, -.4], [.02, .1, .05], .04, L.plain, c); b.beam([.02, .1, .05], [.38, .1, -.4], .04, L.plain, c); b.beam([-.5, .08, 0], [.02, .1, .05], .035, L.plain, c); b.beam([.5, .08, 0], [.34, .12, -.55], .035, L.metal); b.beam([.24, .1, -.58], [.5, .16, -.56], .035, L.plain, { tint: 0x222222 }); b.cb(-.08, .08, -.5, .24, .06, .1, L.plain, { tint: 0x222222 }); } },
  suitcase: { w: .6, d: .4, h: .25, solid: false, tint: [0x6a4a34, 0x4a5a5c, 0x7a3a34], build: (b, r, t) => { b.cb(0, 0, 0, .6, .2, .4, L.fabric, { tint: t }); b.cb(0, .2, 0, .2, .03, .04, L.plain, { tint: 0x2a2420 }); for (const x of [-.2, .2]) b.cb(x, 0, 0, .04, .205, .41, L.plain, { tint: shade(t, .6) }); void r; } },
  stump: { w: .5, d: .5, h: .4, build: b => { b.cyl(0, 0, 0, .38, .27, .23, 9, L.bark, {}, false); b.cyl(0, 0, .37, .38, .23, .23, 9, L.grain, { tint: 0xc8a070 }); } },
  log: { w: 2.4, d: .4, h: .4, build: b => b.hcyl(-1.2, 1.2, .2, 0, .2, 9, L.bark, {}, L.grain, { tint: 0xb8905c }) },
  grave: { w: 1, d: 1.9, h: .6, solid: false, build: b => { b.box(-.4, 0, -.7, .4, .14, .9, L.dirt); b.box(-.3, .14, -.6, .3, .2, .8, L.dirt); b.cb(0, 0, -.85, .07, .85, .05, L.grain, { tint: 0xa08058 }); b.cb(0, .52, -.85, .5, .07, .06, L.grain, { tint: 0xa08058 }); } },
  pump: { w: .7, d: .5, h: 1.6, build: b => { b.cb(0, 0, 0, .9, .12, .7, L.concrete, { tint: 0xd8d4c8 }); b.cb(0, .12, 0, .62, 1.42, .42, L.metal, { tint: 0xd8d4c8 }); b.cb(0, 1.54, 0, .66, .2, .44, L.metal, { tint: 0xb03428 }); for (const s of [-1, 1]) { const z = s * .213; b.box(-.24, 1, Math.min(z, z + s * .01), .24, 1.42, Math.max(z, z + s * .01), L.plain, { tint: 0x1c2224 }); b.box(-.18, 1.24, Math.min(z, z + s * .014), .18, 1.36, Math.max(z, z + s * .014), L.plain, { tint: 0x7a9a7c }); } b.cb(.34, .7, 0, .08, .3, .12, L.plain, { tint: 0x1c1c1c }); b.beam([.36, .95, 0], [.46, .4, .1], .035, L.plain, { tint: 0x141414 }); b.beam([.46, .4, .1], [.33, .2, .1], .035, L.plain, { tint: 0x141414 }); } },
  canopy: { w: .1, d: .1, h: 4.4, solid: false, build: b => { b.with({ occluder: true }, () => { for (const x of [-4.4, 4.4]) b.cb(x, 0, 0, .3, 3.6, .3, L.metal, { tint: 0xd8d4c8 }); b.box(-5.4, 3.55, -2.6, 5.4, 3.6, 2.6, L.metal, { tint: 0xe4e2d8 }); b.box(-5.4, 3.6, -2.6, 5.4, 4.1, 2.6, L.metal, { tint: 0xe0dcd0 }); b.box(-5.42, 3.68, -2.62, 5.42, 3.86, 2.62, L.plain, { tint: 0xb03428 }); b.box(-5.2, 4.1, -2.4, 5.2, 4.12, 2.4, L.gravel, { tint: 0xc8c4b8 }); for (const x of [-2.6, 2.6]) b.cb(x, 3.5, 0, 1, .05, .4, L.plain, { tint: 0xf0ecd8 }); }); } },
  polesign: { w: .3, d: .3, h: 4.6, build: (b, _r, t) => { const n = t & 7; b.with({ occluder: true }, () => { for (const x of [-.8, .8]) b.cb(x, 0, 0, .12, 3.2, .12, L.metal, { tint: 0x6a6e6c }); b.cb(0, 2.7, 0, 3.1, .78, .18, L.metal, { tint: 0x3a3e40 }); for (const f of ['front', 'back'] as const) b[f](-1.5, 2.76, 1.5, 3.42, f === 'front' ? .1 : -.1, L.town, [0, n * 16, 128, n * 16 + 16]); }); } },
  dumpster: { w: 1.9, d: 1.1, h: 1.35, tint: [0x3c5a48], build: (b, r, t) => { b.cb(0, .12, 0, 1.86, 1, 1.04, L.metal, { tint: t }); for (let i = 0; i < 6; i++) b.cb(-.78 + i * .312, .14, .53, .06, .92, .03, L.metal, { tint: shade(t, .8) }); b.quad([-.94, 1.12, .54], [0, 1.12, .54], [0, 1.34, -.52], [-.94, 1.34, -.52], [0, .97, .2], [0, .3, .25, .3, .25, 0, 0, 0], L.plain, { tint: 0x26282a }); if (r() < .6) b.quad([0, 1.12, .54], [.94, 1.12, .54], [.94, 1.34, -.52], [0, 1.34, -.52], [0, .97, .2], [0, .3, .25, .3, .25, 0, 0, 0], L.plain, { tint: 0x2c2e30 }); else { b.cb(.47, 1, 0, .8, .14, .9, L.plain, { tint: 0x1c1e20 }); b.cb(.4, 1.12, .1, .4, .2, .4, L.plain, { tint: 0x33363a }); } b.cb(0, 1.1, -.52, 1.88, .26, .04, L.metal, { tint: shade(t, .85) }); } },
  icebox: { w: 1.4, d: .8, h: 1.5, build: b => { b.cb(0, 0, 0, 1.4, 1.5, .78, L.metal, { tint: 0xe0e6e8 }); b.cb(0, 1.08, .395, 1.3, .32, .01, L.plain, { tint: 0x2c6a94 }); for (const x of [-.34, .34]) { b.cb(x, .1, .395, .6, .92, .012, L.metal, { tint: 0xccd4d8 }); b.cb(x + (x < 0 ? .22 : -.22), .5, .41, .03, .2, .03, L.metal, { tint: 0x5a6064 }); } } },
  flagpole: { w: .14, d: .14, h: 7, build: b => { b.with({ occluder: true }, () => { b.cyl(0, 0, 0, .2, .2, .16, 8, L.concrete); b.cyl(0, 0, .2, 6.6, .05, .035, 7, L.metal, { tint: 0xc0c4c4 }); b.cyl(0, 0, 6.6, 6.7, .07, .03, 7, L.metal, { tint: 0xc8a850 }); }); b.with({ cat: 5 }, () => { for (let i = 0; i < 5; i++) { const c = [0x9c3a30, 0xd8d0bc, 0x9c3a30, 0xd8d0bc, 0x9c3a30][i], y = 3.1 + i * .16; for (const s of [-1, 1]) b.quad([.04, y, 0], [1.3, y - .3, .16], [1.3, y - .14, .16], [.04, y + .16, 0], [.3 * s, .4, .8 * s], [0, 0, .3, 0, .3, .04, 0, .04], L.fabric, { tint: c }); } for (const s of [-1, 1]) b.quad([.04, 3.5, .005 * s], [.5, 3.4, .06 + .005 * s], [.5, 3.8, .06 + .005 * s], [.04, 3.9, .005 * s], [.3 * s, .4, .8 * s], [0, 0, .1, 0, .1, .1, 0, .1], L.fabric, { tint: 0x34465c }); }); } },
};
