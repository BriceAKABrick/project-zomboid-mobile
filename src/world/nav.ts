import type { Collision } from './collision';
import { WORLD_D, WORLD_W } from '../data/neighborhood';
/**
 * Half-metre navigation grid with flow fields. One field serves every zombie heading for the same place, so a crowd
 * costs no more to steer than a single walker. Doors and windows are portals: passable, but at a price.
 */
export const NX = WORLD_W * 2 + 1, NZ = WORLD_D * 2 + 1, MAXD = 200;
export interface Portal { kind: 'door' | 'window' | 'built'; id: string; cost: () => number }
interface Field { key: number; dist: Uint16Array; stamp: number; ver: number }
const node = (v: number) => Math.round(v * 2);

export class Nav {
  walk = new Uint8Array(NX * NZ); portal = new Uint16Array(NX * NZ); portals: Portal[] = [{ kind: 'door', id: '', cost: () => 0 }]; private fields: Field[] = []; private clock = 0; private version = 0; private buckets: number[][] = Array.from({ length: 64 }, () => []); built = 0;
  constructor(private col: Collision) {}
  /** Call while door and window colliders are switched off. */
  bake(x0 = 0, z0 = 0, x1 = NX, z1 = NZ, r = .22) { for (let j = Math.max(0, Math.floor(z0 * 2)); j < Math.min(NZ, Math.ceil(z1 * 2) + 1); j++) for (let i = Math.max(0, Math.floor(x0 * 2)); i < Math.min(NX, Math.ceil(x1 * 2) + 1); i++) this.walk[j * NX + i] = this.col.hit(i / 2, j / 2, r) ? 0 : 1; }
  addPortal(p: Portal, axis: 'x' | 'z', x: number, z: number, w: number, ends = false): number { const id = this.portals.push(p) - 1; this.stamp(id, axis, x, z, w, ends); return id; }
  stamp(id: number, axis: 'x' | 'z', x: number, z: number, w: number, ends: boolean) { const c = axis === 'x' ? x : z, m = ends ? -.02 : .12; for (let k = Math.ceil((c - w / 2 + m) * 2); k <= (c + w / 2 - m) * 2; k++) { const i = axis === 'x' ? k : node(x), j = axis === 'x' ? node(z) : k, n = j * NX + i; if (ends && this.portal[n]) continue; this.portal[n] = id; } }
  /** A built piece is gone: free the cells it priced. Neighbours that shared an end are stamped again by the caller. */
  dropPortal(id: number) { for (let i = 0; i < this.portal.length; i++) if (this.portal[i] === id) this.portal[i] = 0; this.portals[id].cost = () => 0; }
  /** Something opened, closed or broke: paths must be priced again. */
  dirty() { this.version++; }
  private near(x: number, z: number): number { const i = node(x), j = node(z); let best = -1, bd = 1e9; for (let r = 0; r <= 4 && best < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const X = i + a, Z = j + b; if (X < 0 || Z < 0 || X >= NX || Z >= NZ || !this.walk[Z * NX + X]) continue; const d = (X / 2 - x) ** 2 + (Z / 2 - z) ** 2; if (d < bd) { bd = d; best = Z * NX + X; } } return best; }
  /** Distances to a goal, reused while the goal stays in the same cell and nothing changed. Building one costs milliseconds, so when `may` is false the answer is the freshest field that leads somewhere close by, or nothing. */
  field(x: number, z: number, may = true): Uint16Array | null {
    const key = this.near(x, z); if (key < 0) return null; if (!may && !this.fields.some(q => q.key === key && q.ver === this.version)) { let best: Field | null = null, bs = 9; for (const q of this.fields) { const d = Math.hypot((q.key % NX) / 2 - x, ((q.key / NX) | 0) / 2 - z), s = d + (q.ver === this.version ? 0 : 1.5); if (d < 4.5 && s < bs) { bs = s; best = q; } } if (best) best.stamp = ++this.clock; return best?.dist ?? null; } this.clock++; let f = this.fields.find(q => q.key === key && q.ver === this.version); if (f) { f.stamp = this.clock; return f.dist; }
    if (this.fields.length < 10) { f = { key, dist: new Uint16Array(NX * NZ), stamp: 0, ver: 0 }; this.fields.push(f); } else f = this.fields.reduce((a, b) => (a.stamp < b.stamp ? a : b));
    f.key = key; f.ver = this.version; f.stamp = this.clock; this.flood(key, f.dist); this.built++; return f.dist;
  }
  private flood(goal: number, D: Uint16Array) { // Dial's algorithm: small integer costs, so buckets beat a heap
    D.fill(65535); const B = this.buckets; for (const b of B) b.length = 0; D[goal] = 0; B[0].push(goal); const cost = this.portals.map(p => p.cost()); let left = 1;
    for (let d = 0; left > 0 && d < MAXD * 2; d++) { const b = B[d & 63]; while (b.length) { const n = b.pop()!; left--; if (D[n] !== d) continue; const x = n % NX, z = (n / NX) | 0;
      for (let k = 0; k < 8; k++) { const a = DX[k], c = DZ[k], X = x + a, Z = z + c; if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue; const m = Z * NX + X; if (!this.walk[m]) continue; const pm = this.portal[m]; if (k > 3 && (!this.walk[z * NX + X] || !this.walk[Z * NX + x] || pm || this.portal[n])) continue; const e = d + (k > 3 ? 3 : 2) + (pm && pm !== this.portal[n] ? Math.min(56, cost[pm]) : 0); if (e < D[m]) { D[m] = e; B[e & 63].push(m); left++; } } } }
  }
  dist(D: Uint16Array, x: number, z: number) { const n = this.near(x, z); return n < 0 ? 65535 : D[n]; }
  /** Next point to walk to, plus the opening standing in the way if there is one. */
  step(D: Uint16Array, x: number, z: number, out: { x: number; z: number; portal: number }): boolean {
    let n = this.near(x, z); if (n < 0 || D[n] === 65535) return false; out.portal = this.portal[n];
    for (let s = 0; s < 2; s++) { const i = n % NX, j = (n / NX) | 0; let b = n, bd = D[n]; for (let k = 0; k < 8; k++) { const X = i + DX[k], Z = j + DZ[k]; if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue; const m = Z * NX + X; if (!this.walk[m] || D[m] >= bd || (k > 3 && (!this.walk[j * NX + X] || !this.walk[Z * NX + i] || this.portal[m] || this.portal[n]))) continue; b = m; bd = D[m]; } if (b === n) break; n = b; if (this.portal[n]) { out.portal = this.portal[n]; break; } }
    out.x = (n % NX) / 2; out.z = ((n / NX) | 0) / 2; return true;
  }
  portalAt(x: number, z: number) { return this.portal[node(z) * NX + node(x)] ?? 0; }
  walkable(x: number, z: number) { const i = node(x), j = node(z); return i >= 0 && j >= 0 && i < NX && j < NZ && this.walk[j * NX + i] === 1; }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
