import { L, LAYER_COUNT, type LayerName } from '../data/layers';
import { rng, vnoise, hash2, clamp, type Rng } from '../core/math';

/**
 * Every texture in the game is painted here, pixel by pixel, from limited colour ramps.
 * "Neutral" layers are near-white so a vertex tint can recolour them.
 */
export const TS = 128;
export type RGB = [number, number, number];
export const hex = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const ramp = (cols: number[]) => { const c = cols.map(hex); return (t: number): RGB => c[clamp(Math.floor(t * c.length), 0, c.length - 1)]; };

export class Tex {
  d = new Uint8ClampedArray(TS * TS * 4);
  constructor(opaque = true) { if (opaque) for (let i = 3; i < this.d.length; i += 4) this.d[i] = 255; }
  px(x: number, y: number, c: RGB, a = 255) {
    x = ((x % TS) + TS) % TS | 0; y = ((y % TS) + TS) % TS | 0;
    const i = (y * TS + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
  }
  mulpx(x: number, y: number, k: number) {
    x = ((x % TS) + TS) % TS | 0; y = ((y % TS) + TS) % TS | 0;
    const i = (y * TS + x) * 4; this.d[i] *= k; this.d[i + 1] *= k; this.d[i + 2] *= k;
  }
  rect(x0: number, y0: number, w: number, h: number, c: number | RGB, a = 255) {
    const k = typeof c === 'number' ? hex(c) : c;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.px(x, y, k, a);
  }
  fill(f: (x: number, y: number) => RGB) { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) this.px(x, y, f(x, y)); return this; }
}
const N = (x: number, y: number, f: number, s: number) => vnoise((x / TS) * f, (y / TS) * f, s, f);
const fbm = (x: number, y: number, f: number, s: number) => N(x, y, f, s) * 0.55 + N(x, y, f * 2, s + 1) * 0.28 + N(x, y, f * 4, s + 2) * 0.17;
const g = (v: number): RGB => [v, v, v];
/** quantised neutral grey with a hint of warmth */
const q = (v: number, step = 7): RGB => { const k = Math.round(v / step) * step; return [k, k * 0.992, k * 0.975]; };

function walk(t: Tex, r: Rng, x: number, y: number, len: number, dx: number, dy: number, k: number, ragged = 0.9) {
  let a = Math.atan2(dy, dx);
  for (let i = 0; i < len; i++) {
    t.mulpx(Math.round(x), Math.round(y), k); if (r() < 0.25) t.mulpx(Math.round(x) + 1, Math.round(y), (k + 1) / 2);
    a += (r() - 0.5) * ragged; x += Math.cos(a); y += Math.sin(a);
    if (r() < 0.015 && len > 12) walk(t, r, x, y, len / 3, Math.cos(a + 1), Math.sin(a + 1), k);
  }
}

const P: Partial<Record<LayerName, (r: Rng) => Tex>> = {
  plain: () => new Tex().fill((x, y) => q(236 + (hash2(x >> 1, y >> 1, 3) - 0.5) * 14, 5)),

  grass: r => {
    const c = ramp([0x32391f, 0x3d4526, 0x48502b, 0x545b30, 0x626539, 0x737044]);
    const t = new Tex().fill((x, y) => c(0.12 + fbm(x, y, 6, 11) * 0.62 + (hash2(x, y, 5) - 0.5) * 0.12));
    for (let i = 0; i < 1500; i++) { // blades, lit at the tip
      const x = (r() * TS) | 0, y = (r() * TS) | 0, h = 2 + ((r() * 3) | 0), b = fbm(x, y, 6, 11) * 0.7 + r() * 0.4, lean = r() < 0.5 ? 0 : 1;
      for (let j = 0; j < h; j++) t.px(x + (j > 1 ? lean : 0), y - j, c(clamp(b - 0.28 + j * 0.14, 0, 0.99)));
    }
    for (let i = 0; i < 90; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0; t.px(x, y, hex(0x8b8150)); t.px(x, y + 1, hex(0x6f6a42)); }
    return t;
  },
  forest: r => {
    const c = ramp([0x261f17, 0x31281c, 0x3d3122, 0x4a3b28, 0x57462e]);
    const t = new Tex().fill((x, y) => c(fbm(x, y, 8, 21) * 0.9 + (hash2(x, y, 6) - 0.5) * 0.2));
    const leafs = [0x7a4a22, 0x8c5a26, 0x6a3a1e, 0x9a6b2c, 0x59401f, 0x74512a];
    for (let i = 0; i < 620; i++) {
      const x = (r() * TS) | 0, y = (r() * TS) | 0, k = hex(leafs[(r() * leafs.length) | 0]);
      t.px(x, y, k); t.px(x + 1, y, k); if (r() < 0.5) t.px(x + 1, y - 1, k); t.px(x, y + 1, hex(0x1e1912));
    }
    for (let i = 0; i < 26; i++) { let x = r() * TS, y = r() * TS; const dy = (r() - 0.5) * 0.9; for (let j = 0; j < 9; j++) { t.px(x | 0, y | 0, hex(0x6a5a45)); t.px(x | 0, (y | 0) + 1, hex(0x241c14)); x++; y += dy; } }
    return t;
  },
  dirt: r => {
    const c = ramp([0x3c3022, 0x4a3b29, 0x574630, 0x645138, 0x705d42]);
    const t = new Tex().fill((x, y) => c(fbm(x, y, 7, 31) * 0.85 + (hash2(x, y, 8) - 0.45) * 0.24));
    for (let i = 0; i < 120; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0; t.px(x, y, hex(0x8b7c64)); t.px(x, y + 1, hex(0x33281c)); }
    return t;
  },
  asphalt: r => {
    const c = ramp([0x323336, 0x393a3d, 0x404144, 0x47484a, 0x4f5051]);
    const t = new Tex().fill((x, y) => c(0.15 + fbm(x, y, 4, 41) * 0.6 + (hash2(x, y, 9) - 0.5) * 0.38));
    for (let i = 0; i < 210; i++) t.px((r() * TS) | 0, (r() * TS) | 0, hex(r() < 0.5 ? 0x65655f : 0x292a2d));
    walk(t, r, 10, 30, 90, 1, 0.3, 0.6); walk(t, r, 90, 100, 60, -0.4, -1, 0.62); walk(t, r, 60, 70, 26, 1, 1, 0.7);
    return t;
  },
  sidewalk: r => {
    const c = ramp([0x77736a, 0x817d73, 0x8b877c, 0x959085, 0x9e998d]);
    const t = new Tex().fill((x, y) => {
      const slab = hash2(x >> 5, 0, 51) * 0.22, j = x & 31;
      if (j === 0) return hex(0x3f3d37); if (j === 1) return hex(0xa8a396); if (j === 31) return hex(0x6b675e);
      return c(0.12 + slab + fbm(x, y, 5, 52) * 0.55 + (hash2(x, y, 53) - 0.5) * 0.2);
    });
    walk(t, r, 40, 0, 50, 0.4, 1, 0.62); walk(t, r, 100, 60, 34, 1, 0.5, 0.65);
    for (let i = 0; i < 40; i++) { const x = ((r() * 4) | 0) * 32, y = (r() * TS) | 0; t.px(x, y, hex(0x55602f)); t.px(x + 1, y, hex(0x46502a)); }
    return t;
  },
  gravel: r => {
    const c = ramp([0x6a6257, 0x7a7164, 0x8a8172, 0x9a9080, 0xaaa08e]);
    const t = new Tex().fill((x, y) => c(fbm(x, y, 6, 81) * .45 + hash2(x, y, 82) * .4 + (hash2(x >> 1, y >> 1, 83) > .78 ? .2 : 0)));
    for (let i = 0; i < 260; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0; t.px(x, y, hex(0xbab0a0)); t.px(x, y + 1, hex(0x4a443a)); }
    return t;
  },
  concrete: r => {
    const c = ramp([0x6d6a63, 0x77746c, 0x817e75, 0x8a867d]);
    const t = new Tex().fill((x, y) => c(fbm(x, y, 4, 61) * 0.8 + (hash2(x, y, 62) - 0.42) * 0.26));
    walk(t, r, 5, 90, 110, 1, -0.4, 0.62); walk(t, r, 70, 10, 50, 0.2, 1, 0.68);
    for (let i = 0; i < 90; i++) t.mulpx((r() * TS) | 0, (r() * TS) | 0, 0.8);
    return t;
  },
  siding: r => {
    const t = new Tex().fill((x, y) => {
      const j = y % 6, n = (N(x, y, 16, 71) - 0.5) * 14 + (hash2(x >> 2, (y / 6) | 0, 72) - 0.5) * 6;
      return q((j === 0 ? 246 : j === 5 ? 158 : j === 4 ? 214 : 230) + n, 6);
    });
    for (let i = 0; i < 26; i++) { const x = (r() * TS) | 0, y = ((r() * 21) | 0) * 6; for (let j = 0; j < 5; j++) t.mulpx(x, y + j, 0.72); }
    for (let i = 0; i < 22; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0, h = 6 + r() * 22; for (let j = 0; j < h; j++) if (r() < 0.8) t.mulpx(x, y + j, 0.9); }
    return t;
  },
  brick: r => {
    const c = [0x8a4a38, 0x7c4031, 0x95543f, 0x6f392d, 0x84503f, 0x9a6049].map(hex);
    const t = new Tex().fill((x, y) => {
      const row = y >> 2, off = (row & 1) * 4, bx = (x + off) >> 3, j = y & 3, i = (x + off) & 7;
      if (j === 3 || i === 7) return q(120 + hash2(x, y, 81) * 26);
      const k = c[(hash2(bx % 16, row, 82) * c.length) | 0], m = (j === 0 ? 1.1 : j === 2 ? 0.88 : 1) * (0.94 + hash2(x, y, 83) * 0.12);
      return [k[0] * m, k[1] * m, k[2] * m];
    });
    for (let i = 0; i < 30; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0; for (let j = 0; j < 12; j++) t.mulpx(x + ((r() * 3) | 0), y + j, 0.85); }
    return t;
  },
  shingle: () => new Tex().fill((x, y) => {
    const row = Math.floor(y / 6) , off = (row % 2) * 5, tab = Math.floor((x + off) / 9), i = (x + off) % 9, j = y % 6;
    if (j === 5) return q(112, 4); if (i === 8 && j > 0) return q(140, 4);
    return q(178 + hash2(tab, row, 91) * 52 + (hash2(x, y, 92) - 0.5) * 34 + (j === 0 ? 22 : 0) + (N(x, y, 4, 93) - 0.5) * 26, 6);
  }),
  woodfloor: () => new Tex().fill((x, y) => {
    const row = y >> 2, off = (hash2(row, 0, 101) * 128) | 0, bl = Math.floor((x + off) / 42), i = (x + off) % 42;
    const c = ramp([0x5b3f28, 0x684a2f, 0x755436, 0x82603e, 0x8d6a46]);
    if ((y & 3) === 3) return hex(0x432d1d); if (i === 0) return hex(0x49321f);
    return c(0.12 + hash2(bl, row, 102) * 0.6 + (vnoise(x / 9, y * 1.7, 103, 0) - 0.5) * 0.35);
  }),
  carpet: () => new Tex().fill((x, y) => q(214 + (hash2(x, y, 111) - 0.5) * 34 + (fbm(x, y, 5, 112) - 0.5) * 34, 5)),
  tile: () => new Tex().fill((x, y) => {
    const i = x & 7, j = y & 7; if (i === 7 || j === 7) return q(168);
    return q(226 + (hash2(x >> 3, y >> 3, 121) - 0.5) * 16 + (i === 0 || j === 0 ? 14 : 0));
  }),
  lino: () => new Tex().fill((x, y) => {
    const i = x & 15, j = y & 15, k = ((x >> 4) + (y >> 4)) & 1; if (!i || !j) return hex(0x5d584c);
    const n = (fbm(x, y, 9, 131) - 0.5) * 26; const b = k ? [176, 166, 142] : [116, 118, 104];
    return [b[0] + n, b[1] + n, b[2] + n];
  }),
  plaster: () => new Tex().fill((x, y) => q(232 + (fbm(x, y, 4, 141) - 0.5) * 26 + (hash2(x, y, 142) - 0.5) * 6, 5)),
  wallpaper: () => new Tex().fill((x, y) => {
    const s = (x >> 3) & 1, e = (x & 7) === 0, m = ((x & 15) === 4 && (y & 15) === 6) || ((x & 15) === 3 && (y & 15) === 7) || ((x & 15) === 5 && (y & 15) === 7) || ((x & 15) === 4 && (y & 15) === 8);
    return q((e ? 198 : s ? 238 : 220) - (m ? 58 : 0) + (N(x, y, 4, 151) - 0.5) * 20, 5);
  }),
  floral: () => new Tex().fill((x, y) => {
    const cx = x & 15, cy = (y + ((x >> 4) & 1) * 8) & 15, d = Math.abs(cx - 7) + Math.abs(cy - 7);
    const n = (N(x, y, 4, 161) - 0.5) * 14;
    if (d === 0) return [226, 196, 120]; if (d === 1) return [190 + n, 122, 112]; if (cx === 7 && cy > 8 && cy < 12) return [128, 142, 104]; if (cx === 9 && cy === 10) return [128, 142, 104];
    return [230 + n, 224 + n, 204 + n];
  }),
  grain: r => {
    const t = new Tex().fill((x, y) => q(206 + (vnoise((x / 128) * 7, (y / 128) * 64, 171, 64) - 0.5) * 62 + (hash2(x >> 2, y, 172) - 0.5) * 16, 7));
    for (let i = 0; i < 7; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0; t.rect(x, y, 3, 2, 0x8c867c); t.rect(x + 1, y, 1, 1, 0x5f5a52); }
    return t;
  },
  planks: r => {
    const t = new Tex().fill((x, y) => {
      const b = Math.floor(x / 5.12), i = Math.floor(x - b * 5.12), top = hash2(b, 0, 181);
      if (i === 0) return q(82); return q(176 + top * 48 + (vnoise(b * 9 + i, (y / 128) * 26, 182) - 0.5) * 52 + (i === 1 ? 14 : 0), 7);
    });
    for (let i = 0; i < 18; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0; t.mulpx(x, y, 0.5); t.mulpx(x, y + 1, 0.6); }
    return t;
  },
  fabric: () => new Tex().fill((x, y) => q(214 + ((x + y) & 1 ? 8 : -6) + ((x & 3) === 0 ? -8 : 0) + (fbm(x, y, 6, 191) - 0.5) * 40, 5)),
  metal: r => {
    const t = new Tex().fill((x, y) => q(222 + (vnoise((x / 128) * 4, (y / 128) * 32, 201, 32) - 0.5) * 24, 5));
    for (let i = 0; i < 30; i++) { const x = (r() * TS) | 0, y = (r() * TS) | 0, l = 2 + r() * 6; for (let j = 0; j < l; j++) t.mulpx(x + j, y, r() < 0.5 ? 0.85 : 1.08); }
    return t;
  },
  rust: () => new Tex().fill((x, y) => {
    const v = fbm(x, y, 11, 211), c = ramp([0x3d2418, 0x5a321e, 0x77421f, 0x8d5528]);
    return v > 0.64 ? c((v - 0.64) * 4 + hash2(x, y, 212) * 0.5) : q((v > .6 ? 176 : 208) + (hash2(x, y, 213) - 0.5) * 26);
  }),
  corrug: () => new Tex().fill((x, y) => {
    const j = y % 18, i = x % 32; if (j === 0) return q(120); if (j === 1) return q(248);
    const inn = i > 3 && i < 28 && j > 4 && j < 15, ed = (i === 4 || j === 5) && inn, ed2 = (i === 27 || j === 14) && inn;
    return q((ed ? 184 : ed2 ? 248 : inn ? 222 : 232) + (N(x, y, 8, 221) - 0.5) * 14, 6);
  }),
  bark: () => new Tex().fill((x, y) => {
    const v = vnoise((x / 128) * 34, (y / 128) * 9, 231, 34) * 0.7 + hash2(x, y >> 1, 232) * 0.3;
    return ramp([0x2a211a, 0x3a2f25, 0x4b3e32, 0x5d4f41, 0x6c5e4e])(v);
  }),
  stone: () => {
    const pts: [number, number, number][] = []; const r = rng(240);
    for (let i = 0; i < 120; i++) pts.push([r() * TS, r() * TS, r()]);
    return new Tex().fill((x, y) => {
      let a = 1e9, b = 1e9, id = 0;
      for (const p of pts) { let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, TS - dx); dy = Math.min(dy, TS - dy); const d = Math.hypot(dx, dy * 1.4); if (d < a) { b = a; a = d; id = p[2]; } else if (d < b) b = d; }
      return b - a < 1.4 ? hex(0x4d4941) : q(130 + id * 70 + (hash2(x, y, 241) - 0.5) * 20);
    });
  },

  // ---- alpha-tested layers ----
  leaf: r => { // four 64px leaf clusters
    const t = new Tex(false);
    for (let k = 0; k < 4; k++) {
      const ox = (k & 1) * 64 + 32, oy = (k >> 1) * 64 + 32;
      const L0: [number, number, number][] = [];
      for (let i = 0; i < 330; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.62) * (24 + 5 * Math.sin(a * 3 + k * 2)); L0.push([Math.cos(a) * d, Math.sin(a) * d * 0.92, r()]); }
      L0.sort((a, b) => a[1] * -0.3 + a[2] * 30 - (b[1] * -0.3 + b[2] * 30));
      for (const [x, y, z] of L0) {
        const lit = clamp(0.62 + z * 0.34 - (x + y) * 0.006, 0.42, 1.05), v = lit * 226, X = ox + x | 0, Y = oy + y | 0, w = 2 + ((r() * 2) | 0);
        for (let i = 0; i < w; i++) { t.px(X + i, Y, q(v, 9)); if (i > 0 || r() < 0.5) t.px(X + i - 1, Y + 1, q(v * 0.82, 9)); }
        if (r() < 0.6) t.px(X, Y - 1, q(v * 1.08, 9));
      }
    }
    return t;
  },
  pine: r => {
    const t = new Tex(false);
    for (let k = 0; k < 4; k++) {
      const ox = (k & 1) * 64, oy = (k >> 1) * 64;
      for (let i = 0; i < 46; i++) { // drooping needled boughs
        const x0 = 32 + (r() - 0.5) * 14, y0 = 8 + r() * 30, dir = r() < 0.5 ? -1 : 1, len = 10 + r() * 17, z = r();
        for (let j = 0; j < len; j++) {
          const x = x0 + dir * j, y = y0 + j * j * 0.028 + j * 0.28, h = 2 + (1 - j / len) * 4;
          for (let m = 0; m < h; m++) if (r() < 0.86) { const X = ox + x | 0, Y = oy + y + m | 0; if (X > ox && X < ox + 63 && Y > oy && Y < oy + 63) t.px(X, Y, q((0.98 - m * 0.13 - (1 - z) * 0.2) * 220, 9)); }
        }
      }
    }
    return t;
  },
  tufts: r => { // 4x4 cells of 32px: rows = grass, dry grass, weeds/flowers, ferns/leaf litter
    const t = new Tex(false);
    const pal = [[0x3d4526, 0x515a2f, 0x687039, 0x7d7f48], [0x6a5f38, 0x857846, 0x9d8e55, 0xb3a267], [0x3b4a28, 0x4d5f31, 0x66763c, 0x7b8748], [0x35421f, 0x465526, 0x5d6b30, 0x73803c]];
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
      const ox = cx * 32 + 16, oy = cy * 32 + 31, p = pal[cy].map(hex);
      const n = cy === 1 ? 26 : 20;
      for (let i = 0; i < n; i++) {
        const x0 = ox + (r() - 0.5) * (12 + cx * 2), h = (cy === 1 ? 14 : 7) + r() * (8 + cx * 2), lean = (x0 - ox) * 0.09 + (r() - 0.5) * 0.8;
        for (let j = 0; j < h; j++) {
          const k = p[clamp(((j / h) * 3 + r() * 1.2) | 0, 0, 3)], x = x0 + lean * j * (j / h) * 0.9; t.px(x | 0, oy - j, k);
          if (cy === 3 && j > 3 && j % 2 === 0) { t.px((x | 0) - 1, oy - j, k); t.px((x | 0) + 1, oy - j, k); t.px((x | 0) + 2, oy - j + 1, p[0]); }
        }
        if (cy === 2 && r() < 0.4) { const X = (x0 + lean * h * 0.9) | 0, k = hex([0xd9c36a, 0xcfc8b8, 0xa87aa0, 0xc9803c][cx]); t.px(X, oy - h | 0, k); t.px(X + 1, oy - h | 0, k); t.px(X, (oy - h | 0) - 1, k); }
      }
    }
    return t;
  },
  decalA: r => { // fallen leaves x2, cracks/weeds, gravel
    const t = new Tex(false); const col = [0xa8622a, 0xb87a30, 0x8b4623, 0xc4923e, 0x7a4a26, 0x9c3f25];
    for (let k = 0; k < 2; k++) for (let i = 0; i < 120 - k * 50; i++) {
      const a = r() * 6.283, d = Math.pow(r(), 0.7) * 29, x = k * 64 + 32 + Math.cos(a) * d | 0, y = 32 + Math.sin(a) * d | 0, c = hex(col[(r() * 6) | 0]);
      t.px(x, y, c); t.px(x + 1, y, c); if (r() < 0.6) t.px(x, y - 1, [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12]); if (r() < 0.4) t.px(x + 1, y + 1, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6]);
    }
    for (let i = 0; i < 7; i++) { let x = 32, y = 96, a = r() * 6.283; for (let j = 0; j < 27; j++) { const X = x | 0, Y = y | 0; t.px(X, Y, hex(0x232426)); if (r() < 0.3) t.px(X + 1, Y, hex(0x2c2d2f)); if (r() < 0.12) { t.px(X, Y - 1, hex(0x59663a)); t.px(X + 1, Y - 2, hex(0x6c7843)); } a += (r() - 0.5) * 0.8; x += Math.cos(a); y += Math.sin(a); if (x < 2 || x > 61 || y < 66 || y > 125) break; } }
    for (let i = 0; i < 150; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.6) * 28, x = 96 + Math.cos(a) * d | 0, y = 96 + Math.sin(a) * d | 0, v = 90 + r() * 70; t.px(x, y, q(v)); t.px(x + 1, y, q(v * 0.85)); t.px(x, y + 1, q(v * 0.55)); }
    return t;
  },
  decalB: r => { // blood pool, drag smear, oil, litter
    const t = new Tex(false); const b = [0x3a0c0a, 0x4e100d, 0x621611, 0x761d15].map(hex);
    const blob = (ox: number, oy: number, R: number, cs: RGB[], s: number) => { for (let y = -R; y < R; y++) for (let x = -R; x < R; x++) { const a = Math.atan2(y, x), rr = R * (0.55 + 0.4 * vnoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, s)); const d = Math.hypot(x, y); if (d < rr) t.px(ox + x, oy + y, cs[clamp((d / rr) * 2.6 + hash2(x >> 1, y >> 1, s) | 0, 0, cs.length - 1)]); } };
    blob(30, 32, 22, b, 7); for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 14 + r() * 17, x = 30 + Math.cos(a) * d | 0, y = 32 + Math.sin(a) * d | 0; t.px(x, y, b[1]); if (r() < 0.5) t.px(x + 1, y, b[2]); }
    for (let i = 0; i < 15; i++) { const y0 = 16 + r() * 32, x0 = 66 + r() * 12, l = 24 + r() * 32; for (let j = 0; j < l; j++) if (r() < 0.8 - j / 90) t.px(x0 + j | 0, y0 + Math.sin(j * 0.09 + 1) * 4 | 0, b[(r() * 3) | 0]); }
    const o = [0x1b1b1d, 0x222224, 0x2a2a2b].map(hex); blob(32, 96, 24, o, 17); blob(46, 110, 9, o, 19);
    for (let i = 0; i < 12; i++) { const x = 70 + r() * 48 | 0, y = 70 + r() * 48 | 0, w = 4 + r() * 4 | 0, h = 3 + r() * 3 | 0, c = [0xc9c3b2, 0xb4ad9a, 0x9a4a35, 0x5d6f7c][(r() * 3.4) | 0]; t.rect(x, y, w, h, c); t.rect(x, y + h, w, 1, 0x2a2a26); for (let j = 1; j < h; j += 2) t.rect(x + 1, y + j, w - 2, 1, 0x7d786c); }
    return t;
  },
  paint: () => { const t = new Tex(false); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (fbm(x, y, 10, 301) + (hash2(x, y, 302) - 0.5) * 0.35 < 0.66) t.px(x, y, q(222 + (hash2(x, y, 303) - 0.5) * 30)); return t; },
  skid: () => { const t = new Tex(false); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (hash2(x, y, 311) < 0.62 && N(x, y, 8, 312) > 0.3) t.px(x, y, hex(0x222325)); return t; },
  chain: () => { const t = new Tex(false); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if ((x + y) % 6 === 0 || (x - y + 128) % 6 === 0 || y % 64 < 1) t.px(x, y, q(168 + hash2(x, y, 1) * 40)); return t; },
};

/** Fitted artwork. Rects are referenced by props through ART. */
export const ART = {
  door: [0, 0, 30, 68], doorGlass: [30, 0, 60, 68], doorInt: [60, 0, 90, 68], tvOff: [90, 0, 118, 18], tvOn: [90, 18, 118, 36],
  pic1: [90, 36, 104, 48], pic2: [104, 36, 118, 48], pic3: [90, 48, 100, 62], pic4: [100, 48, 110, 62], clock: [118, 0, 128, 10], note: [118, 10, 128, 24], switch_: [118, 24, 122, 30],
  books: [0, 68, 32, 80], stoveTop: [32, 68, 54, 88], stoveFront: [54, 68, 76, 96], washer: [76, 68, 96, 96], keyboard: [96, 68, 112, 74], fridge: [96, 74, 122, 128], crt: [110, 48, 126, 60],
  cabinet: [0, 80, 32, 110], drawers: [32, 96, 64, 128], sink: [0, 110, 28, 128], grille: [64, 96, 96, 106], light: [64, 106, 74, 114], tail: [74, 106, 84, 114], plate: [84, 106, 96, 112], radio: [64, 114, 80, 124], tools: [80, 112, 96, 128], poster: [112, 60, 126, 74], outlet: [122, 24, 126, 30],
} as const satisfies Record<string, readonly [number, number, number, number]>;

function paintArt(r: Rng): Tex {
  const t = new Tex(); t.rect(0, 0, 128, 128, 0xe6e2d8);
  const panelDoor = (ox: number, glass: boolean, interior: boolean) => {
    for (let y = 0; y < 68; y++) for (let x = 0; x < 30; x++) t.px(ox + x, y, q(222 + (hash2(x, y >> 3, 401) - 0.5) * 14, 6));
    const pan = (x: number, y: number, w: number, h: number) => { t.rect(ox + x, y, w, h, 0xc9c5bb); t.rect(ox + x, y, w, 1, 0x8d897f); t.rect(ox + x, y, 1, h, 0x8d897f); t.rect(ox + x, y + h - 1, w, 1, 0xf6f2e8); t.rect(ox + x + w - 1, y, 1, h, 0xf6f2e8); };
    if (glass) { t.rect(ox + 5, 6, 20, 22, 0x39454a); for (let i = 0; i < 9; i++) t.rect(ox + 7 + i, 24 - i * 2, 2, 1, 0x6e8288); t.rect(ox + 14, 6, 2, 22, 0xd5d0c4); t.rect(ox + 5, 16, 20, 1, 0xd5d0c4); }
    else { pan(5, 6, 9, 16); pan(17, 6, 9, 16); }
    pan(5, 32, 9, 28); pan(17, 32, 9, 28); if (interior) pan(5, 25, 21, 4);
    t.rect(ox + 26, 34, 2, 3, 0xb08d3c); t.rect(ox + 26, 34, 1, 1, 0xf0d98c); t.rect(ox + 26, 30, 2, 2, 0x7a6330);
    t.rect(ox, 67, 30, 1, 0x6f6b62);
  };
  panelDoor(0, false, false); panelDoor(30, true, false); panelDoor(60, false, true);
  // television
  t.rect(90, 0, 28, 18, 0x1d1e20); t.rect(92, 2, 24, 13, 0x2b3234); for (let i = 0; i < 7; i++) t.rect(94 + i, 12 - i, 3, 1, 0x47545a); t.rect(112, 16, 2, 1, 0x8c2f24);
  t.rect(90, 18, 28, 18, 0x1d1e20); for (let y = 20; y < 33; y++) for (let x = 92; x < 116; x++) t.px(x, y, g(110 + ((r() * 10) | 0) * 14));
  // framed pictures
  const frame = (a: readonly number[], c: number, bg: number) => { t.rect(a[0], a[1], a[2] - a[0], a[3] - a[1], c); t.rect(a[0] + 1, a[1] + 1, a[2] - a[0] - 2, a[3] - a[1] - 2, bg); };
  frame(ART.pic1, 0x4a3323, 0x9db0b4); t.rect(91, 43, 12, 4, 0x5f6d43); t.rect(94, 41, 4, 3, 0x7d4a35); t.rect(100, 38, 2, 2, 0xe6d79a);
  frame(ART.pic2, 0xb59a5c, 0x6f5a48); t.rect(108, 39, 3, 3, 0xd7a988); t.rect(107, 42, 5, 5, 0x37465a); t.rect(112, 40, 3, 3, 0xd7a988); t.rect(112, 43, 4, 4, 0x8c3b34);
  frame(ART.pic3, 0x2c2622, 0xcfc4a8); t.rect(93, 51, 4, 8, 0x7a4632); t.rect(92, 53, 6, 3, 0xa85f3b);
  frame(ART.pic4, 0xe0dccf, 0x5d7480); t.rect(102, 56, 6, 4, 0x3b4c3a); t.rect(103, 52, 3, 4, 0xcfd3cc);
  t.rect(118, 0, 10, 10, 0x2f2a26); t.rect(119, 1, 8, 8, 0xe9e4d3); t.rect(123, 2, 1, 3, 0x222222); t.rect(123, 5, 3, 1, 0x222222);
  t.rect(118, 10, 10, 14, 0xd6b13a); t.rect(119, 11, 8, 3, 0x26241c); for (let y = 15; y < 23; y += 2) t.rect(119, y, 6 + (y % 3), 1, 0x4a4326);
  t.rect(118, 24, 4, 6, 0xece7da); t.rect(119, 26, 2, 2, 0xa39e90); t.rect(122, 24, 4, 6, 0xece7da); t.rect(123, 25, 1, 1, 0x3a382f); t.rect(123, 28, 1, 1, 0x3a382f);
  // book spines
  for (let x = 0; x < 32;) { const w = 1 + ((r() * 3) | 0), h = 8 + ((r() * 4) | 0), c = [0x7c3329, 0x2f4a5c, 0x51613a, 0xb08a48, 0x3a3230, 0x8a6f58, 0xc8bda2, 0x5a3b56][(r() * 8) | 0]; t.rect(x, 68, w, 12, 0x201a16); t.rect(x, 80 - h, w, h, c); if (w > 1) t.rect(x, 80 - h + 2, w, 1, 0xd9cda8); x += w; }
  // stove
  t.rect(32, 68, 22, 20, 0xd9d5ca); for (const [x, y] of [[38, 73], [48, 73], [38, 82], [48, 82]]) { for (let a = 0; a < 6.3; a += 0.3) { t.px(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, hex(0x2a2a2c)); t.px(x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7, hex(0x47474a)); } }
  t.rect(54, 68, 22, 28, 0xd9d5ca); t.rect(54, 68, 22, 5, 0x2b2b2d); for (let i = 0; i < 5; i++) t.rect(56 + i * 4, 70, 2, 2, i === 2 ? 0x74b06a : 0xd0ccc0); t.rect(57, 77, 16, 10, 0x26282a); t.rect(59, 79, 8, 1, 0x55595b); t.rect(56, 75, 18, 1, 0x7f7b72); t.rect(54, 91, 22, 1, 0x8c887e);
  // washer
  t.rect(76, 68, 20, 28, 0xe3e0d7); t.rect(76, 68, 20, 5, 0xbdb9ae); t.rect(79, 70, 2, 2, 0x44423d); t.rect(84, 70, 8, 1, 0x5b8a93); for (let y = -7; y < 8; y++) for (let x = -7; x < 8; x++) { const d = Math.hypot(x, y); if (d < 7.4) t.px(86 + x, 84 + y, hex(d > 6 ? 0x8f8b81 : d > 5 ? 0x55534e : x + y < -3 ? 0x5c7077 : 0x2d3538)); }
  // keyboard, crt monitor
  t.rect(96, 68, 16, 6, 0xc7c1ae); for (let y = 69; y < 73; y++) for (let x = 97; x < 111; x += 2) t.px(x, y, hex(0x8f8a7a));
  t.rect(110, 48, 16, 12, 0xc7c1ae); t.rect(112, 50, 12, 8, 0x23302c); t.rect(113, 51, 5, 1, 0x5c8a6d); t.rect(113, 53, 7, 1, 0x3f6a50);
  t.rect(112, 60, 14, 14, 0x2a3a4c); t.rect(114, 62, 10, 4, 0xd8a13a); t.rect(115, 67, 8, 5, 0xb74a34); t.rect(117, 63, 4, 7, 0x1b1d22);
  // fridge
  t.rect(96, 74, 26, 54, 0xe2dfd6); t.rect(96, 91, 26, 1, 0x7d7a71); t.rect(96, 92, 26, 1, 0xf6f3ea); t.rect(98, 82, 1, 7, 0x8a867c); t.rect(98, 95, 1, 13, 0x8a867c); t.rect(106, 95, 5, 6, 0xe5d27d); t.rect(107, 96, 3, 1, 0x7a6c38); t.rect(112, 98, 6, 8, 0xf3efe2); t.rect(113, 100, 3, 2, 0xc2553f); t.rect(114, 103, 3, 2, 0x4c7fa0); t.rect(107, 95, 1, 1, 0xb23b2e); t.rect(114, 98, 1, 1, 0x2f7f4d); t.rect(96, 126, 26, 2, 0x55534c);
  // cabinet doors (neutral) and drawers
  t.rect(0, 80, 32, 30, 0xdcd8cd); for (const x of [1, 17]) { t.rect(x, 82, 14, 25, 0xcac6ba); t.rect(x, 82, 14, 1, 0x96928a); t.rect(x, 82, 1, 25, 0x96928a); t.rect(x + 13, 82, 1, 25, 0xf0ece0); t.rect(x, 106, 14, 1, 0xf0ece0); } t.rect(13, 92, 1, 3, 0x5a564d); t.rect(18, 92, 1, 3, 0x5a564d); t.rect(16, 80, 1, 30, 0x807c72);
  t.rect(32, 96, 32, 32, 0xd8d4c9); for (let i = 0; i < 3; i++) { t.rect(33, 98 + i * 10, 30, 9, 0xcac6bb); t.rect(33, 98 + i * 10, 30, 1, 0xefebe0); t.rect(33, 106 + i * 10, 30, 1, 0x837f75); t.rect(40, 102 + i * 10, 3, 1, 0x5c574d); t.rect(53, 102 + i * 10, 3, 1, 0x5c574d); }
  // steel sink
  t.rect(0, 110, 28, 18, 0xb9b8b2); for (const x of [2, 15]) { t.rect(x, 113, 11, 12, 0x7b7b78); t.rect(x + 1, 115, 9, 10, 0x94948f); t.rect(x + 5, 119, 2, 2, 0x3b3b3a); }
  // vehicle bits
  t.rect(64, 96, 32, 10, 0x2b2b2d); for (let y = 97; y < 106; y += 2) t.rect(65, y, 30, 1, 0x83837f); t.rect(79, 96, 2, 10, 0xa5a49f);
  t.rect(64, 106, 10, 8, 0xe9e6d3); t.rect(65, 107, 8, 6, 0xfffbe6); t.rect(65, 107, 3, 2, 0xffffff); t.rect(74, 106, 10, 8, 0x8e1f18); t.rect(75, 107, 8, 3, 0xc13a2a); t.rect(80, 110, 3, 3, 0xd8a54a);
  t.rect(84, 106, 12, 6, 0xd8d3bd); t.rect(85, 107, 10, 4, 0x3f5a7a); for (let i = 0; i < 4; i++) t.rect(86 + i * 2, 108, 1, 2, 0xf0ecd6);
  t.rect(64, 114, 16, 10, 0x3a3733); t.rect(65, 115, 6, 6, 0x5a554d); t.rect(73, 116, 6, 2, 0xc89a48); t.rect(74, 120, 2, 2, 0xb8b2a2);
  t.rect(80, 112, 16, 16, 0x8a6a48); for (let y = 113; y < 128; y += 3) for (let x = 81; x < 96; x += 3) t.px(x, y, hex(0x5d452e)); t.rect(82, 114, 1, 8, 0x9d9d98); t.rect(81, 113, 3, 2, 0x4b4b4b); t.rect(87, 114, 2, 7, 0xb03a2b); t.rect(91, 114, 3, 3, 0x9d9d98); t.rect(92, 117, 1, 6, 0x9d9d98); t.rect(86, 124, 8, 2, 0xb7b7b0);
  return t;
}

/** Road signs, posters and printed notices, alpha cut to shape. */
export const SIGN = { stop: [0, 0, 28, 28], street: [28, 0, 88, 12], speed: [88, 0, 108, 26], quar: [0, 28, 40, 56], watch: [40, 28, 62, 56], forsale: [62, 28, 90, 48], tape: [0, 56, 64, 62], barr: [64, 56, 128, 64], help: [0, 64, 64, 84], dead: [64, 64, 128, 84], x: [90, 28, 122, 56], county: [0, 84, 26, 112] } as const;
/** 3x5 caps used on in-world lettering. */
const F35: Record<string, number[]> = { A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], '2': [6, 1, 2, 4, 7], '5': [7, 4, 6, 1, 6], '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '9': [7, 5, 7, 1, 6], J: [1, 1, 1, 5, 2], '3': [6, 1, 2, 1, 6], '4': [5, 5, 7, 1, 1], '6': [3, 4, 7, 5, 7], '7': [7, 1, 2, 2, 2], '8': [7, 5, 7, 5, 7], ' ': [0, 0, 0, 0, 0] };
export function text(t: Tex, s: string, x: number, y: number, c: number, k = 1, rough?: Rng) {
  for (const ch of s) { const f = F35[ch] ?? F35[' ']; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (f[j] & (4 >> i) && !(rough && rough() < 0.12)) t.rect(x + i * k, y + j * k, k, k, c); x += 4 * k; }
}
function paintSigns(r: Rng): Tex {
  const t = new Tex(false);
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const dx = Math.abs(x - 13.5), dy = Math.abs(y - 13.5), d = Math.max(dx, dy, (dx + dy) * 0.72); if (d < 13.6) t.px(x, y, hex(d > 12 ? 0xe5e0d4 : hash2(x >> 1, y >> 1, 8) > 0.93 ? 0x7d2a20 : 0xa3281e)); }
  text(t, 'STOP', 6, 11, 0xece7da, 1); // scaled below
  t.rect(3, 9, 22, 10, 0xa3281e); { let x = 3; for (const c of 'STOP') { const f = F35[c]; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (f[j] & (4 >> i)) t.rect(x + i * 2 - (i ? i - 1 : 0) , 9 + j * 2, i ? 1 : 2, 2, 0xece7da); x += 6; } }
  t.rect(28, 0, 60, 12, 0x2f5c3c); t.rect(28, 0, 60, 1, 0xd8d4c4); t.rect(28, 11, 60, 1, 0xd8d4c4); text(t, 'ORCHARD LN', 34, 4, 0xe8e4d4, 1);
  t.rect(88, 0, 20, 26, 0xe4e0d2); t.rect(89, 1, 18, 24, 0x2b2b29); t.rect(90, 2, 16, 22, 0xe4e0d2); text(t, 'MPH', 93, 4, 0x2b2b29); text(t, '25', 91, 11, 0x2b2b29, 2);
  t.rect(0, 28, 40, 28, 0xd2a82c); t.rect(1, 29, 38, 26, 0x24221b); t.rect(2, 30, 36, 24, 0xd2a82c); text(t, 'KEEP', 5, 31, 0x24221b, 2); text(t, 'OUT', 9, 43, 0x8e2a1c, 2);
  t.rect(40, 28, 22, 28, 0xe2ddcf); t.rect(41, 29, 20, 5, 0x9d2c22); for (let i = 0; i < 8; i++) t.rect(43, 37 + i * 2, 10 + ((r() * 7) | 0), 1, 0x4a4840);
  t.rect(62, 28, 28, 20, 0xe2ddcf); t.rect(63, 29, 26, 18, 0xa1342a); text(t, 'FOR', 70, 31, 0xeee9dc); text(t, 'SALE', 68, 39, 0xeee9dc);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 64; x++) t.px(x, 56 + y, hex((x + y * 2) % 16 < 8 ? 0xd8b130 : 0x22211c));
  for (let y = 0; y < 8; y++) for (let x = 0; x < 64; x++) t.px(64 + x, 56 + y, hex((x + y) % 16 < 8 ? 0xd06a2a : 0xe4dfd0));
  text(t, 'HELP US', 2, 66, 0x7a1d15, 2, r); for (let i = 0; i < 26; i++) t.rect(2 + r() * 56 | 0, 76, 1, 1 + r() * 6 | 0, 0x64170f);
  text(t, 'DEAD IN', 66, 66, 0xd9d3c2, 2, r); for (let i = 0; i < 20; i++) t.rect(66 + r() * 56 | 0, 76, 1, 1 + r() * 4 | 0, 0xb9b3a2);
  for (let i = 0; i < 26; i++) for (let w = 0; w < 4; w++) if (r() < 0.88) { t.px(92 + i + w * 0.7, 30 + i * 0.92, hex(0xb0452a)); t.px(119 - i - w * 0.7, 30 + i * 0.92, hex(0xb0452a)); }
  for (let y = 0; y < 28; y++) for (let x = 0; x < 26; x++) { const dx = Math.abs(x - 12.5), top = y < 9 ? 3 + y * 1.1 : y > 24 ? 12.5 : 12.8; if (dx < top) t.px(x, 84 + y, hex(dx > top - 1.6 || y < 1 || y > 26 ? 0xd9a521 : 0x27415f)); }
  text(t, 'DC', 6, 95, 0xd9a521, 2);
  return t;
}

/** Shop names, one 128x16 strip each. Rows match `sign` in the floor plans. */
const SHOPS: [string, number, number][] = [['HARLAN GAS', 0xb03428, 0xf0e8d4], ['MILLS MARKET', 0x3c5a48, 0xf0e4c0], ['HOLT HARDWARE', 0xc89a34, 0x2a2418], ['COUNTY SHERIFF', 0x2c3a4c, 0xe0c878], ['HARLAN CLINIC', 0xe0e6e2, 0x2c6a70], ['ROSIES DINER', 0xa83428, 0xf4e8d0], ['FIRE STATION 2', 0x8a2c22, 0xf0d890]];
function paintTown(r: Rng): Tex {
  const t = new Tex(); SHOPS.forEach(([name, bg, fg], n) => { const y = n * 16; for (let j = 0; j < 16; j++) for (let i = 0; i < 128; i++) { const c = hex(bg), k = .9 + hash2(i >> 1, (y + j) >> 1, 3) * .14 - (j > 12 ? .1 : 0) - (hash2(i >> 3, 1, n) > .7 ? .05 * (j / 16) : 0); t.px(i, y + j, [c[0] * k, c[1] * k, c[2] * k]); } t.rect(1, y + 1, 126, 1, fg); t.rect(1, y + 14, 126, 1, fg); const w = name.length * 8 - 2; text(t, name, Math.round(64 - w / 2), y + 3, fg, 2, r() < .0 ? r : undefined); for (let k = 0; k < 9; k++) t.px((r() * 128) | 0, y + 2 + ((r() * 12) | 0), hex(0x6a4a34)); });
  t.rect(0, 112, 128, 16, 0x55585a); return t;
}
export function paintAll(onLayer: (index: number, t: Tex) => void, extra: { items(page: number): Tex; zombie(v: number): Tex }) {
  for (const name of Object.keys(L) as LayerName[]) {
    const r = rng(1000 + L[name] * 77);
    if (name === 'art') onLayer(L[name], paintArt(r));
    else if (name === 'signs') onLayer(L[name], paintSigns(r));
    else if (name === 'town') onLayer(L[name], paintTown(r));
    else if (name === 'human') onLayer(L[name], new Tex());
    else if (name.startsWith('items')) onLayer(L[name], extra.items(Number(name.slice(5))));
    else if (/^z\d/.test(name)) onLayer(L[name], extra.zombie(Number(name.slice(1))));
    else onLayer(L[name], P[name]!(r));
  }
}
export { LAYER_COUNT };
