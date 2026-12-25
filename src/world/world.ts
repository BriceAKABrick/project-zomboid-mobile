import { Cat, F, L, MeshBuilder, type Rect } from '../render/mesh';
import { Mesh, type GL } from '../render/gl';
import type { BuildingView, Light } from '../render/renderer';
import { Building, BASE, doorHP, type Door, type Fixture, type Piece, type Switch_, type Window_ } from './building';
import { Collision, SIGHT_RAYS } from './collision';
import { Nav, type Portal } from './nav';
import { Built, type StructureSave } from './built';
import { BUSHES, CARS, CROSS, DECALS, DRIVES, FENCES, HEDGES, HOUSES, PROPS, LOTS, OLD_W, RING, ROAD, TOWN_CARS, TOWN_FENCES, TOWN_PROPS, TOWN_TREES, TREES, WORLD_D, WORLD_W } from '../data/neighborhood';
import { OUTDOOR, broadleaf, bush, car, conifer, deadTree, hedge, tuft } from '../art/outdoor';
import { FURNITURE, shade } from '../art/furniture';
import { Garage, type VehicleSave } from '../systems/vehicles';
import { SIGN } from '../art/textures';
import { clamp, damp, rng, vnoise, type Rng } from '../core/math';

const CH = 16, CX = Math.ceil(WORLD_W / CH), CZ = Math.ceil(WORLD_D / CH);
export type Surface = 'grass' | 'hard' | 'wood' | 'carpet' | 'leaves' | 'tile';
export interface WorldState { doors: Record<string, [0 | 1, 0 | 1, number?, number?, number?, number?]>; windows: Record<string, [Window_['state'], 0 | 1, number?, number?, number?, number?, (0 | 1)?]>; lights: Record<string, 0 | 1>; /** pieces that are not where the plan put them: x, z, yaw, gone */ furn?: Record<string, [number, number, number, 0 | 1]>; built?: StructureSave[]; cars?: VehicleSave[] }

/** A gap something could come through. `pass`: walk through now. `climb`: get over it. Otherwise it has to be broken. */
export interface Gap { kind: 'door' | 'window' | 'fence'; axis: 'x' | 'z'; x: number; z: number; w: number; pass: boolean; climb: boolean }
/** Everything that exists in the county: static scenery, houses, and the state of every opening and lamp. */
export class World {
  col = new Collision(WORLD_W, WORLD_D); buildings: Building[] = []; chunks: Mesh[] = []; views: BuildingView[] = [];
  vis = new Float32Array(SIGHT_RAYS).fill(99); private cb: MeshBuilder[] = []; private moving = new Set<number>(); private streetLamps: Light[] = [];
  doors = new Map<string, Door>(); windows = new Map<string, Window_>(); switches = new Map<string, Switch_>();
  private initial!: WorldState; nav: Nav; private gaps: ({ gap: () => Gap; hit: (d: number) => boolean } | null)[] = [null]; soft = new Set<number>(); built!: Built; private restyle = new Set<number>(); stores: Fixture[] = []; private hops: { col: number; axis: 'x' | 'z'; x: number; z: number; w: number }[] = []; onChange: () => void = () => {}; /** the county grid; each building also has its own `live` */ grid = true; /** hazard lights outlast their batteries by a couple of days at most */ blink = true; garage!: Garage; private weeds: Mesh[] = []; private rooted = 0;

  constructor(private gl: GL | null, public seed: number) {
    for (let i = 0; i < CX * CZ; i++) this.cb.push(new MeshBuilder());
    this.col.roads.push([-1, ROAD.z0, WORLD_W + 1, ROAD.z1], [CROSS.x0, -1, CROSS.x1, WORLD_D + 1]);
    HOUSES.forEach((h, i) => this.buildings.push(new Building(i, h, this.col)));
    const r = rng(seed);
    this.ground(r); this.scenery(r); this.woods(r); this.undergrowth(r); this.town();
    for (const b of this.buildings) { b.doors.forEach(d => this.doors.set(d.id, d)); b.windows.forEach(w => this.windows.set(w.id, w)); b.switches.forEach(s => this.switches.set(s.id, s)); }
    this.nav = new Nav(this.col); this.bakeNav(); this.built = new Built(this); for (const b of this.buildings) this.stores.push(...b.stores); this.garage = new Garage(this); this.garage.reset(seed);
    this.initial = this.serialize();
    if (gl) {
      this.chunks = this.cb.map(b => new Mesh(gl, b));
      this.views = this.buildings.map(b => { const v = { solid: new Mesh(gl, b.solid), furn: new Mesh(gl, b.buildFurniture(), true), roof: new Mesh(gl, b.roof), dyn: new Mesh(gl, undefined, true), glass: new Mesh(gl, undefined, true), roofFade: 1, cut: 0 }; const d = b.buildDynamic(); v.dyn.set(d.dyn); v.glass.set(d.glass); return v; });
      // walls share the roof's cull box so a house never pops
      this.views.forEach(v => { const a = v.roof.bounds, c = v.solid.bounds; v.roof.bounds = { x0: Math.min(a.x0, c.x0) - 3, y0: 0, z0: Math.min(a.z0, c.z0) - 3, x1: Math.max(a.x1, c.x1) + 3, y1: a.y1, z1: Math.max(a.z1, c.z1) + 3 }; });
    }
    this.cb = [];
  }
  private at(x: number, z: number) { return this.cb[clamp(Math.floor(z / CH), 0, CZ - 1) * CX + clamp(Math.floor(x / CH), 0, CX - 1)]; }

  // ---------------------------------------------------------------- ground
  private static onRoad(x: number, z: number) { return (z >= ROAD.z0 && z < ROAD.z1) || (x >= CROSS.x0 && x < CROSS.x1); }
  static forestness(x: number, z: number) {
    if (x > CROSS.x1) { const e = Math.min(z, WORLD_D - z, WORLD_W - x); if (e < 0) return 1; return !World.onRoad(x, z) && e < 2.6 + vnoise(x * .23, z * .23, 77) * 3.8 ? 1 : 0; }
    return World.oldWoods(x, z);
  }
  /** The tree line as it was when the map ended at OLD_W. The first pass of trees still uses it, so the old block never shifts under a save. */
  private static oldWoods(x: number, z: number) {
    const e = Math.min(x, z, OLD_W - x, WORLD_D - z); if (e < 0) return 1; const n = vnoise(x * 0.23, z * 0.23, 77) * 3.4;
    const east = x > CROSS.x1 ? 3 : 0; return (e < 2.4 + n || (x > 90.5 && !World.onRoad(x, z)) ? 1 : 0) + (east && x > 89.5 + n * 0.5 ? 1 : 0);
  }
  private ground(_r: Rng) {
    const tint = (x: number, z: number) => {
      const a = vnoise(x * 0.13, z * 0.13, 5), d = vnoise(x * 0.45, z * 0.45, 6), k = 0.86 + d * 0.26, dry = clamp((a - 0.45) * 2.2, 0, 1);
      return (Math.min(255, (225 + dry * 30) * k) << 16) | (Math.min(255, (232 - dry * 14) * k) << 8) | Math.min(255, (205 - dry * 45) * k);
    };
    const cell = (x: number, z: number, s: number, f: boolean) => { const b = this.at(x, z); b.cat = Cat.Ground; const k = 1 / 4; b.quad([x, 0, z + s], [x + s, 0, z + s], [x + s, 0, z], [x, 0, z], [0, 1, 0], [x * k, (z + s) * k, (x + s) * k, (z + s) * k, (x + s) * k, z * k, x * k, z * k], f ? L.forest : L.grass, { tv: [tint(x, z + s), tint(x + s, z + s), tint(x + s, z), tint(x, z)] }); };
    for (let z = 0; z < WORLD_D; z++) for (let x = 0; x < WORLD_W; x++) {
      if (World.onRoad(x + 0.5, z + 0.5)) continue;
      const c = [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]].map(([i, j]) => World.forestness(x + i, z + j) > 0), n = c.filter(Boolean).length;
      if (n === 0 || n === 5) cell(x, z, 1, n === 5); else for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) cell(x + i / 4, z + j / 4, 0.25, World.forestness(x + i / 4 + .125, z + j / 4 + .125) > 0);
    }
    for (let z = -RING; z < WORLD_D + RING; z += 2) for (let x = -RING; x < WORLD_W + RING; x += 2) if ((x < 0 || z < 0 || x >= WORLD_W || z >= WORLD_D) && !(z >= ROAD.z0 && z < ROAD.z1 - 1) && !(x >= CROSS.x0 && x < CROSS.x1 - 1)) cell(x, z, 2, true);
    const flat = (x0: number, z0: number, x1: number, z1: number, y: number, layer: number, tintc = 0xffffff, rot = false) => { for (let z = Math.floor(z0 / 8) * 8; z < z1; z += 8) for (let x = Math.floor(x0 / 8) * 8; x < x1; x += 8) { const a = Math.max(x, x0), b = Math.max(z, z0), c = Math.min(x + 8, x1), d = Math.min(z + 8, z1); if (c > a && d > b) { const m = this.at(a, b); m.cat = Cat.Ground; m.box(a, y, b, c, y, d, layer, { faces: F.YP, tint: tintc, rot }); } } };
    // roadway sits 10 cm below the lawns, with real curbs
    flat(-RING, ROAD.z0, WORLD_W + RING, ROAD.z1, -0.1, L.asphalt); flat(CROSS.x0, -RING, CROSS.x1, ROAD.z0, -0.1, L.asphalt); flat(CROSS.x0, ROAD.z1, CROSS.x1, WORLD_D + RING, -0.1, L.asphalt);
    const curb = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.ceil(Math.max(x1 - x0, z1 - z0) / 8), X = (x1 - x0) > (z1 - z0); for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, b = this.at(X ? x0 + (x1 - x0) * a : x0, X ? z0 : z0 + (z1 - z0) * a); b.cat = Cat.Ground; b.box(X ? x0 + (x1 - x0) * a : x0, -0.1, X ? z0 : z0 + (z1 - z0) * a, X ? x0 + (x1 - x0) * c : x1, 0.02, X ? z1 : z0 + (z1 - z0) * c, L.concrete, { tint: 0xe0dcd0 }); } };
    for (const [a, c] of [[-RING, CROSS.x0], [CROSS.x1, WORLD_W + RING]]) { curb(a, ROAD.z0 - 0.16, c, ROAD.z0); curb(a, ROAD.z1, c, ROAD.z1 + 0.16); }
    for (const [a, c] of [[-RING, ROAD.z0], [ROAD.z1, WORLD_D + RING]]) { curb(CROSS.x0 - 0.16, a, CROSS.x0, c); curb(CROSS.x1, a, CROSS.x1 + 0.16, c); }
    flat(0, 31.2, CROSS.x0 - 0.16, 32.8, 0.012, L.sidewalk); flat(0, 42.2, CROSS.x0 - 0.16, 43.8, 0.012, L.sidewalk);
    flat(79.8, 0, 81.3, 31.2, 0.012, L.sidewalk, 0xffffff, true); flat(79.8, 43.8, 81.3, WORLD_D, 0.012, L.sidewalk, 0xffffff, true);
    for (const [x0, z0, x1, z1] of DRIVES) flat(x0, z0, x1, z1, 0.02, L.concrete, 0xe6e0d4);
    for (const b of this.buildings) for (const d of b.doors) if (d.kind === 'front') { const s = b.def.rot ? -1 : 1, p = b.plan.porch ? 1.65 : 0.8, z0 = d.z + s * p, z1 = s > 0 ? 31.2 : 43.8; flat(d.x - .6, Math.min(z0, z1), d.x + .6, Math.max(z0, z1), 0.008, L.stone, 0xc8c0b0); }
    // playground sand, a worn camp, garden beds
    const patch = (cx: number, cz: number, w: number, d: number, layer: number, t = 0xffffff) => { for (let z = 0; z < d * 4; z++) for (let x = 0; x < w * 4; x++) { const X = cx - w / 2 + x / 4, Z = cz - d / 2 + z / 4, e = Math.hypot((X - cx) / (w / 2), (Z - cz) / (d / 2)); if (e + vnoise(X * 1.3, Z * 1.3, 9) * .4 < 1.08) { const b = this.at(X, Z); b.cat = Cat.Ground; b.box(X, .005, Z, X + .25, .005, Z + .25, layer, { faces: F.YP, tint: t }); } } };
    patch(72.8, 53.6, 11, 7.5, L.dirt, 0xffe8c0); patch(57, 66.5, 7, 5.5, L.dirt); patch(14.8, 66.3, 4, 3.4, L.dirt); patch(29.5, 9, 4.4, 2.6, L.dirt); patch(57.2, 9.6, 3, 2.6, L.dirt); patch(50.6, 9.8, 3.4, 3, L.dirt); patch(35, 57.2, 0.1, 0.1, L.dirt);
    // vegetable garden rows gone to seed behind number 20
    for (let i = 0; i < 4; i++) { const b = this.at(52, 7); b.cat = Cat.Ground; b.box(50.4, 0, 6.2 + i * .8, 54.4, .12, 6.7 + i * .8, L.dirt); const rr = rng(400 + i); for (let k = 0; k < 9; k++) tuft(b, rr, 50.6 + k * .45, 6.45 + i * .8, rr() < .5 ? 2 : 1, .7); }
    // markings
    const mark = (x: number, z: number, w: number, d: number, yaw: number, layer: number, rect: Rect, t: number, y: number) => { const b = this.at(x, z); b.cat = Cat.Decal; b.at(x, y, z, yaw, () => b.top(-w / 2, -d / 2, w / 2, d / 2, 0, layer, rect, { tint: t })); };
    const seg = (x0: number, z0: number, x1: number, z1: number, t: number) => { const n = Math.ceil(Math.max(x1 - x0, z1 - z0) / 3.5); for (let i = 0; i < n; i++) { const w = (x1 - x0) / (Math.max(x1 - x0, z1 - z0) > 0 && x1 - x0 > z1 - z0 ? n : 1), d = (z1 - z0) / (z1 - z0 > x1 - x0 ? n : 1), X = x0 + (x1 - x0 > z1 - z0 ? w * (i + .5) : w / 2), Z = z0 + (z1 - z0 > x1 - x0 ? d * (i + .5) : d / 2), o = (i * 37) % 60; mark(X, Z, w, d, 0, L.paint, [o, o, o + Math.max(3, Math.min(64, w * 32)), o + Math.max(3, Math.min(64, d * 32))], t, -0.094); } };
    for (const z of [37.36, 37.58]) { seg(0, z - .05, 79.4, z + .05, 0xd8a83a); seg(91, z - .05, WORLD_W, z + .05, 0xd8a83a); }
    for (const x of [85.36, 85.58]) { seg(x - .05, 0, x + .05, 31.6, 0xd8a83a); seg(x - .05, 43.4, x + .05, WORLD_D, 0xd8a83a); }
    seg(80.2, 37.7, 80.6, 40.8, 0xe4e0d2); seg(85.7, 31.8, 88.8, 32.2, 0xe4e0d2); seg(82.2, 42.8, 85.2, 43.2, 0xe4e0d2);
    for (let i = 0; i < 6; i++) seg(78.2 + .001, 34.5 + i * 1.08, 79.6, 35.0 + i * 1.08, 0xe4e0d2);
    mark(21.5, 36, 4.4, 1.5, 0, L.signs, [...SIGN.help], 0xe8c0b0, -0.093); mark(88.0 - 2.4, 25.5, 3.4, 1.2, 90, L.signs, [...SIGN.dead], 0xffffff, -0.093);
    DECALS.forEach(([ly, x, z, w, d, yaw, q], i) => { const road = World.onRoad(x, z), y = (road ? -0.09 : 0.026) + i * 0.0004; if (ly === 'skid') mark(x, z, w, d, yaw, L.skid, [0, 0, 128, 8], 0xffffff, y); else mark(x, z, w, d, yaw, L[ly], [(q & 1) * 64, (q >> 1) * 64, (q & 1) * 64 + 64, (q >> 1) * 64 + 64], 0xffffff, y); });
  }
  private edgeX = OLD_W; private sink = new MeshBuilder();
  private leavesAt(x: number, z: number, n: number, R: number, r: Rng, t = 0xffffff) {
    for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (X < 1 || Z < 1 || X > this.edgeX - 1 || Z > WORLD_D - 1 || this.buildings.some(b => X > b.def.x - .9 && Z > b.def.z - .9 && X < b.def.x + b.W + .9 && Z < b.def.z + b.D + .9)) continue; const b = X > CROSS.x1 && this.edgeX === OLD_W ? this.sink : this.at(X, Z), s = 1.5 + r(), k = r() < .5 ? 0 : 64; b.cat = Cat.Decal; const h = this.col.height(X, Z); b.at(X, h + .028 + r() * .012, Z, r() * 360, () => b.top(-s / 2, -s / 2, s / 2, s / 2, 0, L.decalA, [k, 0, k + 64, 64], { tint: t })); b.cat = Cat.Prop; }
  }

  // ---------------------------------------------------------------- hand-placed scenery
  private scenery(r: Rng) {
    for (const [name, x, z, yaw, t] of PROPS) {
      const def = OUTDOOR[name] ?? FURNITURE[name]; if (!def) throw new Error('unknown prop ' + name);
      const b = this.at(x, z), y = this.col.height(x, z), a = (yaw * Math.PI) / 180; b.cat = Cat.Prop;
      b.at(x, y, z, yaw, () => def.build(b, r, t ?? (def.tint ? def.tint[(r() * def.tint.length) | 0] : 0xffffff)));
      if (def.solid !== false) this.col.obb(x, z, def.w / 2, def.d / 2, a, def.h);
      if (['shed', 'bin', 'mailbox', 'tent', 'suitcase', 'box'].includes(name)) this.stores.push({ id: `o.c${this.stores.length}`, kind: name, x, z, yaw: a, room: '', hw: def.w / 2, hd: def.d / 2 });
      if (name === 'streetlight') { this.streetLamps.push({ x: x + Math.sin(a) * 1.45, y: 4.75, z: z + Math.cos(a) * 1.45, r: 10.5, color: [2.7, 1.75, .8] }); }
    }
    [...CARS, ...TOWN_CARS].forEach((c, i) => { const a = (c.yaw * Math.PI) / 180, l = c.kind === 'van' ? 2.3 : c.kind === 'pickup' ? 2.3 : 2.1; this.stores.push({ id: `o.t${i}`, kind: 'trunk', x: c.x - Math.sin(a) * l, z: c.z - Math.cos(a) * l, yaw: a + Math.PI, room: '', hw: .8, hd: .4 }); });
    for (const c of CARS) { this.sink.n = 0; car(this.sink, r, c); /* vehicles move now; this keeps the random stream where it was */ }
    // utility line
    const poles = [2.5, 24, 44.4, 64.6, 80.6].map(x => [x, 41.6]); const pd = OUTDOOR.pole;
    for (const [x, z] of poles) { const b = this.at(x, z); b.cat = Cat.Prop; b.at(x, 0, z, 0, () => pd.build(b, r, 0xffffff)); this.col.obb(x, z, .16, .16, 0, 3); }
    for (let i = -1; i < poles.length; i++) { const a = poles[i] ?? [-14, 41.6], c = poles[i + 1] ?? [98, 41.6], N = 10; for (const o of [-1, -.35, .35, 1]) for (let k = 0; k < N; k++) { const f = (t: number): [number, number, number] => [a[0] + (c[0] - a[0]) * t, 7.18 - 4 * t * (1 - t) * .75, a[1] + o]; const p = f(k / N), q = f((k + 1) / N); if (p[0] < 0 && q[0] < 0) continue; const b = this.at(p[0], p[2]); b.cat = Cat.Prop; b.beam(p, q, .028, L.plain, { tint: 0x1c1c1c }); } }
    this.fences(FENCES, r);
    for (const [x, z, len, yaw] of HEDGES) { const b = this.at(x, z); b.cat = Cat.Prop; b.at(x, 0, z, yaw, () => hedge(b, r, len)); this.col.obb(x, z, len / 2, .3, (yaw * Math.PI) / 180, .85); }
    for (const [x, z, s] of BUSHES) { const b = this.at(x, z); b.at(x, 0, z, 0, () => bush(b, r, s)); this.col.obb(x, z, .3 * s, .3 * s, 0, .8); }
    for (const [k, x, z, s] of TREES) this.tree(k, x, z, s, r);
    // cold campfire at the tent
    { const b = this.at(56.2, 67); b.cat = Cat.Prop; b.at(56.2, 0, 66.9, 0, () => { for (let i = 0; i < 9; i++) { const a = i * .698; b.at(Math.cos(a) * .42, 0, Math.sin(a) * .42, i * 40, () => b.cb(0, 0, 0, .2, .14, .16, L.stone, { tint: 0xa8a49a })); } b.cyl(0, 0, 0, .04, .36, .34, 9, L.plain, { tint: 0x1c1a18 }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + .4; b.beam([Math.cos(a) * .3, .05, Math.sin(a) * .3], [0, .3, 0], .07, L.bark, { tint: 0x5a5450 }); } }); this.col.obb(56.2, 66.9, .45, .45, 0, .3); }
  }
  private fences(list: typeof FENCES, r: Rng) {
    for (const [kind, x0, z0, x1, z1] of list) {
      const X = x1 - x0 > z1 - z0, len = Math.max(x1 - x0, z1 - z0), h = kind === 'wood' ? 1.8 : kind === 'picket' ? .95 : 1.15;
      const n = Math.max(1, Math.round(len / 2)), st = len / n;
      for (let i = 0; i < n; i++) {
        const px = X ? x0 + st * i : x0, pz = X ? z0 : z0 + st * i, b = this.at(px, pz); b.cat = Cat.Prop; b.occluder = kind === 'wood';
        b.at(px, 0, pz, X ? 0 : 270, () => {
          const w = 0xa89a84, post = (x: number) => { if (kind === 'chain') b.cyl(x, 0, 0, h + .06, .035, .035, 6, L.metal, { tint: 0x9a9c98 }); else b.cb(x, 0, 0, .1, h + .08, .1, L.grain, { tint: kind === 'picket' ? 0xe8e4d8 : shade(w, .8) }); };
          post(0); if (i === n - 1) post(st);
          if (kind === 'wood') { const lean = r() < .12 ? .1 : 0; for (let k = 0; k * .4 < st - .01; k++) if (r() > .035) { const a = k * .4 + .02, c = Math.min(st, a + .385); b.quad([a, .05, .03], [c, .05, .03], [c, h - r() * .04, .03 + lean], [a, h - r() * .04, .03 + lean], [0, 0, 1], [px * .25 + a / 4, 0, px * .25 + c / 4, 0, px * .25 + c / 4, -h / 4, px * .25 + a / 4, -h / 4], L.planks, { tint: shade(w, .92 + r() * .14) }); b.quad([a, .05, 0], [c, .05, 0], [c, h - .02, lean], [a, h - .02, lean], [0, 0, -1], [a / 4, 0, c / 4, 0, c / 4, -h / 4, a / 4, -h / 4], L.planks, { tint: shade(w, .9) }); b.quad([a, h - .03, 0], [c, h - .03, 0], [c, h - .03, .03], [a, h - .03, .03], [0, 1, 0], [0, 0, .1, 0, .1, .01, 0, .01], L.grain, { tint: shade(w, 1.1) }); } for (const y of [.35, 1.35]) b.box(0, y, -.05, st, y + .09, 0, L.grain, { tint: shade(w, .78) }); }
          if (kind === 'picket') { for (const y of [.25, .68]) b.box(0, y, -.03, st, y + .07, 0, L.grain, { tint: 0xdcd8cc }); for (let k = .14; k < st - .05; k += .16) if (r() > .03) { b.box(k - .045, .06, 0, k + .045, h - .07, .025, L.grain, { tint: 0xeeeade }); b.tri([k - .045, h - .07, .025], [k + .045, h - .07, .025], [k, h, .025], [0, 0, 1], [0, 0, .02, 0, .01, .02], L.grain, { tint: 0xeeeade }); } }
          if (kind === 'chain') { b.with({ cat: Cat.Foliage }, () => { b.quad([0, .04, 0], [st, .04, 0], [st, h, 0], [0, h, 0], [0, .3, 1], [0, .28, st / 4, .28, st / 4, 0, 0, 0], L.chain); b.quad([0, .04, 0], [st, .04, 0], [st, h, 0], [0, h, 0], [0, .3, -1], [0, .28, st / 4, .28, st / 4, 0, 0, 0], L.chain); }); b.beam([0, h, 0], [st, h, 0], .035, L.metal, { tint: 0x9a9c98 }); }
        });
        b.occluder = false;
      }
      const e = .06, ci = this.col.box(x0 - e, z0 - e, x1 + e, z1 + e, h, kind !== 'wood'); if (kind !== 'wood') this.hops.push({ col: ci, axis: X ? 'x' : 'z', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: len });
      if (kind === 'wood') for (let p = X ? x0 : z0; p < (X ? x1 : z1) - .3; p++) this.col.edge(X ? 'x' : 'z', X ? z0 : x0, p, 1);
    }
  }
  private tree(k: string, x: number, z: number, s: number, r: Rng) {
    const old = this.edgeX === OLD_W && x > CROSS.x1 && x < WORLD_W; const b = old ? this.sink : this.at(x, z); if (old) b.n = 0; b.cat = Cat.Prop; let R = .2;
    b.at(x, 0, z, 0, () => { R = k === 'pine' ? conifer(b, r, s).r : k === 'dead' ? deadTree(b, r, s).r : broadleaf(b, r, k as 'maple', s).r; });
    if (!old) this.col.obb(x, z, R, R, 0, 3); if (k !== 'pine' && k !== 'dead') this.leavesAt(x, z, 7 + (r() * 5) | 0, 3.2 * s, r);
  }
  /** Dense tree line that closes the block off on every side. */
  private woods(r: Rng) {
    const placed: [number, number][] = [];
    for (let i = 0; i < 2600; i++) {
      const x = .4 + r() * (OLD_W - .8), z = .4 + r() * (WORLD_D - .8); if (!World.oldWoods(x, z) || World.onRoad(x - 1, z) || World.onRoad(x + 1, z) || World.onRoad(x, z - 1) || World.onRoad(x, z + 1)) continue;
      if ((x > CROSS.x1 && x < 92.6 && r() < .85) || (x > 79.4 && x < 81.7) || (z > 30.8 && z < 33.2 && x < 82) || (z > 41.8 && z < 44.2 && x < 82)) continue;
      if (placed.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 2.6) || (x < CROSS.x1 + 1 ? this.col.hit(x, z, .7) : x > OLD_W - 1.6 || z < 1.6 || z > WORLD_D - 1.6)) continue; placed.push([x, z]);
      const q = r(); this.tree(q < .3 ? 'pine' : q < .55 ? 'oak' : q < .74 ? 'maple' : q < .9 ? 'green' : 'dead', x, z, .85 + r() * .35, r);
    }
    for (let i = 0; i < 2400 && placed.length < 1500; i++) { const x = -RING + r() * (OLD_W + RING * 2), z = -RING + r() * (WORLD_D + RING * 2); if ((x > -.4 && z > -.4 && x < OLD_W + .4 && z < WORLD_D + .4) || (z > ROAD.z0 - 1.2 && z < ROAD.z1 + 1.2) || (x > CROSS.x0 - 1.2 && x < CROSS.x1 + 1.2) || placed.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 5.5)) continue; placed.push([x, z]); const q = r(); this.tree(q < .4 ? 'pine' : q < .65 ? 'oak' : q < .8 ? 'maple' : q < .94 ? 'green' : 'dead', x, z, .95 + r() * .35, r); }
    for (let i = 0; i < 260; i++) { const x = r() * OLD_W, z = r() * WORLD_D; if (x < CROSS.x1 && World.forestness(x, z) && !World.onRoad(x, z) && !this.col.hit(x, z, .4)) { const b = this.at(x, z); b.at(x, 0, z, 0, () => bush(b, r, .7 + r() * .5)); } }
  }
  private undergrowth(r: Rng) {
    const hard = (x: number, z: number) => World.onRoad(x, z) || (z > 31 && z < 33) || (z > 42 && z < 44) || (x > 79.6 && x < 81.5) || DRIVES.some(d => x > d[0] - .1 && z > d[1] - .1 && x < d[2] + .1 && z < d[3] + .1);
    for (let i = 0; i < 9000; i++) {
      const x = .5 + r() * (OLD_W - 1), z = .5 + r() * (WORLD_D - 1); if (x > CROSS.x1 || hard(x, z) || this.col.height(x, z) > 0) continue;
      const f = World.forestness(x, z) > 0, d = vnoise(x * .22, z * .22, 31), edge = this.col.hit(x, z, .45);
      if (!f && !edge && (d < .62 || r() < .5)) continue; if (Math.hypot((x - 72.8) / 5.6, (z - 53.6) / 3.8) < 1 || (!f && r() < .25)) continue; if (this.col.hit(x, z, .05)) continue;
      tuft(this.at(x, z), r, x, z, f ? (r() < .55 ? 3 : 1) : r() < .58 ? 0 : r() < .7 ? 1 : 2, (f ? .95 : .72) + r() * .4);
    }
    for (let i = 0; i < 120; i++) this.leavesAt(r() * WORLD_W, ROAD.z0 + (r() < .5 ? .5 : 6.5) + r() * .3, 1, .4, r);
  }

  /** Main Street. Built after everything else with its own random stream. */
  private town() {
    this.edgeX = WORLD_W; const r = rng(this.seed * 7 + 41), flat = (x0: number, z0: number, x1: number, z1: number, y: number, layer: number, t = 0xffffff) => { for (let z = Math.floor(z0 / 8) * 8; z < z1; z += 8) for (let x = Math.floor(x0 / 8) * 8; x < x1; x += 8) { const a = Math.max(x, x0), b = Math.max(z, z0), c = Math.min(x + 8, x1), d = Math.min(z + 8, z1); if (c > a && d > b) { const m = this.at(a, b); m.cat = Cat.Ground; m.box(a, y, b, c, y, d, layer, { faces: F.YP, tint: t }); } } };
    flat(89.2, 31.2, WORLD_W, 32.8, .014, L.sidewalk); flat(89.2, 42.2, WORLD_W, 43.8, .014, L.sidewalk); for (const [x0, z0, x1, z1, k] of LOTS) flat(x0, z0, x1, z1, .02, L[k], k === 'concrete' ? 0xe0dcd0 : k === 'asphalt' ? 0xd8d8d4 : 0xffffff);
    const line = (x: number, z: number, w: number, d: number, y = .026) => { const b = this.at(x, z); b.cat = Cat.Decal; const o = (Math.round(x * 7 + z * 3) % 50 + 50) % 50; b.at(x, y, z, 0, () => b.top(-w / 2, -d / 2, w / 2, d / 2, 0, L.paint, [o, o, o + Math.max(3, Math.min(64, w * 32)), o + Math.max(3, Math.min(64, d * 32))], { tint: 0xe4e0d2 })); };
    for (let x = 115.6; x < 138; x += 2.75) for (const z of [26, 28]) line(x, z, .1, 2); for (let x = 142.6; x < 156; x += 2.75) for (const z of [26, 28]) line(x, z, .1, 2); for (let x = 94.6; x < 111; x += 2.75) for (const z of [61.4, 63.4]) line(x, z, .1, 2); for (const x of [90.9]) for (let i = 0; i < 6; i++) line(x, 34.75 + i * 1.08, 1.4, .5, -.094);
    for (const x of [123, 147, 165]) for (let i = 0; i < 6; i++) line(x, 34.75 + i * 1.08, 1.6, .5, -.094);
    for (const [name, x, z, yaw, t] of TOWN_PROPS) { const def = OUTDOOR[name] ?? FURNITURE[name]; if (!def) throw new Error('unknown prop ' + name); const b = this.at(x, z), a = yaw * Math.PI / 180; b.cat = Cat.Prop; b.occluder = !!def.tall; b.at(x, this.col.height(x, z), z, yaw, () => def.build(b, r, t ?? (def.tint ? def.tint[(r() * def.tint.length) | 0] : 0xffffff))); b.occluder = false; if (def.solid !== false) this.col.obb(x, z, def.w / 2, def.d / 2, a, def.h); if (['shed', 'bin', 'suitcase', 'box', 'dumpster', 'pallet', 'icebox'].includes(name)) this.stores.push({ id: `o.m${this.stores.length}`, kind: name, x, z, yaw: a, room: '', hw: def.w / 2, hd: def.d / 2 }); if (name === 'streetlight') this.streetLamps.push({ x: x + Math.sin(a) * 1.45, y: 4.75, z: z + Math.cos(a) * 1.45, r: 10.5, color: [2.7, 1.75, .8] }); if (name === 'pump') this.pumps.push({ x, z }); if (name === 'canopy') { for (const o of [-4.4, 4.4]) this.col.obb(x + o, z, .16, .16, 0, 3); for (const o of [-2.6, 2.6]) this.streetLamps.push({ x: x + o, y: 3.4, z, r: 8, color: [1.9, 1.8, 1.5], covered: true }); } }
    const pd = OUTDOOR.pole, P = [101.5, 122.4, 143.3, 164.2]; for (const x of P) { const b = this.at(x, 41.6); b.cat = Cat.Prop; b.at(x, 0, 41.6, 0, () => pd.build(b, r, 0xffffff)); this.col.obb(x, 41.6, .16, .16, 0, 3); }
    [98, ...P].forEach((x0, i) => { const x1 = P[i] ?? WORLD_W + 12, N = 10; if (!i) return void this.wire(98, P[0], 4, 1); this.wire(x0, x1, N, 0); });
    this.fences(TOWN_FENCES, r); for (const [k, x, z, s] of TOWN_TREES) this.tree(k, x, z, s, r);
    // dry field behind the scrapyard fence and planted strips along the lots
    for (let i = 0; i < 46; i++) { const x = 92 + r() * 80, z = r() < .5 ? 30.4 : 44.6 + r() * 1.4; if (!this.paved(x, z) && !this.col.hit(x, z, .5) && !this.buildings.some(b => b.doors.some(d => d.kind !== 'int' && Math.abs(d.x - x) < 1.6 && Math.abs(d.z - z) < 3.4))) { const b = this.at(x, z); b.at(x, 0, z, 0, () => bush(b, r, .6 + r() * .35)); this.col.obb(x, z, .24, .24, 0, .8); } }
    const placed: [number, number][] = [], kind = () => { const q = r(); return q < .34 ? 'pine' : q < .58 ? 'oak' : q < .76 ? 'maple' : q < .92 ? 'green' : 'dead'; };
    for (let i = 0; i < 2600; i++) { const x = 90.4 + r() * (WORLD_W - 91), z = .4 + r() * (WORLD_D - .8); if (!World.forestness(x, z) || World.onRoad(x, z - 1) || World.onRoad(x, z + 1) || (z > 30.4 && z < 44.6) || this.paved(x, z) || placed.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 2.8) || this.col.hit(x, z, .8)) continue; placed.push([x, z]); this.tree(kind(), x, z, .85 + r() * .35, r); }
    for (let i = 0; i < 2600 && placed.length < 900; i++) { const x = 96 + r() * (WORLD_W + RING - 96), z = -RING + r() * (WORLD_D + RING * 2); if ((x < WORLD_W + .4 && z > -.4 && z < WORLD_D + .4) || (z > ROAD.z0 - 1.2 && z < ROAD.z1 + 1.2) || (x < 111 && (z < 0 || z > WORLD_D)) || placed.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 5.5)) continue; placed.push([x, z]); this.tree(kind(), x, z, .95 + r() * .35, r); }
    for (let i = 0; i < 7600; i++) { const x = 89.6 + r() * (WORLD_W - 90), z = .5 + r() * (WORLD_D - 1); if (this.paved(x, z) || World.onRoad(x, z) || this.col.height(x, z) > 0) continue; const f = World.forestness(x, z) > 0, d = vnoise(x * .22, z * .22, 31), edge = this.col.hit(x, z, .45); if ((!f && !edge && (d < .56 || r() < .45)) || this.col.hit(x, z, .05)) continue; tuft(this.at(x, z), r, x, z, f ? (r() < .55 ? 3 : 1) : r() < .5 ? 0 : r() < .7 ? 1 : 2, (f ? .95 : .74) + r() * .4); }
    for (let i = 0; i < 90; i++) this.leavesAt(90 + r() * (WORLD_W - 92), ROAD.z0 + (r() < .5 ? .5 : 6.5) + r() * .3, 1, .4, r); for (let i = 0; i < 40; i++) { const q = LOTS[(r() * LOTS.length) | 0]; this.leavesAt(q[0] + r() * (q[2] - q[0]), q[1] + r() * (q[3] - q[1]), 2, .8, r); }
    const stain = (x: number, z: number, w: number, ly: 'decalA' | 'decalB', q: number, yaw: number, i: number) => { const b = this.at(x, z); b.cat = Cat.Decal; b.at(x, (World.onRoad(x, z) ? -.09 : .03) + i * .0004, z, yaw, () => b.top(-w / 2, -w / 2, w / 2, w / 2, 0, L[ly], [(q & 1) * 64, (q >> 1) * 64, (q & 1) * 64 + 64, (q >> 1) * 64 + 64])); };
    ([[103, 38.4, 2.4, 'decalB', 1, 20], [109.6, 36.4, 1.8, 'decalB', 0, 0], [123.6, 45.6, 2.2, 'decalB', 1, 80], [122.2, 44, 1.6, 'decalB', 0, 0], [128.4, 37.6, 2, 'decalB', 1, 10], [118.8, 30, 2, 'decalB', 3, 0], [98, 27.4, 2.2, 'decalA', 2, 0], [105.4, 23.4, 2, 'decalA', 2, 60], [150, 28.4, 2.2, 'decalA', 2, 0], [146.6, 38, 2.4, 'decalB', 3, 0], [100, 61, 2.2, 'decalA', 2, 30], [163, 22, 3, 'decalA', 2, 0], [166, 16.4, 2.6, 'decalA', 2, 70], [103.6, 46, 1.8, 'decalB', 0, 0]] as [number, number, number, 'decalA', number, number][]).forEach((d, i) => stain(d[0], d[1], d[2], d[3], d[4], d[5], i));
  }
  private wire(x0: number, x1: number, N: number, from: number) { for (const o of [-1, -.35, .35, 1]) for (let k = 0; k < N; k++) { const f = (t: number): [number, number, number] => from ? [x0 + (x1 - x0) * t, 7.18 - 4 * t * (1 - t) * .15, 41.6 + o] : [x0 + (x1 - x0) * t, 7.18 - 4 * t * (1 - t) * .75, 41.6 + o]; const b = this.at(f(k / N)[0], 41.6); b.cat = Cat.Prop; b.beam(f(k / N), f((k + 1) / N), .028, L.plain, { tint: 0x1c1c1c }); } }
  pumps: { x: number; z: number }[] = [];
  /** Lots and sidewalks on Main Street. */
  private paved(x: number, z: number) { return x > 89 && ((z > 31.1 && z < 32.9) || (z > 42.1 && z < 43.9) || LOTS.some(l => x > l[0] - .1 && z > l[1] - .1 && x < l[2] + .1 && z < l[3] + .1)); }

  // ---------------------------------------------------------------- queries and state
  buildingAt(x: number, z: number) { return this.buildings.find(b => b.contains(x, z)) ?? null; }
  surface(x: number, z: number): Surface {
    const b = this.buildingAt(x, z); if (b) { const f = b.plan.rooms[b.roomAt(x, z)]?.floor; return f === 'carpet' ? 'carpet' : f === 'woodfloor' ? 'wood' : 'tile'; }
    if (World.onRoad(x, z) || (z > 31.2 && z < 32.8) || (z > 42.2 && z < 43.8) || this.paved(x, z) || DRIVES.some(d => x > d[0] && z > d[1] && x < d[2] && z < d[3])) return 'hard'; if (this.col.height(x, z) >= .1) return 'wood';
    return World.forestness(x, z) > 0 ? 'leaves' : 'grass';
  }
  setDoor(d: Door, open: boolean) { if (open && d.bar) { d.bar = 0; d.barHp = 0; } d.open = open; if (open) d.locked = false; this.buildings[d.b].syncDoor(d); this.moving.add(d.b); this.changed(); }
  changed() { this.nav.dirty(); this.onChange(); }
  touch(b: number) { this.moving.add(b); }
  /** Furniture being carried: out of the world, but saved where it last stood. */
  private lifted: { p: Piece; at: [number, number, number] } | null = null;
  liftPiece(p: Piece) { this.lifted = { p, at: [p.x, p.z, p.yaw] }; this.shiftPiece(p, p.x, p.z, p.yaw, true); }
  dropPiece(p: Piece) { const l = this.lifted; this.lifted = null; if (l && l.p === p) this.shiftPiece(p, ...l.at); }
  movePiece(p: Piece, x: number, z: number, yaw: number) { this.lifted = null; this.shiftPiece(p, x, z, yaw); }
  dropGap(id: number) { this.gaps[id] = null; }
  /** Registers something zombies must deal with to get through, and what happens when they beat on it. */
  addGap(p: Portal, axis: 'x' | 'z', x: number, z: number, w: number, gap: () => Gap, hit: (d: number) => boolean, ends = false): number { const id = this.nav.addPortal(p, axis, x, z, w, ends); this.gaps[id] = { gap, hit }; return id; }
  /** Re-reads what can be walked on in one area, looking past everything that counts as an opening. */
  rebake(x0 = 0, z0 = 0, x1 = WORLD_W, z1 = WORLD_D) { const was = [...this.soft].map(i => [i, this.col.list[i].on] as const); was.forEach(([i]) => this.col.enable(i, false)); this.nav.bake(x0, z0, x1, z1); was.forEach(([i, on]) => this.col.enable(i, on)); this.nav.dirty(); }
  private bakeNav() {
    for (const b of this.buildings) { for (const d of b.doors) this.soft.add(d.col); for (const w of b.windows) this.soft.add(w.col); } this.hops.forEach(h => this.soft.add(h.col)); this.rebake();
    /** Boards go first; what is behind them only takes damage once they are down. */
    const boards = (o: { bar: number; barHp: number; shake: number; b: number }, d: number) => { if (!o.bar) return false; const per = o.barHp / o.bar || 1; o.barHp -= d; o.shake = .35; o.bar = Math.max(0, Math.ceil(o.barHp / per - .001)); if (o.barHp <= 0) { o.bar = 0; o.barHp = 0; } this.moving.add(o.b); return true; };
    for (const b of this.buildings) {
      for (const d of b.doors) this.addGap({ kind: 'door', id: d.id, cost: () => (d.open ? 0 : 10 + Math.min(44, (d.hp + d.barHp) / 9)) }, d.axis, d.x, d.z, d.w, () => ({ kind: 'door', axis: d.axis, x: d.x, z: d.z, w: d.w, pass: d.open, climb: false }), dmg => { if (d.open) return false; const n = d.bar; if (boards(d, dmg)) { if (d.bar !== n) this.changed(); return false; } d.hp -= dmg; d.shake = .35; this.moving.add(d.b); if (d.hp > 0) return false; d.hp = 0; d.t = 1; this.setDoor(d, true); return true; });
      for (const w of b.windows) { const over = () => !w.bar && (w.state === 'open' || w.state === 'broken' || w.state === 'cleared'); this.addGap({ kind: 'window', id: w.id, cost: () => (over() ? 9 : w.state === 'boarded' ? 44 : 16 + Math.min(34, w.barHp / 7)) }, w.axis, w.x, w.z, w.w, () => ({ kind: 'window', axis: w.axis, x: w.x, z: w.z, w: w.w, pass: false, climb: over() })
        , dmg => { const n = w.bar; if (boards(w, dmg)) { if (w.bar !== n) { this.syncWindow(w); this.changed(); } return false; } if (w.state !== 'closed' && w.state !== 'boarded') return false; w.hp -= dmg; w.shake = .3; this.moving.add(w.b); if (w.hp > 0) return false; w.state = 'broken'; w.hp = 0; w.sheet = false; this.syncWindow(w); this.changed(); return true; }); }
    }
    for (const h of this.hops) this.addGap({ kind: 'window', id: 'fence', cost: () => 12 }, h.axis, h.x, h.z, h.w, () => ({ kind: 'fence', axis: h.axis, x: h.x, z: h.z, w: h.w, pass: false, climb: true }), () => false);
  }
  syncWindow(w: Window_) { this.col.sight(w.axis, w.x, w.z, w.w, w.state === 'boarded' || w.bar >= 3 || w.sheet); this.moving.add(w.b); this.onChange(); }
  opening(p: number): Gap | null { return this.gaps[p]?.gap() ?? null; }
  /** Something is beating on an opening. Returns true when it gives way. */
  batter(p: number, dmg: number): boolean { return this.gaps[p]?.hit(dmg) ?? false; }
  /** Moves or removes a piece of furniture and everything that depends on where it stands. */
  shiftPiece(p: Piece, x: number, z: number, yaw: number, gone = false) { const o = [p.x, p.z]; this.buildings[p.b].shift(p, x, z, yaw, gone); this.restyle.add(p.b); for (const [a, c] of [o, [x, z]]) if (a > 0) this.rebake(a - 1.8, c - 1.8, a + 1.8, c + 1.8); this.changed(); }
  update(dt: number, inside: Building | null) {
    this.buildings.forEach((b, i) => {
      const v = this.views[i]; if (v) { const on = b === inside ? 1 : 0; v.roofFade = damp(v.roofFade, 1 - on, 7, dt); v.cut = damp(v.cut, on, 8, dt); if (v.roofFade > .985 && !on) v.roofFade = 1; if (v.cut < .01) v.cut = 0; }
      if (v && this.restyle.delete(i)) v.furn.set(b.buildFurniture());
      if (!this.moving.has(i)) return;
      let busy = false; for (const d of [...b.doors, ...b.windows]) if (d.shake > 0) { d.shake = Math.max(0, d.shake - dt); busy = true; }
      for (const d of b.doors) { const t = d.open ? 1 : 0; if (d.t !== t) { const s = dt * (d.kind === 'garage' ? 1.1 : 3.6); d.t = d.t < t ? Math.min(t, d.t + s) : Math.max(t, d.t - s); busy = true; } }
      for (const w of b.windows) { const t = w.state === 'open' ? 1 : 0; if (w.t !== t) { const s = dt * 3.2; w.t = w.t < t ? Math.min(t, w.t + s) : Math.max(t, w.t - s); busy = true; } }
      if (v) { const d = b.buildDynamic(); v.dyn.set(d.dyn); v.glass.set(d.glass); }
      if (!busy) this.moving.delete(i);
    });
  }
  /** Lamps currently burning. `power` will drop to 0 when the grid fails. */
  lights(time: number, dark: number, power: number): Light[] {
    const out: Light[] = [];
    if (power > 0) for (const b of this.buildings) { if (!b.live) continue;
      for (const s of b.switches) if (s.on) { const R = b.rooms.get(s.room)!, x = (R.box[0] + R.box[2]) / 2, z = (R.box[1] + R.box[3]) / 2, big = Math.max(R.box[2] - R.box[0], R.box[3] - R.box[1]); const k = 1.02; out.push({ x, y: BASE + 2.45, z, r: 4.2 + big * .72, color: [1.0 * k, .74 * k, .44 * k], room: R.box }); }
      if (b.def.tvOn) { const R = b.rooms.get('L')!, f = .55 + .45 * Math.abs(Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1)); const x = b.wx(1), z = b.wz(4.6); out.push({ x, y: BASE + .9, z, r: 6, color: [.42 * f, .58 * f, .82 * f], room: R.box }); }
    }
    if (power > 0 && this.grid && dark > .25) this.streetLamps.forEach((l, i) => { const fl = i === 2 ? (Math.sin(time * 31) * Math.sin(time * 5.3) > .3 ? .15 : 1) : 1; if (i !== 5) out.push({ ...l, color: [l.color[0] * dark * fl, l.color[1] * dark * fl, l.color[2] * dark * fl] }); });
    for (const f of this.built.list) if (f.lit && f.kind !== 'generator') { const rb = f.kind === 'hearth' ? this.buildingAt(f.x, f.z) : null; const k = .86 + .1 * Math.sin(time * 11 + f.id) + .06 * Math.sin(time * 23.7); out.push({ x: f.x, y: .42, z: f.z, r: 7.5, color: [1.75 * k, .86 * k, .28 * k], ...(rb ? { y: BASE + .5, r: 6.5, room: rb.rooms.get(rb.roomAt(f.x, f.z))?.box } : {}) }); }
    for (const v of this.garage.list) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); if (v.opt.hazard && this.blink && !v.moved && time % 1 < .5) for (const k of [2.6, -2.6]) out.push({ x: v.x + s * k, y: .7, z: v.z + c * k, r: 4, color: [1.8, .75, .1] }); if (v.lamps && v.batt > .02) { const d = .35 + dark * .65; out.push({ x: v.x + s * (v.hz + .5), y: .8, z: v.z + c * (v.hz + .5), r: 4.5, color: [1.5 * d, 1.35 * d, 1 * d] }); out.push({ x: v.x - s * (v.hz + .25), y: .7, z: v.z - c * (v.hz + .25), r: 2.6, color: [1.1 * d, .1 * d, .06 * d] }); } }
    return out;
  }
  /** Weeds through the asphalt and lawns gone wild. Stage 0 is the week it happened, 3 is a place nobody lives. */
  overgrow(stage: number) {
    if (stage === this.rooted || !this.gl) return; this.rooted = stage; this.weeds.forEach(m => m.set(new MeshBuilder())); const r = rng(this.seed * 3 + 9), cb = Array.from({ length: CX * CZ }, () => new MeshBuilder()), n = [0, 2600, 8000, 17000][stage] ?? 0, up = [0, .75, 1.05, 1.45][stage] ?? 0;
    for (let i = 0; i < n; i++) { const x = 1 + r() * (WORLD_W - 2), z = 1 + r() * (WORLD_D - 2), k = r(), kind = r(), size = r(); if (this.col.height(x, z) > .05 || this.buildings.some(b => x > b.def.x - .1 && z > b.def.z - .1 && x < b.def.x + b.W + .1 && z < b.def.z + b.D + .1)) continue; const road = World.onRoad(x, z), hard = road || this.surface(x, z) === 'hard'; let X = x, Z = z;
      if (road) { if (k > .16 * stage) continue; const e = r(); if (z >= ROAD.z0 && z < ROAD.z1) Z = e < .4 ? ROAD.z0 + .1 : e < .8 ? ROAD.z1 - .1 : 37.47; else X = e < .4 ? CROSS.x0 + .1 : e < .8 ? CROSS.x1 - .1 : 85.47; } else if (hard) { if (k > .2 * stage) continue; if (r() < .7) { X = Math.round(x / 2) * 2; } }
      if (this.col.hit(X, Z, .05)) continue; tuft(cb[clamp(Math.floor(Z / CH), 0, CZ - 1) * CX + clamp(Math.floor(X / CH), 0, CX - 1)], r, X, Z, kind < .5 ? 0 : kind < .75 ? 1 : 2, (hard ? .55 : .9) * up * (.7 + size * .6)); }
    if (!this.weeds.length) { this.weeds = cb.map(() => new Mesh(this.gl!)); this.chunks.push(...this.weeds); } this.weeds.forEach((m, i) => m.set(cb[i]));
  }
  serialize(): WorldState {
    const s: WorldState = { doors: {}, windows: {}, lights: {} };
    for (const b of this.buildings) { b.doors.forEach(d => (s.doors[d.id] = [d.open ? 1 : 0, d.locked ? 1 : 0, Math.round(d.hp), d.bar, Math.round(d.barHp), d.barSide])); b.windows.forEach(w => (s.windows[w.id] = [w.state, w.locked ? 1 : 0, Math.round(w.hp), w.bar, Math.round(w.barHp), w.barSide, w.sheet ? 1 : 0])); b.switches.forEach(l => (s.lights[l.id] = l.on ? 1 : 0)); }
    s.furn = {}; for (const b of this.buildings) for (const p of b.pieces) { const at = this.lifted?.p === p ? this.lifted.at : [p.x, p.z, p.yaw], gone = p.gone && this.lifted?.p !== p; if (gone || at.some((v, i) => v !== p.home[i])) s.furn[p.id] = [+at[0].toFixed(3), +at[1].toFixed(3), +at[2].toFixed(4), gone ? 1 : 0]; } s.built = this.built.save(); s.cars = this.garage.save();
    return s;
  }
  restore(s: WorldState | null) {
    const st = s ?? this.initial; this.lifted = null; this.built.clear(); for (const b of this.buildings) { for (const p of b.shuffled) this.shiftPiece(p, p.home[0], p.home[1], p.home[2]); if (st.furn) for (const p of b.pieces) { const v = st.furn[p.id]; if (v) this.shiftPiece(p, v[0], v[1], v[2], !!v[3]); } } this.built.load(st.built ?? []); this.garage.reset(this.seed); if (st.cars) this.garage.load(st.cars);
    for (const b of this.buildings) {
      for (const d of b.doors) { const v = st.doors[d.id] ?? this.initial.doors[d.id]; d.open = !!v[0]; d.locked = !!v[1]; d.hp = v[2] ?? doorHP(d.kind); d.bar = v[3] ?? 0; d.barHp = v[4] ?? 0; d.barSide = v[5] ?? 1; d.shake = 0; d.t = d.open ? 1 : 0; b.syncDoor(d); }
      for (const w of b.windows) { const v = st.windows[w.id] ?? this.initial.windows[w.id]; w.state = v[0]; w.locked = !!v[1]; w.hp = v[2] ?? (w.state === 'boarded' ? 90 : 18); w.bar = v[3] ?? 0; w.barHp = v[4] ?? 0; w.barSide = v[5] ?? 1; w.sheet = !!v[6]; w.shake = 0; w.t = w.state === 'open' ? 1 : 0; this.syncWindow(w); }
      for (const l of b.switches) l.on = !!(st.lights[l.id] ?? this.initial.lights[l.id]);
      this.moving.add(b.index);
    }
    this.changed();
  }
}
