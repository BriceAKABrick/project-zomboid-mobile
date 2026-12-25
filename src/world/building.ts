import { Cat, F, L, MeshBuilder } from '../render/mesh';
import { FURNITURE, shade } from '../art/furniture';
import { ART } from '../art/textures';
import { PLANS, type DoorKind, type Plan, type Side } from '../data/plans';
import type { LayerName } from '../data/layers';
import { rng } from '../core/math';
import type { Collision } from './collision';

export const BASE = 0.15, WALL_H = 2.75, HEAD = BASE + 2.08, SILL = BASE + 0.85;
export interface Style { siding: LayerName; tint: number; trim: number; roof: number; door: number; brickBase?: boolean }
export interface HouseDef { id: string; plan: string; x: number; z: number; rot?: 0 | 180; mirror?: boolean; style: Style; seed: number; address: string; boarded?: boolean; mess?: number; unlocked?: string[]; lights?: string; tvOn?: boolean; skip?: string[]; extra?: [string, number, number, number, number?][] }

export type Axis = 'x' | 'z'; // direction the wall runs
export interface Door { id: string; b: number; kind: DoorKind; axis: Axis; x: number; z: number; w: number; open: boolean; locked: boolean; t: number; swing: number; hinge: number; col: number; hp: number; shake: number; bar: number; barHp: number; barSide: number }
export interface Window_ { id: string; b: number; axis: Axis; x: number; z: number; w: number; state: 'closed' | 'open' | 'broken' | 'cleared' | 'boarded'; hp: number; bar: number; barHp: number; barSide: number; sheet: boolean; shake: number; locked: boolean; t: number; out: number; col: number }
export interface Switch_ { id: string; b: number; room: string; x: number; z: number; nx: number; nz: number; on: boolean }
export interface Room { key: string; name: string; box: [number, number, number, number]; area: number }
export interface Fixture { id: string; kind: string; x: number; z: number; yaw: number; room: string; hw: number; hd: number }
/** One movable piece of furniture. `home` is where the plan put it. */
export interface Piece { id: string; b: number; kind: string; x: number; z: number; yaw: number; tint: number; seed: number; col: number; gone: boolean; home: [number, number, number]; fix: Fixture | null }
export const doorHP = (k: DoorKind) => (k === 'garage' ? 320 : k === 'int' ? 48 : 95);
const STORES = new Set(['fridge', 'counter', 'uppers', 'drawers', 'sink', 'stove', 'nightstand', 'dresser', 'wardrobe', 'desk', 'bookshelf', 'vanity', 'mirror', 'washer', 'dryer', 'workbench', 'shelf', 'box', 'gondola', 'gondolaT', 'cooler', 'register', 'produce', 'pallet', 'toolrack', 'autoshelf', 'seedrack', 'lumber', 'locker', 'firelocker', 'armory', 'filing', 'medcab', 'pharmacy', 'vending']);
interface Opening { axis: Axis; line: number; c: number; w: number; y0: number; y1: number; door?: Door; win?: Window_ }

/** One house: turns a data plan into walls, roof, furniture, openings and colliders. */
export class Building {
  W: number; D: number; plan: Plan; grid: string[][]; doors: Door[] = []; windows: Window_[] = []; switches: Switch_[] = []; rooms = new Map<string, Room>(); lamps: { x: number; y: number; z: number; r: number; room: string }[] = [];
  pieces: Piece[] = []; stores: Fixture[] = []; beds: Fixture[] = []; taps: Fixture[] = [];
  solid = new MeshBuilder(); roof = new MeshBuilder(); private ops: Opening[] = [];
  private mx: boolean; private mz: boolean;

  constructor(public index: number, public def: HouseDef, private col: Collision) {
    this.plan = PLANS[def.plan]; this.D = this.plan.cells.length; this.W = this.plan.cells[0].length;
    this.mz = def.rot === 180; this.mx = this.mz !== !!def.mirror;
    this.grid = Array.from({ length: this.D }, (_, z) => Array.from({ length: this.W }, (_, x) => this.plan.cells[this.mz ? this.D - 1 - z : z][this.mx ? this.W - 1 - x : x]));
    this.findRooms(); this.findOpenings(); this.buildFloors(); this.buildWalls(); this.buildRoof(); this.furnish(); this.placeSwitches();
  }
  /** Plan metres to world metres. */
  wx(x: number) { return this.def.x + (this.mx ? this.W - x : x); }
  wz(z: number) { return this.def.z + (this.mz ? this.D - z : z); }
  private wdeg(d: number) { const a = (d * Math.PI) / 180; return (Math.atan2(Math.sin(a) * (this.mx ? -1 : 1), Math.cos(a) * (this.mz ? -1 : 1)) * 180) / Math.PI; }
  roomAt(x: number, z: number): string { const i = Math.floor(x - this.def.x), j = Math.floor(z - this.def.z); return this.grid[j]?.[i] ?? ' '; }
  contains(x: number, z: number) { return x > this.def.x && z > this.def.z && x < this.def.x + this.W && z < this.def.z + this.D; }

  private findRooms() {
    this.grid.forEach((row, z) => row.forEach((k, x) => {
      const X = this.def.x + x, Z = this.def.z + z, r = this.rooms.get(k);
      if (!r) this.rooms.set(k, { key: k, name: this.plan.rooms[k].name, box: [X, Z, X + 1, Z + 1], area: 1 });
      else { r.area++; r.box = [Math.min(r.box[0], X), Math.min(r.box[1], Z), Math.max(r.box[2], X + 1), Math.max(r.box[3], Z + 1)]; }
    }));
  }
  private place(x: number, z: number, s: Side, n: number): { axis: Axis; line: number; c: number; out: number } {
    const horiz = s === 'N' || s === 'S';
    if (horiz) return { axis: 'x', line: this.wz(s === 'N' ? z : z + 1), c: this.wx(x + n / 2), out: (s === 'N' ? -1 : 1) * (this.mz ? -1 : 1) };
    return { axis: 'z', line: this.wx(s === 'W' ? x : x + 1), c: this.wz(z + n / 2), out: (s === 'W' ? -1 : 1) * (this.mx ? -1 : 1) };
  }
  private findOpenings() {
    const r = rng(this.def.seed);
    this.plan.doors.forEach((d, i) => {
      const n = d.w ?? 1, p = this.place(d.x, d.z, d.s, n), id = `${this.def.id}.d${i}`;
      const w = d.k === 'garage' ? 2.7 : d.k === 'arch' ? (n > 1 ? 1.8 : 0.94) : 0.92;
      const x = p.axis === 'x' ? p.c : p.line, z = p.axis === 'x' ? p.line : p.c;
      const ext = d.k === 'front' || d.k === 'back' || d.k === 'garage';
      const roll = r();
      const door: Door = { id, b: this.index, kind: d.k, axis: p.axis, x, z, w, open: d.k === 'arch' || (d.k === 'int' && roll < 0.45), locked: ext && !(this.def.unlocked ?? []).includes(d.k) && (d.k === 'garage' ? false : roll < 0.7), t: 0, swing: ext ? -p.out : r() < 0.5 ? 1 : -1, hinge: r() < 0.5 ? 1 : -1, col: -1, hp: doorHP(d.k), shake: 0, bar: 0, barHp: 0, barSide: 1 };
      door.t = door.open ? 1 : 0;
      this.ops.push({ axis: p.axis, line: p.line, c: p.c, w, y0: 0, y1: d.k === 'garage' ? BASE + 2.15 : HEAD, door }); if (d.k !== 'arch') this.doors.push(door);
    });
    this.plan.windows.forEach((d, i) => {
      const n = d.w ?? 1, p = this.place(d.x, d.z, d.s, n), w = n > 1 ? 1.62 : 0.86, roll = r();
      const win: Window_ = { id: `${this.def.id}.w${i}`, b: this.index, axis: p.axis, x: p.axis === 'x' ? p.c : p.line, z: p.axis === 'x' ? p.line : p.c, w, state: this.def.boarded && roll < 0.75 ? 'boarded' : roll > 0.93 ? 'broken' : 'closed', locked: roll < 0.6, t: 0, out: p.out, col: -1, hp: 18, bar: 0, barHp: 0, barSide: 1, sheet: false, shake: 0 }; if (win.state === 'boarded') win.hp = 90;
      this.windows.push(win); this.ops.push({ axis: p.axis, line: p.line, c: p.c, w, y0: SILL, y1: HEAD, win });
    });
  }
  private buildFloors() {
    const b = this.solid;
    b.with({ cat: Cat.Ground, interior: true }, () => this.grid.forEach((row, z) => row.forEach((k, x) => {
      const R = this.plan.rooms[k], X = this.def.x + x, Z = this.def.z + z;
      b.box(X, 0, Z, X + 1, BASE, Z + 1, L[R.floor], { tint: R.floorTint, faces: F.YP, rot: R.floor === 'woodfloor' && 'LDC'.includes(k) });
    })));
    b.with({ interior: true, cat: Cat.Ground }, () => { for (const [x, z, w, d, t] of this.plan.rugs) { const X = this.wx(x), Z = this.wz(z); b.box(X - w / 2, BASE, Z - d / 2, X + w / 2, BASE + 0.012, Z + d / 2, L.carpet, { tint: shade(t, 0.72) }); b.box(X - w / 2 + 0.09, BASE, Z - d / 2 + 0.09, X + w / 2 - 0.09, BASE + 0.017, Z + d / 2 - 0.09, L.wallpaper, { tint: t }); b.box(X - w / 2 + 0.3, BASE, Z - d / 2 + 0.3, X + w / 2 - 0.3, BASE + 0.021, Z + d / 2 - 0.3, L.floral, { tint: shade(t, 1.25) }); } });
  }
  private buildWalls() {
    const b = this.solid, S = this.def.style, { x: X0, z: Z0 } = this.def;
    const at = (i: number, j: number) => this.grid[j]?.[i] ?? ' ';
    /** Emits a wall slab running along `axis`; p0..p1 along the wall, q is the wall line. */
    const slab = (axis: Axis, q: number, p0: number, p1: number, y0: number, y1: number, neg: string, pos: string, ends: [boolean, boolean]) => {
      if (p1 - p0 < 0.005 || y1 - y0 < 0.005) return;
      const ext = neg === ' ' || pos === ' ', h = ext ? 0.1 : 0.06;
      const face = (side: -1 | 1, k: string) => {
        const out = k === ' ', R = out ? null : this.plan.rooms[k];
        const layer = out ? L[S.siding] : L[R!.wall], tint = out ? S.tint : R!.wallTint;
        const f = axis === 'x' ? (side > 0 ? F.ZP : F.ZN) : side > 0 ? F.XP : F.XN;
        b.interior = !out;
        if (axis === 'x') b.box(p0, y0, q - h, p1, y1, q + h, layer, { tint, faces: f }); else b.box(q - h, y0, p0, q + h, y1, p1, layer, { tint, faces: f });
        const strip = (a: number, c: number, o: number, ly: number, tt: number) => { const lo = side > 0 ? h : -h - o, hi = side > 0 ? h + o : -h; if (axis === 'x') b.box(p0, a, q + lo, p1, c, q + hi, ly, { tint: tt }); else b.box(q + lo, a, p0, q + hi, c, p1, ly, { tint: tt }); };
        if (y0 === 0) { if (out) { strip(0, 0.24, 0.03, L.concrete, 0xc8c4b8); if (S.brickBase) strip(0.24, 0.85, 0.035, L.brick, 0xffffff); } else strip(BASE, BASE + 0.1, 0.018, L.grain, k === 'G' ? 0x8a7a60 : 0xe8e2d0); }
      };
      face(-1, neg); face(1, pos); b.interior = !ext;
      const trim = { tint: ext ? S.trim : 0xe0d8c4 };
      const cap = (faces: number) => { if (axis === 'x') b.box(p0, y0, q - h, p1, y1, q + h, L.grain, { ...trim, faces }); else b.box(q - h, y0, p0, q + h, y1, p1, L.grain, { ...trim, faces }); };
      if (y1 < WALL_H) cap(F.YP); if (y0 > 0) cap(F.YN);
      if (ends[0]) cap(axis === 'x' ? F.XN : F.ZN); if (ends[1]) cap(axis === 'x' ? F.XP : F.ZP);
      b.interior = false;
    };
    const run = (axis: Axis, q: number, p: number, neg: string, pos: string) => {
      if (neg === pos) return;
      b.cat = axis === 'x' ? Cat.WallZ : Cat.WallX;
      const o = this.ops.find(o => o.axis === axis && Math.abs(o.line - q) < 0.01 && p + 0.5 > o.c - o.w / 2 - 0.5 && p + 0.5 < o.c + o.w / 2 + 0.5 && Math.abs(p + 0.5 - o.c) < (o.w > 2 ? 1.6 : o.w > 1 ? 1.1 : 0.6));
      const box = (a: number, c: number) => { if (c - a > 0.02) { const h = neg === ' ' || pos === ' ' ? 0.1 : 0.07; if (axis === 'x') this.col.box(a, q - h, c, q + h, 3); else this.col.box(q - h, a, q + h, c, 3); } };
      if (!o) { slab(axis, q, p, p + 1, 0, WALL_H, neg, pos, [false, false]); box(p, p + 1); this.col.edge(axis, q, p, 1); return; }
      const a = Math.max(p, o.c - o.w / 2), c = Math.min(p + 1, o.c + o.w / 2);
      slab(axis, q, p, a, 0, WALL_H, neg, pos, [false, a > p]); slab(axis, q, c, p + 1, 0, WALL_H, neg, pos, [c < p + 1, false]);
      box(p, a); box(c, p + 1);
      slab(axis, q, a, c, o.y1, WALL_H, neg, pos, [false, false]); if (o.y0 > 0) slab(axis, q, a, c, 0, o.y0, neg, pos, [false, false]);
      this.col.edge(axis, q, p, 0);
    };
    for (let j = 0; j <= this.D; j++) for (let i = 0; i < this.W; i++) run('x', Z0 + j, X0 + i, at(i, j - 1), at(i, j));
    for (let i = 0; i <= this.W; i++) for (let j = 0; j < this.D; j++) run('z', X0 + i, Z0 + j, at(i - 1, j), at(i, j));
    // corner boards (they fold away with the wall nearer the camera)
    for (const [cx, cz, cat] of [[X0, Z0, Cat.WallX], [X0 + this.W, Z0, Cat.WallX], [X0, Z0 + this.D, Cat.WallZ], [X0 + this.W, Z0 + this.D, Cat.WallZ]] as const) { b.cat = cat; b.box(cx - 0.125, 0, cz - 0.125, cx + 0.125, WALL_H, cz + 0.125, L.grain, { tint: S.trim }); }
    // casings
    for (const o of this.ops) {
      const ext = (o.door && o.door.kind !== 'int' && o.door.kind !== 'arch') || !!o.win, h = ext ? 0.1 : 0.06;
      b.cat = o.axis === 'x' ? Cat.WallZ : Cat.WallX;
      const part = (p0: number, p1: number, y0: number, y1: number, side: number, t: number, tint: number, d0 = 0) => { const lo = side > 0 ? h + d0 : -h - t, hi = side > 0 ? h + t : -h - d0; if (o.axis === 'x') b.box(p0, y0, o.line + lo, p1, y1, o.line + hi, L.grain, { tint }); else b.box(o.line + lo, y0, p0, o.line + hi, y1, p1, L.grain, { tint }); };
      for (const side of [-1, 1]) {
        const out = ext && side === (o.win?.out ?? -(o.door!.swing)), tint = out ? S.trim : ext || o.door ? 0xe6dfcc : 0xe6dfcc, t = 0.03, c = 0.085, a = o.c - o.w / 2, d = o.c + o.w / 2;
        b.interior = !out;
        part(a - c, a, o.y0 ? o.y0 - c : 0.02, o.y1 + c, side, t, tint); part(d, d + c, o.y0 ? o.y0 - c : 0.02, o.y1 + c, side, t, tint); part(a - c, d + c, o.y1, o.y1 + c + 0.02, side, t + 0.01, tint);
        if (o.y0) { part(a - c - 0.03, d + c + 0.03, o.y0 - 0.05, o.y0, side, out ? 0.08 : 0.06, tint); }
        if (o.win && !out && o.win.state !== 'boarded') { // curtains
          const room = o.axis === 'x' ? this.roomAt(o.c, o.line + side * 0.5) : this.roomAt(o.line + side * 0.5, o.c);
          if (this.plan.sign === undefined && !'GTW '.includes(room)) { const ct = [0xb8a078, 0x8a6a5c, 0x8c9a86, 0xc8b898][(this.def.seed + room.charCodeAt(0)) % 4], cw = 0.2; for (const [p, q] of [[a - 0.12, a + cw - 0.06], [d - cw + 0.06, d + 0.12]]) for (let i = 0; i < 4; i++) { const pw = (q - p) / 4; const n0 = o.line + side * (h + 0.04), n1 = o.line + side * (h + 0.07 + (i & 1) * 0.03), lo = Math.min(n0, n1), hi = Math.max(n0, n1), u0 = p + i * pw, u1 = u0 + pw; if (o.axis === 'x') b.box(u0, SILL - 0.25, lo, u1, HEAD + 0.1, hi, L.fabric, { tint: shade(ct, i & 1 ? 1 : 0.85) }); else b.box(lo, SILL - 0.25, u0, hi, HEAD + 0.1, u1, L.fabric, { tint: shade(ct, i & 1 ? 1 : 0.85) }); } }
        }
      }
      b.interior = false;
    }
    b.cat = Cat.Prop;
    // openings that move get colliders of their own
    for (const d of this.doors) { d.col = this.edgeBox(d.axis, d.x, d.z, d.w, 0.1); this.syncDoor(d); }
    for (const w of this.windows) { w.col = this.edgeBox(w.axis, w.x, w.z, w.w, 0.1); this.col.sight(w.axis, w.x, w.z, w.w, w.state === 'boarded'); }
    // door steps
    for (const d of this.doors) if (d.kind === 'front' || d.kind === 'back') { const o = -d.swing, a = 0.75; if (d.axis === 'x') { b.box(d.x - a, 0, d.z + (o > 0 ? 0.1 : -0.85), d.x + a, 0.1, d.z + (o > 0 ? 0.85 : -0.1), L.concrete); this.col.floor(d.x - a, d.z + (o > 0 ? 0 : -0.85), d.x + a, d.z + (o > 0 ? 0.85 : 0), 0.1); } else { b.box(d.x + (o > 0 ? 0.1 : -0.85), 0, d.z - a, d.x + (o > 0 ? 0.85 : -0.1), 0.1, d.z + a, L.concrete); } }
    this.col.floor(X0, Z0, X0 + this.W, Z0 + this.D, BASE);
  }
  private edgeBox(axis: Axis, x: number, z: number, w: number, h: number) { return axis === 'x' ? this.col.box(x - w / 2, z - h, x + w / 2, z + h, 3) : this.col.box(x - h, z - w / 2, x + h, z + w / 2, 3); }
  syncDoor(d: Door) { this.col.enable(d.col, !d.open); this.col.sight(d.axis, d.x, d.z, d.w, !d.open); }

  private buildRoof() {
    const b = this.roof, S = this.def.style; b.cat = Cat.Roof;
    if (this.plan.sign !== undefined) { this.flatRoof(this.plan.sign); return; }
    const T = WALL_H - 0.02, O = 0.42, P = 0.44;
    for (const [px0, pz0, px1, pz1, axis] of this.plan.roofs) {
      const x0 = Math.min(this.wx(px0), this.wx(px1)), x1 = Math.max(this.wx(px0), this.wx(px1)), z0 = Math.min(this.wz(pz0), this.wz(pz1)), z1 = Math.max(this.wz(pz0), this.wz(pz1));
      // everything is authored with the ridge along local x, then turned if needed
      const len = axis === 'x' ? x1 - x0 : z1 - z0, half = (axis === 'x' ? z1 - z0 : x1 - x0) / 2, rise = half * P, th = 0.12;
      b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, axis === 'x' ? 0 : 90, () => {
        const e = len / 2 + 0.3, zo = half + O, yo = T - O * P, yr = T + rise, n = 1 / Math.hypot(1, P);
        const sl = Math.hypot(zo, yr - yo), k = 1 / 4;
        for (const s of [-1, 1]) {
          b.quad([-e, yo + th, s * zo], [e, yo + th, s * zo], [e, yr + th, 0], [-e, yr + th, 0], [0, n, s * P * n], [0, sl * k, 2 * e * k, sl * k, 2 * e * k, 0, 0, 0], L.shingle, { tint: S.roof });
          b.quad([-e, yo, s * zo], [e, yo, s * zo], [e, yr, 0], [-e, yr, 0], [0, -n, -s * P * n], [0, 0, 1, 0, 1, 1, 0, 1], L.grain, { tint: 0x8a8070 });
          b.box(-e, yo - 0.05, s > 0 ? zo : -zo - 0.03, e, yo + th, s > 0 ? zo + 0.03 : -zo, L.grain, { tint: S.trim });
          b.hcyl(-e, e, yo + 0.05, s * (zo + 0.08), 0.06, 6, L.metal, { tint: shade(S.trim, 0.86) });
          for (const ex of [-e, e]) { const nx = ex > 0 ? 1 : -1, w = 0.03 * nx; b.quad([ex + w, yo - 0.04, s * zo], [ex + w, yo + th, s * zo], [ex + w, yr + th, 0], [ex + w, yr - 0.06, 0], [nx, 0, 0], [0, 0, .05, 0, .05, 1, 0, 1], L.grain, { tint: S.trim }); }
        }
        b.box(-e, yr + th - 0.03, -0.12, e, yr + th + 0.035, 0.12, L.shingle, { tint: shade(S.roof, 0.85) });
        for (const s of [-1, 1]) { const X = s * (len / 2 + 0.1); b.tri([X, T, half + 0.1], [X, T, -half - 0.1], [X, yr, 0], [s, 0, 0], [0, 0, half * 2 * k, 0, half * k, -rise * k], L[S.siding], { tint: S.tint }); const f = s > 0 ? 'right' : 'left'; b.box(Math.min(X, X + s * .03), T + rise * .32, -.28, Math.max(X, X + s * .03), T + rise * .32 + .5, .28, L.grain, { tint: S.trim }); b[f](-.22, T + rise * .32 + .06, .22, T + rise * .32 + .44, X + s * .035, L.art, [64, 96, 78, 106], { tint: 0xb0aca0 }); }
        // vents
        b.cyl(len * 0.22, -half * 0.4, yr - half * .4 * P, yr - half * .4 * P + 0.5, 0.06, 0.06, 7, L.metal, { tint: 0x8a8a84 }); b.cb(-len * 0.12, yr - half * .45 * P + .05, half * .45, .4, .22, .4, L.metal, { tint: 0x7a766c });
        // drifted leaves
        const r = rng(this.def.seed + 5); b.with({ cat: Cat.Roof }, () => { for (let i = 0; i < 7; i++) { const u = (r() - .5) * len * .85, t = r() * .8 + .1, z = zo * t, y = yr + th - (yr - yo) * t + 0.015; const w = 1.1; b.quad([u - w, y - w * .5 * P, z + w * .5], [u + w, y - w * .5 * P, z + w * .5], [u + w, y + w * .5 * P, z - w * .5], [u - w, y + w * .5 * P, z - w * .5], [0, n, P * n], [.5, .5, 1, .5, 1, 0, .5, 0], L.decalA); } });
      });
    }
    if (this.plan.chimney) { const cx = this.wx(this.plan.chimney[0]), cz = this.wz(this.plan.chimney[1]); b.cb(cx, 2.4, cz, 0.8, 2.9, 0.6, L.brick, { tint: 0xe8d8cc }); b.cb(cx, 5.3, cz, 0.92, 0.12, 0.72, L.concrete); b.cyl(cx, cz, 5.42, 5.65, 0.13, 0.11, 8, L.plain, { tint: 0xa8623f }); }
    if (this.plan.porch) {
      const [a, c, d, e] = this.plan.porch, x0 = Math.min(this.wx(a), this.wx(d)), x1 = Math.max(this.wx(a), this.wx(d)), z0 = Math.min(this.wz(c), this.wz(e)), z1 = Math.max(this.wz(c), this.wz(e)), s = this.mz ? -1 : 1, B = this.solid;
      B.cat = Cat.Prop; B.box(x0, 0, z0, x1, BASE, z1, L.planks, { tint: 0xb8a68a }); this.col.floor(x0, z0, x1, z1, BASE);
      const zf = s > 0 ? z1 : z0, zb = s > 0 ? z0 : z1;
      B.occluder = true;
      for (const px of [x0 + 0.12, x1 - 0.12]) { B.cb(px, BASE, zf - s * 0.12, 0.13, 2.25, 0.13, L.grain, { tint: S.trim }); this.col.box(px - 0.08, zf - s * 0.12 - 0.08, px + 0.08, zf - s * 0.12 + 0.08, 3); }
      const door = this.doors.find(d => d.kind === 'front')!; // railings, open at the steps
      for (const [p, q] of [[x0 + 0.12, door.x - 0.75], [door.x + 0.75, x1 - 0.12]]) if (q - p > 0.4) { B.occluder = false; const zz = zf - s * 0.12; B.box(p, BASE + 0.82, zz - 0.04, q, BASE + 0.9, zz + 0.04, L.grain, { tint: S.trim }); B.box(p, BASE + 0.12, zz - 0.03, q, BASE + 0.17, zz + 0.03, L.grain, { tint: S.trim }); for (let i = p + 0.12; i < q; i += 0.16) B.box(i - 0.02, BASE + 0.15, zz - 0.02, i + 0.02, BASE + 0.84, zz + 0.02, L.grain, { tint: S.trim }); this.col.box(p, zz - 0.06, q, zz + 0.06, 1); }
      B.occluder = true;
      b.box(x0 - 0.05, 2.36, Math.min(zf, zf - s * 0.2), x1 + 0.05, 2.54, Math.max(zf, zf - s * 0.2), L.grain, { tint: S.trim });
      const h0 = 2.98, h1 = 2.5, zo = zf + s * 0.25; b.occluder = true;
      b.quad([x0 - .25, h1 + .08, zo], [x1 + .25, h1 + .08, zo], [x1 + .25, h0 + .08, zb], [x0 - .25, h0 + .08, zb], [0, .96, s * .26], [0, .5, 1.4, .5, 1.4, 0, 0, 0], L.shingle, { tint: S.roof }); b.quad([x0 - .25, h1, zo], [x1 + .25, h1, zo], [x1 + .25, h0, zb], [x0 - .25, h0, zb], [0, -.96, -s * .26], [0, .5, 1.4, .5, 1.4, 0, 0, 0], L.planks, { tint: 0xd8d0bc });
      b.box(x0 - .25, h1 - .06, Math.min(zo, zo + s * .03), x1 + .25, h1 + .09, Math.max(zo, zo + s * .03), L.grain, { tint: S.trim });
      for (const ex of [x0 - .25, x1 + .25]) { const nx = ex > door.x ? 1 : -1; b.quad([ex, h1 - .04, zo], [ex, h1 + .09, zo], [ex, h0 + .09, zb], [ex, h0 - .04, zb], [nx, 0, 0], [0, 0, .04, 0, .04, .4, 0, .4], L.grain, { tint: S.trim }); b.tri([ex - nx * .2, h1 - .02, zf], [ex - nx * .2, h1 - .02, zb], [ex - nx * .2, h0, zb], [nx, 0, 0], [0, 0, .4, 0, .4, .15], L[S.siding], { tint: S.tint }); }
      b.occluder = false; B.occluder = false;
      this.solid.cat = Cat.Prop;
    }
  }
  /** Shops: a gravel deck behind a parapet, lettering on the front and on the two sides the camera sees. */
  private flatRoof(row: number) {
    const b = this.roof, S = this.def.style, x0 = this.def.x - .14, z0 = this.def.z - .14, x1 = this.def.x + this.W + .14, z1 = this.def.z + this.D + .14, y = WALL_H, top = y + .95, t = .24, L_ = L[S.siding], r = rng(this.def.seed + 5), f = this.mz ? -1 : 1, rect: [number, number, number, number] = [0, row * 16, 128, row * 16 + 16];
    b.box(x0 + t, y, z0 + t, x1 - t, y + .12, z1 - t, L.gravel, { tint: shade(S.roof, 1.5) });
    for (const [a, c, d, e] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) { b.box(a, y - .04, c, d, top, e, L_, { tint: S.tint }); b.box(a - .03, top, c - .03, d + .03, top + .06, e + .03, L.metal, { tint: S.trim }); }
    const w = Math.min(7.2, this.W * .62), h = w / 128 * 16 * 1.05, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sy = y + (top - y) / 2 - h / 2; b.at(cx, sy, f > 0 ? z1 : z0, f > 0 ? 0 : 180, () => { b.cb(0, -.05, .03, w + .12, h + .1, .06, L.metal, { tint: 0x3a3e40 }); b.front(-w / 2, 0, w / 2, h, .065, L.town, rect); });
    if (f < 0) b.at(cx, sy, z1, 0, () => { b.cb(0, -.05, .03, w + .12, h + .1, .06, L.metal, { tint: 0x3a3e40 }); b.front(-w / 2, 0, w / 2, h, .065, L.town, rect); });
    const w2 = Math.min(5.6, this.D * .55), h2 = w2 / 8 * 1.05; b.at(x1, y + (top - y) / 2 - h2 / 2, cz, 90, () => { b.cb(0, -.05, .03, w2 + .12, h2 + .1, .06, L.metal, { tint: 0x3a3e40 }); b.front(-w2 / 2, 0, w2 / 2, h2, .065, L.town, rect); });
    // plant and pipes on the deck
    for (let i = 0; i < 2 + (this.W > 15 ? 1 : 0); i++) { const X = x0 + 2.4 + (i + r() * .5) * (this.W - 4) / 3, Z = cz + (r() - .5) * this.D * .4; b.cb(X, y + .12, Z, 1.5, .85, 1.1, L.metal, { tint: 0xa8aca8 }); b.cyl(X, Z, y + .97, y + 1.02, .4, .4, 12, L.plain, { tint: 0x3a3e40 }); for (let k = 0; k < 4; k++) b.cb(X, y + .24 + k * .16, Z + .555, 1.3, .06, .01, L.plain, { tint: 0x5a5e5c }); b.cb(X + .95, y + .12, Z, .4, .3, .3, L.metal, { tint: 0x8a8e8c }); }
    b.cyl(x1 - 1.2, z0 + 1.2, y, y + .7, .08, .08, 7, L.metal, { tint: 0x8a8a84 }); b.cyl(x0 + 1.4, z1 - 1.3, y, y + .5, .16, .16, 9, L.metal, { tint: 0x9a9c98 });
    b.with({ cat: Cat.Roof }, () => { for (let i = 0; i < 5; i++) { const X = x0 + 1 + r() * (this.W - 2), Z = z0 + 1 + r() * (this.D - 2); b.top(X - 1, Z - 1, X + 1, Z + 1, y + .13 + i * .002, L.decalA, [64, 0, 128, 64]); } });
  }
  private furnish() {
    const b = this.solid, r = rng(this.def.seed + 99), mess = this.def.mess ?? 0;
    b.interior = true; b.cat = Cat.Prop;
    const put = (name: string, x: number, z: number, deg: number, tint: number | undefined, snapped: boolean) => {
      const def = FURNITURE[name]; if (!def) throw new Error('unknown prop ' + name);
      let px = x, pz = z; const g = 0.115;
      if (snapped) { if (deg === 0) pz += def.d / 2 + g; else if (deg === 180) pz -= def.d / 2 + g; else if (deg === 90) px += def.d / 2 + g; else px -= def.d / 2 + g; }
      const X = this.wx(px), Z = this.wz(pz), a = (this.wdeg(deg) * Math.PI) / 180, t = tint ?? (def.tint ? def.tint[(r() * def.tint.length) | 0] : 0xffffff), n = this.pieces.length;
      const f: Fixture = { id: `${this.def.id}.c${this.stores.length}`, kind: name, x: X, z: Z, yaw: a, room: this.roomAt(X, Z), hw: def.w / 2, hd: def.d / 2 }, store = STORES.has(name), bed = name === 'bed1' || name === 'bed2' || name === 'gurney', tap = name === 'sink' || name === 'vanity' || name === 'tub';
      const p: Piece = { id: `${this.def.id}.f${n}`, b: this.index, kind: name, x: X, z: Z, yaw: a, tint: t, seed: this.def.seed * 131 + n * 17, col: -1, gone: false, home: [X, Z, a], fix: store || bed || tap ? f : null }; this.pieces.push(p); if (def.solid !== false) p.col = this.collide(p);
      if (store) this.stores.push(f); if (bed) this.beds.push(f); if (tap) this.taps.push(f);
      if (def.light && def.light.k) this.lamps.push({ x: X, y: BASE + def.light.y, z: Z, r: def.light.r, room: this.roomAt(X, Z) });
    };
    const skip = this.def.skip ?? [];
    for (const [n, x, z, d, t] of this.plan.wall) if (!skip.includes(n)) put(n, x, z, d, t, true);
    for (const [n, x, z, d, t] of this.plan.free) if (!skip.includes(n)) { const j = mess * 0.18; if (n === 'chair' && r() < mess * 0.7) put('fallenchair', x, z, d + r() * 90, t, false); else put(n, x + (r() - .5) * j, z + (r() - .5) * j, d + (r() - .5) * mess * 40, t, false); }
    for (const [n, x, z, d, t] of this.def.extra ?? []) put(n, x, z, d, t, false);
    // wall art, clocks, sockets
    b.with({ interior: true }, () => { let n = 0; this.grid.forEach((row, j) => row.forEach((k, i) => {
      const X = this.def.x + i + 0.5, Z = this.def.z + j, up = this.grid[j - 1]?.[i] ?? ' ', lf = this.grid[j]?.[i - 1] ?? ' ', yw = 1.42;
      const free = (ax: Axis, q: number, c: number) => !this.ops.some(o => o.axis === ax && Math.abs(o.line - q) < .01 && Math.abs(o.c - c) < o.w / 2 + .45);
      if ('GTW'.includes(k) || this.plan.sign !== undefined) return; const pic = [ART.pic1, ART.pic2, ART.pic3, ART.pic4, ART.clock, ART.poster][(r() * (k === 'C' ? 6 : 5)) | 0], w = (pic[2] - pic[0]) / 32 * .62, h = (pic[3] - pic[1]) / 32 * .62;
      if (up !== k && free('x', Z, X) && r() < .34 && n < 9) { n++; b.cat = Cat.WallZ; const off = up === ' ' ? .1 : .06; b.at(X, yw, Z + off, 0, () => { b.box(-w, 0, 0, w, h * 2, .03, L.grain, { tint: 0x5a4a3a }); b.front(-w, 0, w, h * 2, .032, L.art, [...pic]); }); }
      else if (lf !== k && free('z', this.def.x + i, Z + .5) && r() < .3 && n < 9) { n++; b.cat = Cat.WallX; const off = lf === ' ' ? .1 : .06; b.at(this.def.x + i + off, yw, Z + .5, 90, () => { b.box(-w, 0, 0, w, h * 2, .03, L.grain, { tint: 0x5a4a3a }); b.front(-w, 0, w, h * 2, .032, L.art, [...pic]); }); }
      b.cat = Cat.Prop;
    })); });
    // signs of a struggle
    if (mess > 0) b.with({ cat: Cat.Decal, interior: true }, () => { for (let i = 0; i < mess * 9; i++) { const x = this.def.x + .7 + r() * (this.W - 1.4), z = this.def.z + .7 + r() * (this.D - 1.4), q = [[64, 64, 128, 128], [64, 64, 128, 128], [0, 0, 64, 64], [64, 0, 128, 64]][(r() * (mess > .6 ? 4 : 2)) | 0] as [number, number, number, number]; const s = .75; if (this.roomAt(x - s, z - s) === this.roomAt(x + s, z + s) && this.roomAt(x + s, z - s) === this.roomAt(x - s, z + s)) b.top(x - s, z - s, x + s, z + s, BASE + .024 + i * .0007, L.decalB, q); } });
    b.interior = false; b.cat = Cat.Prop;
  }
  private collide(p: Piece) { const def = FURNITURE[p.kind]; return this.col.obb(p.x, p.z, def.w / 2 - 0.02, def.d / 2 - 0.02, p.yaw, def.h > 1.2 ? 2 : def.h); }
  /** Puts a piece somewhere else, or takes it out of the world. */
  shift(p: Piece, x: number, z: number, yaw: number, gone = false) { if (p.col >= 0) this.col.enable(p.col, false); Object.assign(p, { x, z, yaw, gone }); if (p.fix) Object.assign(p.fix, { x: gone ? -99 : x, z, yaw, room: this.roomAt(x, z) === ' ' ? '' : this.roomAt(x, z) }); if (!gone && FURNITURE[p.kind].solid !== false) p.col = this.collide(p); }
  get shuffled() { return this.pieces.filter(p => p.gone || p.x !== p.home[0] || p.z !== p.home[1] || p.yaw !== p.home[2]); }
  buildFurniture(): MeshBuilder {
    const b = new MeshBuilder(); for (const p of this.pieces) if (!p.gone) { const def = FURNITURE[p.kind], mounted = p.kind === 'uppers' || p.kind === 'mirror', out = this.roomAt(p.x, p.z) === ' '; b.interior = !out; b.cat = mounted ? (Math.abs(Math.sin(p.yaw)) > 0.5 ? Cat.WallX : Cat.WallZ) : Cat.Prop; b.occluder = !!def.tall; b.at(p.x, out ? this.col.height(p.x, p.z) : BASE, p.z, (p.yaw * 180) / Math.PI, () => def.build(b, rng(p.seed), p.tint)); } return b;
  }
  private placeSwitches() {
    const seen = new Set<string>(), on = this.def.lights ?? '', b = this.solid;
    for (const o of this.ops) if (o.door && o.door.kind !== 'garage') for (const side of [-1, 1]) {
      const room = o.axis === 'x' ? this.roomAt(o.c, o.line + side * .5) : this.roomAt(o.line + side * .5, o.c);
      if (room === ' ' || seen.has(room)) continue;
      const spots = [1, -1].map(s => o.c + s * (o.w / 2 + .24)), fits = (clear: boolean) => (p: number) => { const X = o.axis === 'x' ? p : o.line + side * .45, Z = o.axis === 'x' ? o.line + side * .45 : p; return this.roomAt(X, Z) === room && !(clear && this.col.hit(X, Z, .2)) && !this.ops.some(q => q !== o && q.axis === o.axis && Math.abs(q.line - o.line) < .1 && Math.abs(q.c - p) < q.w / 2 + .1); };
      const pos = spots.find(fits(true)) ?? spots.find(fits(false));
      if (pos === undefined) continue; seen.add(room);
      const h = o.door.kind === 'front' || o.door.kind === 'back' ? .1 : .06, x = o.axis === 'x' ? pos : o.line + side * h, z = o.axis === 'x' ? o.line + side * h : pos, nx = o.axis === 'x' ? 0 : side, nz = o.axis === 'x' ? side : 0;
      this.switches.push({ id: `${this.def.id}.s${room}`, b: this.index, room, x, z, nx, nz, on: on.includes(room) });
      b.with({ cat: o.axis === 'x' ? Cat.WallZ : Cat.WallX, interior: true }, () => b.at(x, 1.2, z, (Math.atan2(nx, nz) * 180) / Math.PI, () => { b.box(-.05, 0, 0, .05, .15, .012, L.plain, { tint: 0xf0ebdc }); b.front(-.05, 0, .05, .15, .014, L.art, [...ART.switch_]); }));
    }
  }

  /** Door leaves and window sashes; rebuilt whenever one of them moves. */
  buildDynamic(): { dyn: MeshBuilder; glass: MeshBuilder } {
    const b = new MeshBuilder(), g = new MeshBuilder(), S = this.def.style;
    const planks = (o: { bar: number; barHp: number; shake: number }, axis: Axis, x: number, z: number, w: number, y0: number, side: number) => { const inn = this.roomAt(axis === 'x' ? x : x + side * .4, axis === 'x' ? z + side * .4 : z) !== ' '; b.with({ cat: axis === 'x' ? Cat.WallZ : Cat.WallX, interior: inn }, () => b.at(x, BASE, z, axis === 'x' ? 0 : 90, () => { for (let i = 0; i < o.bar; i++) { const s = ((i * 7919 + Math.round(x * 3)) % 5 - 2) * .035, y = y0 + i * .36, zz = side * (inn ? .21 : .15) + (o.shake > 0 ? Math.sin(o.shake * 60 + i) * .02 : 0), W = w / 2 + .17; b.quad([-W, y + s, zz], [W, y - s, zz], [W, y + .2 - s, zz], [-W, y + .2 + s, zz], [0, 0, side], [0, .05, W / 2, .05, W / 2, 0, 0, 0], L.grain, { tint: [0xc09a68, 0xa8845a, 0xd0ac78, 0xb48e5e][i % 4] }); b.box(-W, y + .015, Math.min(zz, zz - side * .035), W, y + .185, Math.max(zz, zz - side * .035), L.grain, { tint: 0x8a6c48 }); } })); };
    for (const d of this.doors) {
      const out = d.kind !== 'int'; b.cat = d.axis === 'x' ? Cat.WallZ : Cat.WallX; b.interior = !out;
      if (d.hp <= 0) { // kicked off its hinges and lying in the hall
        b.cat = Cat.Prop; if (d.kind !== 'garage') b.at(d.x, BASE, d.z, d.axis === 'x' ? (d.swing > 0 ? 6 : 186) : d.swing > 0 ? 96 : 276, () => { const art = d.kind === 'front' ? ART.door : d.kind === 'back' ? ART.doorGlass : ART.doorInt, tint = out ? S.door : 0xe6dcc4; b.box(-.44, .02, .12, .44, .06, 2.1, L.grain, { tint: shade(tint, .8) }); b.top(-.44, .12, .44, 2.1, .063, L.art, [...art], { tint: shade(tint, .92) }); }); continue;
      }
      if (d.bar) planks(d, d.axis, d.x, d.z, d.w, .5, d.barSide);
      if (d.kind === 'garage') {
        const h = 2.15 - 1.95 * d.t; b.at(d.x, 0, d.z, d.axis === 'x' ? (d.swing < 0 ? 0 : 180) : 90, () => { b.box(-d.w / 2, BASE + 2.15 - h, -.03, d.w / 2, BASE + 2.15, .04, L.corrug, { tint: shade(S.trim, .98) }); b.box(-.15, BASE + 2.15 - h + .12, .04, .15, BASE + 2.15 - h + .16, .07, L.metal, { tint: 0x55544f }); }); continue;
      }
      // hinge at one jamb; leaf spans local +x
      const base = d.axis === 'x' ? (d.hinge > 0 ? 0 : 180) : d.hinge > 0 ? 270 : 90, hx = d.axis === 'x' ? d.x - (d.hinge * d.w) / 2 : d.x, hz = d.axis === 'x' ? d.z : d.z - (d.hinge * d.w) / 2;
      const along = d.axis === 'x' ? 1 : -1, ang = base + d.swing * d.hinge * -along * (d.axis === 'x' ? 1 : 1) * 96 * d.t + (d.shake > 0 ? Math.sin(d.shake * 70) * d.shake * 7 : 0);
      const flip = d.t > 0.5; if (flip) b.cat = d.axis === 'x' ? Cat.WallX : Cat.WallZ; if (d.t > 0.02) b.cat = Cat.Prop;
      b.at(hx, BASE + 0.01, hz, ang, () => {
        const tint = out ? S.door : 0xe6dcc4, art = out ? (d.kind === 'front' ? ART.door : ART.doorGlass) : ART.doorInt, w = d.w - 0.02;
        b.box(0.01, 0, -.025, w, 2.06, .025, L.grain, { tint: shade(tint, .92) }); b.front(0.01, 0, w, 2.06, .027, L.art, [...art], { tint }); b.back(0.01, 0, w, 2.06, -.027, L.art, [art[2], art[1], art[0], art[3]], { tint });
        for (const s of [-1, 1]) b.cb(w - .08, .95, s * .055, .05, .05, .06, L.metal, { tint: 0xc8a850 });
      });
    }
    for (const w of this.windows) {
      if (w.bar) planks(w, w.axis, w.x, w.z, w.w, .92, w.barSide); if (w.sheet) b.with({ cat: w.axis === 'x' ? Cat.WallZ : Cat.WallX, interior: true }, () => { const s = -w.out, W = w.w / 2 + .1; b.at(w.x, SILL - .2, w.z, w.axis === 'x' ? 0 : 90, () => { for (let i = 0; i < 6; i++) { const z = s * (.115 + (i & 1) * .025), a = -W + (i * W) / 3; b.box(a, 0, Math.min(z, z + s * .012), a + W / 3, HEAD - SILL + .26, Math.max(z, z + s * .012), L.fabric, { tint: i & 1 ? 0xdcd4c0 : 0xc4bca6 }); } }); });
      b.cat = w.axis === 'x' ? Cat.WallZ : Cat.WallX; b.interior = false; g.cat = 7;
      const H = HEAD - SILL, W = w.w, half = H / 2, on = !w.sheet && this.windowLit(w), glow = on ? 0.55 : 0, k = 0xe6b56a;
      const yaw = w.axis === 'x' ? (w.out > 0 ? 0 : 180) : w.out > 0 ? 90 : 270;
      b.at(w.x, SILL, w.z, yaw, () => {
        const f = .045, sash = (y: number, z: number) => { for (const [x0, x1, y0, y1] of [[-W / 2, W / 2, y, y + f], [-W / 2, W / 2, y + half - f, y + half], [-W / 2, -W / 2 + f, y, y + half], [W / 2 - f, W / 2, y, y + half]]) b.box(x0, y0, z - .02, x1, y1, z + .02, L.grain, { tint: 0xe8e4d6 }); if (W > 1) b.box(-.025, y, z - .02, .025, y + half, z + .02, L.grain, { tint: 0xe8e4d6 }); };
        sash(half, .03); sash(half * .92 * w.t, -.02);
        if (w.state === 'boarded') for (let i = 0; i < 4; i++) b.at(0, -.02 + i * .34, .13, 0, () => { const s = ((i * 7919 + this.def.seed) % 5 - 2) * .03; b.quad([-W / 2 - .16, s, 0], [W / 2 + .16, -s, 0], [W / 2 + .16, .24 - s, 0], [-W / 2 - .16, .24 + s, 0], [0, 0, 1], [0, .06, W / 4, .06, W / 4, 0, 0, 0], L.grain, { tint: [0xa8865c, 0x937450, 0xb89868][i % 3] }); b.box(-W / 2 - .16, .02, -.03, W / 2 + .16, .22, -.002, L.grain, { tint: 0x7a6242 }); });
        if (w.state === 'broken') { for (let i = 0; i < 7; i++) { const x = -W / 2 + .05 + (i / 7) * (W - .1); b.tri([x, f, -.02], [x + W / 8, f, -.02], [x + W / 16 + (i % 3 - 1) * .03, f + .08 + (i * 37 % 5) * .035, -.02], [0, 0, 1], [0, 0, .01, 0, .01, .01], L.plain, { tint: 0xa8bcc0 }); } }
      });
      g.at(w.x, SILL, w.z, yaw, () => {
        const pane = (y: number, z: number) => g.quad([-W / 2, y, z], [W / 2, y, z], [W / 2, y + half, z], [-W / 2, y + half, z], [0, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0], L.plain, { tint: k, glow });
        pane(half, .03); if (w.state !== 'broken' && w.state !== 'cleared') pane(half * .92 * w.t, -.02);
      });
    }
    return { dyn: b, glass: g };
  }
  /** has electricity: the county's or its own */ live = true;
  private windowLit(w: Window_) { if (!this.live) return false; const x = w.axis === 'x' ? w.x : w.x - w.out * .5, z = w.axis === 'x' ? w.z - w.out * .5 : w.z, r = this.roomAt(x, z); return this.switches.some(s => s.room === r && s.on) || (this.def.tvOn && r === 'L'); }
}
