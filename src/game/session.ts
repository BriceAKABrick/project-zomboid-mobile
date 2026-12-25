import { ITEMS, type MeshKind } from '../data/items';
import { TOPS, type Appearance } from '../art/human';
import { angDiff, clamp, damp, rng } from '../core/math';
import type { World } from '../world/world';
import type { Building, Fixture } from '../world/building';
import { SEASON_START, type Environment } from '../world/sky';
import type { Player } from '../entities/player';
import type { Sound } from '../audio/audio';
import { Horde, upright, type Z, type ZHost, type ZSave } from '../entities/zombies';
import { Body, PARTS, WOUND_NAME, fresh, type Air, type BodyState, type Injury } from '../systems/body';
import { add, capOf, containerName, count, def, fresh_, make, open, spend, take, total, weigh, type Container, type Item } from '../systems/inventory';
import type { Fx, Stain } from '../systems/fx';
import { Skills, weaponSkill, type SkillSave } from '../systems/skills';
import { Making } from '../systems/making';
import { Driving } from '../systems/driving';
import { County, type CountySave } from '../systems/county';
import { PLAN } from '../data/craft';
import { DEFAULT_RULES, NOBODY, SKILLS, type Rules, type Who } from '../data/people';
import type { Structure } from '../world/built';

export { DEFAULT_RULES, type Rules };
export interface SessionSave { rules: Rules; body: BodyState; inv: Item[]; hand: number; pack: Item | null; hat: Item | null; top: Item | null; baseTop: [number, number]; boxes: Record<string, Item[]>; piles: [number, number, Item[]][]; horde: ZSave[]; corpses: (Item[] | null)[]; stains: Stain[]; kills: number; alarms: string[]; started: number; people?: SkillSave; picked?: Record<string, number>; county?: CountySave; /** decides what is in every drawer of this particular game */ seed?: number; /** the car being sat in */ car?: number }
interface Task { label: string; t: number; dur: number; busy: 'eat' | 'hands' | 'reload' | 'sleep'; done: () => void; loop?: () => boolean; beat?: () => void; next: number; /** shown in the hand while it lasts */ tool?: MeshKind }
export interface Hooks { say(s: string): void; /** a broadcast, one line at a time */ radio(l: string[]): void; buzz(ms: number): void; dirty(): void; died(): void; bag(open?: Container): void }
export interface Verb { label: string; run: () => void }
const ALARMED = new Set(['h3', 'h6']);
const ARMOUR = [{ chest: .1, arms: .08 }, { chest: .2, arms: .15 }, { chest: .42, arms: .36 }, { chest: 0, arms: 0 }];

/** One life. Owns the survivor's body, belongings and enemies, and every rule that connects them. */
export class Session implements ZHost {
  skills = new Skills(); make: Making; drive: Driving; county: County; /** loot and hidden keys */ seed: number; private due: { t: number; f: () => void }[] = []; private soft = true; private shown: MeshKind | null = null;
  body = new Body(); horde = new Horde(); inv: Item[] = []; hand: Item | null = null; pack: Item | null = null; hat: Item | null = null; top: Item | null = null; private baseTop: [number, number] = [0, 0]; rules: Rules = { ...DEFAULT_RULES }; task: Task | null = null; aim = false; target: Z | null = null; steady = 0; attackHeld = false; over = false; asleep = false; shake = 0; hurt = 0; kills = 0; alarm: { id: string; t: number; x: number; z: number; beat: number } | null = null; private rung: string[] = [];
  boxes: Container[]; piles: Container[] = []; private bodies = new Map<number, Container>(); private cd = 0; private blow: { t: number; fn: () => void } | null = null; private autoAim = 0; private started = 0; private moodSeen = ''; dark = 0; private threat = 0; private lunge: { t: number; vx: number; vz: number } | null = null; lookChanged = true; private fixture = new Map<string, Fixture>();
  constructor(public world: World, public player: Player, public env: Environment, public snd: Sound, public fx: Fx, private hooks: Hooks) {
    this.boxes = world.stores.map(f => { this.fixture.set(f.id, f); return { id: f.id, kind: f.kind, x: f.x, z: f.z, cap: capOf(f.kind), items: null, room: f.room }; });
    for (const q of world.built.list) if (q.kind === 'crate') this.addCrate(q, []);
    this.seed = world.seed; this.make = new Making(this); this.drive = new Driving(this); this.county = new County(this); this.skills.onUp = (k, l) => { this.hooks.say(`${SKILLS[k][0]} ${l}.`); this.snd.at('learn', 0, 1); this.hooks.dirty(); };
  }
  get prey() { const p = this.player, v = this.drive.car; if (v) return { x: p.x, z: p.z, yaw: p.yaw, speed: Math.abs(v.v), sneak: false, torch: v.lamps, dead: this.over, run: Math.abs(v.v) > 3, seen: v.on ? 1.5 : .8 }; return { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, sneak: p.sneak, torch: p.torch, dead: this.over, run: p.run, seen: this.skills.mods.seen * (p.sneak ? 1 - this.skills.lv('sneak') * .05 : 1) }; }
  say(t: string) { this.hooks.say(t); }
  touch() { this.hooks.dirty(); }
  touchFloor() { this.fx.touch(); }
  later(t: number, f: () => void) { this.due.push({ t, f }); }
  /** Something left the pack by being used up. */
  lost(i: Item) { if (i === this.hand && !this.inv.includes(i)) { this.hand = null; this.lookChanged = true; } }
  /** Leaves things on the ground somewhere. */
  leave(x: number, z: number, ...items: Item[]) { let c = this.piles.find(q => Math.hypot(q.x - x, q.z - z) < .8); if (!c) { c = { id: `p${Date.now()}${Math.floor(Math.random() * 1e3)}`, kind: 'floor', x, z, cap: capOf('floor'), items: [], touched: true }; this.piles.push(c); } for (const i of items) add(c.items!, i); this.fx.touch(); this.hooks.dirty(); }
  addCrate(q: Structure, items: Item[]) { const id = 'b' + q.id, b = this.world.buildingAt(q.x, q.z); this.fixture.set(id, { id, kind: 'crate', x: q.x, z: q.z, yaw: q.yaw, room: b ? b.roomAt(q.x, q.z) : '', hw: .45, hd: .3 }); this.boxes.push({ id, kind: 'crate', x: q.x, z: q.z, cap: capOf('crate'), items, touched: true }); }
  syncBoxes() { for (const c of this.boxes) { const f = this.fixture.get(c.id); if (f) { c.x = f.x; c.z = f.z; c.room = f.room; } } }

  // ---------------------------------------------------------------- lifecycle
  start(rules: Rules, look: Appearance, who: Who = NOBODY, roll = false) {
    this.rules = { ...DEFAULT_RULES, ...rules }; if (roll) { this.seed = 1 + Math.floor(Math.random() * 1e6); this.hidden = null; } if (roll) this.env.s.start = SEASON_START[this.rules.season]; this.world.garage.reset(this.seed, this.rules.cars); this.syncBoxes(); this.skills.begin(who); this.bind(); this.make.picked = {}; this.body.s = fresh(); this.body.rule = rules.infection; this.baseTop = [look.top, look.topColor]; this.inv = []; this.hand = null; this.pack = look.pack ? make(look.pack === 2 ? 'hikingbag' : 'schoolbag') : null; this.hat = look.hat ? make(look.hat === 1 ? 'cap' : 'beanie') : null; this.top = null; this.started = this.env.s.minutes; const w = make('water'); w.u = 2; add(this.inv, w); this.fx.clear(); for (const k of this.skills.job.kit) add(this.inv, k === 'nails' ? make('nails', 30) : k.startsWith('seed') ? make(k, 8) : fresh_(k)); if (rules.kit) { if (!this.pack) this.pack = make('schoolbag'); for (const k of ['bat', 'hammer', 'opener', 'beans', 'beans', 'lighter']) if (!this.inv.some(i => i.id === k && k !== 'beans')) add(this.inv, fresh_(k)); add(this.inv, make('bandage', 4)); add(this.inv, make('nails', 20)); }
    this.horde.populate(this.world, this.zcfg, this.world.seed + Math.floor(Math.random() * 1e6), this.player.x, this.player.z); this.county.begin(this.rules.grid); this.lookChanged = true;
  }
  private get zcfg() { const r = this.rules; return { count: r.zombies, speed: r.speed, strength: r.strength, senses: r.senses }; }
  /** Connects the survivor's traits and the world's rules to the systems that read them. */
  private bind() { this.body.mods = this.skills.mods; this.skills.rate = this.rules.xp; this.env.freq = Math.max(.2, this.rules.weather); }
  save(): SessionSave {
    const boxes: Record<string, Item[]> = {}; for (const c of this.boxes) if (c.touched && c.items) boxes[c.id] = c.items;
    return structuredClone({ rules: this.rules, body: this.body.s, inv: this.inv, hand: this.hand ? this.inv.indexOf(this.hand) : -1, pack: this.pack, hat: this.hat, top: this.top, baseTop: this.baseTop, boxes, piles: this.piles.filter(p => p.items?.length).map(p => [p.x, p.z, p.items!] as [number, number, Item[]]), horde: this.horde.save(), corpses: this.horde.list.map(z => { const c = this.bodies.get(z.id); return c?.touched ? c.items : null; }), stains: this.fx.stains, kills: this.kills, alarms: this.rung, started: this.started, people: this.skills.save(), picked: this.make.picked, county: this.county.save(), seed: this.seed, ...(this.drive.car ? { car: this.drive.car.i } : {}) });
  }
  load(s: SessionSave) {
    s = structuredClone(s); this.seed = s.seed ?? this.world.seed; this.hidden = null; if (!s.county) this.world.garage.reset(this.seed); else { const g = this.world.garage, c = g.save(); g.reset(this.seed, s.rules.cars); g.load(c); } this.syncBoxes(); const known = (l: Item[]) => l.filter(i => ITEMS[i.id]); this.rules = { ...DEFAULT_RULES, ...s.rules }; this.body.s = { ...fresh(), ...s.body }; this.body.rule = this.rules.infection; this.skills.load(s.people); this.bind(); this.make.picked = s.picked ?? {}; const held = s.inv[s.hand]; this.inv = known(s.inv); this.hand = held && this.inv.includes(held) ? held : null; this.pack = s.pack; this.hat = s.hat; this.top = s.top; this.baseTop = s.baseTop; for (const c of this.boxes) if (s.boxes[c.id]) { c.items = known(s.boxes[c.id]); c.touched = true; }
    this.piles = s.piles.map(([x, z, items], i) => ({ id: `p${i}`, kind: 'floor', x, z, cap: capOf('floor'), items: known(items), touched: true })); this.horde.load(s.horde, this.zcfg, this); this.horde.list.forEach((z, i) => { if (z.st === 'dead') { const c = this.corpse(z); if (s.corpses[i]) { c.items = known(s.corpses[i]!); c.touched = true; } } }); this.fx.stains = s.stains; this.fx.touch(); this.kills = s.kills; this.rung = s.alarms; this.started = s.started; this.lookChanged = true; this.county.load(s.county, this.rules.grid); if (s.car !== undefined) { const v = this.world.garage.list[s.car]; if (v) { this.drive.car = v; this.world.garage.release(v); } } if (!s.county) this.horde.settle(this.world, 92, this.player.x, this.player.z);
  }
  /** What the survivor visibly wears, for rebuilding the mesh. */
  look(l: Appearance): Appearance { return { ...l, pack: this.pack ? ITEMS[this.pack.id].wear!.v : 0, hat: this.hat ? ITEMS[this.hat.id].wear!.v : 0, top: this.top ? 2 : this.baseTop[0], topColor: this.top ? 4 : this.baseTop[1] }; }
  get weaponMesh(): MeshKind | null { if (this.task?.tool) return this.task.tool; if (this.make.placing?.piece) return null; if (this.drive.car) return null; return this.hand ? def(this.hand).weapon?.mesh ?? null : null; }
  get topName() { return this.top ? def(this.top).name : TOPS[this.baseTop[0]]; }
  get survived() { return Math.max(0, this.env.s.minutes - this.started); }

  // ---------------------------------------------------------------- zombie host
  bite(z: Z, crowd: number) {
    const p = this.player; if (this.over) return; if (p.run && p.speed > 3 && Math.random() < .6) return; if (Math.random() > .82 + crowd * .05 - this.skills.mods.turn) return; const back = Math.abs(angDiff(p.yaw, Math.atan2(z.x - p.x, z.z - p.z))) > 1.9; this.cancel(); this.make.cancel(); this.wake('Something has hold of you.');
    if (back && this.pack && Math.random() < .35) { this.hooks.say('It tears at your pack.'); this.snd.at('rip', 0, 0); return; }
    const inj = this.body.attack((this.top ? def(this.top).wear!.arm : null) ?? ARMOUR[this.top ? 2 : this.baseTop[0]] ?? ARMOUR[3], crowd); this.shake = .5; if (!p.busy) p.act('hurt', undefined, .4); const dx = p.x - z.x, dz = p.z - z.z, l = Math.hypot(dx, dz) || 1;
    if (!inj) { this.hooks.say('Your sleeve takes it.'); this.snd.at('rip', 0, 0); this.hooks.buzz(40); return; } this.hurt = 1; this.snd.at('hurt', 0, 0); this.hooks.buzz(inj.kind === 'bite' ? 220 : 90); this.fx.spray(p.x, p.y + 1.2, p.z, dx / l, dz / l, inj.kind === 'scratch' ? 4 : 9); this.hooks.say(`${WOUND_NAME[inj.kind]}. ${PARTS[inj.part]}.`); this.hooks.dirty();
  }
  sound(k: 'moan' | 'alert' | 'bash' | 'glass' | 'wood' | 'thud' | 'step' | 'snarl', x: number, z: number, v: number) { const p = this.player, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) * (this.skills.mods.hear < 0 ? 2 : 1); if (d > 30) return; const seen = this.world.col.los(p.x, p.z, x, z) ? 1 : .5; this.snd.at(k, clamp((dx - dz) / 14, -1, 1), v * seen * Math.pow(1 - d / 30, 1.6)); if (k === 'glass' || k === 'wood') this.fx.splinters(x, 1.2, z, k === 'glass'); }
  onDeath(z: Z) { this.kills++; this.corpse(z); const c = this.lie(z); this.fx.stain(c.x, c.z, .7 + Math.random() * .4); for (const g of this.horde.prune(70, this.player.x, this.player.z)) this.bodies.delete(g.id); }
  private lie(z: Z) { const s = Math.sin(z.yaw) * z.dir, c = Math.cos(z.yaw) * z.dir; return { x: z.x + s * .9, z: z.z + c * .9 }; }
  private corpse(z: Z): Container { let c = this.bodies.get(z.id); if (!c) { const q = this.lie(z); c = { id: `z${z.id}.${z.v}.${Math.round(z.seed * 1e6)}`, kind: 'corpse', x: q.x, z: q.z, cap: capOf('corpse'), items: null }; this.bodies.set(z.id, c); } return c; }
  noise(r: number, x = this.player.x, z = this.player.z) { this.horde.noise(this, x, z, r); }
  /** Footfalls: how far they carry depends on the feet. */
  tread(r: number) { this.noise(r * this.skills.mods.noise * (this.player.sneak ? 1 - this.skills.lv('sneak') * .06 : 1)); }
  /** Glass broke or a lock was forced at this house. */
  tripAlarm(b: number) { const h = this.world.buildings[b]; if (!h || !ALARMED.has(h.def.id) || this.rung.includes(h.def.id)) return; this.rung.push(h.def.id); if (this.skills.mods.alarm) { this.hooks.say('You reach in and cut the alarm wire.'); return; } this.alarm = { id: h.def.id, t: 32, x: h.def.x + h.W / 2, z: h.def.z + h.D / 2, beat: 0 }; this.hooks.say('A house alarm. Run.'); }

  // ---------------------------------------------------------------- fighting
  /** Distance from the survivor to a zombie, measured to the nearest point of the body when it is on the ground. */
  reach(q: Z): number { const p = this.player; if (upright(q)) return Math.hypot(q.x - p.x, q.z - p.z); const s = Math.sin(q.yaw) * q.dir, c = Math.cos(q.yaw) * q.dir, t = clamp((p.x - q.x) * s + (p.z - q.z) * c, .2, 1.65); return Math.hypot(q.x + s * t - p.x, q.z + c * t - p.z); }
  private bearing(q: Z): number { const p = this.player; if (upright(q)) return Math.atan2(q.x - p.x, q.z - p.z); const s = Math.sin(q.yaw) * q.dir, c = Math.cos(q.yaw) * q.dir, t = clamp((p.x - q.x) * s + (p.z - q.z) * c, .3, 1.6); return Math.atan2(q.x + s * t - p.x, q.z + c * t - p.z); }
  private pick(range: number, arc: number, standing = false): Z | null { const p = this.player; let best: Z | null = null, bs = 1e9; for (const q of this.horde.list) { if (q.st === 'dead' || (standing && !upright(q))) continue; const d = this.reach(q); if (d > range) continue; const a = Math.abs(angDiff(p.yaw, this.bearing(q))); if (a > arc && d > .7) continue; if (!this.world.col.los(p.x, p.z, q.x, q.z)) continue; const s = d + a * (range > 4 ? 2.2 : .55) + (upright(q) ? 0 : .45); if (s < bs) { bs = s; best = q; } } return best; }
  get gun() { return this.hand ? def(this.hand).weapon?.gun ?? null : null; }
  attack(first = false) {
    const p = this.player; if (this.make.placing?.piece || this.drive.car) return; if (this.over || this.asleep || p.busy || this.cd > 0) return; if (this.task) { if (this.task.busy === 'reload' && !(first && (this.hand?.a ?? 0) > 0)) return; this.cancel(); } const w = this.hand ? def(this.hand).weapon : undefined; if (w?.gun) { this.fire(); return; }
    if (!w) { const t = this.pick(1.5, 2); if (t && !upright(t)) this.stomp(); else this.shove(); return; }
    const t = this.pick(w.range + .75, 2.1) ?? this.pick(w.range + .4, 3.2), lying = !!t && !upright(t), tired = this.body.s.stamina < 12, sk = this.skills.lv(weaponSkill(this.hand!.id)), dur = w.time * (1 - sk * .025) * (1 + (1 - this.body.arms) * .6) * (tired ? 1.35 : 1), yaw = t ? this.bearing(t) : p.yaw; p.act(lying ? 'chop' : w.style === 'stab' ? 'stab' : ['bat', 'nailbat', 'club', 'plank', 'pan'].includes(w.mesh) && Math.random() < .7 ? 'swing' : 'chop', yaw, dur); this.cd = dur * .96; this.snd.at('swing', 0, .4 + w.time * .5);
    this.step(t, w.range * .8, dur); this.blow = { t: dur * .4, fn: () => this.land(w, yaw) };
  }
  /** A short lunge that closes the last bit of distance, so a thumb does not have to be exact. */
  private step(t: Z | null, want: number, dur: number) { if (!t) { this.lunge = null; return; } const gap = Math.min(.6, this.reach(t) - want), a = this.bearing(t); this.lunge = gap > .03 ? { t: dur * .38, vx: Math.sin(a) * gap / (dur * .38), vz: Math.cos(a) * gap / (dur * .38) } : null; }
  private land(w: import('../data/items').WeaponDef, yaw: number) {
    const p = this.player, hits = this.horde.list.filter(q => q.st !== 'dead' && this.reach(q) <= w.range + .12 && (Math.abs(angDiff(yaw, this.bearing(q))) < .8 || this.reach(q) < .45) && this.world.col.los(p.x, p.z, q.x, q.z)).sort((a, b) => this.reach(a) - this.reach(b)).slice(0, w.multi); this.body.use(w.stam * (hits.length ? 1 : .7)); if (!hits.length || !this.hand) return; const kind = weaponSkill(this.hand.id), sk = this.skills.lv(kind), str = this.skills.lv('strength') - 3;
    const dx = Math.sin(yaw), dz = Math.cos(yaw), panic = 1 - this.body.s.panic * .15;
    hits.forEach((q, i) => { const lying = !upright(q), behind = Math.abs(angDiff(q.yaw, yaw)) < 1.1 && q.aware < .5, crit = Math.random() < w.crit + sk * .015; let d = w.dmg * (1 + sk * .05) * (1 + str * .04) * this.body.arms * panic * (.85 + Math.random() * .35) * (i ? .6 : 1); if (lying) d *= 1.75; if (behind) d *= w.style === 'stab' ? 5 : 2.4; else if (crit) d *= 2.3; const dead = this.horde.strike(this, q, d, dx, dz, w.knock, w.down * (behind ? 1.6 : 1) * (1 + sk * .04 + str * .03)); this.skills.gain(kind, dead ? 10 : 3); this.skills.gain('strength', dead ? 2.5 : 1); this.fx.spray(q.x, lying ? .3 : 1.35, q.z, dx * .8, dz * .8, dead ? 14 : 7); if (dead) this.snd.at('crack', 0, 1); });
    this.snd.at(w.style === 'stab' ? 'stab' : 'hit', 0, 1); this.shake = Math.max(this.shake, .22); this.hooks.buzz(28); this.noise(6); const it = this.hand; if (it && it.c !== undefined && Math.random() < .75) { it.c = Math.max(0, it.c - w.wear * (this.skills.who.job === 'mechanic' ? .75 : 1) * (1 - this.skills.lv('upkeep') * .07)); this.skills.gain('upkeep', .5); if (it.c <= 0) { this.hooks.say(`The ${def(it).name.toLowerCase()} breaks.`); this.snd.at('wood', 0, .9); take(this.inv, it); this.hand = null; this.lookChanged = true; } }
  }
  shove() {
    const p = this.player; if (this.make.placing?.piece || this.drive.car) return; if (this.over || this.asleep || p.busy || this.cd > 0) return; if (this.task) this.cancel(); const t = this.pick(1.6, 2.2, true), yaw = t ? this.bearing(t) : p.yaw, dur = .5 * (1 + (1 - this.body.arms) * .5); p.act('shove', yaw, dur); this.cd = dur; this.snd.at('swing', 0, .35); this.step(t, .8, dur);
    this.blow = { t: dur * .4, fn: () => { this.body.use(6.5); const dx = Math.sin(yaw), dz = Math.cos(yaw); let n = 0; for (const q of this.horde.list) if (n < 3 && upright(q) && this.reach(q) < 1.15 && Math.abs(angDiff(yaw, this.bearing(q))) < 1.05 && this.world.col.los(p.x, p.z, q.x, q.z)) { n++; const behind = Math.abs(angDiff(q.yaw, yaw)) < 1.1; this.horde.strike(this, q, 1, dx, dz, .85 * this.body.arms + .15, (.24 + (behind ? .4 : 0) + (p.run ? .25 : 0)) * this.body.arms); q.flash = 0; } if (n) { this.snd.at('thud', 0, .7); this.hooks.buzz(18); this.noise(4); } } };
  }
  private stomp() {
    const p = this.player, t = this.pick(1.5, 3.2); if (!t) return; const yaw = this.bearing(t), dur = .62; p.act('stomp', yaw, dur); this.cd = dur; this.step(t, .55, dur);
    this.blow = { t: dur * .42, fn: () => { this.body.use(7); if (t.st === 'dead' || upright(t) || this.reach(t) > 1.05) return; const dead = this.horde.strike(this, t, (24 + Math.random() * 18) * this.body.legs, Math.sin(yaw), Math.cos(yaw), 0, 0); this.fx.spray(t.x, .25, t.z, 0, 0, dead ? 12 : 5); this.snd.at(dead ? 'crack' : 'hit', 0, .9); this.shake = .2; this.hooks.buzz(25); this.noise(5); } };
  }
  private fire() {
    const it = this.hand!, g = this.gun!, p = this.player; if (!it.a) { if (count(this.inv, g.ammo)) this.reload(); else { this.snd.click(); this.hooks.say(`No ${ITEMS[g.ammo].name.toLowerCase()} left.`); this.cd = .4; } return; }
    this.autoAim = 1.1; const t = this.pick(g.range, 1.1, true) ?? this.pick(6, 3.2, true) ?? this.pick(2, 1.5), yaw = t ? this.bearing(t) : p.yaw; p.hold = yaw; p.yaw += angDiff(p.yaw, yaw) * .8; it.a--; const dur = g.pellets > 1 ? .85 : .42; p.act('fire', yaw, dur); this.cd = dur; const dx = Math.sin(yaw), dz = Math.cos(yaw), y = p.y + 1.36;
    let far = g.range; const st = g.steady * (1 + this.skills.lv('aim') * .04) * this.skills.mods.steady * this.body.steady * (.66 + .34 * this.steady) * (p.speed > .5 ? .72 : 1), hitZ = (q: Z, k: number) => { const d = this.reach(q), c = clamp(st * (1 - Math.max(0, d - 1.8) / g.range * .55) * k, .08, .97); this.skills.gain('aim', 1.5); if (Math.random() > c) return; this.skills.gain('aim', g.pellets > 1 ? 2 : 6); far = Math.min(far, d); const head = Math.random() < (this.aim ? .42 : .26), dead = this.horde.strike(this, q, g.dmg * (.8 + Math.random() * .4) * (head ? 2 : 1) * (g.pellets > 1 ? clamp(1.35 - d / g.range, .4, 1) : 1), dx, dz, g.pellets > 1 ? .5 : .3, g.pellets > 1 ? .5 : .15); this.fx.spray(q.x, 1.35, q.z, dx * 1.5, dz * 1.5, dead ? 16 : 8); if (dead) this.snd.at('crack', 0, .6); };
    if (g.pellets > 1) { const cone = this.horde.list.filter(q => q.st !== 'dead' && this.reach(q) < g.range && Math.abs(angDiff(yaw, this.bearing(q))) < .3 && this.world.col.los(p.x, p.z, q.x, q.z)).sort((a, b) => this.reach(a) - this.reach(b)); for (let i = 0; i < g.pellets; i++) { const live = cone.filter(q => q.st !== 'dead'); if (live.length) hitZ(live[Math.min(live.length - 1, (Math.random() * Math.min(3, live.length)) | 0)], 1); } } else if (t) hitZ(t, 1);
    this.steady *= .35; this.shake = g.pellets > 1 ? .7 : .45; this.fx.muzzle(p.x, y, p.z, dx, dz, far); this.snd.gun(g.pellets > 1, !!this.world.buildingAt(p.x, p.z)); this.hooks.buzz(70); this.noise(g.noise); this.body.s.panic = clamp(this.body.s.panic + .03, 0, 1); if (Math.random() < .5) it.c = Math.max(.05, (it.c ?? 1) - .004); this.hooks.dirty();
  }
  reload() {
    const it = this.hand, g = this.gun; if (!it || !g || this.task) return; if ((it.a ?? 0) >= g.mag) { this.hooks.say('Already loaded.'); return; } if (!count(this.inv, g.ammo)) { this.hooks.say(`No ${ITEMS[g.ammo].name.toLowerCase()}.`); return; }
    this.run('Reloading', g.reload * (2 - this.body.steady) * (1 - this.skills.lv('reload') * .06), 'reload', () => { spend(this.inv, g.ammo, 1); it.a = (it.a ?? 0) + 1; this.snd.at('load', 0, .8); this.skills.gain('reload', 4); }, () => this.hand === it && (it.a ?? 0) < g.mag && count(this.inv, g.ammo) > 0);
  }

  // ---------------------------------------------------------------- timed tasks
  run(label: string, dur: number, busy: Task['busy'], done: () => void, loop?: () => boolean, beat?: () => void) { this.cancel(); this.task = { label, t: 0, dur, busy, done, loop, beat, next: .25 }; }
  cancel() { this.task = null; }
  sleep(yaw: number, soft = true) { this.soft = soft;
    if (this.body.s.tired < .3) { this.hooks.say("You're not tired enough to sleep."); return; } if (this.horde.hunting) { this.hooks.say('Not while they are after you.'); return; } if (this.body.pain > .55) { this.hooks.say('It hurts too much to sleep.'); return; } void yaw; this.asleep = true; this.player.torch = false; this.aim = false; this.cancel(); this.hooks.say('You lie down with your boots on.');
  }
  wake(why = '') { if (!this.asleep) return; this.asleep = false; if (why) this.hooks.say(why); this.hooks.dirty(); }

  // ---------------------------------------------------------------- belongings
  get capacity() { const m = this.skills.mods; return (10 + (this.skills.lv('strength') - 3) * 1.2) * m.cap + m.carry + (this.pack ? (def(this.pack).cap ?? 0) * (m.cap > 1 ? 1.1 : 1) : 0); }
  get load_() { return total(this.inv); }
  /** 0 when within limits, 1 when at the absolute maximum. */
  get heavy() { return clamp((this.load_ / this.capacity - 1) * 2, 0, 1); }
  near(): Container[] {
    if (this.drive.car) return []; const p = this.player, out: { c: Container; d: number }[] = [], here = this.world.buildingAt(p.x, p.z), room = here ? here.roomAt(p.x, p.z) : '';
    for (const c of this.boxes) { const f = this.fixture.get(c.id)!; if (Math.abs(c.x - p.x) > 3 || Math.abs(c.z - p.z) > 3) continue; const dx = p.x - f.x, dz = p.z - f.z, s = Math.sin(f.yaw), k = Math.cos(f.yaw), lx = dx * k - dz * s, lz = dx * s + dz * k, d = Math.hypot(Math.max(0, Math.abs(lx) - f.hw), Math.max(0, Math.abs(lz) - f.hd)); if (d > .8 || (f.room && f.room !== room) || (!f.room && here)) continue; out.push({ c, d }); }
    for (const c of this.piles) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 1.4 && this.world.col.los(p.x, p.z, c.x, c.z)) out.push({ c, d: d + .2 }); }
    for (const z of this.horde.list) if (z.st === 'dead' && z.settled) { const d = this.reach(z); if (d < .95 && this.world.col.los(p.x, p.z, z.x, z.z)) out.push({ c: this.corpse(z), d: d + .15 }); }
    return out.sort((a, b) => a.d - b.d).map(o => o.c);
  }
  peek(c: Container) { if (c.items) return c.items; const l = open(c, this.seed, this.rules.loot * this.scarcity(c)); this.stash.get(c.id)?.forEach(k => add(l, fresh_(k))); this.county.found(c); for (const v of this.world.garage.list) if (v.keyAt === c.id && !v.key) add(l, this.drive.key(v.i)); return l; }
  /** The few things a long game cannot do without are always somewhere. Where is different every time. */
  private hidden: Map<string, string[]> | null = null;
  private get stash() { if (this.hidden) return this.hidden; const m = new Map<string, string[]>(), r = rng(this.seed * 7 + 3); r(); for (const [k, n, kinds] of [['generator', 2, 'shed pallet autoshelf shelf lumber'], ['carbattery', 2, 'shed autoshelf shelf'], ['radio', 1, 'desk nightstand bookshelf dresser'], ['shovel', 1, 'shed toolrack'], ['hose', 1, 'shed shelf autoshelf'], ['jerrycan', 1, 'shed shelf autoshelf trunk']] as const) { const l = this.world.stores.filter(f => kinds.split(' ').includes(f.kind)); for (let i = 0; i < n; i++) { const f = l[Math.floor(r() * l.length)]; m.set(f.id, [...(m.get(f.id) ?? []), k]); } } return (this.hidden = m); }
  /** Other people have been through here too. The longer it has been, the less is left. */
  private scarcity(c: Container) { return c.kind === 'corpse' ? 1 : Math.max(.45, 1 - Math.max(0, this.env.day - 6) * .012); }
  /** The pile at the survivor's feet, created when first needed. */
  floor(): Container { const p = this.player; let c = this.piles.find(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.1); if (!c) { c = { id: `p${Date.now()}`, kind: 'floor', x: p.x + Math.sin(p.yaw) * .5, z: p.z + Math.cos(p.yaw) * .5, cap: capOf('floor'), items: [], touched: true }; if (this.world.col.hit(c.x, c.z, .1)) { c.x = p.x; c.z = p.z; } this.piles.push(c); } return c; }
  grab(c: Container, it: Item, n = it.n): boolean {
    const l = this.peek(c); if (!l.includes(it)) return false; const kg = (weigh(it) / it.n) * n; if (this.make.placing?.piece) { this.hooks.say('Your hands are full.'); return false; } if (this.load_ + kg > this.capacity * 1.5) { this.hooks.say("You can't carry any more."); return false; } const got = take(l, it, n); c.touched = true; add(this.inv, got); this.after(c); return true;
  }
  stow(c: Container, it: Item, n = it.n): boolean { const l = this.peek(c); if (!this.inv.includes(it)) return false; if (total(l) + ITEMS[it.id].kg * n > c.cap) { this.hooks.say(`The ${containerName(c).toLowerCase()} is full.`); return false; } if (it === this.hand && n >= it.n) { this.hand = null; this.lookChanged = true; } const got = take(this.inv, it, n); c.touched = true; add(l, got); this.after(c); return true; }
  private after(c: Container) { this.snd.at('item', 0, .5); if (c.kind === 'floor') { if (!c.items?.length) this.piles = this.piles.filter(p => p !== c); this.fx.touch(); } this.hooks.dirty(); }
  drop(it: Item, n = it.n) { this.stow(this.floor(), it, n); }
  equip(it: Item | null) { if (this.over) return; if (it && this.make.placing?.piece) { this.hooks.say('Your hands are full.'); return; } this.hand = it; this.aim = false; this.player.hold = null; this.cancel(); this.lookChanged = true; this.snd.at('item', 0, .6); this.hooks.dirty(); }
  /** Weapons for the hotbar, best condition first, stable while nothing changes. */
  get arms() { let boards = 0; return this.inv.filter(i => def(i).weapon && (i.id !== 'plank' || i === this.hand || !boards++)); }
  private spendUse(it: Item) { if (it.u !== undefined && it.u > 1) it.u--; else if (def(it).refill) it.u = 0; else if (it.n > 1) it.n--; else { take(this.inv, it); if (it === this.hand) this.equip(null); } this.hooks.dirty(); }
  private tap() { const p = this.player, b = this.world.buildingAt(p.x, p.z); return b?.taps.find(f => b.roomAt(p.x, p.z) === f.room && Math.hypot(f.x - p.x, f.z - p.z) < 1.5) ?? null; }
  /** A tap that still runs. */
  get atTap() { return this.county.wet ? this.tap() : null; }
  get dryTap() { return !this.county.wet && !!this.tap(); }
  drinkTap() { this.run('Drinking', 1.6, 'eat', () => { this.body.s.thirst = clamp(this.body.s.thirst - .3, 0, 1); this.snd.at('drink', 0, .8); }, () => this.body.s.thirst > .05 && !!this.atTap); }
  fill(it: Item) { this.run('Filling', 1.2, 'hands', () => { it.u = def(it).uses; this.snd.at('drink', 0, .6); this.hooks.dirty(); }); }
  /** The wound a dressing would go to first. */
  worst(kind: 'bandage' | 'disinfect'): Injury | null { const l = this.body.s.injuries.filter(i => (kind === 'bandage' ? !i.band : !i.clean)); return l.sort((a, b) => (kind === 'bandage' ? b.bleed - a.bleed : b.fester + (b.kind === 'scratch' ? 0 : 1) - a.fester - (a.kind === 'scratch' ? 0 : 1)))[0] ?? null; }
  treat(i: Injury, it: Item) {
    const d = def(it), lv = this.skills.lv('aid'); if (d.med === 'bandage') this.run(`Bandaging ${PARTS[i.part].toLowerCase()}`, 2.6 * (1 - lv * .07), 'hands', () => { this.body.bandage(i, Math.min(1, (d.clean ?? .5) + lv * .04)); this.skills.gain('aid', 14); this.spendUse(it); this.snd.at('rip', 0, .5); }); else if (d.med === 'disinfect') this.run(`Cleaning ${PARTS[i.part].toLowerCase()}`, 2 * (1 - lv * .07), 'hands', () => { this.body.disinfect(i); this.skills.gain('aid', 10); this.spendUse(it); this.hooks.say('It burns.'); });
  }
  verbs(it: Item): Verb[] {
    const d = def(it), v: Verb[] = [], b = this.body, mine = this.inv.includes(it); if (!mine) return v; const add_ = (label: string, run: () => void) => v.push({ label, run });
    if (d.weapon) { if (this.hand === it) add_('Put away', () => this.equip(null)); else add_('Equip', () => this.equip(it)); if (d.weapon.gun && this.hand === it) add_('Reload', () => this.reload()); }
    if (d.wear) add_('Wear', () => this.wear(it));
    if (it.id === 'radio') add_('Listen', () => this.listen()); if (it.id === 'generator') add_('Set up', () => { this.hooks.bag(); this.make.startPlan(PLAN.generator); });
    if (d.food || (d.water && !d.refill) || d.booze || d.wake) { const drink = d.cat === 'Drink'; add_(drink ? 'Drink' : 'Eat', () => { if (d.opener && !this.inv.some(o => def(o).opens)) { this.hooks.say('You need a can opener or a knife.'); return; } if (!drink && b.s.hunger < .04) { this.hooks.say("You're full."); return; } this.run(drink ? 'Drinking' : 'Eating', drink ? 1.6 : 2.8, 'eat', () => { const k = d.uses ?? 1, cook = this.skills.lv('cooking'); b.s.hunger = clamp(b.s.hunger - (d.food ?? 0) / k * (d.hot ? 1 + cook * .05 : 1), 0, 1); if (d.joy) b.s.joy = clamp(b.s.joy + d.joy * (d.hot ? 1 + cook * .06 : 1), 0, 1); if (d.hot) b.s.cold = Math.max(0, b.s.cold - .18); const old = d.keep ? 1 - (it.f ?? 1) : 0, bad = old >= 1; if (bad) b.s.joy = Math.max(0, b.s.joy - .15); if ((bad || d.risk || old > .85) && !(this.skills.mods.gut && !bad) && Math.random() < (bad ? .75 : Math.max(d.risk ?? 0, old > .85 ? .12 : 0))) { b.s.poison = clamp(b.s.poison + .55 + Math.random() * .3, 0, 1); this.later(6, () => this.hooks.say('That was a mistake. Your stomach turns.')); } b.s.thirst = clamp(b.s.thirst - (d.water ?? 0) / (d.booze ? 1 : k), 0, 1); b.s.drunk = clamp(b.s.drunk + (d.booze ?? 0) / (d.uses ? 2 : 1), 0, 1); b.s.tired = clamp(b.s.tired - (d.wake ?? 0), 0, 1); b.s.panic = clamp(b.s.panic - (d.calm ?? 0), 0, 1); this.snd.at(drink ? 'drink' : 'eat', 0, .7); this.spendUse(it); }); }); }
    if (d.refill) { if (it.u) add_('Drink', () => this.run('Drinking', 1.4, 'eat', () => { b.s.thirst = clamp(b.s.thirst - .2, 0, 1); it.u!--; this.snd.at('drink', 0, .7); this.hooks.dirty(); })); if (this.atTap && (it.u ?? 0) < d.uses!) add_('Fill', () => this.fill(it)); }
    if (d.med === 'bandage' || d.med === 'disinfect') { const w = this.worst(d.med); if (w) add_(d.med === 'bandage' ? 'Bandage' : 'Clean wound', () => this.treat(w, it)); }
    if (d.med === 'pain') add_('Take', () => this.run('Swallowing', 1, 'eat', () => { b.s.pills = clamp(b.s.pills + .55, 0, 1); this.spendUse(it); })); if (d.med === 'antibiotic') add_('Take', () => this.run('Swallowing', 1, 'eat', () => { for (const i of b.s.injuries) { i.fester = Math.max(0, i.fester - .6); i.clean = true; } this.spendUse(it); }));
    if (d.rip) add_('Rip up', () => this.run('Ripping', 1.8, 'hands', () => { take(this.inv, it); add(this.inv, make('rag', d.rip!)); this.snd.at('rip', 0, .8); this.hooks.dirty(); }));
    if (it.id === 'tape') { const w = this.hand; if (w && !def(w).weapon?.gun && (w.c ?? 1) < .9) add_(`Repair ${def(w).name.toLowerCase()}`, () => this.run('Repairing', 3, 'hands', () => { w.c = Math.min(1, (w.c ?? 0) + .3 + this.skills.lv('upkeep') * .05); this.skills.gain('upkeep', 14); this.spendUse(it); this.snd.at('rip', 0, .6); })); }
    if (d.calm && !d.food && !d.booze) add_(it.id === 'book' ? 'Read' : 'Smoke', () => this.run(it.id === 'book' ? 'Reading' : 'Smoking', it.id === 'book' ? 6 : 3, 'hands', () => { b.s.panic = clamp(b.s.panic - d.calm!, 0, 1); b.s.joy = clamp(b.s.joy + (d.joy ?? 0) + (it.id === 'smokes' ? (this.skills.mods.smoker ? .25 : .03) : 0), 0, 1); if (it.id === 'smokes') b.s.smoke = 0; if (d.uses) this.spendUse(it); }));
    if (d.teach) { const k = d.teach; add_(this.skills.read.includes(k) ? 'Already read' : 'Study', () => { if (this.skills.read.includes(k)) { this.hooks.say('You know it by heart.'); return; } if (this.dark > .6 && !this.player.torch && !this.world.buildingAt(this.player.x, this.player.z)) { this.hooks.say('Too dark to read.'); return; } this.run('Studying', 9, 'hands', () => { this.skills.read.push(k); this.skills.gain(k, 12); this.hooks.say(`${SKILLS[k][0]} will come faster now.`); this.hooks.dirty(); }); }); }
    if (d.toss) add_('Throw', () => { this.hooks.bag(); this.make.toss(it); });
    return v;
  }
  /** How well the clothes hold heat, in degrees. */
  get warmth() { return (this.top ? def(this.top).wear!.warm ?? 9 : [5, 7, 9, 1.5][this.baseTop[0]] ?? 3) + (this.hat ? (ITEMS[this.hat.id].wear!.v === 2 ? 2.5 : .5) : 0); }
  /** The air where the survivor stands. */
  get air(): Air { const p = this.player, e = this.env, v = this.drive.car; if (v) return { temp: v.on && v.glass > 0 ? Math.max(e.temp, 18) : e.temp + (v.glass > 0 ? 4 : 1), rain: 0, warmth: this.warmth + 2, fire: false, inside: v.glass > 0 }; const h = this.world.buildingAt(p.x, p.z), inB = !!h, fire = this.make.fires(inB ? 5 : 2.6).length > 0; return { temp: h ? this.indoors(h) : e.temp, rain: inB ? 0 : e.rain * (e.snowing ? .3 : 1), warmth: this.warmth + (this.asleep ? (this.soft ? 9 : 6) : 0), fire, inside: inB }; }
  /** A furnace holds a house at 17 degrees while there is power. Without it, walls only take the edge off. */
  indoors(h: Building) { const t = this.env.temp; return this.county.live(h) ? Math.max(t, 17) : t + clamp((16 - t) * .3, 0, 7); }
  /** Tunes in. Needs a battery in the radio or power in the wall. */
  listen() { const b = this.world.buildingAt(this.player.x, this.player.z), wall = !!b && this.county.live(b); if (!wall && !count(this.inv, 'battery')) { this.hooks.say('Dead. It needs a battery.'); return; } this.run('Listening', 4, 'hands', () => { if (!wall && Math.random() < .25) { spend(this.inv, 'battery', 1); this.hooks.dirty(); } const l = this.county.broadcast(); this.noise(7); this.hooks.radio(l); this.body.s.joy = clamp(this.body.s.joy + .03, 0, 1); this.skills.gain('electrical', 2); }, undefined, () => this.snd.at('static', 0, .7)); }
  wear(it: Item) { const slot = def(it).wear!.slot, old = this[slot]; take(this.inv, it); this[slot] = it; if (old) add(this.inv, old); this.lookChanged = true; this.snd.at('rip', 0, .4); this.hooks.dirty(); }
  strip(slot: 'pack' | 'hat' | 'top') { const it = this[slot]; if (!it) return; this[slot] = null; add(this.inv, it); this.lookChanged = true; this.hooks.dirty(); }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    const p = this.player, b = this.body, e = this.env; this.dark = e.dark; this.cd = Math.max(0, this.cd - dt); this.shake = Math.max(0, this.shake - dt * 1.9); this.hurt = Math.max(0, this.hurt - dt * .9);
    if (this.asleep) { e.s.minutes += dt * 55; if (b.s.tired <= .01) this.wake('You wake.'); else if (this.horde.list.some(z => z.aware >= 1 && upright(z) && Math.hypot(z.x - p.x, z.z - p.z) < 14)) this.wake('A noise. You are awake at once.'); else if (b.s.thirst > .93 || b.bleeding > .3) this.wake('You wake feeling terrible.'); }
    if (this.lunge) { [p.x, p.z] = this.world.col.move(p.x, p.z, this.lunge.vx * dt, this.lunge.vz * dt, .26); if ((this.lunge.t -= dt) <= 0) this.lunge = null; }
    if (this.blow && (this.blow.t -= dt) <= 0) { const f = this.blow.fn; this.blow = null; if (!this.over) f(); }
    if (this.task) { this.task.t += dt; if (p.run && p.speed > 3 && !this.drive.car) this.cancel(); else if (this.task.t >= this.task.dur) { const t = this.task; t.done(); if (this.task === t) { if (t.loop?.()) t.t = 0; else this.task = null; } } }
    for (const q of this.due) q.t -= dt; const ready = this.due.filter(q => q.t <= 0); if (ready.length) { this.due = this.due.filter(q => q.t > 0); ready.forEach(q => q.f()); }
    { const t = this.task; if (t?.beat && t.t >= t.next) { t.next += .75; t.beat(); } if (t && t.t < t.next - .75) t.next = .25; }
    if (this.attackHeld) this.attack(); if (this.weaponMesh !== this.shown) { this.shown = this.weaponMesh; this.lookChanged = true; }
    // aiming
    this.autoAim = Math.max(0, this.autoAim - dt); const g = this.gun, aiming = !this.drive.car && (this.aim || this.autoAim > 0) && !this.over && !p.busy && !this.asleep; this.target = aiming ? this.pick(g ? g.range : 2.6, this.target ? 1.7 : 1.35, !!g) ?? this.pick(5, 3.2, true) : null; if (aiming) { p.hold = this.target ? this.bearing(this.target) : p.speed > .3 ? null : p.hold; this.steady = damp(this.steady, p.speed > .5 ? .35 : 1, 2.4, dt); } else { p.hold = null; this.steady = 0; }
    // the horde, and being hemmed in by it
    this.horde.chill = clamp(1 + (e.temp + 1) * .03, .72, 1);
    this.horde.update(this.asleep ? Math.min(.05, dt * 1.6) : dt, this);
    if (!p.busy && !this.over && !this.drive.car) for (const z of this.horde.list) if (upright(z)) { const dx = p.x - z.x, dz = p.z - z.z, d = Math.hypot(dx, dz); if (d < .5 && d > .001) { const k = (.5 - d) / d; [p.x, p.z] = this.world.col.move(p.x, p.z, dx * k * .55, dz * k * .55, .26); [z.x, z.z] = this.world.col.move(z.x, z.z, -dx * k * .45, -dz * k * .45, .22); } }
    let threat = 0; for (const z of this.horde.list) { const d = Math.hypot(z.x - p.x, z.z - p.z), see = d < 26 && this.world.col.los(p.x, p.z, z.x, z.z); z.alpha = damp(z.alpha, see ? 1 : d < this.skills.mods.hear && z.st !== 'dead' ? .4 : 0, see ? 9 : 5, dt); if (see && z.st !== 'dead' && d < 9) threat += (1 - d / 9) * (z.aware >= 1 ? 1.2 : .35); } this.threat = damp(this.threat, threat, 3, dt);
    b.fit = this.skills.lv('fitness'); b.dash = this.skills.lv('sprint'); this.skills.mood = b.s.joy > .72 ? 1.15 : b.s.joy < .25 ? .75 : 1;
    const h = this.asleep ? (dt * 55) / 60 : (dt * 1440) / (e.dayLengthMin * 60) / 60; b.update(h, dt, { effort: this.asleep ? 'sleep' : p.run && p.speed > 2.5 ? 'sprint' : p.speed > .3 || p.fighting ? 'move' : 'rest', heavy: this.heavy, threat: this.threat, air: this.air }); this.make.update(dt, h * 60); this.county.update(dt, h * 60); this.drive.update(dt); this.world.blink = e.day < 4;
    if (!this.over && p.speed > .5) { const g = this.skills; if (p.run) { g.gain('sprint', dt * .9); g.gain('fitness', dt * .6); } else if (p.sneak) g.gain('sneak', dt * (this.horde.list.some(z => upright(z) && Math.abs(z.x - p.x) + Math.abs(z.z - p.z) < 16) ? 1.4 : .12)); if (this.load_ > this.capacity * .8) g.gain('strength', dt * .1); }
    const carry = !!this.make.placing?.piece;
    p.lim = { speed: b.legs * (1 - this.heavy * .45) * (carry ? .5 : 1) * (p.run ? 1 + this.skills.lv('sprint') * .015 : 1), sprint: b.canSprint && this.heavy < .7 && !carry, weapon: this.weaponMesh, aim: aiming, busy: this.task?.busy ?? (carry ? 'hands' : null), dead: this.over };
    if (this.alarm) { const a = this.alarm; a.t -= dt; if ((a.beat -= dt) < 0) { a.beat = .5; const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz); this.snd.at('alarm', clamp((dx - dz) / 20, -1, 1), Math.pow(Math.max(0, 1 - d / 70), 1.5)); if (Math.random() < .5) this.noise(48, a.x, a.z); } if (a.t < 0) this.alarm = null; }
    const m = b.moods(this.heavy).filter(q => q.level > 1).map(q => q.key + q.level).join(); if (m !== this.moodSeen) { const fresh_ = b.moods(this.heavy).find(q => q.level > 1 && !this.moodSeen.includes(q.key + q.level)); if (fresh_ && !this.over && fresh_.key !== 'winded') this.hooks.say(`${fresh_.name}.${fresh_.tip ? ' ' + fresh_.tip + '.' : ''}`); this.moodSeen = m; }
    if (b.dead && !this.over) { this.over = true; if (this.drive.car) { this.drive.car.v = 0; this.drive.leave(); } this.asleep = false; this.task = null; this.aim = false; this.attackHeld = false; p.action = null; p.hold = null; p.torch = false; this.snd.at('death', 0, 1); this.fx.stain(p.x, p.z, 1); this.hooks.buzz(400); this.hooks.died(); }
  }
}
