import { B } from '../art/human';
import { angDiff, clamp, damp, rng } from '../core/math';
import { CROSS, ROAD, WORLD_D, WORLD_W } from '../data/neighborhood';
import type { World } from '../world/world';
import { Rig } from './rig';

export type ZState = 'idle' | 'wander' | 'hunt' | 'chase' | 'attack' | 'bash' | 'climb' | 'stagger' | 'fall' | 'down' | 'rise' | 'dead';
export const VARIANTS = 12;
export type Speed = 'slow' | 'normal' | 'fast';
export interface ZSettings { count: number; speed: Speed; strength?: number; senses?: number }
export interface Z {
  id: number; x: number; z: number; y: number; yaw: number; v: number; hp: number; st: ZState; t: number; speed: number; scale: number; gx: number; gz: number; aware: number; lost: number; think: number; cool: number; kx: number; kz: number; tilt: number; dir: 1 | -1; phase: number; move: number; seed: number; portal: number; hit: boolean; flash: number; alpha: number; moan: number; inside: number; leader: number; rig: Rig; settled: boolean; crossed: { x0: number; z0: number; x1: number; z1: number } | null; heard: number;
}
export type ZSave = [number, number, number, number, number, number]; // x z yaw hp variant tilt
export interface Prey { x: number; z: number; yaw: number; speed: number; sneak: boolean; torch: boolean; dead: boolean; run: boolean; /** how easily this survivor is spotted, 1 = average */ seen?: number }
export interface ZHost { world: World; prey: Prey; dark: number; bite(z: Z, crowd: number): void; sound(kind: 'moan' | 'alert' | 'bash' | 'glass' | 'wood' | 'thud' | 'step' | 'snarl', x: number, z: number, k: number): void; onDeath(z: Z): void }
const D2 = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
export const alive = (z: Z) => z.st !== 'dead';
export const upright = (z: Z) => !['dead', 'down', 'fall', 'rise'].includes(z.st);

/** The map is this much bigger than the block the zombie setting was tuned on. */
export const AREA = 1.8;
const INDOORS: Record<string, number> = { h2: 2, h4: 2, h5: 4, h6: 2, h7: 3, t1: 2, t2: 5, t3: 2, t4: 4, t5: 4, t6: 2, t7: 1 };
export class Horde {
  list: Z[] = []; cfg: ZSettings = { count: 60, speed: 'normal' }; private r = rng(5); private next = 1; private wave = 70; private crowdT = 0; crowd = 0; time = 0; private grid = new Map<number, Z[]>(); private budget = 0; private track = 0; /** below freezing they stiffen up: 1 is normal pace */ chill = 1; kills = 0; private out = { x: 0, z: 0, portal: 0 };
  /** Chasers currently aware of the survivor. */
  get hunting() { return this.list.reduce((n, z) => n + (alive(z) && (z.st === 'chase' || z.st === 'attack' || (z.st === 'bash' && z.aware >= 1)) ? 1 : 0), 0); }
  clear() { this.list = []; this.kills = 0; this.wave = 70; }
  spawn(x: number, z: number, v = (this.r() * VARIANTS) | 0): Z {
    const s = this.r(), base = this.cfg.speed === 'slow' ? .55 : this.cfg.speed === 'fast' ? 2.5 : .82, stage = v % 3;
    const q: Z = { id: this.next++, x, z, y: 0, yaw: this.r() * 6.28, v, hp: (70 + this.r() * 50 - stage * 8) * (this.cfg.strength ?? 1), st: 'idle', t: this.r() * 4, speed: (base + s * s * .75) * (stage === 2 ? .82 : 1), scale: .95 + this.r() * .09, gx: x, gz: z, aware: 0, lost: 0, think: this.r() * .4, cool: 0, kx: 0, kz: 0, tilt: 0, dir: -1, phase: this.r() * 6, move: 0, seed: this.r(), portal: 0, hit: false, flash: 0, alpha: 0, moan: 4 + this.r() * 24, inside: 0, leader: 0, rig: new Rig(), settled: false, crossed: null, heard: 0 };
    q.rig.setBody(v % 2 ? 'f' : 'm'); this.list.push(q); return q;
  }
  /** First night: scattered through yards and streets, a few shut inside houses, none beside the survivor. */
  populate(w: World, cfg: ZSettings, seed: number, px: number, pz: number) {
    this.clear(); this.cfg = cfg; this.r = rng(seed ^ 0x5a17); if (!cfg.count) return;
    const k = cfg.count / 60;
    for (const b of w.buildings) for (let i = 0; i < Math.round((INDOORS[b.def.id] ?? 0) * Math.min(1.6, k)); i++) for (let t = 0; t < 40; t++) { const x = b.def.x + .6 + this.r() * (b.W - 1.2), z = b.def.z + .6 + this.r() * (b.D - 1.2); if (w.nav.walkable(x, z) && !w.col.hit(x, z, .28)) { this.spawn(x, z); break; } }
    for (let t = 0; t < 14000 && this.list.length < cfg.count * AREA; t++) { const lead = this.list.length && this.r() < .45 ? this.list[(this.r() * this.list.length) | 0] : null, x = lead ? lead.x + (this.r() - .5) * 5 : 3 + this.r() * (WORLD_W - 6), z = lead ? lead.z + (this.r() - .5) * 5 : 3 + this.r() * (WORLD_D - 6); if (Math.hypot(x - px, z - pz) < 17 || w.buildingAt(x, z) || !w.nav.walkable(x, z) || w.col.hit(x, z, .3)) continue; this.spawn(x, z); }
  }
  /** Fills the part of town that did not exist when an older game was saved. */
  settle(w: World, x0: number, px: number, pz: number) {
    const k = this.cfg.count / 60; if (!k) return; for (const b of w.buildings) if (b.def.x > x0) for (let i = 0; i < Math.round((INDOORS[b.def.id] ?? 0) * Math.min(1.6, k)); i++) for (let t = 0; t < 40; t++) { const x = b.def.x + .6 + this.r() * (b.W - 1.2), z = b.def.z + .6 + this.r() * (b.D - 1.2); if (w.nav.walkable(x, z) && !w.col.hit(x, z, .28)) { this.spawn(x, z); break; } }
    for (let t = 0, n = 0; t < 4000 && n < this.cfg.count * (AREA - 1); t++) { const x = x0 + this.r() * (WORLD_W - x0 - 3), z = 3 + this.r() * (WORLD_D - 6); if (Math.hypot(x - px, z - pz) < 17 || w.buildingAt(x, z) || !w.nav.walkable(x, z) || w.col.hit(x, z, .3)) continue; this.spawn(x, z); n++; }
  }
  /** A sound travels; walls muffle it. Everything in earshot comes to look. */
  noise(h: ZHost, x: number, z: number, radius: number) {
    radius *= this.cfg.senses ?? 1; if (radius <= 0) return; for (const q of this.list) { if (!upright(q) || q.st === 'chase' || q.st === 'attack' || q.st === 'climb') continue; const d = D2(q, x, z); if (d > radius) continue; const muffled = d > 2 && !h.world.col.los(q.x, q.z, x, z) ? .68 : 1; if (d > radius * muffled) continue; const loud = 1 - d / (radius * muffled + .01); if (q.st === 'hunt' && q.heard > loud + .15 && q.t < 6) continue; const j = d * .12; q.gx = clamp(x + (this.r() - .5) * j, 2, WORLD_W - 2); q.gz = clamp(z + (this.r() - .5) * j, 2, WORLD_D - 2); if (q.st !== 'bash') { q.st = 'hunt'; q.t = 0; } q.lost = 0; q.heard = loud; q.aware = Math.max(q.aware, .3); }
  }
  /** Damage, knockback and the chance to go down. */
  strike(h: ZHost, q: Z, dmg: number, dx: number, dz: number, knock: number, down: number): boolean {
    if (q.st === 'dead') return false; q.hp -= dmg; q.flash = 1; q.hit = false; const l = Math.hypot(dx, dz) || 1; q.kx = (dx / l) * knock * 4.2; q.kz = (dz / l) * knock * 4.2; const lying = q.st === 'down' || q.st === 'fall' || q.st === 'rise';
    if (q.hp <= 0) { this.fall(h, q, dx, dz, true); this.kills++; return true; } if (lying) { if (q.st === 'rise') { q.st = 'down'; q.t = 0; } return false; }
    if (this.r() < down) this.fall(h, q, dx, dz, false); else if (knock > 0) { q.st = 'stagger'; q.t = 0; } q.aware = 1; q.gx = h.prey.x; q.gz = h.prey.z; return false;
  }
  private fall(h: ZHost, q: Z, dx: number, dz: number, dead: boolean) {
    if (q.st === 'down' || q.st === 'rise') { q.st = dead ? 'dead' : 'down'; q.tilt = q.dir; q.t = 0; if (dead) { q.settled = false; h.onDeath(q); } return; }
    // fall away from the blow unless a wall is in the way
    const f = Math.sin(q.yaw) * dx + Math.cos(q.yaw) * dz; let d: 1 | -1 = f > 0 ? 1 : -1; const clear = (s: number) => !h.world.col.hit(q.x + Math.sin(q.yaw) * s * 1.35, q.z + Math.cos(q.yaw) * s * 1.35, .18); if (!clear(d) && clear(-d)) d = -d as 1 | -1; q.dir = d; q.st = dead ? 'dead' : 'fall'; q.t = 0; q.settled = false; q.crossed = null; if (dead) h.onDeath(q);
  }
  private sees(h: ZHost, q: Z): number {
    const p = h.prey; if (p.dead) return 0; const d = D2(q, p.x, p.z), on = q.aware >= 1; let R = 17 - 9.5 * h.dark; if (p.torch) R += 6 * h.dark; if (p.sneak) R *= .5; else if (p.speed < .2) R *= .85; else if (p.run) R *= 1.15; R *= (this.cfg.senses ?? 1) * (p.seen ?? 1); if (on) R = Math.max(R * 1.35, 9); if (d > R) return 0;
    const a = Math.abs(angDiff(q.yaw, Math.atan2(p.x - q.x, p.z - q.z))); if (a > (on ? 2.3 : 1.25) && d > (p.sneak ? .75 : 1.7)) return 0; if (!h.world.col.los(q.x, q.z, p.x, p.z)) return 0; return clamp(1.25 - d / R, .12, 1.25);
  }
  update(dt: number, h: ZHost) {
    this.time += dt; this.budget = 1; const w = h.world, p = h.prey; if ((this.track -= dt) < 0 && !p.dead && this.list.some(q => q.st === 'chase' || q.st === 'bash')) { this.track = p.speed > 6 ? .22 : .12; const had = w.nav.built; w.nav.field(p.x, p.z); if (w.nav.built !== had) this.budget--; } this.grid.clear(); for (const q of this.list) if (upright(q)) { const k = ((q.x / 1.5) | 0) * 512 + ((q.z / 1.5) | 0), a = this.grid.get(k); if (a) a.push(q); else this.grid.set(k, [q]); }
    if ((this.crowdT -= dt) < 0) { this.crowdT = .2; this.crowd = p.dead ? 0 : this.list.reduce((n, q) => n + (upright(q) && D2(q, p.x, p.z) < 1.25 && w.col.los(q.x, q.z, p.x, p.z) ? 1 : 0), 0); }
    for (const q of this.list) { const d = D2(q, p.x, p.z); if (d > 34 && q.st !== 'dead') { q.think -= dt; if (q.think > 0) continue; this.tick(q, .3, h, d, true); q.think = .3; } else this.tick(q, dt, h, d, false); }
    if (this.cfg.count && (this.wave -= dt) < 0) { this.wave = 55 + this.r() * 80; this.migrate(h); }
  }
  /** Newcomers drift in along the roads and out of the woods, so nowhere stays cleared. */
  private migrate(h: ZHost) {
    const n = this.list.filter(alive).length; if (n >= Math.min(420, this.cfg.count * AREA * 1.25)) return; const E: [number, number][] = [[4, 37], [WORLD_W - 4, 37], [85, 6], [85, WORLD_D - 6], [40, 4], [12, WORLD_D - 4], [60, WORLD_D - 4], [130, 37]], far = E.filter(e => Math.hypot(e[0] - h.prey.x, e[1] - h.prey.z) > 26 && h.world.nav.walkable(e[0], e[1])); if (!far.length) return;
    const e = far[(this.r() * far.length) | 0], gx = clamp(e[0] + (this.r() - .5) * 110, 8, WORLD_W - 8), gz = ROAD.z0 - 6 + this.r() * 20, k = 1 + ((this.r() * Math.max(2, this.cfg.count / 14)) | 0); for (let i = 0; i < k; i++) { const x = e[0] + (this.r() - .5) * 3, z = e[1] + (this.r() - .5) * 3; if (h.world.col.hit(x, z, .3)) continue; const q = this.spawn(x, z); q.st = 'hunt'; q.gx = gx + (this.r() - .5) * 5; q.gz = gz + (this.r() - .5) * 5; } void CROSS;
  }
  private tick(q: Z, dt: number, h: ZHost, dist: number, far: boolean) {
    const w = h.world, p = h.prey; q.t += dt; q.flash = Math.max(0, q.flash - dt * 5); q.cool = Math.max(0, q.cool - dt); let want = 0, tx = q.x, tz = q.z;
    if (!far && Math.abs(q.kx) + Math.abs(q.kz) > .02) { [q.x, q.z] = w.col.move(q.x, q.z, q.kx * dt, q.kz * dt, .22); q.kx = damp(q.kx, 0, 7, dt); q.kz = damp(q.kz, 0, 7, dt); }
    if (q.st === 'dead' || q.st === 'fall') { if (!q.settled) { const o = Math.abs(q.tilt); q.tilt = q.dir * Math.min(1, o + dt * (1.1 + o * 5.5)); if (o < 1 && Math.abs(q.tilt) >= 1) h.sound('thud', q.x, q.z, .6); if (Math.abs(q.tilt) >= 1 && q.t > .7) { q.settled = true; if (q.st === 'fall') { q.st = 'down'; q.t = 0; } } if (!far) this.animate(q, dt, 0); q.y = w.col.height(q.x, q.z); } return; }
    if (q.st === 'down') { if (q.t > 1.6 + q.seed * 2) { q.st = 'rise'; q.t = 0; } if (!far) this.animate(q, dt, 0); return; }
    if (q.st === 'rise') { q.tilt = q.dir * Math.max(0, 1 - q.t / 1.5); if (q.t > 1.5) { q.tilt = 0; q.st = q.aware >= 1 ? 'chase' : 'idle'; q.t = 0; } if (!far) this.animate(q, dt, 0); return; }
    if (q.st === 'stagger') { if (q.t > .55) { q.st = 'chase'; q.t = 0; q.lost = 0; } if (!far) this.animate(q, dt, 0); return; }
    if (q.st === 'climb' && q.crossed) { const k = clamp(q.t / 1.9, 0, 1), c = q.crossed, e = k * k * (3 - 2 * k); q.x = c.x0 + (c.x1 - c.x0) * e; q.z = c.z0 + (c.z1 - c.z0) * e; if (k >= 1) { q.crossed = null; h.sound('thud', q.x, q.z, .4); if (q.seed > .3) { q.dir = 1; q.st = 'fall'; q.tilt = .3; q.settled = false; } else q.st = q.aware >= 1 ? 'chase' : 'hunt'; q.t = 0; } if (!far) { q.y = w.col.height(q.x, q.z); this.animate(q, dt, .4); } return; }

    // ---- senses, a few times a second
    q.think -= dt; if (far || q.think <= 0) {
      if (!far) q.think = .18 + q.seed * .14; const s = dist < 26 ? this.sees(h, q) : 0;
      if (s > 0) { const was = q.aware; q.aware = Math.min(1.5, q.aware + s * (q.aware >= 1 ? .6 : .42)); q.gx = p.x; q.gz = p.z; q.lost = 0; if (q.aware >= 1 && was < 1) { h.sound('alert', q.x, q.z, 1); this.noise(h, q.x, q.z, 7); } if (q.aware >= 1 && !['chase', 'attack', 'bash'].includes(q.st)) { q.st = 'chase'; q.t = 0; } else if (q.aware > .45 && q.st !== 'chase' && q.st !== 'attack' && q.st !== 'bash') { if (q.st !== 'hunt') q.t = 0; q.st = 'hunt'; } }
      else { if (q.st === 'chase') { q.lost += .25; if (q.lost > 1 && D2(q, q.gx, q.gz) < 1.1 || q.lost > 9) { q.st = 'hunt'; q.t = 0; q.aware = .55; const a = q.yaw + (this.r() - .5) * 1.4; q.gx = clamp(q.x + Math.sin(a) * 5, 2, WORLD_W - 2); q.gz = clamp(q.z + Math.cos(a) * 5, 2, WORLD_D - 2); } } else q.aware = Math.max(0, q.aware - .02); }
    }
    if (q.st === 'attack') {
      const a = Math.atan2(p.x - q.x, p.z - q.z); q.yaw += angDiff(q.yaw, a) * (1 - Math.exp(-9 * dt)); if (!q.hit && q.t > .43) { q.hit = true; if (!p.dead && dist < 1.02 && Math.abs(angDiff(q.yaw, a)) < .9 && w.col.los(q.x, q.z, p.x, p.z)) h.bite(q, this.crowd); } if (q.t > .95) { q.st = 'chase'; q.t = 0; q.cool = .15 + q.seed * .5; q.hit = false; }
    } else if (q.st === 'chase') {
      tx = q.gx; tz = q.gz; want = q.speed * 1.18; if (!p.dead && dist < .92 && q.lost < .5 && w.col.los(q.x, q.z, p.x, p.z)) { want = 0; tx = p.x; tz = p.z; if (q.cool <= 0) { q.st = 'attack'; q.t = 0; q.hit = false; h.sound('snarl', q.x, q.z, .8); } } if (p.dead && dist < 1.4) { want = 0; q.st = 'idle'; q.t = -99; }
    } else if (q.st === 'hunt') { tx = q.gx; tz = q.gz; want = q.speed * .85; if (D2(q, tx, tz) < 1.2 + q.seed || q.t > 60) { q.st = 'idle'; q.t = -2 - q.seed * 5; q.heard = 0; } }
    else if (q.st === 'idle') { if (q.t > 3 + q.seed * 9) { q.st = 'wander'; q.t = 0; const mates = this.list, m = mates[(this.r() * mates.length) | 0]; if (m && alive(m) && m !== q && D2(m, q.x, q.z) < 13 && this.r() < .55) { q.gx = m.x + (this.r() - .5) * 3; q.gz = m.z + (this.r() - .5) * 3; } else { const a = this.r() * 6.28, d = 2 + this.r() * 7; q.gx = clamp(q.x + Math.sin(a) * d, 2.5, WORLD_W - 2.5); q.gz = clamp(q.z + Math.cos(a) * d, 2.5, WORLD_D - 2.5); } } }
    else if (q.st === 'wander') { tx = q.gx; tz = q.gz; want = q.speed * .5; if (D2(q, tx, tz) < .8 || q.t > 14) { q.st = 'idle'; q.t = 0; } }
    else if (q.st === 'bash') this.bash(q, h, far);

    // ---- steering: straight when the way is clear, otherwise down the flow field
    let mv = 0; want *= this.chill;
    if (want > 0) {
      const direct = D2(q, tx, tz) < 9 && w.col.los(q.x, q.z, tx, tz) && this.open(w, q.x, q.z, tx, tz); let ax = tx, az = tz, go = true; q.portal = 0;
      if (!direct) { const wandering = q.st === 'wander'; if (wandering) { if (q.t > .4 && q.move < .08) { q.st = 'idle'; q.t = 0; } } else { const had = w.nav.built, seen = Math.abs(tx - p.x) + Math.abs(tz - p.z) < 1.5, gx = seen ? tx : Math.round(tx / 2) * 2, gz = seen ? tz : Math.round(tz / 2) * 2; { const f = w.nav.field(gx, gz, this.budget > 0 && !seen) ?? (this.budget > 0 && seen ? w.nav.field(gx, gz) : null); if (w.nav.built !== had) this.budget--; if (f && w.nav.step(f, q.x, q.z, this.out)) { ax = this.out.x; az = this.out.z; q.portal = this.out.portal; } else go = q.st === 'chase'; } } }
      if (q.portal && !far) { const o = w.opening(q.portal); if (o && !o.pass) { const off = Math.abs(o.axis === 'x' ? q.z - o.z : q.x - o.x), al = Math.abs(o.axis === 'x' ? q.x - o.x : q.z - o.z), fx = o.kind === 'fence' ? q.x : o.x, fz = o.kind === 'fence' ? q.z : o.z; if (off < .78 && al < o.w / 2 + .3) { q.st = o.climb ? 'climb' : 'bash'; q.t = 0; q.cool = .3; if (o.climb) { const s = Math.sign(o.axis === 'x' ? q.z - o.z : q.x - o.x) || 1, land = [.7, 1.1, 1.5].map(k => o.axis === 'x' ? [fx, o.z - s * k] : [o.x - s * k, fz]).find(c => !w.col.hit(c[0], c[1], .2)) ?? (o.axis === 'x' ? [fx, o.z - s * .7] : [o.x - s * .7, fz]); q.crossed = { x0: q.x, z0: q.z, x1: land[0], z1: land[1] }; q.yaw = Math.atan2(land[0] - q.x, land[1] - q.z); } go = false; } } }
      if (go) {
        let dx = ax - q.x, dz = az - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        if (!far) { const cx = (q.x / 1.5) | 0, cz = (q.z / 1.5) | 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.grid.get((cx + i) * 512 + cz + j) ?? []) if (o !== q) { const ex = q.x - o.x, ez = q.z - o.z, e = Math.hypot(ex, ez); if (e < .62 && e > .001) { const k = (.62 - e) * 2.4; dx += ex / e * k; dz += ez / e * k; } } }
        const lurch = .72 + .42 * Math.max(0, Math.sin(q.phase * 2 + q.seed * 6)), sp = want * lurch, m = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz); q.yaw += angDiff(q.yaw, a) * (1 - Math.exp(-(q.st === 'chase' ? 6 : 3) * dt)); const ox = q.x, oz = q.z;
        if (far) { const pt = w.nav.portalAt(q.x + dx / m * .5, q.z + dz / m * .5) || w.nav.portalAt(q.x + dx / m * want * dt, q.z + dz / m * want * dt); if (pt && !w.opening(pt)!.pass) { q.st = 'idle'; q.t = -4; } else if (w.nav.walkable(q.x + dx / m * want * dt, q.z + dz / m * want * dt)) { q.x += dx / m * want * dt; q.z += dz / m * want * dt; } else if (q.portal || !direct) { q.x = ax; q.z = az; } if (w.col.hit(q.x, q.z, .12)) { q.x = ox; q.z = oz; } } else [q.x, q.z] = w.col.move(q.x, q.z, dx / m * sp * dt, dz / m * sp * dt, .22); mv = Math.hypot(q.x - ox, q.z - oz) / Math.max(dt, 1e-4);
        if (q.st === 'hunt' && mv < .05 && q.t > 5) { q.st = 'idle'; q.t = 0; }
      } else if (q.st === 'chase' || q.st === 'hunt') q.yaw += angDiff(q.yaw, Math.atan2(tx - q.x, tz - q.z)) * (1 - Math.exp(-5 * dt));
    } else if (q.st === 'chase') q.yaw += angDiff(q.yaw, Math.atan2(tx - q.x, tz - q.z)) * (1 - Math.exp(-8 * dt));
    if (far) return; q.move = damp(q.move, mv, 8, dt); q.y = damp(q.y, w.col.height(q.x, q.z), 14, dt);
    if ((q.moan -= dt) < 0) { q.moan = (q.aware >= 1 ? 3 : 9) + this.r() * 16; if (dist < 22) h.sound('moan', q.x, q.z, q.aware >= 1 ? 1 : .6); }
    this.animate(q, dt, q.move);
  }
  /** Straight-line walk test on the navigation grid. */
  private open(w: World, x0: number, z0: number, x1: number, z1: number) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .4); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (!w.nav.walkable(x, z)) return false; const p = w.nav.portalAt(x, z); if (p && !w.opening(p)!.pass) return false; } return true; }
  private bash(q: Z, h: ZHost, far: boolean) {
    const o = h.world.opening(q.portal); if (!o || o.pass || o.climb || far) { q.st = q.aware >= 1 ? 'chase' : 'hunt'; q.t = 0; return; } q.yaw += angDiff(q.yaw, o.axis === 'x' ? (o.z > q.z ? 0 : Math.PI) : o.x > q.x ? Math.PI / 2 : -Math.PI / 2) * .15;
    if (q.cool <= 0) { q.cool = .95 + q.seed * .6; q.hit = true; const broke = h.world.batter(q.portal, (5 + this.r() * 6 + (this.cfg.speed === 'fast' ? 4 : 0)) * (this.cfg.strength ?? 1)); h.sound(broke ? (o.kind === 'window' ? 'glass' : 'wood') : 'bash', o.x, o.z, 1); this.noise(h, o.x, o.z, broke ? 16 : 9); }
    if (q.aware < 1 && q.t > 14) { q.st = 'idle'; q.t = 0; }
  }
  // ---------------------------------------------------------------- shamble, lunge, topple
  private animate(q: Z, dt: number, speed: number) {
    const R = q.rig, s = q.seed, chase = q.aware >= 1 && upright(q) ? 1 : 0, M = clamp(speed / .5, 0, 1), fast = clamp((speed - 1.6) / 1.2, 0, 1), A = .3 + fast * .45 + Math.min(.14, speed * .1), T = this.time + s * 40; q.phase += speed * dt * Math.PI / (2 * .84 * Math.sin(A)); const ph = q.phase, limp = s > .5 ? .5 : 1, side = s > .75 ? -1 : 1;
    const lying = clamp(Math.abs(q.tilt) * 1.4, 0, 1), up = 1 - lying;
    const leg = (hip: number, knee: number, foot: number, p2: number, sd: number) => { const drag = sd === side ? limp : 1, c = Math.cos(p2), sn = Math.sin(p2), sw = Math.max(0, c), hp = A * sn * M * drag, kn = (.5 + fast) * Math.pow(sw, 1.2) * M * drag + .12 + (1 - drag) * .12; R.set(hip, sd * (.12 + s * .1), -(hp + .06) * up - lying * (q.dir < 0 ? .04 + (sd > 0 ? s : 1 - s) * .3 : 0), sd * (.05 + lying * (.1 + s * .2))); R.set(knee, 0, (kn + .02) * up + lying * (q.dir < 0 ? .08 + (sd > 0 ? s : 1 - s) * .6 : (sd > 0 ? s : 1 - s) * .25), 0); R.set(foot, 0, ((hp + .06) - kn) * up * .8 + lying * .5, 0); };
    leg(B.lt, B.ls, B.lf, ph, 1); leg(B.rt, B.rs, B.rf, ph + Math.PI, -1);
    const sway = Math.sin(ph), wob = Math.sin(T * .9) * .06, lean = (.12 + s * .12 + chase * .1 + fast * .12) * up; let twist = 0, lunge = 0; if (q.st === 'attack') lunge = Math.sin(clamp(q.t / .95, 0, 1) * Math.PI); if (q.st === 'bash') lunge = Math.max(0, Math.sin((q.cool / (.95 + s * .6)) * Math.PI)) * .6; if (q.st === 'stagger') { const e = Math.sin(clamp(q.t / .55, 0, 1) * Math.PI); lunge = -e * .8; twist = e * .5 * (s > .5 ? 1 : -1); }
    R.set(B.pelvis, -sway * .16 * M, lean * .3 + lunge * .1, (Math.cos(ph) * .07 * M + wob) * up); R.set(B.spine, sway * .08 * M + twist * .4, lean * .4 + lunge * .22, -wob * .5); R.set(B.chest, sway * .14 * M + twist * .6, lean * .4 + lunge * .22, (s - .5) * .24 * up);
    const loll = (s - .5) * .9; R.set(B.head, Math.sin(T * .37) * .25 * (1 - chase) * up + lying * loll, (-lean * .7 + .28 * (1 - chase)) * up - chase * .12 - lunge * .3, loll * (.55 + .2 * Math.sin(T * .7)) * (chase ? .5 : 1));
    // arms hang until it wants you, then come up unevenly
    const reach = (chase * (.55 + .45 * clamp(speed + .4, 0, 1)) + Math.max(0, lunge) * .6) * up; for (const [u, f, hd, sd] of [[B.lua, B.lfa, B.lh, 1], [B.rua, B.rfa, B.rh, -1]] as const) { const o = sd > 0 ? s : 1 - s, sw = Math.sin(ph + (sd > 0 ? 0 : Math.PI)) * .2 * M * (1 - chase); R.set(u, 0, (sw - .06) * up - reach * (.75 + o * .6 + Math.sin(T * 1.7 + sd) * .07) - lying * (q.dir < 0 ? .2 : 2.2) * o, sd * (.08 + lying * (.4 + o * .8) - reach * .12)); R.set(f, 0, -(.12 + o * .3) * up - reach * (.35 - o * .2) - Math.max(0, lunge) * .3 - lying * o, 0); R.set(hd, 0, reach * .35 - .15, 0); }
    if (q.st === 'climb') { const k = clamp(q.t / 1.9, 0, 1), e = Math.sin(k * Math.PI); for (const [hh, nn, sd] of [[B.lt, B.ls, 0], [B.rt, B.rs, .25]] as const) { const l = clamp(Math.sin((k * 1.25 - sd) * Math.PI), 0, 1); R.set(hh, 0, -l * 1.5, 0); R.set(nn, 0, l * 1.7, 0); } R.set(B.spine, 0, .7 * e, 0); R.set(B.chest, 0, .4 * e, 0); }
    const yaw = q.yaw; R.solve({ x: q.x, y: q.y, z: q.z, yaw, lift: q.st === 'climb' ? Math.sin(clamp((q.t / 1.9 - .1) / .8, 0, 1) * Math.PI) * .6 : 0, tilt: q.tilt, scale: q.scale }, (1 << B.torch) | (1 << B.weapon));
  }
  save(): ZSave[] { return this.list.map(q => [+q.x.toFixed(2), +q.z.toFixed(2), +q.yaw.toFixed(2), q.st === 'dead' ? 0 : Math.max(1, Math.round(q.hp)), q.v, q.st === 'dead' ? q.dir : 0]); }
  load(l: ZSave[], cfg: ZSettings, h: ZHost) { this.clear(); this.cfg = cfg; for (const [x, z, yaw, hp, v, dir] of l) { const q = this.spawn(x, z, v % VARIANTS); q.yaw = yaw; q.y = h.world.col.height(x, z); if (hp <= 0) { q.st = 'dead'; q.dir = dir < 0 ? -1 : 1; q.tilt = q.dir; q.settled = true; q.hp = 0; this.animate(q, 0, 0); } else q.hp = hp; } }
  /** Old bodies are cleared away first so the street never fills without limit. */
  prune(max: number, px: number, pz: number) { const dead = this.list.filter(q => q.st === 'dead'); if (dead.length <= max) return []; dead.sort((a, b) => D2(b, px, pz) - D2(a, px, pz)); const gone = dead.slice(0, dead.length - max); this.list = this.list.filter(q => !gone.includes(q)); return gone; }
}
