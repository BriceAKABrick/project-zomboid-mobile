import type { World } from './world';
import type { Player } from '../entities/player';
import type { Sound } from '../audio/audio';
import { angDiff } from '../core/math';
import { BASE } from './building';

export type Icon = 'door' | 'lock' | 'window' | 'smash' | 'climb' | 'light';
export interface Act { key: string; label: string; icon: Icon; x: number; y: number; z: number; score: number; run(): void }
export interface Ctx { world: World; player: Player; sound: Sound; say(s: string): void; buzz(ms: number): void; changed(): void }

/** Everything the survivor could do from here, best first. */
export function actionsNear(c: Ctx): Act[] {
  const { world: w, player: p, sound: s } = c, out: Act[] = []; if (p.busy) return out;
  const inB = w.buildingAt(p.x, p.z), rank = (x: number, z: number, d: number) => d + Math.abs(angDiff(p.yaw, Math.atan2(x - p.x, z - p.z))) * .3;
  const face = (x: number, z: number) => Math.atan2(x - p.x, z - p.z);
  for (const b of w.buildings) {
    if (p.x < b.def.x - 3 || p.z < b.def.z - 3 || p.x > b.def.x + b.W + 3 || p.z > b.def.z + b.D + 3) continue; const inside = inB === b;
    for (const d of b.doors) {
      const along = d.axis === 'x' ? Math.max(0, Math.abs(p.x - d.x) - d.w / 2 + .1) : Math.max(0, Math.abs(p.z - d.z) - d.w / 2 + .1), off = d.axis === 'x' ? Math.abs(p.z - d.z) : Math.abs(p.x - d.x), dist = Math.hypot(along, off); if (dist > (d.kind === 'garage' ? 1.7 : 1.35)) continue;
      const base = { x: d.x, y: BASE + 1.05, z: d.z, score: rank(d.x, d.z, dist) };
      if (d.open) out.push({ key: d.id, label: 'Close', icon: 'door', ...base, score: base.score + .25, run() { if (Math.hypot(p.x - d.x, p.z - d.z) < .42 || (off < .4 && along <= .05)) { c.say("You're standing in the doorway."); return; } p.act('reach', face(d.x, d.z)); w.setDoor(d, false); d.kind === 'garage' ? s.garage() : s.door(false); c.buzz(12); c.changed(); } });
      else if (d.locked) out.push({ key: d.id, label: inside ? 'Unlock' : 'Try door', icon: 'lock', ...base, run() { p.act('reach', face(d.x, d.z)); if (inside) { d.locked = false; s.unlock_(); c.say('You turn the deadbolt.'); c.changed(); } else { s.locked(); c.say(['Locked.', 'Locked. Maybe a window.', "It won't budge."][(d.x * 7 | 0) % 3]); } c.buzz(18); } });
      else out.push({ key: d.id, label: 'Open', icon: 'door', ...base, run() { p.act('reach', face(d.x, d.z)); w.setDoor(d, true); d.kind === 'garage' ? s.garage() : s.door(true); c.buzz(12); c.changed(); } });
    }
    for (const v of b.windows) {
      const along = Math.abs(v.axis === 'x' ? p.x - v.x : p.z - v.z), off = v.axis === 'x' ? p.z - v.z : p.x - v.x; if (along > v.w / 2 + .15 || Math.abs(off) > 1.05) continue;
      const base = { x: v.x, y: BASE + 1.4, z: v.z, score: rank(v.x, v.z, Math.abs(off)) + .2 };
      if (v.state === 'boarded') { if (!inside) out.push({ key: v.id, label: 'Check boards', icon: 'window', ...base, score: base.score + .5, run() { p.act('reach', face(v.x, v.z)); s.locked(); c.say('Nailed shut from the outside. Somebody meant to come back.'); } }); continue; }
      const through = () => {
        const sg = -Math.sign(off) || 1; const roomOf = (x: number, z: number) => w.buildingAt(x, z)?.roomAt(x, z) ?? ' ';
        for (const o of [.5, .62, .8, 1.1, 1.4, 1.7]) for (const sh of [0, .2, -.2, .4, -.4]) { const lim = Math.max(0, v.w / 2 - .3), a = Math.max(-lim, Math.min(lim, (v.axis === 'x' ? p.x - v.x : p.z - v.z) + sh)), x = v.axis === 'x' ? v.x + a : v.x + sg * o, z = v.axis === 'x' ? v.z + sg * o : v.z + a; const nx = v.axis === 'x' ? v.x + a : v.x + sg * .45, nz = v.axis === 'x' ? v.z + sg * .45 : v.z + a; // beds and counters under the sill can be scrambled over, wardrobes cannot
          if (!w.col.hit(x, z, .24) && roomOf(x, z) === roomOf(nx, nz) && (o < 1 || !w.col.tall(nx, nz, x, z))) { p.climb(x, z); s.climb(); c.buzz(25); return; } }
        c.say(inside ? 'Something outside is in the way.' : 'Furniture is blocking it.');
      };
      if (v.state === 'broken') out.push({ key: v.id, label: 'Climb', icon: 'climb', ...base, run: through });
      else if (v.state === 'open') { out.push({ key: v.id, label: 'Climb', icon: 'climb', ...base, run: through }); out.push({ key: v.id + 'c', label: 'Close', icon: 'window', ...base, score: base.score + .05, run() { p.act('reach', face(v.x, v.z)); v.state = 'closed'; w.touch(v.b); s.window(false); c.changed(); } }); }
      else {
        out.push({ key: v.id, label: 'Open', icon: 'window', ...base, run() { p.act('reach', face(v.x, v.z)); if (v.locked && !inside) { s.locked(); c.say('Latched from the inside.'); return; } v.locked = false; v.state = 'open'; w.touch(v.b); s.window(true); c.buzz(12); c.changed(); } });
        out.push({ key: v.id + 's', label: 'Smash', icon: 'smash', ...base, score: base.score + .05, run() { p.act('smash', face(v.x, v.z)); setTimeout(() => { if (v.state !== 'closed') return; v.state = 'broken'; w.touch(v.b); s.smash(); c.buzz(60); c.say('That was loud.'); c.changed(); }, 230); } });
      }
    }
    if (inside) { const room = b.roomAt(p.x, p.z); for (const l of b.switches) if (l.room === room) { const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < 1.25) out.push({ key: l.id, label: l.on ? 'Light off' : 'Light on', icon: 'light', x: l.x, y: 1.3, z: l.z, score: rank(l.x, l.z, d) + .35, run() { l.on = !l.on; p.act('reach', face(l.x, l.z)); w.touch(b.index); s.click(); c.changed(); } }); } }
  }
  if (!inB) { const h = w.col.hopTarget(p.x, p.z, Math.sin(p.yaw), Math.cos(p.yaw)); if (h) out.push({ key: 'hop', label: 'Climb over', icon: 'climb', x: (p.x + h.x) / 2, y: .9, z: (p.z + h.z) / 2, score: .5, run() { p.climb(h.x, h.z); s.climb(); c.buzz(25); } }); }
  return out.sort((a, b) => a.score - b.score);
}
