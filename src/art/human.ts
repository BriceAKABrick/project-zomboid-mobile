import { STRIDE, type Bounds } from '../render/mesh';
import { L } from '../data/layers';
import { Tex, hex, type RGB } from './textures';
import { hash2, rng, vnoise } from '../core/math';

export interface Appearance { sex: 'm' | 'f'; skin: number; hair: number; hairColor: number; beard: number; top: number; topColor: number; pants: number; shoes: number; pack: number; hat: number }
export const SKINS = [0xe8bd98, 0xd9a67c, 0xc08a60, 0x9a6a46, 0x77503a, 0x563a2c];
export const HAIR_COLORS = [0x2a211b, 0x4a3324, 0x6f4a2c, 0xa87c46, 0xcfae72, 0x8a3f22, 0x8f8d88];
export const HAIR_STYLES = ['Buzzed', 'Short', 'Swept', 'Shoulder length', 'Ponytail', 'Bald'];
export const BEARDS = ['Clean', 'Stubble', 'Moustache', 'Full beard'];
export const TOPS = ['Flannel shirt', 'Hoodie', 'Work jacket', 'T-shirt'];
export const TOP_COLORS = [0x9c3f30, 0x4a6a4c, 0x3f5878, 0xb0893f, 0x6c5a4c, 0x55585c, 0x7c4a5c];
export const PANTS = [0x46566e, 0x34404f, 0x7c6a4c, 0x4c5240, 0x3a3836];
export const SHOES = [0x6a4a30, 0x2c2a2a, 0x8a8478];
export const PACKS = ['None', 'School bag', 'Hiking pack'];
export const HATS = ['None', 'Ball cap', 'Beanie'];
export const DEFAULT_LOOK: Appearance = { sex: 'm', skin: 1, hair: 1, hairColor: 1, beard: 1, top: 0, topColor: 0, pants: 0, shoes: 0, pack: 1, hat: 0 };
export function randomLook(r: () => number): Appearance { const i = (n: number) => (r() * n) | 0, sex = r() < .5 ? 'm' : 'f'; return { sex, skin: i(SKINS.length), hair: sex === 'f' ? 2 + i(3) : i(6), hairColor: i(HAIR_COLORS.length), beard: sex === 'm' ? i(4) : 0, top: i(4), topColor: i(TOP_COLORS.length), pants: i(PANTS.length), shoes: i(SHOES.length), pack: i(3), hat: r() < .6 ? 0 : 1 + i(2) }; }

/** Bone pivots in the bind pose, facing +z. Left is +x. */
export const B = { pelvis: 0, spine: 1, chest: 2, head: 3, lua: 4, lfa: 5, lh: 6, rua: 7, rfa: 8, rh: 9, lt: 10, ls: 11, lf: 12, rt: 13, rs: 14, rf: 15, torch: 16 } as const;
export const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14, 9];
export function pivots(sex: 'm' | 'f'): [number, number, number][] {
  const sh = sex === 'm' ? .2 : .172, hp = sex === 'm' ? .092 : .1;
  return [[0, .95, 0], [0, 1.06, 0], [0, 1.24, 0], [0, 1.52, 0], [sh, 1.43, 0], [sh + .012, 1.145, 0], [sh + .014, .895, 0], [-sh, 1.43, 0], [-sh - .012, 1.145, 0], [-sh - .014, .895, 0], [hp, .92, 0], [hp + .004, .5, 0], [hp + .004, .085, 0], [-hp, .92, 0], [-hp - .004, .5, 0], [-hp - .004, .085, 0], [-sh - .014, .82, 0]];
}
type R4 = [number, number, number, number];
const UV: Record<string, R4> = { head: [0, 0, 64, 40], torso: [64, 0, 128, 44], sleeve: [0, 40, 32, 76], leg: [32, 40, 64, 104], shoe: [64, 44, 96, 60], skin: [96, 44, 128, 60], pack: [64, 60, 96, 92], hair: [0, 76, 32, 108], hat: [96, 60, 128, 76], dark: [96, 76, 112, 92], lens: [112, 76, 128, 92] };
interface Ring { y: number; x?: number; z?: number; rx: number; rz: number; a: number; b?: number; w?: number }

class SkinBuilder {
  buf = new ArrayBuffer(4000 * STRIDE); f = new Float32Array(this.buf); u = new Uint8Array(this.buf); i = new Int8Array(this.buf); n = 0;
  bounds: Bounds = { x0: -1, y0: 0, z0: -1, x1: 1, y1: 2, z1: 1 };
  v(p: number[], n: number[], uv: number[], a: number, b: number, w: number, t = 0xffffff) {
    if ((this.n + 1) * STRIDE > this.buf.byteLength) { const nb = new ArrayBuffer(this.buf.byteLength * 2); new Uint8Array(nb).set(this.u); this.buf = nb; this.f = new Float32Array(nb); this.u = new Uint8Array(nb); this.i = new Int8Array(nb); }
    const k = this.n * 8, o = this.n * STRIDE, l = Math.hypot(n[0], n[1], n[2]) || 1; this.f[k] = p[0]; this.f[k + 1] = p[1]; this.f[k + 2] = p[2];
    this.i[o + 12] = n[0] / l * 127; this.i[o + 13] = n[1] / l * 127; this.i[o + 14] = n[2] / l * 127; this.i[o + 15] = 0; this.f[k + 4] = uv[0]; this.f[k + 5] = uv[1];
    this.u[o + 24] = t >> 16; this.u[o + 25] = t >> 8; this.u[o + 26] = t; this.u[o + 27] = 255; this.u[o + 28] = a; this.u[o + 29] = b; this.u[o + 30] = w * 255; this.u[o + 31] = L.human; this.n++;
  }
  face(P: number[][], N: number[][], T: number[][], S: [number, number, number][], tint?: number) {
    const [a, b, c] = P, x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const m = [0, 1, 2].map(i => N.reduce((s, n) => s + n[i], 0)), fl = x * m[0] + y * m[1] + z * m[2] < 0, id = P.length === 4 ? (fl ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) : fl ? [0, 2, 1] : [0, 1, 2];
    for (const k of id) this.v(P[k], N[k], T[k], S[k][0], S[k][1], S[k][2], tint);
  }
  /** Skinned tube through elliptical rings: limbs bend smoothly because rings blend between two bones. */
  loft(rs: Ring[], r: R4, seg = 10, caps = true, tint?: number, arc: [number, number] = [0, 1]) {
    const y0 = rs[0].y, y1 = rs[rs.length - 1].y;
    const pt = (R: Ring, k: number) => { const a = -Math.PI / 2 + (arc[0] + (arc[1] - arc[0]) * k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return { p: [(R.x ?? 0) + c * R.rx, R.y, (R.z ?? 0) + s * R.rz], n: [c / R.rx, 0, s / R.rz], t: [(r[0] + .5 + (k / seg) * (r[2] - r[0] - 1)) / 128, (r[1] + .5 + (R.y - y0) / (y1 - y0) * (r[3] - r[1] - 1)) / 128] }; };
    const sk = (R: Ring): [number, number, number] => [R.a, R.b ?? R.a, R.w ?? 0];
    for (let i = 0; i < rs.length - 1; i++) { const A = rs[i], C = rs[i + 1], dy = Math.abs(C.y - A.y) || 1e-3, sl = ((A.rx - C.rx) + (A.rz - C.rz)) / 2 / dy * Math.sign(C.y - A.y); for (let k = 0; k < seg; k++) { const a = pt(A, k), b = pt(A, k + 1), c = pt(C, k + 1), d = pt(C, k); for (const q of [a, b, c, d]) { const l = Math.hypot(q.n[0], q.n[2]); q.n = [q.n[0] / l, Math.max(-1.2, Math.min(1.2, sl)), q.n[2] / l]; } this.face([a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n], [a.t, b.t, c.t, d.t], [sk(A), sk(A), sk(C), sk(C)], tint); } }
    if (caps) for (const [R, up] of [[rs[0], rs[0].y > rs[1].y ? 1 : -1], [rs[rs.length - 1], y1 > y0 ? 1 : -1]] as const) for (let k = 0; k < seg; k++) { const a = pt(R, k), b = pt(R, k + 1); this.face([[R.x ?? 0, R.y, R.z ?? 0], a.p, b.p], [[0, up, 0], [0, up, 0], [0, up, 0]], [a.t, a.t, b.t], [sk(R), sk(R), sk(R)], tint); }
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: R4, bone: number, tint?: number, taper = 0) {
    const S: [number, number, number] = [bone, bone, 0], t = taper, T = [[r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]].map(q => [(q[0] + (q[0] === r[0] ? .5 : -.5)) / 128, (q[1] + (q[1] === r[1] ? .5 : -.5)) / 128]);
    const q = (P: number[][], n: number[]) => this.face(P, [n, n, n, n], T, [S, S, S, S], tint);
    q([[x0, y0, z1], [x1, y0, z1], [x1 - t, y1, z1 - t], [x0 + t, y1, z1 - t]], [0, 0, 1]); q([[x1, y0, z0], [x0, y0, z0], [x0 + t, y1, z0 + t], [x1 - t, y1, z0 + t]], [0, 0, -1]);
    q([[x1, y0, z1], [x1, y0, z0], [x1 - t, y1, z0 + t], [x1 - t, y1, z1 - t]], [1, 0, 0]); q([[x0, y0, z0], [x0, y0, z1], [x0 + t, y1, z1 - t], [x0 + t, y1, z0 + t]], [-1, 0, 0]);
    q([[x0 + t, y1, z1 - t], [x1 - t, y1, z1 - t], [x1 - t, y1, z0 + t], [x0 + t, y1, z0 + t]], [0, 1, 0]); q([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  }
  data() { return this.u.subarray(0, this.n * STRIDE); }
}

/** How far each haircut stands off the scalp. */
const H0 = (h: number) => (h === 1 ? -.003 : h === 2 ? .004 : .002);
export function humanMesh(A: Appearance) {
  const b = new SkinBuilder(), P = pivots(A.sex), m = A.sex === 'm', k = m ? 1 : .92, bulky = A.top === 3 ? 0 : A.top === 0 ? .008 : .018;
  // head and neck
  b.loft([{ y: 1.6, rx: .056, rz: .058, z: -.005, a: B.head }, { y: 1.5, rx: .054, rz: .056, z: -.012, a: B.head, b: B.chest, w: .5 }, { y: 1.44, rx: .07 * k, rz: .062, z: -.014, a: B.chest }], UV.skin, 8, false);
  b.loft([{ y: 1.785, rx: .035, rz: .045, z: -.005, a: B.head }, { y: 1.77, rx: .068, rz: .078, z: -.004, a: B.head }, { y: 1.725, rx: .087, rz: .101, a: B.head }, { y: 1.67, rx: .09, rz: .105, z: .002, a: B.head }, { y: 1.615, rx: .083, rz: .097, z: .006, a: B.head }, { y: 1.565, rx: .066, rz: .078, z: .014, a: B.head }, { y: 1.535, rx: .04, rz: .046, z: .026, a: B.head }], UV.head, 12);
  b.box(-.013, 1.62, .1, .013, 1.665, .128, UV.skin, B.head, 0xf4e6dc, .005); for (const s of [-1, 1]) b.box(s * .094 - .009, 1.635, -.022, s * .094 + .009, 1.69, .016, UV.skin, B.head, 0xe8d4cc, .003);
  // hair as shells over the skull
  const hair = (rs: [number, number, number, number][], arc?: [number, number]) => b.loft(rs.map(([y, rx, rz, z]) => ({ y, rx, rz, z, a: B.head })), UV.hair, 12, !arc, undefined, arc);
  const cap = A.hat ? -.006 : H0(A.hair), H = A.hair;
  if (H !== 5) {
    const t = H === 0 ? .004 : cap + .01;
    hair([[1.79 + t, .04, .05, -.008], [1.775 + t, .078, .086, -.008], [1.745, .093 + t, .105 + t, -.008], [1.732, .095 + t, .107 + t, -.01]]);
    hair([[1.74, .095 + t, .107 + t, -.01], [1.69, .097 + t, .109 + t, -.012], [1.63, .094 + t * .8, .107 + t, -.016], [1.575, .076 + t * .5, .09 + t, -.014]], [-.27, .27]);
    if (H === 2 && !A.hat) { b.box(-.085, 1.74, .045, .07, 1.805, .125, UV.hair, B.head, undefined, .014); b.box(-.09, 1.765, -.07, .085, 1.83, .07, UV.hair, B.head, undefined, .025); }
    if (H === 3) { b.loft([{ y: 1.7, rx: .108, rz: .112, z: -.02, a: B.head }, { y: 1.58, rx: .11, rz: .108, z: -.026, a: B.head }, { y: 1.47, rx: .112, rz: .088, z: -.05, a: B.head, b: B.chest, w: .5 }, { y: 1.41, rx: .09, rz: .06, z: -.065, a: B.chest }], UV.hair, 12, false, undefined, [-.31, .31]); }
    if (H === 4) { b.box(-.024, 1.68, -.15, .024, 1.725, -.105, UV.dark, B.head); b.loft([{ y: 1.71, rx: .032, rz: .03, z: -.155, a: B.head }, { y: 1.62, rx: .038, rz: .034, z: -.185, a: B.head }, { y: 1.5, rx: .028, rz: .026, z: -.18, a: B.head, b: B.chest, w: .4 }, { y: 1.43, rx: .01, rz: .01, z: -.17, a: B.chest, b: B.head, w: .4 }], UV.hair, 7); }
  }
  if (A.hat === 1) { b.loft([{ y: 1.83, rx: .03, rz: .035, z: -.01, a: B.head }, { y: 1.81, rx: .078, rz: .085, z: -.008, a: B.head }, { y: 1.765, rx: .104, rz: .115, z: -.006, a: B.head }, { y: 1.72, rx: .107, rz: .119, z: -.006, a: B.head }], UV.hat, 12); b.box(-.075, 1.712, .09, .075, 1.728, .205, UV.hat, B.head, 0xc8c8c8, .002); }
  if (A.hat === 2) { b.loft([{ y: 1.86, rx: .025, rz: .03, z: -.02, a: B.head }, { y: 1.835, rx: .075, rz: .08, z: -.014, a: B.head }, { y: 1.77, rx: .105, rz: .117, z: -.008, a: B.head }, { y: 1.71, rx: .108, rz: .121, z: -.006, a: B.head }], UV.hat, 12); b.loft([{ y: 1.735, rx: .114, rz: .127, z: -.006, a: B.head }, { y: 1.692, rx: .113, rz: .126, z: -.006, a: B.head }], UV.hat, 12, false, 0xd0d0d0); }
  if (A.beard === 3) b.loft([{ y: 1.615, rx: .086, rz: .1, z: .01, a: B.head }, { y: 1.56, rx: .074, rz: .09, z: .018, a: B.head }, { y: 1.51, rx: .042, rz: .052, z: .034, a: B.head }], UV.hair, 8, true, 0xd8d8d8, [.27, .73]);
  // torso: shoulders, ribs, waist, hem
  const sh = m ? .2 : .172, ch = m ? .168 : .15, wa = m ? .146 : .122, hp = m ? .158 : .165, q = bulky;
  b.loft([{ y: 1.485, rx: .075, rz: .062, z: -.014, a: B.chest }, { y: 1.462, rx: sh * .72, rz: .082 + q, z: -.012, a: B.chest }, { y: 1.425, rx: sh * .98 + q, rz: .098 + q, z: -.008, a: B.chest }, { y: 1.33, rx: ch + q + .012, rz: .114 + q + (m ? 0 : .012), z: m ? 0 : .012, a: B.chest }, { y: 1.22, rx: (ch + wa) / 2 + q, rz: .108 + q, a: B.chest, b: B.spine, w: .4 }, { y: 1.1, rx: wa + q, rz: .1 + q, a: B.spine, b: B.pelvis, w: .25 }, { y: 1.0, rx: hp + q, rz: .108 + q, a: B.pelvis, b: B.spine, w: .35 }, { y: A.top === 3 ? .95 : .89, rx: hp + q + .01, rz: .116 + q, a: B.pelvis }], UV.torso, 14);
  // hips
  b.loft([{ y: 1.0, rx: hp - .012, rz: .1, a: B.pelvis }, { y: .93, rx: hp, rz: .11, a: B.pelvis }, { y: .86, rx: hp - .008, rz: .105, a: B.pelvis }, { y: .83, rx: .09, rz: .08, a: B.pelvis }], [32, 40, 64, 52], 12);
  if (A.top === 1) b.loft([{ y: 1.55, rx: .1, rz: .075, z: -.075, a: B.chest }, { y: 1.5, rx: .125, rz: .095, z: -.055, a: B.chest }, { y: 1.44, rx: .12, rz: .09, z: -.03, a: B.chest }], [64, 0, 128, 12], 10, true, 0xe4e4e4);
  if (A.top === 0 || A.top === 2) b.loft([{ y: 1.525, rx: .078, rz: .075, z: -.012, a: B.chest }, { y: 1.47, rx: .092, rz: .085, z: -.01, a: B.chest }], [64, 24, 128, 30], 10, false, 0xf0f0f0);
  // limbs
  for (const s of [1, -1]) {
    const ua = s > 0 ? B.lua : B.rua, fa = s > 0 ? B.lfa : B.rfa, h = s > 0 ? B.lh : B.rh, X = P[ua][0], X2 = P[fa][0], ar = m ? 1 : .86, sl = A.top === 3;
    const up: Ring[] = [{ y: 1.475, x: X - s * .02, rx: .03, rz: .04, a: ua, b: B.chest, w: .4 }, { y: 1.45, x: X, rx: .056 * ar + q, rz: .062 * ar + q, a: ua, b: B.chest, w: .25 }, { y: 1.38, x: X + s * .004, rx: .057 * ar + q, rz: .062 * ar + q, a: ua }, { y: 1.26, x: X2, rx: .049 * ar + q, rz: .053 * ar + q, a: ua }];
    const lo: Ring[] = [{ y: 1.18, x: X2, rx: .043 * ar + q, rz: .046 * ar + q, a: ua, b: fa, w: .25 }, { y: 1.145, x: X2, rx: .043 * ar + q, rz: .046 * ar + q, a: fa, b: ua, w: .5 }, { y: 1.1, x: X2, rx: .042 * ar + q, rz: .046 * ar + q, a: fa }, { y: 1.0, x: X2, rx: .037 * ar + q, rz: .041 * ar + q, a: fa }, { y: .915, x: X2, rx: .032 * ar + q, rz: .036 * ar + q, a: fa }];
    if (sl) { b.loft([...up, { y: 1.235, x: X2, rx: .055 * ar, rz: .058 * ar, a: ua }], UV.sleeve, 8); b.loft([{ y: 1.25, x: X2, rx: .046 * ar, rz: .05 * ar, a: ua }, ...lo], UV.skin, 8); } else b.loft([...up, ...lo], UV.sleeve, 8);
    const Y = .895, hx = P[h][0]; b.loft([{ y: Y + .03, x: hx, rx: .024, rz: .03, a: h, b: fa, w: .5 }, { y: Y - .02, x: hx, rx: .02, rz: .042, z: .004, a: h }, { y: Y - .075, x: hx, rx: .021, rz: .04, z: .006, a: h }, { y: Y - .125, x: hx - s * .008, rx: .015, rz: .028, z: .008, a: h }], UV.skin, 7); b.box(hx - .011, Y - .075, .03, hx + .011, Y - .025, .058, UV.skin, h, undefined, .003);
    const t = s > 0 ? B.lt : B.rt, sn = s > 0 ? B.ls : B.rs, f = s > 0 ? B.lf : B.rf, lx = P[t][0], kx = P[sn][0], lr = m ? 1 : .97;
    b.loft([{ y: .95, x: lx, rx: .082 * lr, rz: .098 * lr, a: B.pelvis, b: t, w: .5 }, { y: .86, x: lx, rx: .087 * lr, rz: .1 * lr, a: t }, { y: .72, x: lx, rx: .076 * lr, rz: .087 * lr, a: t }, { y: .57, x: kx, rx: .063 * lr, rz: .07 * lr, a: t, b: sn, w: .15 }, { y: .5, x: kx, rx: .061 * lr, rz: .067 * lr, z: .004, a: sn, b: t, w: .5 }, { y: .43, x: kx, rx: .058 * lr, rz: .065 * lr, a: sn, b: t, w: .1 }, { y: .33, x: kx, rx: .058 * lr, rz: .066 * lr, z: -.006, a: sn }, { y: .19, x: kx, rx: .052, rz: .058, a: sn }, { y: .09, x: kx, rx: .055, rz: .063, z: .002, a: sn, b: f, w: .3 }], UV.leg, 9);
    // boots: heel block, vamp and toe
    b.loft([{ y: .13, x: kx, rx: .044, rz: .052, z: -.004, a: f, b: sn, w: .4 }, { y: .07, x: kx, rx: .049, rz: .07, z: .008, a: f }], UV.shoe, 8); b.box(kx - .049, .022, -.07, kx + .049, .085, .13, UV.shoe, f, undefined, .008); b.box(kx - .046, .022, .11, kx + .046, .066, .195, UV.shoe, f, undefined, .012); b.box(kx - .052, 0, -.076, kx + .052, .024, .2, UV.dark, f);
  }
  // packs sit on the chest bone with straps over the shoulders
  if (A.pack) { const big = A.pack === 2, y0 = big ? .98 : 1.06, y1 = big ? 1.5 : 1.44, d = big ? .2 : .15, w = big ? .15 : .135, z = -.1 - q; b.box(-w, y0, z - d, w, y1, z, UV.pack, B.chest, undefined, .018); b.box(-w * .78, y0 + .03, z - d - .055, w * .78, y0 + (big ? .2 : .19), z - d + .01, UV.pack, B.chest, 0xdcdcdc, .012); if (big) { b.loft([{ y: 1.51, x: 0, z: z - .1, rx: .17, rz: .06, a: B.chest }, { y: 1.62, x: 0, z: z - .1, rx: .17, rz: .06, a: B.chest }], UV.pack, 8, true, 0x9aa088); } for (const s of [-1, 1]) { b.box(s * .1 - .017, 1.2, .1 + q, s * .1 + .017, 1.46, .125 + q, UV.dark, B.chest); b.box(s * .1 - .017, 1.45, -.11, s * .1 + .017, 1.492 + q, .115 + q, UV.dark, B.chest); } }
  // flashlight in the right hand; its bone collapses to nothing when it is off
  { const x = P[B.torch][0]; b.loft([{ y: .9, x, rx: .017, rz: .017, a: B.torch, z: .012 }, { y: .74, x, rx: .017, rz: .017, a: B.torch, z: .012 }, { y: .71, x, rx: .031, rz: .031, a: B.torch, z: .012 }, { y: .675, x, rx: .031, rz: .031, a: B.torch, z: .012 }], UV.dark, 8, false); b.loft([{ y: .7, x, rx: .029, rz: .029, a: B.torch, z: .012 }, { y: .676, x, rx: .029, rz: .029, a: B.torch, z: .012 }], UV.lens, 8); }
  return b;
}

/** Paints skin, face and clothes for one survivor. */
export function humanTexture(A: Appearance): Tex {
  const t = new Tex(), r = rng(77), sh = (c: number | RGB, k: number): RGB => { const h = typeof c === 'number' ? hex(c) : c; return [h[0] * k, h[1] * k, h[2] * k]; };
  const area = (a: R4, f: (x: number, y: number, w: number, h: number) => RGB) => { for (let y = a[1]; y < a[3]; y++) for (let x = a[0]; x < a[2]; x++) t.px(x, y, f(x - a[0], y - a[1], a[2] - a[0], a[3] - a[1])); };
  const skin = SKINS[A.skin], hc = HAIR_COLORS[A.hairColor], top = TOP_COLORS[A.topColor], pants = PANTS[A.pants], n = (x: number, y: number, s: number) => vnoise(x * .4, y * .4, s) - .5;
  area(UV.skin, (x, y) => sh(skin, .97 + n(x, y, 1) * .08));
  area(UV.head, (x, y, w, h) => { const v = y / h, f = Math.abs(x - w / 2 + .5) / w; return sh(skin, (1.03 - v * .1 - f * .12) + n(x, y, 2) * .05); });
  { // face: centre column is x=32, rows 0..40 run crown to chin
    const p = (x: number, y: number, c: RGB) => { t.px(32 + x, y, c); t.px(31 - x, y, c); }, dk = sh(skin, .62), br = sh(hc, .8);
    for (const x of [4, 5, 6]) { p(x, 17, sh(skin, 1.04)); p(x, 18, sh(skin, .94)); p(x, 16, sh(skin, .6)); p(x, 19, sh(skin, .86)); } p(4, 17, hex(0x33261c)); p(5, 17, hex(0x33261c)); p(5, 18, hex(0x241b14)); p(4, 18, hex(0x33261c));
    for (const x of [3, 4, 5, 6, 7]) { p(x, 13, br); if (A.sex === 'm') p(x, 14, br); } for (let y = 17; y < 24; y++) p(2, y, sh(skin, .88)); p(1, 25, dk); p(0, 25, sh(skin, .8)); for (let x = 0; x < 4; x++) { p(x, 29, A.sex === 'f' ? [156, 82, 74] : sh(skin, .6)); p(x, 30, A.sex === 'f' ? [176, 98, 88] : sh(skin, .84)); } for (let x = 7; x < 11; x++) p(x, 23, sh(skin, .93));
    if (A.beard) for (let y = 20; y < 40; y++) for (let x = 0; x < 20; x++) { const zone = A.beard === 2 ? y > 25 && y < 29 && x < 6 : (y > 25 && !(y > 27 && y < 31 && x < 3)) || (x > 11 && y > 18); if (zone && (A.beard > 1 || hash2(x, y, 4) < .5)) p(x, y, A.beard === 1 ? sh(skin, .7) : sh(hc, .85 + hash2(x, y, 5) * .3)); }
  }
  area(UV.hair, (x, y) => sh(hc, .78 + (hash2(x, y >> 3, 6)) * .42 + n(x, y, 7) * .2));
  // tops
  const cloth = (x: number, y: number, s: number): RGB => {
    const g = 1 + n(x * .8, y * .8, 8 + s) * .2 + (hash2(x, y, 9) - .5) * .06;
    if (A.top === 0) { const a = (x % 8) < 3, b = (y % 8) < 3, l = x % 8 === 5 || y % 8 === 5; return sh(top, (a && b ? .46 : a || b ? .74 : 1.06) * (l ? 1.22 : 1) * g); }
    return sh(top, g * (A.top === 2 ? .84 : 1));
  };
  area(UV.torso, (x, y, w, h) => { let c = cloth(x, y, 0); const f = x - w / 2; if (A.top === 0 || A.top === 2) { if (f === 0 || f === -1) c = sh(c, .62); if (A.top === 0 && f === 0 && y % 7 === 3) c = [220, 214, 196]; if (A.top === 2 && f === 0) c = [168, 160, 140]; if (y > 14 && y < 21 && Math.abs(Math.abs(f) - 8) < 4 && (y === 15 || Math.abs(Math.abs(f) - 8) > 3)) c = sh(c, .68); if (Math.abs(f) < 3 && y < 9) c = hex(0xb8b0a0); } if (A.top === 1) { if (y > 26 && y < 36 && Math.abs(f) < 10 && (y === 27 || Math.abs(f) === 9)) c = sh(c, .68); if (y < 14 && Math.abs(f) === 3) c = [214, 208, 192]; } if (A.top === 3 && y > 12 && y < 20 && Math.abs(f) < 7 && hash2(x >> 1, y >> 1, 3) < .5) c = sh([224, 216, 196], .9); if (y > h - 4) c = sh(c, .74); return sh(c, 1 - Math.pow(Math.abs(f) / (w / 2), 3) * .12); });
  area(UV.sleeve, (x, y, _w, h) => sh(cloth(x, y, 3), y > h - 4 && A.top !== 3 ? .7 : 1));
  area(UV.leg, (x, y, w, h) => { const f = Math.abs(x - w / 2); let k = 1 + n(x, y * .6, 12) * .24 + (hash2(x, y, 13) - .5) * .1; if (x === 8 || x === 24) k *= .76; if (y > 24 && y < 34 && f < 6) k *= 1.14; if (y > h - 5) k *= .74; if (y < 2) return hex(0x3a2a1e); if (y < 4 && f < 2) return hex(0xb8a468); return sh(pants, k); });
  area(UV.shoe, (x, y, w) => sh(SHOES[A.shoes], (.9 + n(x, y, 14) * .3) * (Math.abs(x - w / 2) < 3 && y % 3 === 0 ? 1.5 : 1)));
  area(UV.pack, (x, y, w, h) => { const c = A.pack === 2 ? 0x5c6848 : 0x40566c, e = x < 2 || y < 2 || x > w - 3 || y > h - 3; if (y > 7 && y < 10) return sh(c, .55); if (Math.abs(x - w / 2) < 2 && y > 8 && y < 16) return [150, 140, 116]; return sh(c, (e ? .74 : 1) + n(x, y, 15) * .22); });
  area(UV.hat, (x, y) => A.hat === 2 ? sh(0x6a4438, (x % 3 ? 1 : .76) + n(x, y, 16) * .1) : sh(0x394a5c, .95 + n(x, y, 16) * .2)); area(UV.dark, () => hex(0x26251f)); area(UV.lens, () => [255, 250, 226]); void r;
  return t;
}
