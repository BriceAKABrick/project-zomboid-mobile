import { CONTAINER_NAME, ITEMS, LOOT, type ItemDef } from '../data/items';
import { rng, type Rng } from '../core/math';

/** One stack or one object. c = condition 0..1, a = rounds loaded, u = uses left, f = freshness 1..0 for food that spoils, k = which car a key fits, tag = a name of its own. */
export interface Item { id: string; n: number; c?: number; a?: number; u?: number; f?: number; k?: number; tag?: string }
export const def = (i: Item): ItemDef => ITEMS[i.id];
export function make(id: string, n = 1, r: Rng = Math.random): Item { const d = ITEMS[id], i: Item = { id, n: d.stack ? n : 1 }; if (d.weapon) i.c = Math.round((.45 + r() * .55) * 100) / 100; if (d.weapon?.gun) i.a = Math.floor(r() * (d.weapon.gun.mag + 1)); if (d.uses) i.u = d.refill || d.can ? Math.floor(r() * (d.uses + 1)) : Math.max(1, Math.ceil(r() * d.uses)); return i; }
export const weigh = (i: Item) => { const d = def(i); return d.kg * i.n + (d.refill ? (i.u ?? 0) * .22 : d.can ? (i.u ?? 0) * .74 : 0) + (i.a ?? 0) * .015; };
export const total = (l: Item[]) => l.reduce((s, i) => s + weigh(i), 0);
/** Adds to a list, merging stacks. */
export function add(list: Item[], it: Item) {
  const d = def(it); if (d.stack) for (const o of list) if (o.id === it.id && o.n < d.stack) { const k = Math.min(it.n, d.stack - o.n); o.n += k; it.n -= k; if (it.n <= 0) return; }
  if (it.n > 0) list.push(it);
}
export function take(list: Item[], it: Item, n = it.n): Item { if (n >= it.n) { const k = list.indexOf(it); if (k >= 0) list.splice(k, 1); return it; } it.n -= n; return { ...it, n }; }
export function count(list: Item[], id: string) { return list.reduce((s, i) => s + (i.id === id ? i.n : 0), 0); }
export function spend(list: Item[], id: string, n: number) { for (const i of [...list]) if (i.id === id && n > 0) { const k = Math.min(n, i.n); i.n -= k; n -= k; if (i.n <= 0) list.splice(list.indexOf(i), 1); } }
/** Makes an item as if new: full uses, sound condition. */
export function fresh_(id: string, n = 1, c = 1): Item { const i = make(id, n), d = ITEMS[id]; if (d.weapon) i.c = c; if (d.uses) i.u = d.uses; return i; }
export function label(i: Item) { const d = def(i); if (d.refill && !i.u) return 'Empty bottle'; if (d.can && !i.u) return 'Empty gas can'; if (i.tag) return i.tag; if (d.keep && i.f !== undefined) { if (i.f <= 0) return `Rotten ${d.name.toLowerCase()}`; if (i.f < .3) return `${d.name}, stale`; } return d.name; }
export const rotten = (i: Item) => !!def(i).keep && (i.f ?? 1) <= 0;

export interface Container { id: string; kind: string; x: number; z: number; cap: number; items: Item[] | null; /** changed since it was generated, so it must be saved */ touched?: boolean; room?: string }
export const containerName = (c: Container) => CONTAINER_NAME[c.kind] ?? 'Container';
const CAP: Record<string, number> = { wardrobe: 40, fridge: 40, shed: 60, trunk: 50, floor: 999, corpse: 25, crate: 50, mailbox: 4, nightstand: 8, mirror: 5, gondola: 45, gondolaT: 45, cooler: 60, pallet: 80, dumpster: 90, lumber: 90, toolrack: 40, autoshelf: 60, armory: 60, locker: 30, register: 15 };
export const capOf = (kind: string) => CAP[kind] ?? 20;
/** Contents are decided by the world seed and the container id, the first time anybody looks. */
export function open(c: Container, seed: number, rarity = 1): Item[] {
  if (c.items) return c.items; c.items = []; const t = LOOT[c.kind]; if (!t) return c.items;
  let h = seed; for (const ch of c.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; const r = rng(h); r();
  if (r() < t.empty) return c.items; const n = Math.round((t.n[0] + r() * (t.n[1] - t.n[0])) * rarity), sum = t.rows.reduce((s, q) => s + q[1], 0);
  for (let i = 0; i < n; i++) { let k = r() * sum; const row = t.rows.find(q => (k -= q[1]) <= 0) ?? t.rows[0], lo = row[2] ?? 1, hi = row[3] ?? lo; if (!ITEMS[row[0]].stack && !['Food', 'Drink'].includes(ITEMS[row[0]].cat) && c.items.some(o => o.id === row[0])) continue; const m = lo + Math.floor(r() * (hi - lo + 1)); if (ITEMS[row[0]].stack) add(c.items, make(row[0], m, r)); else for (let j = 0; j < Math.min(m, 4); j++) add(c.items, make(row[0], 1, r)); }
  return c.items;
}
