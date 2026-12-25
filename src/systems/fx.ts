import { Cat, L, MeshBuilder, type Rect } from '../render/mesh';
import { Mesh, type GL } from '../render/gl';
import { iconSlot } from '../art/icons';
import type { World } from '../world/world';
/** Blood on the ground, spray in the air, and things people drop. */
export type Stain = [number, number, number, number, number]; // x z size quadrant yaw
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; s: number; c: number; glow: number }
export class Fx {
  stains: Stain[] = []; private bits: Bit[] = []; ground: Mesh | null; private air: Mesh | null; private dirty = true; light: { x: number; y: number; z: number; t: number } | null = null; private airOn = false;
  constructor(gl: GL | null, private w: World) { this.ground = gl ? new Mesh(gl, undefined, true) : null; this.air = gl ? new Mesh(gl, undefined, true) : null; }
  clear() { this.stains = []; this.bits = []; this.dirty = true; }
  stain(x: number, z: number, s: number, smear = false) { this.stains.push([+x.toFixed(2), +z.toFixed(2), +s.toFixed(2), smear ? 1 : 0, Math.floor(Math.random() * 360)]); if (this.stains.length > 220) this.stains.shift(); this.dirty = true; }
  spray(x: number, y: number, z: number, dx: number, dz: number, n: number) { for (let i = 0; i < n; i++) this.bits.push({ x, y, z, vx: dx * (1 + Math.random() * 2.6) + (Math.random() - .5) * 1.6, vy: .6 + Math.random() * 2, vz: dz * (1 + Math.random() * 2.6) + (Math.random() - .5) * 1.6, t: .8, s: .035 + Math.random() * .055, c: [0x6a1812, 0x54120e, 0x7e2018][i % 3], glow: 0 }); if (Math.random() < .6) this.stain(x + dx * .7 + (Math.random() - .5) * .4, z + dz * .7 + (Math.random() - .5) * .4, .35 + Math.random() * .4); }
  splinters(x: number, y: number, z: number, glass: boolean) { for (let i = 0; i < 16; i++) this.bits.push({ x: x + (Math.random() - .5) * .7, y: y + (Math.random() - .5) * .8, z: z + (Math.random() - .5) * .7, vx: (Math.random() - .5) * 3, vy: Math.random() * 2, vz: (Math.random() - .5) * 3, t: .9, s: .04 + Math.random() * .05, c: glass ? 0xb8d0d4 : 0xa88458, glow: glass ? .15 : 0 }); }
  muzzle(x: number, y: number, z: number, dx: number, dz: number, range: number) { this.light = { x: x + dx * 1.5, y, z: z + dz * 1.5, t: .07 }; for (let i = 0; i < 9; i++) this.bits.push({ x: x + dx * (.7 + i * .05), y, z: z + dz * (.7 + i * .05), vx: dx * 3, vy: .3, vz: dz * 3, t: .06, s: .16 - i * .012, c: 0xffe0a0, glow: 1 }); for (let i = 1; i < range * 1.6; i++) if (Math.random() < .55) this.bits.push({ x: x + dx * i * .6, y, z: z + dz * i * .6, vx: 0, vy: 0, vz: 0, t: .05, s: .05, c: 0xffd890, glow: .8 }); }
  touch() { this.dirty = true; }
  update(dt: number, piles: { x: number; z: number; items: { id: string }[] | null }[]) {
    if (this.light && (this.light.t -= dt) <= 0) this.light = null;
    if (this.dirty && this.ground) { this.dirty = false; const b = new MeshBuilder(); b.cat = Cat.Decal;
      this.stains.forEach(([x, z, s, q, yaw], i) => { b.interior = !!this.w.buildingAt(x, z); b.at(x, this.w.col.height(x, z) + .03 + (i % 40) * .0005, z, yaw, () => b.top(-s, -s, s, s, 0, L.decalB, (q ? [64, 0, 128, 64] : [0, 0, 64, 64]) as Rect)); });
      for (const p of piles) (p.items ?? []).slice(0, 7).forEach((it, i) => { const s = iconSlot(it.id), a = i * 2.4, r = i ? .22 + (i % 3) * .07 : 0, X = p.x + Math.cos(a) * r, Z = p.z + Math.sin(a) * r; b.interior = !!this.w.buildingAt(X, Z); b.at(X, this.w.col.height(X, Z) + .055 + i * .004, Z, 45 + (i * 53) % 40 - 20, () => b.top(-.24, -.24, .24, .24, 0, L.items0 + s.page, [s.x, s.y, s.x + 24, s.y + 24])); }); this.ground.set(b); }
    if (this.bits.length || this.airOn) { for (const p of this.bits) { p.t -= dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const h = this.w.col.height(p.x, p.z) + .03; if (p.y < h) { p.y = h; p.vx = p.vy = p.vz = 0; } } this.bits = this.bits.filter(p => p.t > 0); this.airOn = this.bits.length > 0; if (this.air) { const b = new MeshBuilder(); b.cat = Cat.Decal; for (const p of this.bits) { b.interior = !!this.w.buildingAt(p.x, p.z); b.card(p.x, p.y, p.z, p.s, p.s, L.plain, [0, 0, 8, 8], [0, 1, 0], { tint: p.c, glow: p.glow }); } this.air.set(b); } }
  }
  get meshes(): Mesh[] { return [this.ground, this.air].filter((m): m is Mesh => !!m); }
}
