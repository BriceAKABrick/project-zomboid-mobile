import { clamp } from '../core/math';
import { upright } from '../entities/zombies';
import { def, fresh_, make, take, type Item } from './inventory';
import { TANK, type DriveHost, type Vehicle } from './vehicles';
import type { Session } from '../game/session';

export interface Fix { label: string; run: () => void }
export interface PartRow { name: string; state: string; bad: boolean; fixes: Fix[] }
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** The survivor behind a wheel or under a hood. */
export class Driving implements DriveHost {
  /** the car being sat in */ car: Vehicle | null = null; private bell = 0; private crunch = 0; private grab = 0; private run_ = new Set<number>();
  constructor(private s: Session) {}
  get garage() { return this.s.world.garage; }
  /** The car within arm's reach. */
  get close(): Vehicle | null { return this.car ?? (this.s.world.buildingAt(this.s.player.x, this.s.player.z) ? null : this.garage.near(this.s.player.x, this.s.player.z, .95)); }
  hasKey(v: Vehicle) { return v.key || this.s.inv.some(i => i.id === 'carkey' && i.k === v.i); }
  why(v: Vehicle): string { if (v.junk) return 'It will never move again.'; if (v.batt < .1) return 'Nothing. The battery is dead.'; if (v.eng < .04) return 'The engine is finished.'; if (v.fuel <= 0) return 'It cranks and cranks. No fuel.'; return ''; }
  enter(v: Vehicle) {
    const s = this.s, p = s.player; if (v.junk) { s.say('Stripped and dead. Check it for parts.'); return; } s.make.cancel(); s.cancel(); s.aim = false; s.attackHeld = false; this.car = v; p.run = p.sneak = false; p.torch = false; p.speed = 0; p.x = v.x; p.z = v.z; p.yaw = v.yaw; this.garage.release(v); s.snd.at('cardoor', 0, .8); s.noise(6); s.say(this.hasKey(v) ? (v.key ? 'The key is still in it.' : 'The key turns.') : 'No key.'); s.touch();
  }
  leave() {
    const s = this.s, v = this.car, p = s.player; if (!v) return; if (Math.abs(v.v) > 1.5) { s.say('Stop first.'); return; } const W = v.hx + .38, spots: [number, number][] = [[W, .5], [-W, .5], [W, -.6], [-W, -.6], [W, 1.4], [-W, 1.4], [0, -v.hz - .5], [0, v.hz + .5]], spot = spots.map(([a, b]) => this.garage.at(v, a, b)).find(([x, z]) => !s.world.col.hit(x, z, .27) && !s.horde.list.some(q => upright(q) && Math.hypot(q.x - x, q.z - z) < .5)) ?? spots.map(([a, b]) => this.garage.at(v, a, b)).find(([x, z]) => !s.world.col.hit(x, z, .27));
    if (!spot) { s.say('The doors are blocked.'); return; } v.v = 0; v.steer = 0; v.brake = false; this.car = null; this.garage.settle(v); s.syncBoxes(); p.x = spot[0]; p.z = spot[1]; p.y = s.world.col.height(p.x, p.z); p.vx = p.vz = p.speed = 0; s.snd.at('cardoor', 0, .7); s.noise(6); s.touch();
  }
  ignition() {
    const s = this.s, v = this.car; if (!v) return; if (v.on) { v.on = false; s.snd.click(); return; } if (!this.hasKey(v)) { this.hotwire(v); return; }
    s.run('Starting', 1.1, 'hands', () => { v.batt = Math.max(0, v.batt - .03); const no = this.why(v); if (no) { s.say(no); s.snd.at('crank', 0, v.batt < .1 ? .3 : .9); return; } if (Math.random() < .35 + .65 * Math.sqrt(v.eng)) { v.on = true; s.snd.at('ignite', 0, 1); s.noise(24); s.say(v.fuel < 4 ? 'Running, but the needle is on empty.' : 'It runs.'); } else { s.say('It coughs and dies. Try again.'); s.snd.at('crank', 0, .9); s.noise(13); } }, undefined, () => s.snd.at('crank', 0, .7));
  }
  canWire() { const k = this.s.skills; return k.lv('electrical') > 0 || k.lv('mechanics') > 0; }
  hotwire(v: Vehicle) {
    const s = this.s, k = s.skills, lv = Math.max(k.lv('electrical'), k.lv('mechanics')); if (v.key) { s.say('No need. The key is in it.'); return; } if (!this.canWire()) { s.say('Find the key, or learn some electrical or mechanics.'); return; } if (!s.make.tool(['driver', 'knife', 'breadknife'])) { s.say('You need a screwdriver or a knife.'); return; }
    s.run('Hotwiring', 9 - lv * .6, 'hands', () => { if (Math.random() < .4 + lv * .1) { v.key = true; v.dirty = true; s.say('Sparks. The dash lights up.'); k.gain('electrical', 24); s.snd.at('learn', 0, .5); } else { s.say('Wrong pair. Try again.'); k.gain('electrical', 6); } s.touch(); });
  }
  horn(down = true) { const s = this.s, v = this.car; if (!v || !down || this.bell > 0) return; if (v.batt < .05) { s.snd.click(); return; } this.bell = .5; s.snd.at('horn', 0, 1); s.noise(55); }
  lamps() { const v = this.car; if (v) { v.lamps = !v.lamps; v.dirty = true; this.s.snd.click(); } }

  // ---------------------------------------------------------------- moving
  move(dt: number, dir: [number, number]) {
    const v = this.car, p = this.s.player; if (!v) return; this.garage.drive(v, dt, this.s.asleep || this.s.over ? [0, 0] : dir, this); p.x = v.x; p.z = v.z; p.yaw = v.yaw; p.y = this.garage.y(v); p.speed = 0; p.vx = p.vz = 0;
    if (v.on && v.fuel <= 0) { v.on = false; this.s.say('Out of gas.'); }
  }
  bump(k: number, x: number, z: number) { const s = this.s; s.shake = clamp(k * .09, .2, .9); s.sound(k > 5 ? 'glass' : 'thud', x, z, 1); s.snd.at('crash', 0, clamp(k / 9, .25, 1)); s.noise(12 + k * 3); if (k > 7) { const hurt = (k - 6) * 3.2; s.body.s.hp = Math.max(1, s.body.s.hp - hurt); s.hurt = 1; if (Math.random() < .5) s.body.wound([0, 1, 2, 3, 6][(Math.random() * 5) | 0], 'glass'); s.say('You hit the wheel hard.'); } }
  /** Runs into whatever is standing or lying in the way. */
  roll(v: Vehicle) {
    const s = this.s, k = Math.abs(v.v), dx = Math.sin(v.yaw) * Math.sign(v.v || 1), dz = Math.cos(v.yaw) * Math.sign(v.v || 1);
    for (const q of s.horde.list) { if (Math.abs(q.x - v.x) > 4 || Math.abs(q.z - v.z) > 4) continue; const [a, b] = this.garage.local(v, q.x, q.z), ox = v.hx + .26 - Math.abs(a), oz = v.hz + .26 - Math.abs(b); if (ox <= 0 || oz <= 0) { this.run_.delete(q.id); continue; }
      if (upright(q)) { if (k > 2.4 && !this.run_.has(q.id)) { this.run_.add(q.id); const dead = s.horde.strike(s, q, k * k * 1.7 + 8, dx, dz, clamp(k * .16, .3, 1.5), 1); s.fx.spray(q.x, 1, q.z, dx * 1.6, dz * 1.6, dead ? 16 : 9); s.snd.at('hit', 0, 1); s.snd.at('thud', 0, 1); s.shake = Math.max(s.shake, .3); v.v *= .9; v.eng = Math.max(0, v.eng - k * .0016); v.body = Math.max(0, v.body - .008); s.skills.gain('mechanics', .3); } else { const side = Math.sign(a) || 1, [nx, nz] = ox < oz ? this.garage.at(v, side * (v.hx + .3), b) : this.garage.at(v, a, (Math.sign(b) || 1) * (v.hz + .3)); [q.x, q.z] = s.world.col.move(q.x, q.z, (nx - q.x) * .7, (nz - q.z) * .7, .2); } }
      else if (k > 1.5 && !this.run_.has(q.id)) { this.run_.add(q.id); if (q.st !== 'dead') s.horde.strike(s, q, 40 + k * 8, dx, dz, 0, 0); s.fx.spray(q.x, .3, q.z, dx, dz, 6); s.shake = Math.max(s.shake, .22); s.snd.at('hit', 0, .7); v.v *= .95; }
    }
    for (const b of s.world.built.list) if (b.kind === 'stakes' && Math.abs(b.x - v.x) < 3 && Math.abs(b.z - v.z) < 3 && k > .5) { const [a, c] = this.garage.local(v, b.x, b.z); if (Math.abs(a) < v.hx + .3 && Math.abs(c) < v.hz + .3) { v.tires[(c > 0 ? 0 : 2) + (a > 0 ? 1 : 0)] = 0; s.world.built.damage(b, 999); s.say('A tire blows.'); s.snd.at('thud', 0, 1); break; } }
  }
  update(dt: number) {
    const s = this.s, v = this.car; this.bell = Math.max(0, this.bell - dt); for (const q of this.garage.list) if (q.lamps && !q.on) { q.batt = Math.max(0, q.batt - dt * .0011); if (q.batt < .02) { q.lamps = false; q.dirty = true; } }
    if (!v) return; if (s.over) { return; }
    if (v.on && (this.crunch -= dt) < 0) { this.crunch = .8; s.noise(17 + Math.abs(v.v) * 1.6, v.x, v.z); }
    // hands on the glass
    if ((this.grab -= dt) > 0 || Math.abs(v.v) > 4) return; this.grab = .24; let n = 0; for (const q of s.horde.list) { if (!upright(q) || q.aware < .9 || Math.abs(q.x - v.x) + Math.abs(q.z - v.z) > 7 || this.garage.dist(v, q.x, q.z) > .62) continue; n++; if (q.st !== 'attack' && q.st !== 'stagger' && Math.random() < .5) { q.st = 'attack'; q.t = 0; q.hit = false; } if (Math.random() < .3) { if (v.glass > 0) { v.glass = Math.max(0, v.glass - .045 * (s.rules.strength ?? 1)); s.sound('bash', q.x, q.z, .9); if (v.glass <= 0) { s.sound('glass', q.x, q.z, 1); s.say('The windows are gone.'); v.dirty = true; } } else if (n < 4 && Math.random() < .5) s.bite(q, Math.min(3, n)); } }
  }

  // ---------------------------------------------------------------- under the hood
  private use(it: Item) { const s = this.s; if (s.inv.includes(it)) { take(s.inv, it, 1); s.lost(it); } else for (const c of s.near()) if (c.items?.includes(it)) { take(c.items, it, 1); c.touched = true; } }
  private job(label: string, dur: number, xp: number, f: () => void) { const s = this.s, at = this.close, lv = s.skills.lv('mechanics'); s.run(label, dur * (1 - lv * .06), 'hands', () => { if (!at || this.close !== at) { s.say('You walked away from it.'); return; } f(); s.skills.gain('mechanics', xp); s.snd.at('ratchet', 0, .9); s.noise(8); const v = this.close; if (v) v.dirty = true; s.touch(); }, undefined, () => s.snd.at('ratchet', 0, .6)); }
  rows(v: Vehicle): PartRow[] {
    const s = this.s, t = (ids: string[]) => s.make.tool(ids), wr = t(['wrench']), lv = s.skills.lv('mechanics'), out: PartRow[] = [], can = [...s.inv, ...s.near().flatMap(c => c.items ?? [])].find(i => def(i).can), hose = t(['hose']), flats = v.tires.filter(q => q < .08).length, low = v.tires.indexOf(Math.min(...v.tires)), spare = t(['tire']);
    if (v.junk) { out.push({ name: 'Engine', state: v.body > .02 ? 'Seized, parts left' : 'Stripped', bad: true, fixes: v.body > .02 && wr ? [{ label: 'Strip', run: () => this.job('Stripping the engine', 9, 20, () => { v.body = 0; s.make.give(make('parts', 1 + (Math.random() < .3 + lv * .06 ? 1 : 0))); }) }] : [] }); const best = Math.max(...v.tires), n = v.tires.indexOf(best); out.push({ name: 'Wheels', state: best > .2 ? 'One is still good' : 'All ruined', bad: best <= .2, fixes: best > .2 && wr ? [{ label: 'Take one', run: () => this.job('Taking a wheel', 7, 10, () => { v.tires[n] = 0; s.make.give(fresh_('tire')); }) }] : [] }); }
    else {
      out.push({ name: 'Key', state: v.key ? 'In the ignition' : this.hasKey(v) ? 'In your bag' : 'Missing', bad: !this.hasKey(v), fixes: this.hasKey(v) ? [] : [{ label: 'Hotwire', run: () => this.hotwire(v) }] });
      out.push({ name: 'Engine', state: pct(v.eng), bad: v.eng < .3, fixes: v.eng < .95 && wr && s.make.have('parts') ? [{ label: 'Repair', run: () => this.job('Repairing the engine', 9, 26, () => { const p = t(['parts']); if (!p) return; this.use(p); v.eng = Math.min(1, v.eng + .22 + lv * .05); }) }] : [] });
      out.push({ name: 'Battery', state: v.batt < .02 ? 'Dead' : pct(v.batt), bad: v.batt < .12, fixes: wr && t(['carbattery']) && v.batt < .9 ? [{ label: 'Replace', run: () => this.job('Fitting a battery', 4, 12, () => { const b = t(['carbattery']); if (!b) return; this.use(b); v.batt = 1; }) }] : [] });
      out.push({ name: 'Tires', state: flats ? `${flats} flat` : `Worst ${pct(Math.min(...v.tires))}`, bad: flats > 0, fixes: wr && spare && v.tires[low] < .8 ? [{ label: 'Change', run: () => this.job('Changing a tire', 7, 14, () => { const q = t(['tire']); if (!q) return; this.use(q); v.tires[low] = 1; }) }] : [] });
      out.push({ name: 'Windows', state: v.glass <= 0 ? 'Broken' : pct(v.glass), bad: v.glass <= 0, fixes: v.glass < .9 && s.make.have('~tape') && s.make.have('tarp') ? [{ label: 'Patch', run: () => this.job('Patching the windows', 5, 8, () => { s.make.use([['~tape', 1], ['tarp', 1]]); v.glass = Math.max(v.glass, .6); }) }] : [] });
    }
    const L = Math.min(can ? 10 - (can.u ?? 0) : 0, v.fuel), P = can ? Math.min(can.u ?? 0, TANK - v.fuel) : 0; out.push({ name: 'Fuel', state: `${v.fuel.toFixed(v.fuel < 10 ? 1 : 0)} of ${TANK} L`, bad: v.fuel < 2, fixes: [...(can && P >= 1 && !v.junk ? [{ label: 'Pour in', run: () => this.job('Refueling', 3, 2, () => { v.fuel += P; can.u = (can.u ?? 0) - P; s.snd.at('drink', 0, .7); }) }] : []), ...(can && hose && L >= 1 ? [{ label: 'Siphon', run: () => this.job('Siphoning', 5, 4, () => { const n = Math.floor(L); v.fuel -= n; can.u = (can.u ?? 0) + n; s.snd.at('drink', 0, .7); }) }] : [])] });
    return out;
  }
  /** What is missing to work on this car, for the line under the list. */
  hint(v: Vehicle) { const m = this.s.make, need = [...(m.tool(['wrench']) ? [] : ['a wrench']), ...(v.junk || v.eng > .9 || m.have('parts') ? [] : ['engine parts']), ...(v.junk || Math.min(...v.tires) > .3 || m.tool(['tire']) ? [] : ['a spare tire']), ...(v.junk || v.batt > .3 || m.tool(['carbattery']) ? [] : ['a car battery'])]; return need.length ? `You could use ${need.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : ''; }
  /** Pumps work while the station has power. */
  pumpAt() { const p = this.s.player; return this.s.world.pumps.find(q => Math.hypot(q.x - p.x, q.z - p.z) < (this.car ? 3.6 : 1.7)) ?? null; }
  pump() {
    const s = this.s, c = s.county, st = s.world.buildings.find(b => b.def.id === 't1')!; if (!c.live(st)) { s.say('The pump is dead. No power.'); return; } if (c.gas < 1) { s.say('A gurgle, then nothing. The station is dry.'); return; } const v = this.car, can = s.inv.find(i => def(i).can && (i.u ?? 0) < 10), room = v ? TANK - v.fuel : can ? 10 - (can.u ?? 0) : 0; if (room < 1) { s.say(v ? 'The tank is full.' : 'You need a gas can with room in it.'); return; } if (v?.on) { s.say('Turn the engine off first.'); return; }
    const n = Math.min(v ? 5 : 10, room, c.gas); s.run('Pumping', v ? 2.4 : 3, 'hands', () => { c.gas -= n; if (v) v.fuel += n; else if (can) can.u = (can.u ?? 0) + n; s.snd.at('drink', 0, .8); s.touch(); }, () => !!v && this.car === v && TANK - v.fuel >= 1 && c.gas >= 1 && !!this.pumpAt(), () => s.noise(9));
  }
  key(i: number): Item { const it = fresh_('carkey'); it.k = i; it.tag = `Key: ${this.garage.name(this.garage.list[i]).toLowerCase()}`; return it; }
}
