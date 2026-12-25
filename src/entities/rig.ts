import { B, PARENT, pivots } from '../art/human';
/** Forward kinematics for the shared humanoid skeleton. Allocation-free: it runs for every zombie on screen. */
export const NB = 18;
const W = Array.from({ length: NB }, () => new Float32Array(16)), Lm = new Float32Array(16), R = new Float32Array(16), M = new Float32Array(16);
/** Affine a*b (bottom row 0 0 0 1). */
function mulA(a: Float32Array, b: Float32Array, o: Float32Array) { for (let c = 0; c < 4; c++) { const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = c === 3 ? 1 : 0; for (let r = 0; r < 3; r++) o[c * 4 + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w; o[c * 4 + 3] = w; } }
function trs(o: Float32Array, x: number, y: number, z: number, ry: number, rx: number, rz: number) { const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz); o[0] = cy * cz + sy * sx * sz; o[1] = cx * sz; o[2] = -sy * cz + cy * sx * sz; o[3] = 0; o[4] = -cy * sz + sy * sx * cz; o[5] = cx * cz; o[6] = sy * sz + cy * sx * cz; o[7] = 0; o[8] = sy * cx; o[9] = -sx; o[10] = cy * cx; o[11] = 0; o[12] = x; o[13] = y; o[14] = z; o[15] = 1; }
export interface Place { x: number; y: number; z: number; yaw: number; /** extra height above the ground */ lift: number; /** falling: -1 flat on the back, 1 face down */ tilt: number; scale: number }
export class Rig {
  bones = new Float32Array(20 * 16); rot = new Float32Array(NB * 3); piv = pivots('m');
  setBody(sex: 'm' | 'f') { this.piv = pivots(sex); }
  set(b: number, yaw: number, pitch: number, roll: number) { this.rot[b * 3] = yaw; this.rot[b * 3 + 1] = pitch; this.rot[b * 3 + 2] = roll; }
  private fk(rootY: number) { const P = this.piv, r = this.rot; for (let i = 0; i < NB; i++) { const p = PARENT[i]; if (p < 0) trs(W[i], 0, rootY, 0, r[0], r[1], r[2]); else { trs(Lm, P[i][0] - P[p][0], P[i][1] - P[p][1], P[i][2] - P[p][2], r[i * 3], r[i * 3 + 1], r[i * 3 + 2]); mulA(W[p], Lm, W[i]); } } }
  /** Plants the lowest foot on the ground, then writes skinning matrices. `hide` bones collapse to nothing. */
  solve(o: Place, hide = 0) {
    const P = this.piv; this.fk(P[0][1]); let low = 9; for (const f of [B.lf, B.rf]) { const m = W[f]; low = Math.min(low, -.085 * m[5] - .075 * m[9] + m[13], -.085 * m[5] + .195 * m[9] + m[13]); }
    this.fk(P[0][1] - low + o.lift); const t = o.tilt; trs(R, o.x, o.y + Math.abs(Math.sin(t * Math.PI / 2)) * .13 * o.scale, o.z, o.yaw, 0, 0); if (t) { trs(Lm, 0, 0, 0, 0, t * Math.PI / 2, 0); mulA(R, Lm, M); R.set(M); } if (o.scale !== 1) for (let i = 0; i < 11; i++) R[i] *= o.scale;
    for (let i = 0; i < NB; i++) { const k = i * 16; if (hide & (1 << i)) { this.bones.fill(0, k, k + 16); continue; } mulA(R, W[i], M); const x = -P[i][0], y = -P[i][1], z = -P[i][2]; for (let r = 0; r < 12; r++) this.bones[k + r] = M[r]; for (let r = 0; r < 3; r++) this.bones[k + 12 + r] = M[r] * x + M[4 + r] * y + M[8 + r] * z + M[12 + r]; this.bones[k + 15] = 1; }
  }
}
