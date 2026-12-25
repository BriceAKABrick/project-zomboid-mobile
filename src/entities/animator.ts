import { B } from '../art/human';
import type { MeshKind } from '../data/items';
import { clamp, damp, lerp } from '../core/math';
import { Rig } from './rig';

export type ActKind = 'reach' | 'smash' | 'climb' | 'swing' | 'chop' | 'stab' | 'shove' | 'stomp' | 'fire' | 'hurt';
export type Action = { kind: ActKind; t: number; dur: number } | null;
/** What the hands are busy with during a timed task. */
export type Busy = 'eat' | 'hands' | 'reload' | 'sleep' | null;
const LONG = new Set<MeshKind>(['bat', 'club', 'plank', 'shotgun', 'axe', 'crowbar', 'spear', 'nailbat', 'stoneaxe', 'shovel']);
/**
 * Procedural full-body animation. Phase advances with distance travelled, so feet never skate, and the pelvis is
 * solved from the lowest foot, so the survivor is always standing on the ground.
 */
export class Animator {
  rig = new Rig(); private phase = 0; private wMove = 0; private wRun = 0; private wSneak = 0; private wTorch = 0; private wAim = 0; private wBusy = 0; private lean = 0; private t = 0; stepped = 0; private lastHalf = 0; tilt = 0; private lastBusy: Busy = null;
  get bones() { return this.rig.bones; }
  setBody(sex: 'm' | 'f') { this.rig.setBody(sex); }
  update(dt: number, o: { x: number; y: number; z: number; yaw: number; speed: number; run: boolean; sneak: boolean; torch: boolean; turn: number; action: Action; weapon?: MeshKind | null; aim?: boolean; busy?: Busy; dead?: boolean; back?: boolean }) {
    this.t += dt; const mv = clamp(o.speed / 1.4, 0, 1), gun = o.weapon === 'revolver' || o.weapon === 'shotgun', two = !!o.weapon && LONG.has(o.weapon);
    this.wMove = damp(this.wMove, mv, 12, dt); this.wRun = damp(this.wRun, o.run && mv > .3 ? 1 : 0, 9, dt); this.wSneak = damp(this.wSneak, o.sneak ? 1 : 0, 9, dt); this.wTorch = damp(this.wTorch, o.torch ? 1 : 0, 10, dt); this.wAim = damp(this.wAim, o.aim ? 1 : 0, 14, dt); this.wBusy = damp(this.wBusy, o.busy ? 1 : 0, 9, dt); if (o.busy) this.lastBusy = o.busy; this.lean = damp(this.lean, clamp(o.turn, -1, 1) * this.wMove, 7, dt);
    const R = this.wRun, S = this.wSneak * (1 - R), M = this.wMove, T = this.wTorch, g = this.rig;
    const A = lerp(lerp(.44, .8, R), .36, S), stride = 2 * .86 * Math.sin(A) * lerp(1, 1.22, R);
    this.phase += (o.speed * (o.back ? -1 : 1) * dt * Math.PI) / stride; const ph = this.phase, half = Math.floor(ph / Math.PI + .5); this.stepped = half !== this.lastHalf && M > .2 ? 1 : 0; this.lastHalf = half;
    const br = Math.sin(this.t * 1.7), idle = 1 - M, a = o.action, k = a ? clamp(a.t / a.dur, 0, 1) : 0, e = Math.sin(k * Math.PI), r = g.rot; g.rot.fill(0);
    const P = (b: number, v: number, w = 1) => { r[b * 3 + 1] = lerp(r[b * 3 + 1], v, w); }, Y = (b: number, v: number, w = 1) => { r[b * 3] = lerp(r[b * 3], v, w); }, Z = (b: number, v: number, w = 1) => { r[b * 3 + 2] = lerp(r[b * 3 + 2], v, w); };
    // legs
    const leg = (hip: number, knee: number, foot: number, p: number, s: number) => {
      const c = Math.cos(p), sn = Math.sin(p), swing = Math.max(0, c), K = lerp(lerp(.95, 1.75, R), 1.05, S), h = A * sn * M + lerp(.03, .2, R) * swing * M, kn = (K * Math.pow(swing, 1.25) + lerp(.1, .28, R) * Math.max(0, -sn * .5 + .5) * Math.max(0, -c)) * M, crouch = S * .62;
      const toe = Math.max(0, -sn) * Math.max(0, .55 - c) * lerp(.55, .95, R) * M; g.set(hip, s * (.12 * idle + .06), -(h + crouch), s * (.035 + S * .1 + idle * .03)); g.set(knee, 0, kn + crouch * 1.75 + .03, 0); g.set(foot, 0, (h + crouch) - (kn + crouch * 1.75) * lerp(1, .55, swing * M) + toe - .22 * swing * Math.max(0, sn) * M, 0);
    };
    leg(B.lt, B.ls, B.lf, ph, 1); leg(B.rt, B.rs, B.rf, ph + Math.PI, -1);
    // trunk
    const sway = Math.sin(ph), lf = lerp(.045, .24, R) * M + S * .42 + .02;
    g.set(B.pelvis, -sway * lerp(.12, .2, R) * M, lf * .35, Math.cos(ph) * .035 * M + this.lean * .07); g.set(B.spine, sway * .1 * M, lf * .4 + br * .008 * idle, -Math.cos(ph) * .03 * M); g.set(B.chest, sway * lerp(.16, .3, R) * M, lf * .35 + br * .014, 0);
    g.set(B.head, Math.sin(this.t * .43) * .22 * idle * (1 - T) - sway * .08 * M, -lf * .9 + Math.sin(this.t * .61) * .03 * idle, 0);
    // arms counter-swing; elbows close up at a run
    const arm = (u: number, f: number, p: number, s: number) => { const w = Math.sin(p) * lerp(lerp(.42, .92, R), .22, S) * M; g.set(u, 0, w - lerp(.02, .1, R) - S * .3, s * (lerp(.1, .16, R) + S * .12 + br * .008)); g.set(f, -s * .25 * R, -(lerp(.2, 1.45, R * M) + Math.max(0, -Math.sin(p)) * .28 * M + S * .75), 0); };
    arm(B.lua, B.lfa, ph, 1); arm(B.rua, B.rfa, ph + Math.PI, -1);
    if (o.weapon) { const c = 1 - R * .6; P(B.rfa, two ? -1.05 : -.75, c * .8); P(B.rua, r[B.rua * 3 + 1] * .5 - .08, c); if (two && T < .3) { P(B.lua, -.5, c * .8); P(B.lfa, -1.15, c * .8); Y(B.lua, -.35, c * .7); } }
    if (T > .01) { const q = T * lerp(1, .55, R); P(B.lua, -.42, q); Z(B.lua, .1, q); P(B.lfa, -1.02, q); Y(B.lfa, -.12, q); }
    if (this.wAim > .01) { const q = this.wAim; if (gun) { const kick = a?.kind === 'fire' ? Math.max(0, 1 - k * 3) : 0; Y(B.chest, o.weapon === 'shotgun' ? .55 : .12, q); Y(B.head, o.weapon === 'shotgun' ? -.5 : -.1, q); P(B.rua, o.weapon === 'shotgun' ? -1.05 - kick * .15 : -1.42 - kick * .35, q); P(B.rfa, o.weapon === 'shotgun' ? -.52 : -.12 - kick * .3, q); Y(B.rua, o.weapon === 'shotgun' ? -.5 : .16, q); P(B.lua, -1.36, q * (1 - T * .6)); P(B.lfa, o.weapon === 'shotgun' ? -.1 : -.3, q * (1 - T * .6)); Y(B.lua, o.weapon === 'shotgun' ? -.25 : -.5, q); } else { P(B.rua, -1.5, q); P(B.rfa, -1.2, q); Z(B.rua, -.35, q); P(B.lua, -.9, q * (1 - T)); P(B.lfa, -1.5, q * (1 - T)); } }
    if (this.wBusy > .01) { const q = this.wBusy, w = Math.sin(this.t * 9) * .1; if (this.lastBusy === 'eat') { const m = .5 + .5 * Math.sin(this.t * 3.2); P(B.rua, -.75 - m * .35, q); P(B.rfa, -1.5 - m * .55, q); Y(B.rfa, .5, q); P(B.head, .12 - m * .1, q); } else { P(B.rua, -.62 + w, q); P(B.lua, -.62 - w, q); P(B.rfa, -1.25, q); P(B.lfa, -1.25, q); Y(B.rua, .4, q); Y(B.lua, -.4, q); P(B.head, .42, q); } }
    let lift = 0;
    if (a) {
      const hitAt = .42, wind = clamp(k / (hitAt * .75), 0, 1), blow = clamp((k - hitAt * .75) / (hitAt * .45), 0, 1), rec = clamp((k - .62) / .38, 0, 1), w = 1 - rec;
      if (a.kind === 'reach') { const h = o.torch ? B.rua : B.rua, f = B.rfa; P(h, -1.15, e); P(f, -.35, e); r[B.chest * 3] += .25 * e; }
      if (a.kind === 'smash') { const q = k < .45 ? k / .45 : 1 - (k - .45) / .55, wd = k < .3; P(B.lua, wd ? .5 : -1.45, q); P(B.lfa, -1.9, q); r[B.chest * 3] += (wd ? .5 : -.55) * q; r[B.spine * 3 + 1] += .16 * q; }
      if (a.kind === 'swing') { // flat, two-handed: wind up over the right shoulder, cut across the body
        const tw = lerp(-.95 * wind, .95, blow); r[B.chest * 3] += tw * .6 * w; r[B.spine * 3] += tw * .45 * w; r[B.pelvis * 3] += tw * .25 * w; P(B.head, 0, .5 * w); Y(B.head, -tw * .7, w); P(B.rua, lerp(-1.05, -1.32, blow), w); Y(B.rua, lerp(-.2, .35, blow), w); P(B.rfa, lerp(-1.25, -.25, blow), w); Z(B.rh, 0, w); P(B.rh, lerp(-.2, 1.1, blow), w); if (T < .5) { P(B.lua, lerp(-1.0, -1.25, blow), w); Y(B.lua, lerp(-.75, -.35, blow), w); P(B.lfa, lerp(-1.2, -.5, blow), w); } r[B.spine * 3 + 1] += .12 * blow * w; }
      if (a.kind === 'chop') { P(B.rua, lerp(-2.55 * wind, -.75, blow), w); P(B.rfa, lerp(-1.25, -.2, blow), w); P(B.rh, lerp(-.4, .75, blow), w); r[B.chest * 3] += lerp(-.4 * wind, .35, blow) * w; r[B.spine * 3 + 1] += lerp(-.14 * wind, .34, blow) * w; if (two && T < .5) { P(B.lua, lerp(-2.4 * wind, -.8, blow), w); P(B.lfa, lerp(-1.2, -.3, blow), w); Y(B.lua, -.4, w); } }
      if (a.kind === 'stab') { P(B.rua, lerp(.45 * wind, -1.3, blow), w); P(B.rfa, lerp(-1.7, -.1, blow), w); P(B.rh, lerp(.2, 1.45, blow), w); r[B.chest * 3] += lerp(-.35 * wind, .5, blow) * w; r[B.spine * 3 + 1] += .22 * blow * w; }
      if (a.kind === 'shove') { for (const [u, f, s] of [[B.lua, B.lfa, 1], [B.rua, B.rfa, -1]] as const) { P(u, lerp(-.55, -1.42, blow), w * wind); P(f, lerp(-1.9, -.12, blow), w * wind); Y(u, -s * .12, w); } r[B.spine * 3 + 1] += lerp(-.08, .3, blow) * w; P(B.lt, -.5 * blow, w); P(B.ls, .45 * blow, w); }
      if (a.kind === 'stomp') { P(B.rt, lerp(-1.35 * wind, -.35, blow), w); P(B.rs, lerp(1.5 * wind, .1, blow), w); P(B.rf, -.1, w); r[B.spine * 3 + 1] += lerp(-.06, .3, blow) * w; for (const [u, s] of [[B.lua, 1], [B.rua, -1]] as const) Z(u, s * .55, w * wind); }
      if (a.kind === 'fire' && gun) lift = 0; if (a.kind === 'hurt') { r[B.spine * 3 + 1] -= .3 * e; r[B.chest * 3] += .4 * e; r[B.head * 3 + 1] -= .25 * e; }
      if (a.kind === 'climb') { lift = Math.sin(clamp((k - .12) / .76, 0, 1) * Math.PI) * .62; for (const [h, n, f, s] of [[B.lt, B.ls, B.lf, 1], [B.rt, B.rs, B.rf, -1]] as const) { const lead = s > 0 ? clamp(Math.sin(k * 1.25 * Math.PI), 0, 1) : clamp(Math.sin((k * 1.25 - .25) * Math.PI), 0, 1); P(h, -lead * 1.65); P(n, lead * 1.75); P(f, -.1 * lead); } P(B.pelvis, .3 * e); P(B.spine, .35 * e); P(B.chest, .2 * e); for (const [u, f, s] of [[B.lua, B.lfa, 1], [B.rua, B.rfa, -1]] as const) { g.set(u, 0, lerp(-1.25, -.2, k) * e, s * .2); P(f, -.5 * e - .1); } }
    }
    if (o.dead) { const q = Math.min(1, Math.abs(this.tilt)); this.tilt = Math.min(1, this.tilt + dt * (.8 + q * 4)); for (const [u, f, s] of [[B.lua, B.lfa, 1], [B.rua, B.rfa, -1]] as const) { g.set(u, 0, -2.2 * q * (s > 0 ? .8 : .3), s * .5 * q); g.set(f, 0, -.5 * q, 0); } P(B.head, 0, q); Y(B.head, .9, q); for (const [h, n] of [[B.lt, B.ls], [B.rt, B.rs]] as const) { P(h, .05, q); P(n, h === B.lt ? .5 : .1, q); } } else this.tilt = 0;
    const hop = R * M * .055 * Math.max(0, Math.cos(ph * 2)); // brief flight phase
    g.solve({ x: o.x, y: o.y, z: o.z, yaw: o.yaw, lift: hop + lift, tilt: this.tilt, scale: 1 }, (T < .3 ? 1 << B.torch : 0) | (o.busy === 'eat' ? 1 << B.weapon : 0));
  }
}
