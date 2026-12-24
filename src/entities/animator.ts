import { B, PARENT, pivots } from '../art/human';
import { clamp, damp, ident, lerp, mul, rotYXZ, trans, type Mat4 } from '../core/math';

export type Action = { kind: 'reach' | 'smash' | 'climb'; t: number; dur: number } | null;
const NB = 17;
/**
 * Procedural full-body animation. Phase advances with distance travelled, so feet never skate, and the pelvis is
 * solved from the lowest foot, so the survivor is always standing on the ground.
 */
export class Animator {
  bones = new Float32Array(20 * 16); private piv = pivots('m'); private phase = 0; private wMove = 0; private wRun = 0; private wSneak = 0; private wTorch = 0; private lean = 0; private t = 0; stepped = 0; private lastHalf = 0; sit = 0;
  setBody(sex: 'm' | 'f') { this.piv = pivots(sex); }
  update(dt: number, o: { x: number; y: number; z: number; yaw: number; speed: number; run: boolean; sneak: boolean; torch: boolean; turn: number; action: Action }) {
    this.t += dt; const mv = clamp(o.speed / 1.4, 0, 1);
    this.wMove = damp(this.wMove, mv, 12, dt); this.wRun = damp(this.wRun, o.run && mv > .3 ? 1 : 0, 9, dt); this.wSneak = damp(this.wSneak, o.sneak ? 1 : 0, 9, dt); this.wTorch = damp(this.wTorch, o.torch ? 1 : 0, 10, dt); this.lean = damp(this.lean, clamp(o.turn, -1, 1) * this.wMove, 7, dt);
    const R = this.wRun, S = this.wSneak * (1 - R), M = this.wMove, T = this.wTorch;
    const A = lerp(lerp(.44, .8, R), .36, S), stride = 2 * .86 * Math.sin(A) * lerp(1, 1.22, R);
    this.phase += (o.speed * dt * Math.PI) / stride; const ph = this.phase, half = Math.floor(ph / Math.PI + .5); this.stepped = half !== this.lastHalf && M > .2 ? 1 : 0; this.lastHalf = half;
    const rot: [number, number, number][] = Array.from({ length: NB }, () => [0, 0, 0]); // yaw, pitch, roll
    const br = Math.sin(this.t * 1.7), idle = 1 - M;
    // legs
    const leg = (hip: number, knee: number, foot: number, p: number, s: number) => {
      const c = Math.cos(p), sn = Math.sin(p), swing = Math.max(0, c), K = lerp(lerp(.95, 1.75, R), 1.05, S);
      const h = A * sn * M + lerp(.03, .2, R) * swing * M, kn = (K * Math.pow(swing, 1.25) + lerp(.1, .28, R) * Math.max(0, -sn * .5 + .5) * Math.max(0, -c)) * M;
      const crouch = S * .62; rot[hip][1] = -(h + crouch); rot[knee][1] = kn + crouch * 1.75 + .03; rot[hip][2] = s * (.035 + S * .1 + idle * .03); rot[hip][0] = s * (.12 * idle + .06);
      const toe = Math.max(0, -sn) * Math.max(0, .55 - c) * lerp(.55, .95, R) * M; rot[foot][1] = (h + crouch) - (kn + crouch * 1.75) * lerp(1, .55, swing * M) + toe - .22 * swing * Math.max(0, sn) * M;
    };
    leg(B.lt, B.ls, B.lf, ph, 1); leg(B.rt, B.rs, B.rf, ph + Math.PI, -1);
    // trunk
    const sway = Math.sin(ph), leanF = lerp(.045, .24, R) * M + S * .42 + .02;
    rot[B.pelvis] = [-sway * lerp(.12, .2, R) * M, leanF * .35, Math.cos(ph) * .035 * M + this.lean * .07];
    rot[B.spine] = [sway * .1 * M, leanF * .4 + br * .008 * idle, -Math.cos(ph) * .03 * M]; rot[B.chest] = [sway * lerp(.16, .3, R) * M, leanF * .35 + br * .014, 0];
    rot[B.head] = [Math.sin(this.t * .43) * .22 * idle * (1 - T) - sway * .08 * M, -leanF * .9 + Math.sin(this.t * .61) * .03 * idle, 0];
    // arms counter-swing; elbows close up at a run
    const arm = (u: number, f: number, p: number, s: number) => { const w = Math.sin(p) * lerp(lerp(.42, .92, R), .22, S) * M; rot[u] = [0, w - lerp(.02, .1, R) - S * .3, s * (lerp(.1, .16, R) + S * .12 + br * .008)]; rot[f][1] = -(lerp(.2, 1.45, R * M) + Math.max(0, -Math.sin(p)) * .28 * M + S * .75); rot[f][0] = -s * .25 * R; };
    arm(B.lua, B.lfa, ph, 1); arm(B.rua, B.rfa, ph + Math.PI, -1);
    if (T > .01) { const k = T * lerp(1, .55, R); rot[B.rua] = [0, lerp(rot[B.rua][1], -.42, k), lerp(rot[B.rua][2], -.1, k)]; rot[B.rfa] = [lerp(rot[B.rfa][0], .12, k), lerp(rot[B.rfa][1], -1.02, k), 0]; }
    let lift = 0;
    const a = o.action;
    if (a) { const k = clamp(a.t / a.dur, 0, 1), e = Math.sin(k * Math.PI);
      if (a.kind === 'reach') { const h = o.torch ? B.lua : B.rua, f = o.torch ? B.lfa : B.rfa; rot[h][1] = lerp(rot[h][1], -1.15, e); rot[f][1] = lerp(rot[f][1], -.35, e); rot[B.chest][0] += (o.torch ? -.25 : .25) * e; }
      if (a.kind === 'smash') { const q = k < .45 ? k / .45 : 1 - (k - .45) / .55, wind = k < .3 ? 1 : 0; rot[B.lua][1] = lerp(rot[B.lua][1], wind ? .5 : -1.45, q); rot[B.lfa][1] = lerp(rot[B.lfa][1], -1.9, q); rot[B.chest][0] += (wind ? .5 : -.55) * q; rot[B.spine][1] += .16 * q; }
      if (a.kind === 'climb') { lift = Math.sin(clamp((k - .12) / .76, 0, 1) * Math.PI) * .62; const c = e; for (const [h, n, f, s] of [[B.lt, B.ls, B.lf, 1], [B.rt, B.rs, B.rf, -1]] as const) { const lead = s > 0 ? clamp(Math.sin((k * 1.25) * Math.PI), 0, 1) : clamp(Math.sin((k * 1.25 - .25) * Math.PI), 0, 1); rot[h][1] = -lead * 1.65; rot[n][1] = lead * 1.75; rot[f][1] = -.1 * lead; } rot[B.pelvis][1] = .3 * c; rot[B.spine][1] = .35 * c; rot[B.chest][1] = .2 * c; for (const [u, f, s] of [[B.lua, B.lfa, 1], [B.rua, B.rfa, -1]] as const) { rot[u] = [0, lerp(-1.25, -.2, k) * c, s * .2]; rot[f][1] = -.5 * c - .1; } } }
    // forward kinematics
    const W: Mat4[] = [], P = this.piv, solve = (rootY: number) => { for (let i = 0; i < NB; i++) { const p = PARENT[i], q = p < 0 ? [0, rootY, 0] : [P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2]]; const m = mul(trans(q[0], q[1], q[2]), rotYXZ(rot[i][0], rot[i][1], rot[i][2])); W[i] = p < 0 ? m : mul(W[p], m); } };
    solve(P[0][1]);
    let low = 9; for (const f of [B.lf, B.rf]) for (const [y, z] of [[-.085, -.075], [-.085, .195]]) low = Math.min(low, W[f][5] * y + W[f][9] * z + W[f][13]);
    const hop = R * M * .055 * Math.max(0, Math.cos(ph * 2)); // brief flight phase
    solve(P[0][1] - low + hop + lift);
    const world = mul(trans(o.x, o.y, o.z), rotYXZ(o.yaw, 0, 0));
    for (let i = 0; i < NB; i++) { let m = mul(world, W[i]); if (i === B.torch && T < .3) m = new Float32Array(16); this.bones.set(mul(m, trans(-P[i][0], -P[i][1], -P[i][2])), i * 16); }
    for (let i = NB; i < 20; i++) this.bones.set(ident(), i * 16);
  }
}
