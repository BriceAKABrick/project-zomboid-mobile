import { CROPS } from '../data/craft';
import { ITEMS } from '../data/items';
import { WORLD_D, WORLD_W } from '../data/neighborhood';
import { clamp, rng } from '../core/math';
import { START_MIN, WEATHER_NAMES } from '../world/sky';
import { def, type Container, type Item } from './inventory';
import type { Building } from '../world/building';
import type { Structure } from '../world/built';
import type { Session } from '../game/session';
import type { Z } from '../entities/zombies';

export interface CountySave { power: number; water: number; gas: number; seen: string; next: number; herd: number; told: number }
const NEVER = 1e9, CELL = 8, CX = Math.ceil(WORLD_W / CELL), CZ = Math.ceil(WORLD_D / CELL);
/** Reach of a generator, measured to the wall of the house. */
export const GEN_REACH = 5;
/** What has been on the air, by day. The county keeps talking until the people doing it are gone. */
const AIR: [number, string[]][] = [
  [1, ['This is Harlan County Emergency Radio. Stay inside. Lock your doors. Do not approach the injured, even people you know.', 'Shelter at the consolidated school is full. Repeat, full.']],
  [2, ['Harlan County Emergency Radio. The National Guard has pulled back to the river. County Road 9 is closed at both ends.', 'If you have been bitten, separate yourself from others. We are sorry.']],
  [3, ['This is Dale, still at the station. The sheriff has not answered since last night.', 'They follow noise. That is the one thing everybody agrees on.']],
  [5, ['Dale here. Fill every tub and bottle you own. The pumping station is running with nobody in it.', 'I can see the plant from the roof. One stack still smoking.']],
  [8, ['It is just me now. I will read the weather for as long as this lasts.', 'Something big is moving on the highway. Hundreds. Stay off the road.']],
  [12, ['Dale. Slept two hours. If you are hearing this, plant something. Cans run out.', 'Somebody signaled me with a mirror from the grain elevator. So it is not only me.']],
  [18, ['The cold thins them. They stiffen up. Do not trust it.', 'I have the generator down to an hour a day.']],
  [26, ['This is a recording. If you are hearing it, the station is still standing.', 'They follow noise. Stay warm. Plant something. This is Dale.']],
];

/** The county outside the survivor's control: the grid, the water, what spoils, what grows, and who walks through. */
export class County {
  power = NEVER; water = NEVER; gas = 220; private seen = new Uint8Array(CX * CZ); private next = 0; private herdAt = 0; private told = 0; private tick = 0; private herd: { list: Z[]; dir: number } | null = null; private herdT = 0; private hum = 0; stage = -1; private liveKey = '';
  constructor(private s: Session) {}
  private get now() { return this.s.env.s.minutes; }
  get lit() { return this.now < this.power; }
  get wet() { return this.now < this.water; }
  begin(days: number) { const n = this.now, r = Math.random; if (days < 0) this.power = this.water = NEVER; else { this.power = n + days * 1440 * (.4 + r() * .6); this.water = days ? this.power + r() * 2.5 * 1440 : n; } this.gas = 120 + Math.round(r() * 160); this.seen.fill(0); this.next = n + 500 + r() * 600; this.herdAt = n + (2 + r() * 2) * 1440; this.told = 0; this.herd = null; this.refresh(true); }
  save(): CountySave { return { power: Math.round(this.power), water: Math.round(this.water), gas: Math.round(this.gas), seen: [...this.seen].join(''), next: Math.round(this.next), herd: Math.round(this.herdAt), told: this.told }; }
  load(d: CountySave | undefined, days: number) { this.begin(days); if (d) { this.power = d.power; this.water = d.water; this.gas = d.gas; this.next = d.next; this.herdAt = d.herd; this.told = d.told; [...d.seen].forEach((c, i) => { if (i < this.seen.length) this.seen[i] = c === '1' ? 1 : 0; }); } this.refresh(true); }

  // ---------------------------------------------------------------- power
  gens(b: Building): Structure[] { return this.s.world.built.list.filter(q => q.kind === 'generator' && q.lit && Math.hypot(Math.max(b.def.x - q.x, 0, q.x - b.def.x - b.W), Math.max(b.def.z - q.z, 0, q.z - b.def.z - b.D)) < GEN_REACH); }
  live(b: Building) { return this.lit || this.gens(b).length > 0; }
  /** Tells the world which windows may glow. */
  refresh(force = false) { const w = this.s.world, k = w.buildings.map(b => (this.live(b) ? 1 : 0)).join('') + (this.lit ? 1 : 0); if (k === this.liveKey && !force) return; this.liveKey = k; w.grid = this.lit; w.buildings.forEach((b, i) => { const on = this.live(b); if (b.live !== on || force) { b.live = on; w.touch(i); } }); }

  // ---------------------------------------------------------------- food
  /** Fresh food lost per game minute, 1 = room temperature. */
  private rate(c: Container | null): number { const s = this.s, t = s.env.temp; if (c && (c.kind === 'fridge' || c.kind === 'cooler')) { const b = s.world.buildings.find(q => c.id.startsWith(q.def.id + '.')); if (b && this.live(b)) return .1; } return t < -1 ? .06 : t < 5 ? .3 : t > 24 ? 1.5 : 1; }
  private age(l: Item[], min: number) { let hit = false; for (const i of l) { const k = ITEMS[i.id].keep; if (!k) continue; const was = i.f ?? 1; i.f = Math.max(0, was - min / (1440 * k)); if (was > 0 && i.f <= 0) hit = true; } return hit; }
  /** Food nobody has looked at yet has been sitting there since the outbreak. */
  found(c: Container) { const s = this.s, past = Math.max(0, this.now - START_MIN), chill = c.kind === 'fridge' || c.kind === 'cooler', on = chill ? Math.min(past, Math.max(0, this.power - START_MIN)) : 0, eff = 600 + on * .1 + (past - on); let h = 7; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) | 0; const r = rng(h); for (const i of c.items!) if (def(i).keep) i.f = clamp(1 - r() * .3 - eff / (1440 * def(i).keep!), 0, 1); void s; }

  // ---------------------------------------------------------------- garden
  grow(q: Structure, min: number) {
    const s = this.s, c = q.crop ? CROPS[q.crop] : null, t = s.env.temp, out = !s.world.buildingAt(q.x, q.z); q.fill = clamp((q.fill ?? 0) - min / 1440 * .5 + (out ? s.env.rain * (t > 0 ? 1 : .2) * min / 90 : 0), 0, 1); if (!c || q.dead) return; const was = q.grow ?? 0;
    if (t < c.frost) { q.chill = (q.chill ?? 0) + min * (c.frost - t); if (q.chill > 240) { q.dead = true; s.world.built.touch(); if (Math.hypot(q.x - s.player.x, q.z - s.player.z) < 30) s.say(`Frost has killed the ${c.name.toLowerCase()}.`); } return; } q.chill = Math.max(0, (q.chill ?? 0) - min * .2);
    if (q.fill <= 0) { q.dry = (q.dry ?? 0) + min; if (q.dry > 2880) { q.dead = true; s.world.built.touch(); } return; } q.dry = 0; q.grow = Math.min(1, was + min / (1440 * c.days) * clamp((t - 1) / 9, .1, 1.15)); if (Math.floor(was * 6) !== Math.floor(q.grow * 6)) s.world.built.touch();
  }

  // ---------------------------------------------------------------- what people hear
  forecast() { const e = this.s.env, n = e.peek(), cold = e.temp < 0; const w = WEATHER_NAMES[n.weather].toLowerCase(), h = Math.max(1, Math.round((e.s.next - e.s.minutes) / 60)); return `Weather: ${w === 'rain' && cold ? 'snow' : w === 'clear' ? 'clearing' : w} within ${h === 1 ? 'the hour' : `${h} hours`}. ${e.temp < 3 ? 'Freezing tonight.' : ''}`.trim(); }
  broadcast(): string[] { const d = this.s.env.day, row = [...AIR].reverse().find(a => a[0] <= d) ?? AIR[0], out = [...row[1]]; if (d < 26) { const left = (this.power - this.now) / 1440; if (left > 0 && left < 2.5) out.push('The plant says it will not make the week. Expect to lose power.'); else if (this.lit && left < 30) out.push('Power is holding. Nobody can tell me for how long.'); if ((this.herdAt - this.now) / 1440 < 1) out.push('A large group is reported heading for Main Street. Keep quiet and let them pass.'); out.push(this.forecast()); } this.told = d; return out; }

  // ---------------------------------------------------------------- the map
  look(x: number, z: number, r = 13) { let any = false; for (let j = Math.max(0, Math.floor((z - r) / CELL)); j <= Math.min(CZ - 1, Math.floor((z + r) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - r) / CELL)); i <= Math.min(CX - 1, Math.floor((x + r) / CELL)); i++) if (!this.seen[j * CX + i]) { this.seen[j * CX + i] = 1; any = true; } return any; }
  known(x: number, z: number) { return !!this.seen[clamp(Math.floor(z / CELL), 0, CZ - 1) * CX + clamp(Math.floor(x / CELL), 0, CX - 1)]; }

  // ---------------------------------------------------------------- frame
  update(dt: number, min: number) {
    const s = this.s, was = this.tick; this.tick += min; const on = this.lit, wet = this.wet;
    if (this.liveKey && on !== (this.liveKey.at(-1) === '1')) { this.refresh(); if (!on) { s.say(s.world.buildingAt(s.player.x, s.player.z) ? 'The refrigerator shudders and stops. The power is out.' : 'Every light on the street goes out at once.'); s.snd.at('thud', 0, .6); } }
    if (this.wetWas !== null && this.wetWas !== wet && !wet) s.say('Somewhere the pipes knock, and stop.'); this.wetWas = wet;
    if (Math.floor(was / 10) !== Math.floor(this.tick / 10)) {
      this.look(s.player.x, s.player.z); this.refresh(); if (this.age(s.inv, 10 * this.rate(null))) s.say('Something in your bag has gone off.'); for (const c of s.boxes) if (c.items?.length) this.age(c.items, 10 * this.rate(c)); for (const c of s.piles) if (c.items) this.age(c.items, 10 * this.rate(null));
      for (const q of s.world.built.list) if (q.kind === 'plot') this.grow(q, 10); const st = this.overgrowth; if (st !== this.stage) { this.stage = st; s.world.overgrow(st); }
    }
    if ((this.eye += dt) > .4) { this.eye = 0; this.look(s.player.x, s.player.z); }
    for (const q of s.world.built.list) if (q.kind === 'generator' && q.lit) { q.fill = Math.max(0, q.fill! - min); if (q.fill <= 0) { q.lit = false; s.world.built.touch(); this.refresh(); s.say('The generator runs dry.'); } }
    if ((this.hum += dt) > 2) { this.hum = 0; for (const q of s.world.built.list) if (q.kind === 'generator' && q.lit) s.noise(19, q.x, q.z); }
    if (this.now > this.next) { this.next = this.now + 700 + Math.random() * 1300; this.event(); }
    if (this.now > this.herdAt && s.rules.zombies) { this.herdAt = this.now + (2.4 + Math.random() * 3) * 1440; this.march(); }
    if (this.herd && (this.herdT -= dt) < 0) { this.herdT = 3; const h = this.herd; h.list = h.list.filter(z => z.st !== 'dead'); for (const z of h.list) if (z.st === 'idle' || (z.st === 'wander' && z.aware < .3)) { z.gx = clamp(z.x + h.dir * (18 + Math.random() * 10), 3, WORLD_W - 3); z.gz = 35 + Math.random() * 5; z.st = 'hunt'; z.t = 0; } if (!h.list.length || h.list.every(z => (h.dir > 0 ? z.x > WORLD_W - 14 : z.x < 14))) this.herd = null; }
  }
  private eye = 1; private wetWas: boolean | null = null;
  /** 0 to 3: how far the weeds have got. */
  get overgrowth() { const d = this.s.env.day; return d < 10 ? 0 : d < 25 ? 1 : d < 50 ? 2 : 3; }
  /** Far-off things that move the dead around. */
  private event() { const s = this.s, x = 12 + Math.random() * (WORLD_W - 24), z = 28 + Math.random() * 20, k = Math.random(), far = Math.hypot(x - s.player.x, z - s.player.z); if (k < .5) { s.say(far < 45 ? 'Gunshots, close.' : 'Gunshots, a long way off.'); for (let i = 0; i < 3 + Math.random() * 4; i++) s.later(i * .55, () => s.snd.at('far', clamp((x - s.player.x) / 60, -1, 1), clamp(1.2 - far / 120, .25, 1))); s.noise(46, x, z); } else if (k < .75) { s.say('A car alarm starts up somewhere and dies.'); for (let i = 0; i < 6; i++) s.later(i * .6, () => s.snd.at('alarm', clamp((x - s.player.x) / 60, -1, 1), clamp(.5 - far / 160, .05, .4))); s.noise(40, x, z); } else { s.say('A helicopter passes over and does not stop.'); s.snd.at('heli', 0, .9); s.noise(60); } }
  /** A herd comes in at one end of the road and walks through town. */
  march() { const s = this.s, dir = Math.random() < .5 ? 1 : -1, x0 = dir > 0 ? 4 : WORLD_W - 4, n = Math.round((8 + Math.random() * 8) * clamp(s.rules.zombies / 60, .5, 2) * (1 + Math.min(1, s.env.day / 40))), list: Z[] = []; if (s.horde.list.filter(z => z.st !== 'dead').length > 420) return; for (let i = 0; i < n; i++) { const x = x0 + dir * Math.random() * 8, z = 34.8 + Math.random() * 5.4; if (s.world.col.hit(x, z, .3)) continue; const q = s.horde.spawn(x, z); q.st = 'hunt'; q.gx = x + dir * 22; q.gz = 35 + Math.random() * 5; list.push(q); } this.herd = { list, dir }; if (Math.abs(x0 - s.player.x) < 70) s.say('A low sound from the road, like a crowd leaving a game.'); }
}
