import { Cat, L, MeshBuilder } from '../render/mesh';
import { CROPS, PLAN } from '../data/craft';
import { genset, shade } from '../art/furniture';
import type { World } from './world';
/** Anything the survivor has put up: walls, doors, crates, fires. Edge pieces live on the metre grid; `axis` is the way they run. */
export interface Structure { id: number; kind: string; x: number; z: number; yaw: number; hp: number; max: number; open?: boolean; t?: number; shake?: number; /** barrel litres or campfire fuel in game minutes, plot moisture 0..1 */ fill?: number; lit?: boolean; /** what is planted, how far along 0..1, and how it is suffering */ crop?: string; grow?: number; dead?: boolean; chill?: number; dry?: number }
export type StructureSave = [string, number, number, number, number, number, number, number, number, number, string?, number?, number?]; // kind x z yaw hp max open fill lit id crop grow dead
export const axisOf = (s: { yaw: number }): 'x' | 'z' => (Math.abs(Math.sin(s.yaw)) > .5 ? 'z' : 'x');
const WOOD = 0xb89464;

/** Models one structure at the origin. Shared by the finished piece and the placement preview. */
export function model(b: MeshBuilder, kind: string, s: Partial<Structure>, tint = 0xffffff) {
  const m = (c: number) => tint === 0xffffff ? c : tint, w = (k: number) => m(shade(WOOD, k)), hurt = s.max ? 1 - (s.hp ?? s.max) / s.max : 0;
  const boards = (y0: number, n: number, h: number) => { for (let i = 0; i < n; i++) { if (hurt > .55 && i % 4 === 2) continue; const j = ((i * 7919) % 5 - 2) * .008; b.box(-.5, y0 + i * h + .008, -.03 + j, .5, y0 + (i + 1) * h - .008, .03 + j, L.grain, { tint: w(.86 + ((i * 31) % 7) * .04), uo: i * .13 }); } };
  if (kind === 'wall') { for (const x of [-.46, .46]) b.cb(x, 0, 0, .09, 2.3, .1, L.grain, { tint: w(.72) }); boards(.04, 11, .2); }
  if (kind === 'rail') { for (const x of [-.44, .44]) b.cb(x, 0, 0, .1, .95, .12, L.grain, { tint: w(.72) }); boards(.12, 4, .2); }
  if (kind === 'doorway') {
    for (const x of [-.47, .47]) b.cb(x, 0, 0, .07, 2.3, .13, L.grain, { tint: w(.7) }); b.cb(0, 2.08, 0, 1, .2, .1, L.grain, { tint: w(.76) });
    b.at(-.43, 0, 0, -96 * (s.t ?? 0) + ((s.shake ?? 0) > 0 ? Math.sin(s.shake! * 70) * s.shake! * 7 : 0), () => { for (let i = 0; i < 5; i++) b.box(i * .172, .03, -.022, i * .172 + .164, 2.05, .022, L.grain, { tint: w(.9 + (i % 3) * .07), uo: i * .2 }); for (const y of [.4, 1.55]) b.box(.02, y, -.045, .84, y + .13, .045, L.grain, { tint: w(.72) }); for (const z of [-.055, .055]) b.cb(.78, .98, z, .04, .12, .04, L.metal, { tint: m(0x55544f) }); });
  }
  if (kind === 'stakes') { b.cb(0, .06, 0, 1.1, .08, .08, L.bark, { tint: m(0xb8a890) }); for (let i = 0; i < 7; i++) { const x = -.48 + i * .16, o = i % 2 ? 1 : -1; b.beam([x, 0, -.24 * o], [x + .03, .66, .3 * o], .055, L.bark, { tint: m(0xb8a890) }); b.beam([x + .03, .62, .275 * o], [x + .036, .74, .36 * o], .03, L.grain, { tint: m(0xe0cca0) }); } if (hurt > .2) b.with({ cat: Cat.Decal }, () => b.top(-.5, -.5, .5, .5, .03, L.decalB, [0, 0, 64, 64])); }
  if (kind === 'crate') { b.cb(0, .04, 0, .86, .56, .56, L.grain, { tint: w(.92) }); for (const x of [-.4, .4]) for (const z of [-.26, .26]) b.cb(x, 0, z, .08, .64, .08, L.grain, { tint: w(.7) }); for (const y of [.12, .46]) { b.cb(0, y, .285, .82, .1, .02, L.grain, { tint: w(.76) }); b.cb(.435, y, 0, .02, .1, .5, L.grain, { tint: w(.76) }); } b.cb(0, .6, 0, .92, .05, .62, L.grain, { tint: w(1.04) }); b.cb(0, .5, .3, .1, .1, .03, L.metal, { tint: m(0x7a7a76) }); }
  if (kind === 'barrel') { for (let i = 0; i < 10; i++) { const a = i * .6283; b.at(Math.cos(a) * .33, 0, Math.sin(a) * .33, 90 - a * 57.3, () => b.cb(0, 0, 0, .22, .98, .05, L.grain, { tint: w(.8 + (i % 3) * .1) })); } for (const y of [.2, .72]) b.cyl(0, 0, y, y + .05, .372, .372, 14, L.metal, { tint: m(0x6a6a66) }, false); b.cyl(0, 0, .9, 1.02, .34, .44, 14, L.fabric, { tint: m(0x3f6f98) }, false); const f = Math.min(1, (s.fill ?? 0) / 40); if (f > .02) b.cyl(0, 0, .1, .12 + f * .82, .31, .31, 12, L.plain, { tint: m(0x4a6a74) }); else b.cyl(0, 0, .1, .14, .31, .31, 12, L.plain, { tint: m(0x2a2a26) }); }
  if (kind === 'campfire') { for (let i = 0; i < 9; i++) { const a = i * .698; b.at(Math.cos(a) * .4, 0, Math.sin(a) * .4, i * 40, () => b.cb(0, 0, 0, .2, .15, .17, L.stone, { tint: m(0xa8a49a) })); } b.cyl(0, 0, 0, .04, .34, .32, 9, L.plain, { tint: m(0x1c1a18) }); if ((s.fill ?? 0) > 0) for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3; b.beam([Math.cos(a) * .3, .05, Math.sin(a) * .3], [Math.cos(a + 2) * .04, .32, Math.sin(a + 2) * .04], .065, L.bark, { tint: m(s.lit ? 0x8a6a50 : 0xb8a890), glow: s.lit ? .2 : 0 }); } if (s.lit) for (let i = 0; i < 3; i++) b.cb(-.08 + i * .08, .03, (i % 2) * .08 - .04, .1, .06, .1, L.plain, { tint: 0xff8a30, glow: .8 }); }
  if (kind === 'generator') b.with({ cat: Cat.Prop }, () => genset(b, !!s.lit, tint));
  if (kind === 'plot') {
    const wet = Math.min(1, (s.fill ?? 0) * 1.4), soil = m(shade(0x8a6a4c, 1.05 - wet * .42)); b.cb(0, 0, 0, 1, .05, 1, L.dirt, { tint: shade(soil, .85) }); for (const z of [-.3, 0, .3]) { b.box(-.48, .04, z - .11, .48, .12, z + .11, L.dirt, { tint: soil, uo: z }); }
    const c = s.crop ? CROPS[s.crop] : null; if (c) { const g = s.grow ?? 0, h = .05 + c.tall * Math.min(1, g * 1.15), col = s.dead ? 0x6a5a3c : c.color; for (let i = 0; i < 9; i++) { const x = -.32 + (i % 3) * .32, z = -.3 + ((i / 3) | 0) * .3, j = ((i * 7919) % 7 - 3) * .012, H = h * (.88 + ((i * 31) % 5) * .06), tip = s.dead ? .1 : 0;
      if (s.crop === 'cabbage' && g > .35) { const w = .05 + g * .075, t = s.dead ? col : c.fruit; b.cyl(x + j, z, .1, .1 + w * .9, w * .75, w, 7, L.fabric, { tint: shade(t, .86) }, false); b.cyl(x + j, z, .1 + w * .9, .1 + w * 1.6, w, w * .45, 7, L.fabric, { tint: t }); for (let k = 0; k < 4; k++) { const a = k * 1.57 + i; b.beam([x + j, .12, z], [x + j + Math.cos(a) * w * 1.7, .12 + w * .9, z + Math.sin(a) * w * 1.7], .04 + g * .045, L.fabric, { tint: shade(col, .9 + k * .05) }); } continue; }
      b.beam([x + j, .1, z], [x + j + tip, .1 + H * (s.dead ? .7 : 1), z + j * 2], c.tall > .6 ? .03 : .02, L.fabric, { tint: col }); const leaves = c.tall > .6 ? 5 : 3; for (let k = 0; k < leaves; k++) { const a = k * 2.4 + i * 1.3, y = .1 + H * (.35 + .6 * k / leaves), l = (c.tall > .6 ? .15 : .1) * (.5 + g * .7); b.beam([x + j, y, z], [x + j + Math.cos(a) * l, y + (s.dead ? -.05 : l * .45), z + Math.sin(a) * l], .035 + g * .02, L.fabric, { tint: shade(col, .85 + k * .08) }); }
      if (g >= .98 && !s.dead) { if (s.crop === 'tomato') for (let k = 0; k < 3; k++) b.cb(x + j + Math.cos(k * 2 + i) * .08, .28 + k * .16, z + Math.sin(k * 2 + i) * .08, .085, .08, .085, L.plain, { tint: c.fruit }); else if (s.crop === 'corn') for (let k = 0; k < 2; k++) b.cb(x + j + (k ? .06 : -.06), .7 + k * .2, z, .07, .2, .07, L.plain, { tint: c.fruit }); else if (s.crop === 'carrot') b.cb(x + j, .1, z, .07, .05, .07, L.plain, { tint: c.fruit }); else b.cb(x + j, .1 + H, z, .06, .05, .06, L.plain, { tint: c.fruit }); } } }
  }
  if (kind === 'hearth' && s.lit) for (let i = 0; i < 3; i++) b.cb(-.16 + i * .16, .04, .02, .13, .07, .1, L.plain, { tint: 0xff8a30, glow: .8 });
  if (kind === 'bedroll') { b.cb(0, 0, .1, .78, .09, 1.7, L.fabric, { tint: m(0x5c6a52) }); b.cb(0, .09, .3, .74, .04, 1.2, L.fabric, { tint: m(0x6f7f62) }); b.cb(0, .06, -.72, .6, .12, .3, L.fabric, { tint: m(0xd8d0bc) }); }
}

export class Built {
  list: Structure[] = []; private next = 1; private mats = new Map<number, { col: number; portal: number }>(); /** still pieces changed / moving pieces changed */ dirty = true; stir = true; version = 0; private hot = new Map<number, number>(); onGone: (s: Structure) => void = () => {};
  constructor(private w: World) {}
  get(id: number) { return this.list.find(s => s.id === id); }
  add(kind: string, x: number, z: number, yaw: number, hp: number, o: Partial<Structure> = {}): Structure { const s: Structure = { id: o.id ?? this.next, kind, x, z, yaw, hp, max: o.max ?? hp, open: false, t: 0, shake: 0, fill: 0, lit: false, ...o }; this.next = Math.max(this.next, s.id) + 1; if (s.open) s.t = 1; this.list.push(s); this.install(s); this.touch(); return s; }
  private install(s: Structure) {
    const p = PLAN[s.kind], c = this.w.col, m = { col: -1, portal: 0 }; this.mats.set(s.id, m);
    if (p.edge) {
      const ax = axisOf(s), h = p.d / 2 + .02, rail = s.kind === 'rail'; m.col = ax === 'x' ? c.box(s.x - .5, s.z - h, s.x + .5, s.z + h, p.h, rail) : c.box(s.x - h, s.z - .5, s.x + h, s.z + .5, p.h, rail); this.w.soft.add(m.col);
      m.portal = this.w.addGap({ kind: 'built', id: 'b' + s.id, cost: () => (s.kind === 'doorway' && s.open ? 0 : rail ? 14 : 12 + Math.min(42, s.hp / 7)) }, ax, s.x, s.z, 1, () => ({ kind: rail ? 'fence' : 'door', axis: ax, x: s.x, z: s.z, w: 1, pass: !!s.open, climb: rail }), d => this.damage(s, d), true); this.sync(s);
    } else if (!['bedroll', 'stakes', 'plot', 'hearth'].includes(s.kind)) { m.col = c.obb(s.x, s.z, p.w / 2, p.d / 2, s.yaw, p.h); this.w.rebake(s.x - 1.2, s.z - 1.2, s.x + 1.2, s.z + 1.2); }
  }
  private sync(s: Structure) { const m = this.mats.get(s.id)!, ax = axisOf(s), tall = s.kind !== 'rail'; this.w.col.enable(m.col, !s.open); if (tall) this.w.col.edge(ax, ax === 'x' ? s.z : s.x, (ax === 'x' ? s.x : s.z) - .5, s.open ? 0 : 1); }
  remove(s: Structure) {
    const m = this.mats.get(s.id); this.list = this.list.filter(q => q !== s); this.hot.delete(s.id); if (m) { if (m.col >= 0) { this.w.col.enable(m.col, false); this.w.soft.delete(m.col); } const p = PLAN[s.kind]; if (p.edge) { const ax = axisOf(s); if (s.kind !== 'rail') this.w.col.edge(ax, ax === 'x' ? s.z : s.x, (ax === 'x' ? s.x : s.z) - .5, 0); this.w.nav.dropPortal(m.portal); this.w.dropGap(m.portal); for (const o of this.list) if (PLAN[o.kind].edge && Math.abs(o.x - s.x) + Math.abs(o.z - s.z) < 1.6) this.w.nav.stamp(this.mats.get(o.id)!.portal, axisOf(o), o.x, o.z, 1, true); } this.w.rebake(s.x - 1.2, s.z - 1.2, s.x + 1.2, s.z + 1.2); this.mats.delete(s.id); } this.touch(); this.onGone(s);
  }
  /** Returns true when it gives way. */
  damage(s: Structure, d: number): boolean { if (s.open || !this.list.includes(s)) return false; s.hp -= d; s.shake = .35; this.heat(s); if (s.hp > 0) return false; this.remove(s); return true; }
  /** Doors, fires, barrels and whatever was hit lately live in a small mesh of their own, so a beating does not rebuild the whole base. */
  private live(s: Structure) { return ['doorway', 'barrel', 'campfire', 'generator', 'hearth', 'plot'].includes(s.kind) || this.hot.has(s.id); }
  private heat(s: Structure) { if (!this.live(s)) this.dirty = true; this.hot.set(s.id, 5); this.stir = true; }
  toggle(s: Structure) { s.open = !s.open; this.sync(s); this.touch(); }
  touch() { this.dirty = true; this.stir = true; this.version++; this.w.changed(); }
  clear() { const g = this.onGone; this.onGone = () => {}; for (const s of [...this.list]) this.remove(s); this.onGone = g; this.next = 1; }
  update(dt: number) { for (const [id, t] of this.hot) if (t > dt) this.hot.set(id, t - dt); else { this.hot.delete(id); this.dirty = this.stir = true; } for (const s of this.list) { if (s.kind === 'doorway') { const t = s.open ? 1 : 0; if (s.t !== t) { s.t = s.t! < t ? Math.min(t, s.t! + dt * 3.6) : Math.max(t, s.t! - dt * 3.6); this.stir = true; } } if (s.shake! > 0) { s.shake = Math.max(0, s.shake! - dt); this.stir = true; } } }
  mesh(live: boolean): MeshBuilder { const b = new MeshBuilder(); for (const s of this.list) { if (this.live(s) !== live) continue; const y = this.w.col.height(s.x, s.z); b.interior = !!this.w.buildingAt(s.x, s.z); b.occluder = PLAN[s.kind].h > 1.5; b.at(s.x, y, s.z, (s.yaw * 180) / Math.PI, () => model(b, s.kind, s)); } b.occluder = false; return b; }
  save(): StructureSave[] { return this.list.map(s => [s.kind, +s.x.toFixed(2), +s.z.toFixed(2), +s.yaw.toFixed(3), Math.round(s.hp), Math.round(s.max), s.open ? 1 : 0, +(s.fill ?? 0).toFixed(1), s.lit ? 1 : 0, s.id, ...(s.crop ? [s.crop, +(s.grow ?? 0).toFixed(4), s.dead ? 1 : 0] as const : [])] as StructureSave); }
  load(l: StructureSave[]) { this.clear(); for (const [kind, x, z, yaw, hp, max, open, fill, lit, id, crop, grow, dead] of l) if (PLAN[kind]) this.add(kind, x, z, yaw, hp, { max, open: !!open, fill, lit: !!lit, id, ...(crop ? { crop, grow, dead: !!dead } : {}) }); }
}
