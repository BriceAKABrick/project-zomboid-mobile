import type { Axis } from './building';
/** Static oriented boxes in a spatial hash, a per-cell-edge sight grid, and a walkable height map. */
export interface Collider { x: number; z: number; hx: number; hz: number; c: number; s: number; h: number; on: boolean; hop: boolean }
const CELL = 2, EDGE = 1.6;
export const SIGHT_RAYS = 720;

export class Collision {
  list: Collider[] = []; private hash = new Map<number, number[]>(); private floors: [number, number, number, number, number][] = [];
  private ex: Uint8Array; private ez: Uint8Array; // walls on x-lines (constant x) / z-lines (constant z)
  roads: [number, number, number, number][] = [];
  constructor(public W: number, public D: number) { this.ex = new Uint8Array((W + 1) * (D + 1)); this.ez = new Uint8Array((W + 1) * (D + 1)); }
  private key(i: number, j: number) { return i * 4096 + j; }
  obb(x: number, z: number, hx: number, hz: number, yaw: number, h: number, hop = false): number {
    const c = Math.cos(yaw), s = Math.sin(yaw), id = this.list.length;
    this.list.push({ x, z, hx, hz, c, s, h, on: true, hop });
    const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
    for (let i = Math.floor((x - ex) / CELL); i <= Math.floor((x + ex) / CELL); i++) for (let j = Math.floor((z - ez) / CELL); j <= Math.floor((z + ez) / CELL); j++) { const k = this.key(i, j), a = this.hash.get(k); if (a) a.push(id); else this.hash.set(k, [id]); }
    return id;
  }
  box(x0: number, z0: number, x1: number, z1: number, h: number, hop = false) { return this.obb((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0, h, hop); }
  enable(id: number, on: boolean) { if (this.list[id]) this.list[id].on = on; }
  private *near(x: number, z: number, r: number) {
    const seen = new Set<number>();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const id of this.hash.get(this.key(i, j)) ?? []) if (!seen.has(id)) { seen.add(id); const c = this.list[id]; if (c.on) yield c; }
  }
  /** Signed penetration of a circle into a collider; null when apart. */
  private static push(c: Collider, x: number, z: number, r: number): [number, number] | null {
    const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
    const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
    let nx = lx - qx, nz = lz - qz; const d2 = nx * nx + nz * nz;
    if (d2 >= r * r) return null;
    let k: number;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); k = (r - d) / d; nx *= k; nz *= k; }
    else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { nx = (Math.sign(lx) || 1) * (px + r); nz = 0; } else { nx = 0; nz = (Math.sign(lz) || 1) * (pz + r); } }
    return [nx * c.c + nz * c.s, -nx * c.s + nz * c.c];
  }
  hit(x: number, z: number, r: number): boolean { for (const c of this.near(x, z, r)) if (Collision.push(c, x, z, r)) return true; return x < EDGE || z < EDGE || x > this.W - EDGE || z > this.D - EDGE; }
  /** Something a car cannot drive over: taller than a hedge. */
  stops(x: number, z: number, r: number): boolean { for (const c of this.near(x, z, r)) if (c.h > .86 && Collision.push(c, x, z, r)) return true; return x < EDGE || z < EDGE || x > this.W - EDGE || z > this.D - EDGE; }
  /** Anything above waist height standing between two points. */
  tall(x0: number, z0: number, x1: number, z1: number) { for (let i = 0; i <= 6; i++) { const x = x0 + (x1 - x0) * i / 6, z = z0 + (z1 - z0) * i / 6; for (const c of this.near(x, z, .1)) if (c.h > 1.2 && Collision.push(c, x, z, .1)) return true; } return false; }
  /** Moves a circle and slides it along whatever it touches. */
  move(x: number, z: number, dx: number, dz: number, r: number): [number, number] {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5)));
    for (let i = 0; i < n; i++) {
      const bx = x, bz = z; x += dx / n; z += dz / n;
      for (let k = 0; k < 4; k++) { let any = false; for (const c of this.near(x, z, r)) { const p = Collision.push(c, x, z, r); if (p) { x += p[0]; z += p[1]; any = true; } } if (!any) break; }
      x = Math.max(EDGE, Math.min(this.W - EDGE, x)); z = Math.max(EDGE, Math.min(this.D - EDGE, z));
      // wedged between two solids: stay where we were rather than sink into one of them
      for (const c of this.near(x, z, r - .015)) if (Collision.push(c, x, z, r - .015)) { x = bx; z = bz; break; }
    }
    return [x, z];
  }
  /** Low fence the survivor is facing, with the landing spot beyond it. */
  hopTarget(x: number, z: number, fx: number, fz: number): { x: number; z: number } | null {
    for (const c of this.near(x, z, 0.9)) if (c.hop) {
      const alongX = c.hx > c.hz, d = alongX ? c.z - z : c.x - x, f = alongX ? fz : fx;
      if (Math.abs(d) > 0.75 || Math.sign(d) !== Math.sign(f) || Math.abs(f) < 0.45) continue;
      if (alongX ? Math.abs(x - c.x) > c.hx : Math.abs(z - c.z) > c.hz) continue;
      const tx = alongX ? x : c.x + Math.sign(d) * 0.6, tz = alongX ? c.z + Math.sign(d) * 0.6 : z;
      if (!this.hit(tx, tz, 0.26)) return { x: tx, z: tz };
    }
    return null;
  }
  floor(x0: number, z0: number, x1: number, z1: number, h: number) { this.floors.push([x0, z0, x1, z1, h]); }
  height(x: number, z: number): number {
    let h = 0; for (const r of this.roads) if (x > r[0] && z > r[1] && x < r[2] && z < r[3]) h = -0.1;
    for (const f of this.floors) if (x > f[0] && z > f[1] && x < f[2] && z < f[3]) h = Math.max(h, f[4]);
    return h;
  }
  // ---- line of sight
  edge(axis: Axis, line: number, p: number, v: number) { (axis === 'x' ? this.ez : this.ex)[axis === 'x' ? Math.round(line) * (this.W + 1) + Math.round(p) : Math.round(p) * (this.W + 1) + Math.round(line)] = v; }
  sight(axis: Axis, x: number, z: number, w: number, blocked: boolean) {
    const c = axis === 'x' ? x : z, line = axis === 'x' ? z : x;
    for (let p = Math.floor(c - w / 2 + 0.01); p <= Math.floor(c + w / 2 - 0.01); p++) this.edge(axis, line, p, blocked ? 1 : 0);
  }
  /** Can something at a see something at b? Glass is transparent; walls, shut doors and tall fences are not. */
  los(x0: number, z0: number, x1: number, z1: number): boolean {
    const W = this.W + 1, L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-4) return true; const dx = (x1 - x0) / L || 1e-6, dz = (z1 - z0) / L || 1e-6; let ix = Math.floor(x0), iz = Math.floor(z0); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    let tx = (dx > 0 ? ix + 1 - x0 : x0 - ix) / Math.abs(dx), tz = (dz > 0 ? iz + 1 - z0 : z0 - iz) / Math.abs(dz); const ddx = 1 / Math.abs(dx), ddz = 1 / Math.abs(dz);
    for (;;) { if (tx < tz) { if (tx >= L) return true; const l = dx > 0 ? ix + 1 : ix; if (l >= 0 && l < W && iz >= 0 && iz < this.D && this.ex[iz * W + l]) return false; ix += sx; tx += ddx; } else { if (tz >= L) return true; const l = dz > 0 ? iz + 1 : iz; if (l >= 0 && l <= this.D && ix >= 0 && ix < this.W && this.ez[l * W + ix]) return false; iz += sz; tz += ddz; } }
  }
  /** Distance to the first wall for every direction around a point: feeds the flashlight and the sight shader. */
  visibility(px: number, pz: number, out: Float32Array, max = 34) {
    const W = this.W + 1, n = out.length;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * Math.PI * 2, dx = Math.cos(a) || 1e-6, dz = Math.sin(a) || 1e-6;
      let ix = Math.floor(px), iz = Math.floor(pz); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
      let tx = (dx > 0 ? ix + 1 - px : px - ix) / Math.abs(dx), tz = (dz > 0 ? iz + 1 - pz : pz - iz) / Math.abs(dz);
      const ddx = 1 / Math.abs(dx), ddz = 1 / Math.abs(dz); let d = max;
      for (;;) {
        if (tx < tz) { if (tx > max) break; const line = dx > 0 ? ix + 1 : ix; if (line >= 0 && line < W && iz >= 0 && iz < this.D && this.ex[iz * W + line]) { d = tx; break; } ix += sx; tx += ddx; }
        else { if (tz > max) break; const line = dz > 0 ? iz + 1 : iz; if (line >= 0 && line <= this.D && ix >= 0 && ix < this.W && this.ez[line * W + ix]) { d = tz; break; } iz += sz; tz += ddz; }
      }
      out[i] = d;
    }
  }
}
