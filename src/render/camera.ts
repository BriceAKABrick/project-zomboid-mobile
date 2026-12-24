import type { V3 } from '../core/math';
/**
 * The one fixed dimetric (2:1) camera. Yaw 45 degrees, pitch 30 degrees, looking toward -x -z.
 * +x runs down-right on screen, +z runs down-left.
 */
const S = Math.SQRT1_2, CP = Math.cos(Math.PI / 6), SP = 0.5;
export const CAM_R: V3 = [S, 0, -S];
export const CAM_F: V3 = [-CP * S, -SP, -CP * S];
export const CAM_U: V3 = [-SP * S, CP, -SP * S];
/** Converts a joystick direction (x right, y up) into a unit world direction that matches what the thumb sees. */
export function screenToWorldDir(jx: number, jy: number): [number, number] {
  const gy = jy / SP;
  const x = S * jx - S * gy, z = -S * jx - S * gy;
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}
export const viewX = (x: number, z: number) => S * (x - z);
export const viewY = (x: number, y: number, z: number) => CAM_U[0] * (x + z) + CP * y;
/** Ground point under a view-plane coordinate at height y. */
export function unproject(vx: number, vy: number, y = 0): [number, number] {
  const sum = (vy - CP * y) / CAM_U[0], diff = vx / S;
  return [(sum + diff) / 2, (sum - diff) / 2];
}
