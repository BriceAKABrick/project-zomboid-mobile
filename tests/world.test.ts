// Headless checks on the generated world: runs the real collision, sight and save code without a browser.
import { World } from '../src/world/world';
import { Player, RADIUS } from '../src/entities/player';
import { actionsNear } from '../src/world/interact';
import { SPAWN, WORLD_D, WORLD_W } from '../src/data/neighborhood';
import { migrate, SAVE_VERSION } from '../src/save/save';
import { Environment } from '../src/world/sky';

let fail = 0, n = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { fail++; console.log('  FAIL ' + m); } };
const G = .25;
/** Every place a survivor-sized circle can walk to from (x,z). */
function flood(w: World, x: number, z: number) { const W = Math.ceil(WORLD_W / G), seen = new Set<number>(), q = [[Math.round(x / G), Math.round(z / G)]]; seen.add(q[0][1] * W + q[0][0]); while (q.length) { const [i, j] = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = i + a, Z = j + b, k = Z * W + X; if (X < 0 || Z < 0 || X >= W || Z * G >= WORLD_D || seen.has(k) || w.col.hit(X * G, Z * G, RADIUS)) continue; seen.add(k); q.push([X, Z]); } } return { has: (px: number, pz: number) => seen.has(Math.round(pz / G) * W + Math.round(px / G)), size: seen.size }; }

const w = new World(null, 1993), w2 = new World(null, 1993);
ok(JSON.stringify(w.serialize()) === JSON.stringify(w2.serialize()) && w.col.list.length === w2.col.list.length, 'world generation is deterministic');
const h1 = w.buildings.find(b => b.def.id === SPAWN.house)!, sx = h1.wx(SPAWN.x), sz = h1.wz(SPAWN.z);
ok(!w.col.hit(sx, sz, RADIUS), 'spawn point is clear');
const start = JSON.stringify(w.serialize());
for (const d of w.doors.values()) w.setDoor(d, true);
const f = flood(w, sx, sz); ok(f.has(24, 37) || f.has(24, 38), 'street is reachable from the spawn bedroom');
for (const b of w.buildings) {
  const free = new Map<string, number>(), tot = new Map<string, number>();
  for (let z = b.def.z + G; z < b.def.z + b.D; z += G) for (let x = b.def.x + G; x < b.def.x + b.W; x += G) { const r = b.roomAt(x, z); if (!w.col.hit(x, z, RADIUS)) tot.set(r, (tot.get(r) ?? 0) + 1); if (f.has(x, z)) free.set(r, (free.get(r) ?? 0) + 1); }
  for (const [k, r] of b.rooms) { ok((free.get(k) ?? 0) >= 6, `${b.def.id} ${r.name} can be walked into (${free.get(k) ?? 0} of ${tot.get(k) ?? 0} spots)`); ok(b.switches.some(s => s.room === k), `${b.def.id} ${r.name} has a light switch`); }
  for (const d of b.doors) if (d.kind !== 'int') { const o = -d.swing, q = d.axis === 'x' ? [d.x, d.z + o * .9] : [d.x + o * .9, d.z]; ok(!w.col.hit(q[0], q[1], RADIUS), `${b.def.id} ${d.kind} door is not blocked outside`); }
}
w.restore(JSON.parse(start)); ok(JSON.stringify(w.serialize()) === start, 'world state survives a save and restore');
// closed doors hold; every house can be entered from the street one way or another
const f2 = flood(w, 24, 37.5); for (const b of w.buildings) { const inr = [...b.rooms.values()].some(r => f2.has((r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2)); ok(!inr, `${b.def.id} is sealed while its doors are shut`); const way = b.doors.some(d => d.kind !== 'int' && !d.locked) || b.windows.some(v => v.state !== 'boarded'); ok(way, `${b.def.id} has a way in`); }
// climbing through a window really lands you inside
{ let done = 0, tried = 0; const sound = new Proxy({}, { get: () => () => {} }) as never; for (const v of w.windows.values()) { if (v.state === 'boarded') continue; tried++; v.state = 'open'; const p = new Player(), out = v.out; p.x = v.axis === 'x' ? v.x : v.x + out * .6; p.z = v.axis === 'x' ? v.z + out * .6 : v.z; p.yaw = Math.atan2(v.x - p.x, v.z - p.z); const c = { world: w, player: p, sound, say() {}, buzz() {}, changed() {}, bag() {}, cook() {}, session: { over: false, asleep: false, near: () => [], dryTap: false, drive: { car: null, garage: { near: () => null }, pumpAt: () => null }, make: { hearth: () => null, placing: null, heat: false, canBoard: () => false, have: () => 0, tool: () => null, nearBuilt: () => [], canForage: false, bare: true }, noise() {}, horde: { list: [] }, inv: [], body: { s: { tired: 0, thirst: 0 }, wound() {} } } as never }; const a = actionsNear(c).find(q => q.key === v.id && q.label === 'Climb'); if (!a) continue; a.run(); for (let i = 0; i < 40; i++) p.update(.033, [0, 0], w); if (w.buildingAt(p.x, p.z) && !w.col.hit(p.x, p.z, .2)) done++; } console.log(`  windows you can climb in through: ${done} of ${tried}`); ok(done > tried * .4, 'plenty of windows are usable entrances'); w.restore(JSON.parse(start)); }
// nobody walks through walls: push in random directions for a while and never end up inside something
{ let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const p = new Player(); p.x = 24; p.z = 37.5; let stuck = 0, crossed = 0, run = true, d: [number, number] = [1, 0]; for (let i = 0; i < 24000; i++) { if (i % 45 === 0) { const a = r() * 6.28; d = [Math.sin(a), Math.cos(a)]; run = r() < .6; } p.run = run; const was = w.buildingAt(p.x, p.z); p.update(1 / 30, d, w); if (w.col.hit(p.x, p.z, RADIUS - .03)) { if (!stuck) console.log('  first overlap at', p.x.toFixed(2), p.z.toFixed(2)); stuck++; } if (!was && w.buildingAt(p.x, p.z)) crossed++; } ok(stuck < 24, `survivor stays out of solid objects (${stuck} bad frames of 24000)`); ok(crossed === 0, `never passes through a closed house (${crossed})`); }
{ const v = new Float32Array(720); w.col.visibility(sx, sz, v); const i = Math.floor(720 * .5); ok(v[i] < 4, `bedroom wall blocks sight (${v[i].toFixed(2)} m)`); }
{ const e = new Environment(3); e.dayLengthMin = 1; const k = new Set<string>(); for (let i = 0; i < 60 * 60 * 8; i++) { e.update(1 / 60, true); k.add(e.s.weather); const s = e.sky(); if (![...s.sky, ...s.sunCol, ...s.sunDir, ...s.fogCol].every(Number.isFinite)) { ok(false, 'sky stays finite'); break; } } ok(k.size === 5, `all five weathers occur over 8 days (${[...k].join(', ')})`); ok(e.day === 9 || e.day === 8, 'calendar advances'); }
ok(migrate({ version: 99 }) === null && migrate({}) === null && migrate({ version: SAVE_VERSION })?.version === SAVE_VERSION, 'save versions are checked');
console.log(`${n - fail} of ${n} world checks passed`); if (fail) throw new Error(`${fail} failed`);
