import { CROPS, FORAGE, PLAN, SALVAGE, FIXED, type Plan, type Recipe } from '../data/craft';
import { ITEMS } from '../data/items';
import { SKILLS } from '../data/people';
import { FURNITURE } from '../art/furniture';
import { clamp } from '../core/math';
import { add, def, fresh_, make, rotten, take, weigh, type Container, type Item } from './inventory';
import type { Session } from '../game/session';
import type { Door, Piece, Window_ } from '../world/building';
import type { Structure } from '../world/built';

export interface Placing { plan?: Plan; piece?: Piece; turn: number; x: number; z: number; yaw: number; ok: boolean; why: string; busy: boolean }
export interface Need { label: string; have: number; want: number }
const HAMMERS = ['hammer', 'stoneaxe'], PRY = ['crowbar', 'hammer'], BREAK = ['hammer', 'crowbar', 'saw', 'axe', 'stoneaxe'];
export const MAX_BOARDS = 4;
/** Game minutes one liter runs a generator, and how much the tank holds. */
export const GEN_LITER = 150, GEN_MAX = GEN_LITER * 12;
export const pieceName = (k: string) => ({ bed1: 'Single bed', bed2: 'Double bed', tv: 'TV stand', diningtable: 'Dining table', roundtable: 'Round table', coffee: 'Coffee table', fallenchair: 'Fallen chair', officechair: 'Office chair', floorlamp: 'Floor lamp', trashbin: 'Trash bin', uppers: 'Wall cabinet' } as Record<string, string>)[k] ?? k[0].toUpperCase() + k.slice(1);

/** Everything the survivor makes, moves, boards up or takes apart. */
export class Making {
  placing: Placing | null = null; lures: { x: number; z: number; t: number; beat: number }[] = []; picked: Record<string, number> = {}; private smokeT = 0; private stakeT = 0; private flame = 0;
  constructor(private s: Session) { s.world.built.onGone = q => this.gone(q); }

  // ---------------------------------------------------------------- materials
  /** Pockets plus anything already opened within reach. */
  private pools(): { list: Item[]; c: Container | null }[] { return [{ list: this.s.inv, c: null }, ...this.s.near().filter(c => c.items).map(c => ({ list: c.items!, c }))]; }
  /** Number available. `a|b` accepts either; `~x` counts uses left in things that hold more than one. */
  have(k: string): number { if (k === '~water' && (this.s.atTap || this.barrel(1))) return 99; const use = k[0] === '~', ids = k.replace('~', '').split('|'); return this.pools().reduce((n, p) => n + p.list.reduce((m, i) => m + (ids.includes(i.id) && !rotten(i) ? (use ? i.u ?? 0 : i.n) : 0), 0), 0); }
  tool(ids: string[]): Item | null { for (const p of this.pools()) for (const i of p.list) if (ids.includes(i.id)) return i; return null; }
  /** Spends a list of materials for something that is not a recipe. */
  use(l: [string, number][]) { l.forEach(([k, n]) => this.consume(k, n)); }
  private consume(k: string, n: number) {
    if (k === '~water') { if (this.s.atTap) return; const b = this.barrel(1); if (b) { b.fill! -= n; this.s.world.built.stir = true; return; } }
    const use = k[0] === '~', ids = k.replace('~', '').split('|'); for (const p of this.pools()) for (const i of [...p.list]) { if (n <= 0) return; if (!ids.includes(i.id) || (use && !i.u) || rotten(i)) continue; if (p.c) p.c.touched = true;
      if (use) { const t = Math.min(n, i.u!); i.u! -= t; n -= t; if (!i.u && !def(i).refill) take(p.list, i); } else { const t = Math.min(n, i.n); n -= t; if (t >= i.n) { take(p.list, i); this.s.lost(i); } else i.n -= t; } }
  }
  private name(k: string) { const ids = k.replace('~', '').split('|'); if (k === '~water') return 'Water'; const n = ids.slice(0, 3).map(i => ITEMS[i].name); return n.length > 1 ? n.map((q, i) => (i ? q.toLowerCase() : q)).join(', ').replace(/, ([^,]*)$/, ids.length > 3 ? ', $1 or similar' : ' or $1') : n[0]; }
  needs(use: [string, number][]): Need[] { return use.map(([k, want]) => ({ label: this.name(k), have: Math.min(99, this.have(k)), want })); }
  toolNeeds(need: string[][] = []): { label: string; ok: boolean }[] { return need.map(g => ({ label: g.length > 2 ? `${ITEMS[g[0]].name} or similar` : this.name(g.join('|')), ok: !!this.tool(g) })); }
  /** Puts an item in the pack, or on the ground when there is no room. */
  give(it: Item) { const s = this.s; if (s.load_ + weigh(it) <= s.capacity * 1.5) add(s.inv, it); else { const f = s.floor(); f.items ??= []; add(f.items, it); f.touched = true; s.touchFloor(); } s.touch(); }

  // ---------------------------------------------------------------- recipes
  get heat(): boolean { const s = this.s, p = s.player, b = s.world.buildingAt(p.x, p.z); if (b && s.county.live(b) && b.stores.some(f => f.kind === 'stove' && f.room === b.roomAt(p.x, p.z) && Math.hypot(f.x - p.x, f.z - p.z) < 1.7)) return true; return this.fires(1.9).length > 0; }
  fires(r: number): Structure[] { const p = this.s.player; return this.s.world.built.list.filter(q => (q.kind === 'campfire' || q.kind === 'hearth') && q.lit && Math.hypot(q.x - p.x, q.z - p.z) < r && this.s.world.buildingAt(q.x, q.z) === this.s.world.buildingAt(p.x, p.z)); }
  /** Why a recipe cannot be made right now, or an empty string. */
  block(r: Recipe): string { if (r.skill && this.s.skills.lv(r.skill[0]) < r.skill[1]) return `Needs ${SKILLS[r.skill[0]][0].toLowerCase()} ${r.skill[1]}`; if (r.need && !r.need.every(g => this.tool(g))) return 'Missing a tool'; if (!r.use.every(([k, n]) => this.have(k) >= n)) return 'Missing materials'; if (r.heat && !this.heat) return 'Needs a stove or a lit fire'; return ''; }
  craft(r: Recipe) {
    const s = this.s, why = this.block(r); if (why) { s.say(`${why}.`); return; } const lv = s.skills.lv(r.xp[0]);
    s.run(r.name, r.time * (1 - lv * .04), 'hands', () => { if (this.block(r)) return; r.use.forEach(([k, n]) => this.consume(k, n)); const it = fresh_(r.out[0], r.out[1], clamp(.6 + lv * .06, .6, 1)); this.give(it); s.skills.gain(...r.xp); s.snd.at(r.heat ? 'eat' : 'item', 0, .8); });
  }

  // ---------------------------------------------------------------- plans and placement
  blockPlan(p: Plan): string { if (this.s.skills.lv('carpentry') < p.skill) return `Needs carpentry ${p.skill}`; if (!p.need.every(g => this.tool(g))) return 'Missing a tool'; if (!p.use.every(([k, n]) => this.have(k) >= n)) return 'Missing materials'; return ''; }
  startPlan(p: Plan) { const w = this.blockPlan(p); if (w) { this.s.say(`${w}.`); return; } this.cancel(); this.s.cancel(); this.placing = { plan: p, turn: 0, x: 0, z: 0, yaw: 0, ok: false, why: '', busy: false }; this.aim(); this.s.say('Walk it into position.'); }
  /** Picks a piece of furniture up. It stays in hand until it is set down. */
  lift(p: Piece) { const s = this.s; if (FIXED.has(p.kind)) { s.say('It is fixed in place.'); return; } this.cancel(); s.cancel(); s.world.liftPiece(p); s.equip(null); this.placing = { piece: p, turn: 0, x: p.x, z: p.z, yaw: p.yaw, ok: false, why: '', busy: false }; this.aim(); s.snd.at('thud', 0, .5); s.say('Heavy. Set it down when you are ready.'); }
  rotate() { if (this.placing && !this.placing.busy) { this.placing.turn++; this.aim(); } }
  cancel() { const p = this.placing; if (!p) return; if (p.piece) { this.s.world.dropPiece(p.piece); this.syncBoxes(); } this.placing = null; }
  private free(x: number, z: number, w: number, d: number, yaw: number, pad: number): boolean { const c = Math.cos(yaw), s = Math.sin(yaw), hx = w / 2 - pad, hz = d / 2 - pad, nx = Math.max(2, Math.ceil(w / .25)), nz = Math.max(2, Math.ceil(d / .25)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const lx = -hx + (2 * hx * i) / nx, lz = -hz + (2 * hz * j) / nz; if (this.s.world.col.hit(x + lx * c + lz * s, z - lx * s + lz * c, .03)) return false; } return true; }
  /** Finds where the thing in hand would go, and whether it fits there. */
  aim() {
    const q = this.placing; if (!q || q.busy) return; const p = this.s.player, w = this.s.world, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); q.ok = false; q.why = '';
    if (q.plan?.edge) {
      const X = p.x + fx * .95, Z = p.z + fz * .95, alongZ = (Math.abs(fx) > Math.abs(fz)) !== (q.turn % 2 === 1); q.yaw = alongZ ? Math.PI / 2 : 0; q.x = alongZ ? Math.round(X) : Math.floor(X) + .5; q.z = alongZ ? Math.floor(Z) + .5 : Math.round(Z);
      const dx = alongZ ? Math.abs(p.x - q.x) : Math.max(0, Math.abs(p.x - q.x) - .5), dz = alongZ ? Math.max(0, Math.abs(p.z - q.z) - .5) : Math.abs(p.z - q.z);
      if (w.built.list.some(b => PLAN[b.kind].edge && Math.abs(b.x - q.x) + Math.abs(b.z - q.z) < .1)) q.why = 'Something is already built there'; else if (Math.hypot(dx, dz) < .36) q.why = 'You are standing in the way'; else if (!this.free(q.x, q.z, 1, .1, q.yaw, .16) || this.crowded(q.x, q.z, .55)) q.why = 'Something is in the way'; else q.ok = true; return;
    }
    const D = q.plan ?? FURNITURE[q.piece!.kind], turn = Math.round(p.yaw / (Math.PI / 2)) * (Math.PI / 2) + Math.PI + q.turn * Math.PI / 2; q.yaw = turn; const across = Math.abs(Math.sin(turn)) > .5, ex = (across ? D.d : D.w) / 2, ez = (across ? D.w : D.d) / 2, half = Math.abs(fx) * ex + Math.abs(fz) * ez;
    for (let r = half + .76; r >= half + .3; r -= .075) { const X = Math.round((p.x + fx * r) * 20) / 20, Z = Math.round((p.z + fz * r) * 20) / 20; q.x = X; q.z = Z; const inside = Math.abs(p.x - X) < ex + .27 && Math.abs(p.z - Z) < ez + .27; if (inside) break; if (!w.col.los(p.x, p.z, X, Z) || !this.free(X, Z, D.w, D.d, q.yaw, .02) || this.crowded(X, Z, Math.max(ex, ez) + .1)) continue; const b = w.buildingAt(X, Z), same = [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([i, j]) => w.buildingAt(X + i * ex * .9, Z + j * ez * .9) === b && (!b || b.roomAt(X + i * ex * .9, Z + j * ez * .9) === b.roomAt(X, Z))); if (!same) continue; q.ok = true; break; }
    if (!q.ok) { q.why = 'There is no room'; return; } const id = q.plan?.id, indoors = !!w.buildingAt(q.x, q.z); if (indoors && (id === 'campfire' || id === 'barrel' || id === 'stakes' || id === 'generator' || id === 'plot')) { q.ok = false; q.why = id === 'campfire' ? 'Not inside the house' : id === 'generator' ? 'The fumes would kill you in here' : 'That belongs outdoors'; }
    if (q.ok && q.plan?.soil) { const ex2 = .4; if ([[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([i, j]) => !['grass', 'leaves'].includes(w.surface(q.x + i * ex2, q.z + j * ex2)))) { q.ok = false; q.why = 'You need bare ground'; } else if (this.s.env.temp < -1) { q.ok = false; q.why = 'The ground is frozen'; } }
  }
  private crowded(x: number, z: number, r: number) { return this.s.horde.list.some(q => q.st !== 'dead' && Math.hypot(q.x - x, q.z - z) < r + .2); }
  place() {
    const q = this.placing, s = this.s; if (!q || q.busy) return; this.aim(); if (!q.ok) { s.say(`${q.why}.`); return; }
    if (q.piece) { s.world.movePiece(q.piece, q.x, q.z, q.yaw); this.syncBoxes(); this.placing = null; s.snd.at('thud', 0, .8); s.noise(6); s.skills.gain('strength', 4); s.touch(); return; }
    const p = q.plan!, lv = s.skills.lv('carpentry'), quiet = !p.need.length || p.id === 'stakes' || p.id === 'plot'; q.busy = true; s.player.face(Math.atan2(q.x - s.player.x, q.z - s.player.z));
    s.run(p.name, p.time * (1 - lv * .05) / s.skills.mods.build, 'hands', () => { this.placing = null; if (this.blockPlan(p)) return; if (this.crowded(q.x, q.z, .5)) { s.say('Something walked into it.'); return; } p.use.forEach(([k, n]) => this.consume(k, n)); if (p.id === 'plot') s.skills.gain('farming', 8); const hp = Math.round(p.hp * (1 + lv * .1)), b = s.world.built.add(p.id, q.x, q.z, q.yaw, hp); if (p.store) s.addCrate(b, []); s.skills.gain(p.id === 'campfire' || p.id === 'bedroll' ? 'forage' : 'carpentry', p.xp); s.snd.at('wood', 0, .5); s.touch(); }, undefined, () => { if (quiet) s.snd.at('item', 0, .8); else this.knock(15, .8); });
  }

  // ---------------------------------------------------------------- furniture and structures close by
  nearPieces(): Piece[] { const p = this.s.player, b = this.s.world.buildingAt(p.x, p.z), out: { q: Piece; d: number }[] = []; for (const h of this.s.world.buildings) { if (Math.abs(h.def.x + h.W / 2 - p.x) > 16 || Math.abs(h.def.z + h.D / 2 - p.z) > 16) continue; for (const q of h.pieces) { if (q.gone || q.col < 0 || Math.hypot(q.x - p.x, q.z - p.z) > 2.6) continue; const D = FURNITURE[q.kind], dx = p.x - q.x, dz = p.z - q.z, s = Math.sin(q.yaw), c = Math.cos(q.yaw), d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - D.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - D.d / 2)), at = this.s.world.buildingAt(q.x, q.z); if (d > .75 || at !== b || (b && b.roomAt(q.x, q.z) !== b.roomAt(p.x, p.z)) || (FIXED.has(q.kind) && !SALVAGE[q.kind])) continue; out.push({ q, d }); } } return out.sort((a, c) => a.d - c.d).slice(0, 4).map(o => o.q); }
  nearBuilt(r = 1.5): Structure[] { const p = this.s.player; return this.s.world.built.list.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < r && this.s.world.col.los(p.x, p.z, q.x + (p.x - q.x) * .12, q.z + (p.z - q.z) * .12)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); }
  private barrel(n: number): Structure | null { return this.nearBuilt().find(q => q.kind === 'barrel' && (q.fill ?? 0) >= n) ?? null; }
  salvage(q: Piece) {
    const s = this.s, y = SALVAGE[q.kind]; if (!y) return; if (!this.tool(BREAK)) { s.say('You need a hammer, saw or crowbar.'); return; } const lv = s.skills.lv('carpentry');
    s.run(`Taking apart ${pieceName(q.kind).toLowerCase()}`, 6 * (1 - lv * .05), 'hands', () => { const box = s.boxes.find(c => c.id === q.fix?.id); if (box) { const l = s.peek(box); if (l.length) { const f = s.floor(); f.items ??= []; l.splice(0).forEach(i => add(f.items!, i)); f.touched = true; s.touchFloor(); } box.touched = true; } s.world.shiftPiece(q, q.x, q.z, q.yaw, true); this.syncBoxes(); let n = 0; for (let i = 0; i < y[0]; i++) if (Math.random() < .55 + lv * .06) n++; n = Math.max(1, n); for (let i = 0; i < n; i++) this.give(fresh_('plank', 1, .7)); this.give(make('nails', Math.max(1, Math.round(y[1] * (.5 + lv * .05))))); if (q.kind === 'bed1' || q.kind === 'bed2') this.give(make('sheet')); s.skills.gain('carpentry', 8 + y[0] * 2); s.snd.at('wood', 0, .9); s.noise(14); s.say(`${n} ${n === 1 ? 'plank' : 'planks'} and some nails.`); s.touch(); }, undefined, () => this.knock(10, .6));
  }
  takeDown(q: Structure) {
    const s = this.s, p = PLAN[q.kind], wood = p.need.length > 0 && p.id !== 'stakes' && p.id !== 'plot'; if (wood && !this.tool(BREAK)) { s.say('You need a hammer, saw or crowbar.'); return; }
    s.run('Taking it down', wood ? 4 : 2, 'hands', () => { if (!s.world.built.get(q.id)) return; if (q.kind === 'generator') { const g = fresh_('generator'); s.world.built.remove(q); this.give(g); s.county.refresh(); return; } const mats = p.use; s.world.built.remove(q); for (const [k, n] of mats) { const m = Math.max(k === 'nails' ? 0 : 1, Math.floor(n * .6)); if (ITEMS[k].stack) { if (m) this.give(make(k, m)); } else for (let i = 0; i < m; i++) this.give(fresh_(k, 1, .7)); } s.snd.at('wood', 0, .6); if (wood) s.noise(9); s.touch(); });
  }
  mend(q: Structure) { const s = this.s; if (!this.tool(HAMMERS) || this.have('plank') < 1 || this.have('nails') < 2) { s.say('That takes a hammer, a plank and 2 nails.'); return; } s.run('Repairing', 3, 'hands', () => { if (!s.world.built.get(q.id)) return; this.consume('plank', 1); this.consume('nails', 2); q.max = Math.max(q.max, Math.round(PLAN[q.kind].hp * (1 + s.skills.lv('carpentry') * .1))); q.hp = Math.min(q.max, q.hp + q.max * .5); s.world.built.touch(); s.skills.gain('carpentry', 8); s.touch(); }, undefined, () => this.knock(13, .8)); }

  // ---------------------------------------------------------------- boards and sheets
  canBoard() { return !!this.tool(HAMMERS) && this.have('plank') >= 1 && this.have('nails') >= 2; }
  board(o: Door | Window_) {
    const s = this.s, p = s.player; if (!this.canBoard()) { s.say('That takes a hammer, a plank and 2 nails.'); return; } if (o.bar >= MAX_BOARDS) return; if (!o.bar) o.barSide = Math.sign(o.axis === 'x' ? p.z - o.z : p.x - o.x) || 1; const lv = s.skills.lv('carpentry'); p.face(Math.atan2(o.x - p.x, o.z - p.z));
    s.run(o.bar ? `Board ${o.bar + 1} of ${MAX_BOARDS}` : 'Boarding up', 3 * (1 - lv * .05) / s.skills.mods.build, 'hands', () => { if (!this.canBoard() || ('open' in o && o.open)) return; this.consume('plank', 1); this.consume('nails', 2); o.bar++; o.barHp += 45 * (1 + lv * .12); if ('state' in o) s.world.syncWindow(o); else s.world.touch(o.b); s.world.changed(); s.skills.gain('carpentry', 9); s.snd.at('knock', 0, 1); s.touch(); }, undefined, () => this.knock(16, .9));
  }
  pry(o: Door | Window_) {
    const s = this.s; if (!this.tool(PRY)) { s.say('You need a crowbar or a claw hammer.'); return; } const old = 'state' in o && o.state === 'boarded' && !o.bar; s.player.face(Math.atan2(o.x - s.player.x, o.z - s.player.z));
    s.run('Prying', this.tool(['crowbar']) ? 1.6 : 2.6, 'hands', () => { if (old) { (o as Window_).state = 'closed'; o.hp = 18; for (let i = 0; i < 2; i++) this.give(fresh_('plank', 1, .6)); this.give(make('nails', 3)); } else if (o.bar > 0) { o.barHp -= o.barHp / o.bar; o.bar--; if (!o.bar) o.barHp = 0; if (Math.random() < .8) this.give(fresh_('plank', 1, .7)); this.give(make('nails', 1)); } if ('state' in o) s.world.syncWindow(o); else s.world.touch(o.b); s.world.changed(); s.snd.at('wood', 0, .6); s.noise(9); s.touch(); });
  }
  sheet(w: Window_) { const s = this.s; if (w.sheet) { s.run('Taking it down', 1, 'hands', () => { w.sheet = false; s.world.syncWindow(w); s.world.changed(); this.give(make('sheet')); }); return; } if (!this.have('sheet')) return; s.run('Hanging a sheet', 1.8, 'hands', () => { if (!this.have('sheet')) return; this.consume('sheet', 1); w.sheet = true; s.world.syncWindow(w); s.world.changed(); s.snd.at('rip', 0, .3); s.touch(); }); }

  /** One blow of the hammer: heard, and seen. */
  private knock(r: number, v: number) { const s = this.s; if (s.task) s.task.tool = 'hammer'; s.player.act('chop', undefined, .6); s.later(.25, () => s.snd.at('knock', 0, v)); s.noise(r); }

  // ---------------------------------------------------------------- fire and water
  light(q: Structure) { const s = this.s; if (!this.have('lighter')) { s.say('You need a lighter.'); return; } if ((q.fill ?? 0) <= 0) { s.say('Nothing left to burn.'); return; } if (q.kind !== 'hearth' && s.env.rain > .5) { s.say('Too wet to catch.'); return; } s.run('Lighting the fire', 2, 'hands', () => { q.lit = true; s.world.built.touch(); s.touch(); }); }
  fuel(q: Structure) { const s = this.s, k = ['kindling', 'branch', 'plank'].find(i => this.have(i)); if (!k) { s.say('You need branches or a plank.'); return; } s.run('Feeding the fire', .8, 'hands', () => { if (!this.have(k)) return; this.consume(k, 1); q.fill = Math.min(720, (q.fill ?? 0) + (k === 'kindling' ? 240 : k === 'plank' ? 120 : 45)); s.world.built.stir = true; s.snd.at('item', 0, .5); s.touch(); }); }
  douse(q: Structure) { q.lit = false; if (q.kind === 'generator') { this.s.snd.click(); this.s.world.built.touch(); this.s.county.refresh(); this.s.touch(); return; } this.s.world.built.touch(); this.s.touch(); }
  sip(q: Structure) { const s = this.s; s.run('Drinking', 1.6, 'eat', () => { if ((q.fill ?? 0) < 1) return; q.fill!--; s.world.built.stir = true; s.body.s.thirst = clamp(s.body.s.thirst - .25, 0, 1); s.snd.at('drink', 0, .8); }, () => s.body.s.thirst > .05 && (q.fill ?? 0) >= 1 && this.nearBuilt().includes(q)); }
  scoop(q: Structure, it: Item) { const s = this.s; s.run('Filling', 1.2, 'hands', () => { const n = Math.min(def(it).uses! - (it.u ?? 0), Math.floor(q.fill ?? 0)); it.u = (it.u ?? 0) + n; q.fill! -= n; s.world.built.stir = true; s.snd.at('drink', 0, .6); s.touch(); }); }

  // ---------------------------------------------------------------- fireplaces, generators, garden
  /** The fireplace in this room, if the survivor is standing at it. */
  hearth(): { x: number; z: number; yaw: number; s: Structure | null } | null { const p = this.s.player, b = this.s.world.buildingAt(p.x, p.z); if (!b) return null; const f = b.pieces.find(q => q.kind === 'fireplace' && !q.gone && Math.hypot(q.x - p.x, q.z - p.z) < 1.6 && b.roomAt(q.x + Math.sin(q.yaw) * .6, q.z + Math.cos(q.yaw) * .6) === b.roomAt(p.x, p.z)); if (!f) return null; const x = f.x + Math.sin(f.yaw) * .16, z = f.z + Math.cos(f.yaw) * .16; return { x, z, yaw: f.yaw, s: this.s.world.built.list.find(q => q.kind === 'hearth' && Math.hypot(q.x - x, q.z - z) < .6) ?? null }; }
  /** Lays wood in a cold fireplace, or adds to it. */
  stoke() { const h = this.hearth(); if (h) this.fuel(h.s ?? this.s.world.built.add('hearth', h.x, h.z, h.yaw, PLAN.hearth.hp)); }
  gasCan(): Item | null { for (const c of this.pools()) for (const i of c.list) if (def(i).can && (i.u ?? 0) > 0) return i; return null; }
  refuel(q: Structure) { const s = this.s, c = this.gasCan(); if (!c) { s.say('You need gasoline in a can.'); return; } if (q.lit) { s.say('Shut it off first.'); return; } s.run('Refueling', 2.5, 'hands', () => { const n = Math.min(c.u ?? 0, Math.ceil((GEN_MAX - (q.fill ?? 0)) / GEN_LITER)); c.u! -= n; q.fill = Math.min(GEN_MAX, (q.fill ?? 0) + n * GEN_LITER); s.snd.at('drink', 0, .6); s.touch(); }); }
  startGen(q: Structure) { const s = this.s, lv = s.skills.lv('electrical'); if ((q.fill ?? 0) <= 0) { s.say('The tank is empty.'); return; } s.run('Starting the generator', 2.2, 'hands', () => { s.skills.gain('electrical', 6); if (Math.random() > .5 + lv * .12) { s.say('It sputters. Pull again.'); s.snd.at('crank', 0, .6); s.noise(9); return; } q.lit = true; s.world.built.touch(); s.county.refresh(); s.snd.at('ignite', 0, .8); s.noise(19, q.x, q.z); const b = s.world.buildings.find(h => s.county.gens(h).includes(q)); s.say(b ? `Lights come on at ${b.def.address}.` : 'It runs, but nothing is close enough to power.'); s.touch(); }, () => !q.lit && s.world.built.list.includes(q), () => s.snd.at('ratchet', 0, .5)); }
  seeds(): Item[] { const l = this.pools().flatMap(p => p.list).filter(i => Object.values(CROPS).some(c => c.seed === i.id) && !rotten(i)); return l.filter((i, n) => l.findIndex(q => q.id === i.id) === n); }
  plant(q: Structure, seed: string) { const s = this.s, k = Object.keys(CROPS).find(c => CROPS[c].seed === seed)!, c = CROPS[k], n = c.seed === 'potato' ? 1 : 2; if (this.have(seed) < n) { s.say(`That takes ${n} seeds.`); return; } s.run(`Planting ${c.name.toLowerCase()}`, 3, 'hands', () => { if (this.have(seed) < n) return; this.consume(seed, n); q.crop = k; q.grow = 0; q.dead = false; q.chill = q.dry = 0; s.world.built.touch(); s.skills.gain('farming', 10); if (s.env.temp < c.frost + 3) s.say('It is cold for this. A frost will kill it.'); s.snd.at('step', 0, .8); s.touch(); }); }
  water(q: Structure) { const s = this.s; if (this.have('~water') < 1) { s.say('You need water.'); return; } s.run('Watering', 1.6, 'hands', () => { if (this.have('~water') < 1) return; this.consume('~water', 1); q.fill = Math.min(1, (q.fill ?? 0) + .5); s.world.built.touch(); s.skills.gain('farming', 3); s.snd.at('drink', 0, .5); s.touch(); }); }
  harvest(q: Structure) { const s = this.s, c = CROPS[q.crop!]; s.run('Harvesting', 3, 'hands', () => { if (!q.crop) return; const lv = s.skills.lv('farming'), n = c.yield[0] + Math.floor(Math.random() * (c.yield[1] - c.yield[0] + 1)) + Math.floor(lv / 3 + Math.random() * .8); for (let i = 0; i < n; i++) this.give(fresh_(c.item)); if (c.seed !== c.item) this.give(make(c.seed, 2 + (Math.random() * 3 | 0))); q.crop = undefined; q.grow = 0; s.world.built.touch(); s.skills.gain('farming', 26); s.say(`${n} ${ITEMS[c.item].name.toLowerCase()}${n > 1 && !/[sn]$/.test(c.item) ? 's' : ''}. Yours.`); s.snd.at('learn', 0, .4); s.touch(); }); }
  clearPlot(q: Structure) { const s = this.s; s.run('Clearing', 2, 'hands', () => { q.crop = undefined; q.grow = 0; q.dead = false; s.world.built.touch(); s.touch(); }); }
  plotState(q: Structure): string { const c = q.crop ? CROPS[q.crop] : null, w = (q.fill ?? 0) <= 0 ? 'bone dry' : q.fill! < .25 ? 'dry' : 'watered'; if (!c) return `Empty, ${w}`; if (q.dead) return `${c.name}, dead`; if (q.grow! >= 1) return `${c.name}, ready`; const t = this.s.env.temp; return `${c.name}, ${Math.round((q.grow ?? 0) * 100)}% grown, ${w}${t < c.frost + 1 ? ', freezing' : t < 4 ? ', too cold to grow' : ''}`; }

  // ---------------------------------------------------------------- the woods
  private cell() { const p = this.s.player; return `${Math.floor(p.x / 5)},${Math.floor(p.z / 5)}`; }
  get canForage() { const p = this.s.player; return !this.s.world.buildingAt(p.x, p.z) && this.s.world.surface(p.x, p.z) === 'leaves'; }
  get bare() { const t = this.picked[this.cell()]; return t !== undefined && t > this.s.env.s.minutes; }
  forage() {
    const s = this.s; if (!this.canForage) return; if (this.bare) { s.say('Picked clean. Try further along.'); return; } const lv = s.skills.lv('forage'), farmer = s.skills.who.job === 'farmer';
    s.run('Foraging', 4.5 * (1 - lv * .04), 'hands', () => { const got: string[] = [], tries = 2 + (Math.random() < lv * .12 ? 1 : 0), rows = FORAGE.map(([k, w, a, b]) => [k, w * (ITEMS[k].cat === 'Food' ? (farmer ? 2.2 : 1) * (1 + lv * .12) : 1), a, b] as const), sum = rows.reduce((t, r) => t + r[1], 0); for (let i = 0; i < tries; i++) { if (Math.random() > .82 + lv * .02) continue; let k = Math.random() * sum; const r = rows.find(q => (k -= q[1]) <= 0) ?? rows[0], n = r[2] + ((Math.random() * (r[3] - r[2] + 1 + (lv > 4 ? 1 : 0))) | 0); if (ITEMS[r[0]].stack) this.give(make(r[0], n)); else for (let j = 0; j < n; j++) this.give(make(r[0])); got.push(ITEMS[r[0]].name.toLowerCase()); } this.count++; if (this.count >= 3) { this.count = 0; this.picked[this.cell()] = s.env.s.minutes + 1440 * 3; } s.skills.gain('forage', 9); s.say(got.length ? `You find ${[...new Set(got)].join(' and ')}.` : 'Nothing but leaves.'); s.snd.at('item', 0, .5); s.touch(); }, () => this.canForage && !this.bare, () => s.snd.at('step', 0, 1));
  }
  private count = 0;

  // ---------------------------------------------------------------- throwing
  toss(it: Item) {
    const s = this.s, p = s.player, d = def(it); if (!d.toss || p.busy) return; const t = s.target, yaw = t ? Math.atan2(t.x - p.x, t.z - p.z) : p.yaw, dx = Math.sin(yaw), dz = Math.cos(yaw); let r = .4; while (r < 9 && s.world.col.los(p.x, p.z, p.x + dx * (r + .4), p.z + dz * (r + .4)) && !s.world.col.hit(p.x + dx * (r + .4), p.z + dz * (r + .4), .1)) r += .4; const x = p.x + dx * r, z = p.z + dz * r; p.act('chop', yaw, .6); s.cancel(); const one = take(s.inv, it, 1); s.lost(it); s.snd.at('swing', 0, .5); s.fx.lob(p.x, p.y + 1.5, p.z, x, z, r); s.touch();
    s.later(.25 + r * .055, () => { if (d.toss === 'clock') { this.lures.push({ x, z, t: 15, beat: 0 }); s.sound('thud', x, z, .6); return; } s.sound(d.toss === 'glass' ? 'glass' : 'thud', x, z, 1); s.noise(d.toss === 'glass' ? 20 : 13, x, z); const hit = s.horde.list.find(q => q.st !== 'dead' && Math.hypot(q.x - x, q.z - z) < .7); if (hit) s.horde.strike(s, hit, d.toss === 'glass' ? 16 : 11, dx, dz, .5, .25); if (d.toss === 'thud') s.leave(x, z, one); });
  }

  // ---------------------------------------------------------------- frame
  /** `min` is elapsed game minutes. */
  update(dt: number, min: number) {
    const s = this.s, w = s.world, p = s.player, B = w.built;
    if (this.placing) { const q = this.placing; if (q.busy) { if (!s.task || Math.hypot(q.x - p.x, q.z - p.z) > 2.7) { s.cancel(); this.placing = null; } } else this.aim(); if (s.over) this.cancel(); }
    for (const l of this.lures) { l.t -= dt; if ((l.beat -= dt) < 0) { l.beat = .5; const dx = l.x - p.x, dz = l.z - p.z, d = Math.hypot(dx, dz); s.snd.at('alarm', clamp((dx - dz) / 14, -1, 1), .5 * Math.pow(Math.max(0, 1 - d / 40), 1.4)); if (Math.random() < .7) s.noise(26, l.x, l.z); } } this.lures = this.lures.filter(l => l.t > 0);
    s.fx.fires.length = 0; for (const q of B.list) {
      if (q.kind === 'barrel' && s.env.rain > .1 && !s.env.snowing && (q.fill ?? 0) < 40 && !w.buildingAt(q.x, q.z)) { const o = Math.floor(q.fill! / 2); q.fill = Math.min(40, q.fill! + min * .14 * s.env.rain); if (Math.floor(q.fill / 2) !== o) B.stir = true; }
      if ((q.kind === 'campfire' || q.kind === 'hearth') && q.lit) { q.fill = Math.max(0, q.fill! - min * (q.kind === 'campfire' && s.env.rain > .4 ? 3.5 : 1)); if (q.fill <= 0) { q.lit = false; B.touch(); if (Math.hypot(q.x - p.x, q.z - p.z) < 12) s.say('The fire dies.'); } else if (Math.hypot(q.x - p.x, q.z - p.z) < 26) { const y = w.col.height(q.x, q.z) + .1; if (q.kind === 'campfire' || w.buildingAt(q.x, q.z) === w.buildingAt(p.x, p.z)) s.fx.fires.push({ x: q.x, y, z: q.z, inside: q.kind === 'hearth' }); if ((this.flame += dt) > .22) { this.flame = 0; s.fx.spark(q.x, y, q.z); } } }
    }
    if ((this.smokeT += dt) > 14) { this.smokeT = 0; for (const q of B.list) if (q.lit && q.kind === 'campfire' && s.dark > .4) s.noise(13, q.x, q.z); }
    if ((this.stakeT += dt) > .3) { this.stakeT = 0; for (const q of B.list) if (q.kind === 'stakes') for (const z of s.horde.list) if (!['dead', 'down', 'fall', 'rise', 'climb'].includes(z.st) && Math.abs(z.x - q.x) < .75 && Math.abs(z.z - q.z) < .75) { s.horde.strike(s, z, 16 + Math.random() * 14, Math.sin(z.yaw), Math.cos(z.yaw), 0, .65); s.fx.spray(z.x, .7, z.z, 0, 0, 5); s.sound('stab' as never, z.x, z.z, .8); if (B.damage(q, 9)) { s.sound('wood', q.x, q.z, .8); break; } } }
    B.update(dt);
  }
  /** Boxes follow the furniture they belong to. */
  syncBoxes() { this.s.syncBoxes(); }
  /** A crate was smashed or taken apart: what it held is on the ground. */
  private gone(q: Structure) { const s = this.s, id = 'b' + q.id, i = s.boxes.findIndex(c => c.id === id); if (i < 0) return; const c = s.boxes[i]; s.boxes.splice(i, 1); if (c.items?.length) s.leave(q.x, q.z, ...c.items); }
  save() { return { picked: this.picked }; }
}
