import { Animator, type Action, type ActKind, type Busy } from './animator';
import { angDiff, clamp, damp } from '../core/math';
import type { World, Surface } from '../world/world';
import { DEFAULT_LOOK, type Appearance } from '../art/human';
import type { MeshKind } from '../data/items';

export const SPEED = { sneak: 1.05, walk: 2.15, run: 4.7 }, RADIUS = 0.26;
export interface PlayerState { name: string; look: Appearance; x: number; z: number; yaw: number; torch: boolean; sneak: boolean }
/** Limits set by the body and by what is being carried or done. */
export interface Limits { speed: number; sprint: boolean; weapon: MeshKind | null; aim: boolean; busy: Busy; dead: boolean }
export const FREE: Limits = { speed: 1, sprint: true, weapon: null, aim: false, busy: null, dead: false };
const COMBAT: ActKind[] = ['swing', 'chop', 'stab', 'shove', 'stomp', 'fire', 'hurt'];

export class Player {
  name = 'Survivor'; look: Appearance = { ...DEFAULT_LOOK }; x = 0; y = 0; z = 0; yaw = 0; vx = 0; vz = 0; speed = 0; torch = false; sneak = false; run = false; anim = new Animator(); action: Action = null; lim: Limits = { ...FREE }; private path: { x0: number; z0: number; x1: number; z1: number } | null = null; private onDone: (() => void) | null = null; onStep: (s: Surface, loud: number) => void = () => {}; private faceTo: number | null = null; /** while set, the body keeps facing this way as the feet move */ hold: number | null = null;
  get busy() { return this.action?.kind === 'climb'; }
  get fighting() { return !!this.action && COMBAT.includes(this.action.kind); }
  act(kind: ActKind, yaw?: number, dur = kind === 'reach' ? .42 : .55) { this.action = { kind, t: 0, dur }; if (yaw !== undefined) this.faceTo = yaw; }
  face(yaw: number) { this.faceTo = yaw; }
  climb(x: number, z: number, done?: () => void) { this.path = { x0: this.x, z0: this.z, x1: x, z1: z }; this.faceTo = Math.atan2(x - this.x, z - this.z); this.action = { kind: 'climb', t: 0, dur: 1.05 }; this.onDone = done ?? null; }
  /** `dir` is a world direction with length 0..1 from the stick or keys. */
  update(dt: number, dir: [number, number], w: World) {
    const L = this.lim; let mag = L.dead ? 0 : clamp(Math.hypot(dir[0], dir[1]), 0, 1), turn = 0; if (this.run && !L.sprint) this.run = false; if (L.aim) this.run = false;
    if (this.action) { this.action.t += dt; if (this.action.t >= this.action.dur) { const c = this.action.kind === 'climb'; this.action = null; if (c) { this.path = null; this.onDone?.(); } } }
    let back = false;
    if (this.path && this.action) {
      const k = clamp((this.action.t / this.action.dur - .1) / .8, 0, 1), e = k * k * (3 - 2 * k); this.x = this.path.x0 + (this.path.x1 - this.path.x0) * e; this.z = this.path.z0 + (this.path.z1 - this.path.z0) * e; this.vx = this.vz = this.speed = 0;
    } else {
      const fight = this.fighting ? .42 : 1, top = (this.sneak ? SPEED.sneak : this.run ? SPEED.run : L.aim ? 1.2 : SPEED.walk) * L.speed * fight * (L.busy ? .55 : 1), sp = mag < .08 ? 0 : top * (this.run ? 1 : clamp(mag * 1.15, .35, 1));
      const tx = mag > .08 ? (dir[0] / mag) * sp : 0, tz = mag > .08 ? (dir[1] / mag) * sp : 0, k = sp > 0 ? 11 : 15;
      this.vx = damp(this.vx, tx, k, dt); this.vz = damp(this.vz, tz, k, dt); if (Math.hypot(this.vx, this.vz) < .02) this.vx = this.vz = 0;
      const ox = this.x, oz = this.z; [this.x, this.z] = w.col.move(this.x, this.z, this.vx * dt, this.vz * dt, RADIUS);
      const real = dt > 0 ? Math.hypot(this.x - ox, this.z - oz) / dt : 0; this.speed = damp(this.speed, Math.min(real, SPEED.run * 1.05), 18, dt); if (mag < .08 && real < .05) this.speed = damp(this.speed, 0, 20, dt);
      const aim = this.hold ?? (this.fighting ? this.faceTo : null);
      if (aim !== null) { const d = angDiff(this.yaw, aim); this.yaw += d * (1 - Math.exp(-16 * dt)); back = mag > .08 && Math.cos(angDiff(aim, Math.atan2(dir[0], dir[1]))) < -.2; }
      else if (mag > .08) { const d = angDiff(this.yaw, Math.atan2(dir[0], dir[1])); turn = d * 1.4; this.yaw += d * (1 - Math.exp(-(this.run ? 9 : 12) * dt)); this.faceTo = null; }
    }
    if (this.faceTo !== null && this.hold === null) { const d = angDiff(this.yaw, this.faceTo); this.yaw += d * (1 - Math.exp(-14 * dt)); if (Math.abs(d) < .02 && !this.fighting) this.faceTo = null; }
    const h = w.col.height(this.x, this.z); this.y = damp(this.y, h, 16, dt);
    this.anim.update(dt, { x: this.x, y: this.y, z: this.z, yaw: this.yaw, speed: this.path ? 0 : this.speed, run: this.run, sneak: this.sneak, torch: this.torch, turn, action: this.action, weapon: L.weapon, aim: L.aim, busy: L.busy, dead: L.dead, back });
    if (this.anim.stepped) this.onStep(w.surface(this.x, this.z), this.sneak ? .25 : this.run ? 1 : .55);
  }
  state(): PlayerState { return { name: this.name, look: { ...this.look }, x: this.x, z: this.z, yaw: this.yaw, torch: this.torch, sneak: this.sneak }; }
  load(s: PlayerState) { this.name = s.name; this.look = { ...DEFAULT_LOOK, ...s.look }; this.x = s.x; this.z = s.z; this.yaw = s.yaw; this.torch = s.torch; this.sneak = s.sneak; this.vx = this.vz = this.speed = 0; this.run = false; this.action = null; this.path = null; this.faceTo = null; this.hold = null; this.lim = { ...FREE }; this.anim.tilt = 0; this.anim.setBody(this.look.sex); }
}
