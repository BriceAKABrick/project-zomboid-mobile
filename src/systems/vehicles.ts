import { angDiff, clamp, damp, rng } from '../core/math';
import { car, type CarOpt } from '../art/outdoor';
import { MeshBuilder } from '../render/mesh';
import { CARS, TOWN_CARS } from '../data/neighborhood';
import type { World } from '../world/world';
import type { Fixture } from '../world/building';
/** One car. Everything that can wear out runs from 1 (new) to 0 (dead). */
export interface Vehicle { i: number; opt: CarOpt; x: number; z: number; yaw: number; v: number; steer: number; /** steering angle last drawn */ shown: number; fuel: number; batt: number; eng: number; tires: number[]; body: number; glass: number; /** key left in the ignition, or wires twisted together */ key: boolean; on: boolean; lamps: boolean; brake: boolean; junk: boolean; hx: number; hz: number; col: number; dirty: boolean; moved: boolean; trunk: Fixture | null; /** the seed's choice of where the key is: a container id, or '' */ keyAt: string }
export type VehicleSave = [number, number, number, number, number, number, number, number, number, number, number, number, number]; // x z yaw fuel batt eng t0..t3 body glass flags
export const TANK = 40;
const HUE: [number, string][] = [[0x7a2f2a, 'red'], [0x55707e, 'blue'], [0xc0b89e, 'tan'], [0x6c7c58, 'green'], [0xd4d0c2, 'white'], [0x40566c, 'blue'], [0x9c4a34, 'rust'], [0xa89868, 'gold'], [0x8a8474, 'gray'], [0x3c4c44, 'green'], [0x2c3034, 'black'], [0x5a6a48, 'green'], [0x7c8490, 'silver'], [0x74683c, 'olive'], [0xe8e6de, 'white']];
export function carName(o: CarOpt) { if (o.livery === 'police') return 'county cruiser'; if (o.livery === 'ambulance') return 'ambulance'; const d = (a: number, b: number) => Math.abs((a >> 16) - (b >> 16)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs((a & 255) - (b & 255)); return `${HUE.reduce((a, b) => (d(o.color, a[0]) < d(o.color, b[0]) ? a : b))[1]} ${o.kind}`; }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const HIDES = new Set(['nightstand', 'drawers', 'desk', 'counter', 'dresser', 'register', 'locker', 'firelocker', 'filing']);

export interface DriveHost { bump(impact: number, x: number, z: number): void; roll(v: Vehicle): void }
/** Every car in the county, parked or moving. Lives with the world, so the title screen has them too. */
export class Garage {
  list: Vehicle[] = [];
  constructor(private w: World) {
    [...CARS, ...TOWN_CARS].forEach((c, i) => {
      const box = car(new MeshBuilder(), rng(900 + i), c), { x, z, yaw, ...opt } = c; void x; void z; void yaw;
      this.list.push({ i, opt, x: 0, z: 0, yaw: 0, v: 0, steer: 0, shown: 0, fuel: 0, batt: 0, eng: 0, tires: [1, 1, 1, 1], body: 1, glass: 1, key: false, on: false, lamps: false, brake: false, junk: false, hx: box.hx, hz: box.hz, col: -1, dirty: true, moved: false, trunk: w.stores.find(s => s.id === `o.t${i}`) ?? null, keyAt: '' });
    });
  }
  /** Puts every car back where the outbreak left it. */
  reset(seed: number, luck = 1) {
    [...CARS, ...TOWN_CARS].forEach((c, i) => {
      const v = this.list[i], r = rng(seed * 13 + i * 101 + 7), wreck = c.wreck ?? 0; r(); v.junk = wreck >= .8 || !!c.hood;
      const runs = r() < .55 * luck + .25; Object.assign(v, { x: c.x, z: c.z, yaw: c.yaw * Math.PI / 180, v: 0, steer: 0, on: false, lamps: false, brake: false, moved: false, dirty: true, fuel: v.junk ? r() * 3 : Math.min(TANK, r() * r() * 26 * luck), batt: v.junk ? 0 : clamp(.12 + r() * .85, 0, 1), eng: v.junk ? 0 : clamp((runs ? .45 + r() * .5 : .05 + r() * .2) - wreck * .35, .04, 1), tires: [0, 1, 2, 3].map(() => clamp(.35 + r() * .65 - (r() < wreck * .6 ? 1 : 0), 0, 1)), body: clamp(1 - wreck * .7, .1, 1), glass: wreck > .3 ? 0 : 1, key: false, keyAt: '' });
      const k = r(); if (!v.junk) { if (k < .24) v.key = true; else if (k < .82) v.keyAt = this.hideKey(v, r()); } this.settle(v);
    });
  }
  /** Keys turn up in drawers and counters of the nearest house or shop. */
  private hideKey(v: Vehicle, k: number): string { const b = [...this.w.buildings].sort((p, q) => Math.hypot(p.def.x + p.W / 2 - v.x, p.def.z + p.D / 2 - v.z) - Math.hypot(q.def.x + q.W / 2 - v.x, q.def.z + q.D / 2 - v.z))[0], l = b?.stores.filter(f => HIDES.has(f.kind)) ?? []; return l.length ? l[Math.floor(k * l.length)].id : ''; }
  name(v: Vehicle) { return cap(carName(v.opt)); }
  y(v: Vehicle) { return this.w.col.height(v.x, v.z); }
  /** Parks the car: solid again, trunk where it stands, paths re-read around it. */
  settle(v: Vehicle) {
    if (v.col >= 0) this.w.col.enable(v.col, false); v.col = this.w.col.obb(v.x, v.z, v.hx, v.hz, v.yaw, 1.4); v.dirty = true; this.trunkTo(v); if (this.w.nav) { this.w.rebake(v.x - 4, v.z - 4, v.x + 4, v.z + 4); this.w.changed(); }
  }
  release(v: Vehicle) { if (v.col >= 0) this.w.col.enable(v.col, false); v.moved = true; this.w.rebake(v.x - 4, v.z - 4, v.x + 4, v.z + 4); this.w.changed(); }
  trunkTo(v: Vehicle) { if (v.trunk) Object.assign(v.trunk, { x: v.x - Math.sin(v.yaw) * (v.hz - .2), z: v.z - Math.cos(v.yaw) * (v.hz - .2), yaw: v.yaw + Math.PI }); }
  /** Distance from a point to the bodywork. */
  dist(v: Vehicle, x: number, z: number) { const [a, b] = this.local(v, x, z); return Math.hypot(Math.max(0, Math.abs(a) - v.hx), Math.max(0, Math.abs(b) - v.hz)); }
  local(v: Vehicle, x: number, z: number): [number, number] { const dx = x - v.x, dz = z - v.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw); return [dx * c - dz * s, dx * s + dz * c]; }
  at(v: Vehicle, a: number, b: number): [number, number] { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); return [v.x + a * c + b * s, v.z - a * s + b * c]; }
  near(x: number, z: number, r = 1): Vehicle | null { let best: Vehicle | null = null, bd = r; for (const v of this.list) { if (Math.abs(v.x - x) > 5 || Math.abs(v.z - z) > 5) continue; const d = this.dist(v, x, z); if (d < bd) { bd = d; best = v; } } return best; }
  /** Points around the bodywork that touch something solid: how many, and the first. */
  private touch(v: Vehicle, x: number, z: number, yaw: number): { n: number; at: [number, number] | null } { let n = 0, at: [number, number] | null = null; const s = Math.sin(yaw), c = Math.cos(yaw); for (const [a, b] of [[1, 1], [.5, 1], [0, 1], [-.5, 1], [-1, 1], [1, .5], [-1, .5], [1, 0], [-1, 0], [1, -.5], [-1, -.5], [1, -1], [.5, -1], [0, -1], [-.5, -1], [-1, -1]]) { const X = x + a * v.hx * c + b * v.hz * s, Z = z - a * v.hx * s + b * v.hz * c; if (this.w.col.stops(X, Z, .06)) { n++; at ??= [X, Z]; } } return { n, at }; }
  /** Already wedged against something? Then any move that does not make it worse is allowed, so a car can always be worked free. */
  private blocked(v: Vehicle, x: number, z: number, yaw: number): [number, number] | null { const t = this.touch(v, x, z, yaw); if (!t.n) return null; const now = this.touch(v, v.x, v.z, v.yaw).n; return now && t.n <= now ? null : t.at; }
  /** `dir` is where the thumb points in the world, 0..1 long. The car turns towards it; pulling back brakes, then reverses. */
  drive(v: Vehicle, dt: number, dir: [number, number], h: DriveHost) {
    const m = clamp(Math.hypot(dir[0], dir[1]), 0, 1), go = v.on && v.fuel > 0 && v.eng > .03, hard = this.w.surface(v.x, v.z) === 'hard', flat = v.tires.filter(t => t < .08).length, grip = (hard ? 1 : .55) * (1 - flat * .2); let want = 0, thr = 0; v.brake = v.brake && m < 2;
    if (m > .12) { const to = Math.atan2(dir[0], dir[1]), a = angDiff(v.yaw, to); if (Math.abs(a) > 2.15) { if (v.v > 1.2) thr = -2; else { thr = -.55 * m; want = -clamp(angDiff(v.yaw + Math.PI, to) * 1.5, -1, 1); } } else { thr = m * (Math.abs(a) > 1.2 ? .45 : 1); want = clamp(a * 1.5, -1, 1); if (v.v < -.6) { thr = 1.6; } } }
    const lim = .62 / (1 + Math.abs(v.v) * .09); v.steer = damp(v.steer, want * lim + (flat ? (v.tires[0] < .08 ? .05 : v.tires[1] < .08 ? -.05 : 0) : 0), 7, dt);
    const top = (6 + 10 * Math.sqrt(v.eng)) * grip, drag = .35 + Math.abs(v.v) * .05 + (hard ? 0 : .5); if (v.brake) thr = 0;
    if (thr === -2 || (thr > 1 && v.v < 0)) v.v += Math.sign(-v.v) * Math.min(Math.abs(v.v), 10 * grip * dt); else if (go && thr) { const lim2 = thr < 0 ? 4.5 * grip : top; if (Math.abs(v.v) < lim2 || Math.sign(thr) !== Math.sign(v.v)) v.v += thr * 5.2 * (.5 + .5 * v.eng) * grip * dt; else v.v -= Math.sign(v.v) * 2 * dt; }
    if (v.brake) v.v -= Math.sign(v.v) * Math.min(Math.abs(v.v), 13 * grip * dt); v.v -= Math.sign(v.v) * Math.min(Math.abs(v.v), drag * dt * (go && thr ? .4 : 1.6));
    if (v.on) { v.fuel = Math.max(0, v.fuel - dt * (.004 + .035 * Math.abs(thr) + .0012 * Math.abs(v.v))); v.batt = Math.min(1, v.batt + dt * .004); }
    const n = Math.max(1, Math.ceil(Math.abs(v.v) * dt / .12)); for (let i = 0; i < n; i++) {
      const s = v.v * dt / n, yaw = v.yaw + (s / (v.hz * 1.18)) * Math.tan(v.steer), x = v.x + Math.sin(yaw) * s, z = v.z + Math.cos(yaw) * s, hit = this.blocked(v, x, z, yaw); if (!hit) { v.x = x; v.z = z; v.yaw = yaw; continue; }
      // let it scrape along rather than stick, when only the turn was the problem
      const x2 = v.x + Math.sin(v.yaw) * s, z2 = v.z + Math.cos(v.yaw) * s; if (!this.blocked(v, x2, z2, v.yaw)) { v.x = x2; v.z = z2; v.v *= .96; continue; }
      const k = Math.abs(v.v); if (k > 2.2) { v.eng = Math.max(0, v.eng - k * k * .0011); v.body = Math.max(0, v.body - k * k * .0028); if (k > 6) v.glass = Math.max(0, v.glass - .35); if (k > 5 && Math.random() < .3) { const t = (Math.random() * 4) | 0; v.tires[t] = Math.max(0, v.tires[t] - .5); } h.bump(k, hit[0], hit[1]); } v.v *= -.22; break;
    }
    if (Math.abs(v.v) > .3) { const w = Math.abs(v.v) * dt * (hard ? .00002 : .00009); v.tires = v.tires.map(t => (t > 0 ? Math.max(0, t - w) : 0)); v.eng = Math.max(0, v.eng - Math.abs(v.v) * dt * .000012); } if (Math.abs(v.v) > .004 || Math.abs(v.steer - v.shown) > .02) { v.dirty = true; v.shown = v.steer; } h.roll(v);
  }
  mesh(v: Vehicle, x = v.x, z = v.z): MeshBuilder { const b = new MeshBuilder(), o: CarOpt = { ...v.opt, wreck: v.glass <= 0 ? Math.max(.4, v.opt.wreck ?? 0) : (v.opt.wreck ?? 0) > .3 ? v.opt.wreck : 0, steer: v.steer * 50, lamps: v.lamps && v.batt > .02, brake: v.brake && v.on, flats: v.tires.map(t => t < .08) }; b.occluder = false; b.at(x, this.w.col.height(x, z), z, v.yaw * 180 / Math.PI, () => car(b, rng(900 + v.i), o)); return b; }
  save(): VehicleSave[] { return this.list.map(v => [v.x, v.z, v.yaw, v.fuel, v.batt, v.eng, ...v.tires, v.body, v.glass].map(n => +n.toFixed(3)).concat((v.key ? 1 : 0) | (v.junk ? 2 : 0) | (v.moved ? 4 : 0)) as VehicleSave); }
  load(l: VehicleSave[]) { l.forEach((a, i) => { const v = this.list[i]; if (!v) return; const [x, z, yaw, fuel, batt, eng, t0, t1, t2, t3, body, glass, f] = a; Object.assign(v, { x, z, yaw, fuel, batt, eng, tires: [t0, t1, t2, t3], body, glass, key: !!(f & 1), junk: !!(f & 2), moved: !!(f & 4), v: 0, steer: 0, on: false, lamps: false, brake: false }); this.settle(v); }); }
}
