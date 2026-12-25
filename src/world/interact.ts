import type { World } from './world';
import type { Player } from '../entities/player';
import type { Sound } from '../audio/audio';
import { angDiff } from '../core/math';
import { BASE } from './building';
import type { Session } from '../game/session';
import { containerName, def } from '../systems/inventory';

export type Icon = 'door' | 'lock' | 'window' | 'smash' | 'climb' | 'light' | 'search' | 'sleep' | 'drink' | 'board' | 'fire' | 'place' | 'rotate' | 'cancel' | 'forage' | 'sheet';
export interface Act { key: string; label: string; icon: Icon; x: number; y: number; z: number; score: number; run(): void }
export interface Ctx { world: World; player: Player; sound: Sound; say(s: string): void; buzz(ms: number): void; changed(): void; session: Session; bag(id: string): void; cook(): void }

/** Everything the survivor could do from here, best first. */
export function actionsNear(c: Ctx): Act[] {
  const { world: w, player: p, sound: s } = c, out: Act[] = [], ss = c.session; if (p.busy || ss.over || ss.asleep) return out;
  const mk = ss.make, pl = mk.placing; if (pl) { if (pl.busy) return out; const at = { x: pl.x, y: .6, z: pl.z }; return [{ key: 'pl' + pl.ok, label: pl.piece ? 'Set down' : 'Build', icon: 'place', ...at, score: 0, run: () => mk.place() }, { key: 'rot', label: 'Rotate', icon: 'rotate', x: -99, y: 0, z: 0, score: 1, run: () => mk.rotate() }, { key: 'can', label: 'Cancel', icon: 'cancel', x: -99, y: 0, z: 0, score: 2, run: () => mk.cancel() }]; } const hush = (k: number) => ss.noise(k);
  const inB = w.buildingAt(p.x, p.z), rank = (x: number, z: number, d: number) => d + Math.abs(angDiff(p.yaw, Math.atan2(x - p.x, z - p.z))) * .3;
  const face = (x: number, z: number) => Math.atan2(x - p.x, z - p.z);
  for (const b of w.buildings) {
    if (p.x < b.def.x - 3 || p.z < b.def.z - 3 || p.x > b.def.x + b.W + 3 || p.z > b.def.z + b.D + 3) continue; const inside = inB === b;
    for (const d of b.doors) {
      const along = d.axis === 'x' ? Math.max(0, Math.abs(p.x - d.x) - d.w / 2 + .1) : Math.max(0, Math.abs(p.z - d.z) - d.w / 2 + .1), off = d.axis === 'x' ? Math.abs(p.z - d.z) : Math.abs(p.x - d.x), dist = Math.hypot(along, off); if (dist > (d.kind === 'garage' ? 1.7 : 1.35)) continue;
      const base = { x: d.x, y: BASE + 1.05, z: d.z, score: rank(d.x, d.z, dist) };
      if (d.hp <= 0) continue; if (!d.open && d.kind !== 'garage' && d.bar < 4 && mk.canBoard()) out.push({ key: d.id + 'b' + d.bar, label: d.bar ? 'Add board' : 'Board up', icon: 'board', ...base, score: base.score + .3, run: () => mk.board(d) });
      if (d.bar) { out.push({ key: d.id + 'p', label: 'Pry boards', icon: 'smash', ...base, score: base.score + (mk.canBoard() && d.bar < 4 ? .45 : 0), run: () => mk.pry(d) }); continue; }
      if (d.open) out.push({ key: d.id, label: 'Close', icon: 'door', ...base, score: base.score + .25, run() { if (Math.hypot(p.x - d.x, p.z - d.z) < .42 || (off < .4 && along <= .05)) { c.say("You're standing in the doorway."); return; } if (ss.horde.list.some(z => Math.hypot(z.x - d.x, z.z - d.z) < (d.kind === 'garage' ? 1.4 : .55))) { c.say('Something is in the doorway.'); return; } p.act('reach', face(d.x, d.z)); w.setDoor(d, false); d.kind === 'garage' ? s.garage() : s.door(false); c.buzz(12); c.changed(); } });
      else if (d.locked) out.push({ key: d.id, label: inside ? 'Unlock' : 'Try door', icon: 'lock', ...base, run() { p.act('reach', face(d.x, d.z)); if (inside) { d.locked = false; s.unlock_(); c.say('You turn the deadbolt.'); c.changed(); } else { s.locked(); c.say(['Locked.', 'Locked. Maybe a window.', "It won't budge."][(d.x * 7 | 0) % 3]); } c.buzz(18); } });
      else out.push({ key: d.id, label: 'Open', icon: 'door', ...base, run() { p.act('reach', face(d.x, d.z)); w.setDoor(d, true); d.kind === 'garage' ? s.garage() : s.door(true); hush(d.kind === 'garage' ? 18 : p.sneak ? 2 : 5); c.buzz(12); c.changed(); } });
    }
    for (const v of b.windows) {
      const along = Math.abs(v.axis === 'x' ? p.x - v.x : p.z - v.z), off = v.axis === 'x' ? p.z - v.z : p.x - v.x; if (along > v.w / 2 + .15 || Math.abs(off) > 1.05) continue;
      const base = { x: v.x, y: BASE + 1.4, z: v.z, score: rank(v.x, v.z, Math.abs(off)) + .2 };
      if (v.state !== 'boarded' && v.state !== 'open' && v.bar < 4 && mk.canBoard()) out.push({ key: v.id + 'b' + v.bar, label: v.bar ? 'Add board' : 'Board up', icon: 'board', ...base, score: base.score + (v.bar ? .1 : .3), run: () => mk.board(v) });
      if (inside && v.state !== 'boarded' && (v.sheet || (mk.have('sheet') && !v.bar && v.state !== 'open'))) out.push({ key: v.id + 'sh' + v.sheet, label: v.sheet ? 'Take sheet' : 'Hang sheet', icon: 'sheet', ...base, score: base.score + .4, run: () => mk.sheet(v) });
      if (v.bar) { out.push({ key: v.id + 'p', label: 'Pry boards', icon: 'smash', ...base, score: base.score + .35, run: () => mk.pry(v) }); continue; }
      if (v.state === 'boarded') { if (mk.tool(['crowbar', 'hammer'])) out.push({ key: v.id + 'p', label: 'Pry boards', icon: 'smash', ...base, score: base.score + .4, run: () => mk.pry(v) }); if (!inside) out.push({ key: v.id, label: 'Check boards', icon: 'window', ...base, score: base.score + .5, run() { p.act('reach', face(v.x, v.z)); s.locked(); c.say('Nailed shut from the outside. Somebody meant to come back.'); } }); continue; }
      const through = () => {
        const sg = -Math.sign(off) || 1; const roomOf = (x: number, z: number) => w.buildingAt(x, z)?.roomAt(x, z) ?? ' ';
        for (const o of [.5, .62, .8, 1.1, 1.4, 1.7]) for (const sh of [0, .2, -.2, .4, -.4]) { const lim = Math.max(0, v.w / 2 - .3), a = Math.max(-lim, Math.min(lim, (v.axis === 'x' ? p.x - v.x : p.z - v.z) + sh)), x = v.axis === 'x' ? v.x + a : v.x + sg * o, z = v.axis === 'x' ? v.z + sg * o : v.z + a; const nx = v.axis === 'x' ? v.x + a : v.x + sg * .45, nz = v.axis === 'x' ? v.z + sg * .45 : v.z + a; // beds and counters under the sill can be scrambled over, wardrobes cannot
          if (!w.col.hit(x, z, .24) && roomOf(x, z) === roomOf(nx, nz) && (o < 1 || !w.col.tall(nx, nz, x, z))) { const cut = v.state === 'broken' && Math.random() < .5; p.climb(x, z, () => { if (cut && !ss.over) { const part = [9, 6, 8, 5, 11, 14][(Math.random() * 6) | 0]; ss.body.wound(part, 'glass'); ss.hurt = .6; c.say('The glass opens your skin.'); s.at('hurt', 0, 1); c.changed(); } }); s.climb(); hush(5); c.buzz(25); return; } }
        c.say(inside ? 'Something outside is in the way.' : 'Furniture is blocking it.');
      };
      if (v.state === 'broken' || v.state === 'cleared') { out.push({ key: v.id, label: 'Climb', icon: 'climb', ...base, run: through }); if (v.state === 'broken') out.push({ key: v.id + 'g', label: 'Clear glass', icon: 'smash', ...base, score: base.score + .05, run() { if (!ss.hand) { c.say('Not with bare hands.'); return; } p.act('stab', face(v.x, v.z)); ss.run('Clearing glass', 1.4, 'hands', () => { v.state = 'cleared'; w.touch(v.b); s.at('glass', 0, .4); hush(6); c.changed(); }); } }); }
      else if (v.state === 'open') { out.push({ key: v.id, label: 'Climb', icon: 'climb', ...base, run: through }); out.push({ key: v.id + 'c', label: 'Close', icon: 'window', ...base, score: base.score + .05, run() { p.act('reach', face(v.x, v.z)); v.state = 'closed'; v.hp = 18; w.touch(v.b); w.changed(); s.window(false); c.changed(); } }); }
      else {
        out.push({ key: v.id, label: 'Open', icon: 'window', ...base, run() { p.act('reach', face(v.x, v.z)); if (v.locked && !inside) { s.locked(); c.say('Latched from the inside.'); return; } v.locked = false; v.state = 'open'; w.touch(v.b); w.changed(); s.window(true); c.buzz(12); c.changed(); } });
        out.push({ key: v.id + 's', label: 'Smash', icon: 'smash', ...base, score: base.score + .05, run() { p.act('smash', face(v.x, v.z)); setTimeout(() => { if (v.state !== 'closed') return; v.state = 'broken'; v.hp = 0; w.touch(v.b); w.changed(); s.smash(); c.buzz(60); ss.noise(20, v.x, v.z); c.say('That was loud.'); ss.tripAlarm(v.b); c.changed(); }, 230); } });
      }
    }
    if (inside) { const room = b.roomAt(p.x, p.z); for (const l of b.switches) if (l.room === room) { const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < 1.25) out.push({ key: l.id, label: l.on ? 'Light off' : 'Light on', icon: 'light', x: l.x, y: 1.3, z: l.z, score: rank(l.x, l.z, d) + .35, run() { l.on = !l.on; p.act('reach', face(l.x, l.z)); w.touch(b.index); s.click(); c.changed(); } }); } }
  }
  for (const q of mk.nearBuilt()) {
    const dd = Math.hypot(q.x - p.x, q.z - p.z), id = 'b' + q.id, at = { x: q.x, y: .7, z: q.z }, sc = rank(q.x, q.z, dd);
    if (q.kind === 'doorway') out.push({ key: id + q.open, label: q.open ? 'Close' : 'Open', icon: 'door', ...at, y: 1.05, score: sc, run() { if (q.open && (dd < .42 || ss.horde.list.some(z => Math.hypot(z.x - q.x, z.z - q.z) < .55))) { c.say(dd < .42 ? "You're standing in the doorway." : 'Something is in the doorway.'); return; } p.act('reach', face(q.x, q.z)); w.built.toggle(q); s.door(!!q.open); hush(p.sneak ? 2 : 5); c.changed(); } });
    if (q.kind === 'barrel' && (q.fill ?? 0) >= 1) { if (ss.body.s.thirst > .1) out.push({ key: id + 'dr', label: 'Drink', icon: 'drink', ...at, score: sc, run: () => mk.sip(q) }); const b = ss.inv.find(i => def(i).refill && (i.u ?? 0) < def(i).uses!); if (b) out.push({ key: id + 'fi', label: 'Fill bottle', icon: 'drink', ...at, score: sc + .1, run: () => mk.scoop(q, b) }); }
    if (q.kind === 'campfire') { if (!q.lit) out.push({ key: id + 'l', label: 'Light fire', icon: 'fire', ...at, y: .3, score: sc + ((q.fill ?? 0) > 0 ? 0 : .3), run: () => mk.light(q) }); if ((q.fill ?? 0) < 600 && mk.have('branch|plank|kindling')) out.push({ key: id + 'f', label: 'Add fuel', icon: 'fire', ...at, y: .3, score: sc + .15, run: () => mk.fuel(q) }); if (q.lit) out.push({ key: id + 'k', label: 'Cook', icon: 'fire', ...at, y: .3, score: sc, run: () => c.cook() }); }
    if (q.kind === 'bedroll' && ss.body.s.tired > .3) out.push({ key: id + 's', label: 'Sleep', icon: 'sleep', ...at, y: .2, score: 1.1, run: () => ss.sleep(q.yaw, false) });
  }
  if (mk.canForage && !mk.bare) out.push({ key: 'forage', label: 'Forage', icon: 'forage', x: p.x, y: -9, z: p.z, score: 1.3, run: () => mk.forage() });
  if (inB) {
    const room = inB.roomAt(p.x, p.z), tired = ss.body.s.tired; for (const f of inB.beds) if (f.room === room && tired > .3) { const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < 1.75) out.push({ key: f.id + 'bed', label: 'Sleep', icon: 'sleep', x: f.x, y: .8, z: f.z, score: 1.1, run: () => ss.sleep(f.yaw) }); }
    if (mk.heat && !mk.fires(1.9).length) { const f = inB.stores.find(q => q.kind === 'stove' && q.room === room)!; out.push({ key: f.id + 'ck', label: 'Cook', icon: 'fire', x: f.x, y: 1.2, z: f.z, score: .9, run: () => c.cook() }); }
    if (ss.atTap) { const t = ss.atTap, b = ss.inv.find(i => def(i).refill && (i.u ?? 0) < def(i).uses!); if (ss.body.s.thirst > .1) out.push({ key: t.id + 'dr', label: 'Drink', icon: 'drink', x: t.x, y: 1, z: t.z, score: .95 - ss.body.s.thirst * .5, run: () => ss.drinkTap() }); if (b) out.push({ key: t.id + 'fi', label: 'Fill bottle', icon: 'drink', x: t.x, y: 1, z: t.z, score: 1.25, run: () => ss.fill(b) }); }
  }
  ss.near().slice(0, 2).forEach((b, i) => out.push({ key: b.id, label: containerName(b), icon: 'search', x: b.x, y: b.kind === 'corpse' || b.kind === 'floor' ? .2 : .8, z: b.z, score: .72 + i * .3 + (b.items && !b.items.length ? 1.2 : 0), run() { if (b.kind !== 'floor') p.act('reach', face(b.x, b.z)); s.at('item', 0, .8); c.bag(b.id); } }));
  if (!inB) { const h = w.col.hopTarget(p.x, p.z, Math.sin(p.yaw), Math.cos(p.yaw)); if (h) out.push({ key: 'hop', label: 'Climb over', icon: 'climb', x: (p.x + h.x) / 2, y: .9, z: (p.z + h.z) / 2, score: .5, run() { p.climb(h.x, h.z); s.climb(); hush(4); c.buzz(25); } }); }
  return out.sort((a, b) => a.score - b.score);
}
