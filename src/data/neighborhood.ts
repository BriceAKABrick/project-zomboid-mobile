import type { HouseDef } from '../world/building';
import type { CarOpt } from '../art/outdoor';
/** Orchard Lane, Harlan Mills. One block, seven houses, a playground, and woods on every side. */
export const WORLD_W = 96, WORLD_D = 76;
export const RING = 14; // scenery-only woods past the playable edge
export const ROAD = { z0: 34, z1: 41 }, CROSS = { x0: 82, x1: 89 };
type R4 = [number, number, number, number];

export const HOUSES: HouseDef[] = [
  { id: 'h1', address: '12 Orchard Lane', plan: 'ranch', x: 4, z: 16, seed: 11, style: { siding: 'siding', tint: 0xc8b48c, trim: 0xe8e2d0, roof: 0x7a5a48, door: 0x7c3a2c, brickBase: true }, lights: 'BL' },
  { id: 'h2', address: '16 Orchard Lane', plan: 'family', x: 25, z: 16, seed: 24, style: { siding: 'siding', tint: 0xdcd8c8, trim: 0xf0ece0, roof: 0x5c6068, door: 0x2f4a5c }, unlocked: ['front'], mess: .35, lights: 'LK' },
  { id: 'h3', address: '20 Orchard Lane', plan: 'starter', x: 45, z: 17, seed: 37, style: { siding: 'siding', tint: 0xc8a850, trim: 0xe8e2d0, roof: 0x5a4c44, door: 0x4a5a3c }, unlocked: ['back'], mess: .1, lights: 'K' },
  { id: 'h4', address: '24 Orchard Lane', plan: 'bungalow', x: 62, z: 15, seed: 43, style: { siding: 'siding', tint: 0x7a94a0, trim: 0xe4e0d4, roof: 0x4c4a4c, door: 0x8a3a2c, brickBase: true }, mess: .2, lights: '', tvOn: true },
  { id: 'h5', address: '11 Orchard Lane', plan: 'ranch', x: 6, z: 50, rot: 180, seed: 58, style: { siding: 'brick', tint: 0xf0dcd0, trim: 0xd8d0bc, roof: 0x4a4640, door: 0x3c4a3a }, boarded: true, mess: .6, lights: '' },
  { id: 'h6', address: '15 Orchard Lane', plan: 'family', x: 28, z: 50, rot: 180, mirror: true, seed: 63, style: { siding: 'siding', tint: 0x8c9c78, trim: 0xe8e2d0, roof: 0x6c5040, door: 0x5c3428, brickBase: true }, unlocked: ['back'], mess: .25, lights: 'D' },
  { id: 'h7', address: '19 Orchard Lane', plan: 'bungalow', x: 48, z: 50, rot: 180, seed: 77, style: { siding: 'siding', tint: 0xc0a49a, trim: 0xe0dac8, roof: 0x5c3c34, door: 0xd0c8b4 }, unlocked: ['front'], mess: 1, lights: 'C' },
];
export const DRIVES: R4[] = [[15.5, 25, 19.5, 34], [39, 18, 42.4, 34], [55, 20, 58.4, 34], [73, 17, 76.4, 34], [5.5, 41, 9.5, 50], [42, 41, 45.4, 56], [59, 41, 62.4, 58]];
export const CARS: ({ x: number; z: number; yaw: number } & CarOpt)[] = [
  { x: 17.4, z: 29.4, yaw: 182, kind: 'sedan', color: 0x7a2f2a },
  { x: 40.7, z: 27.6, yaw: 4, kind: 'wagon', color: 0x55707e },
  { x: 56.7, z: 26, yaw: 181, kind: 'pickup', color: 0xc0b89e, wreck: .2 },
  { x: 46.35, z: 39.55, yaw: -52, kind: 'sedan', color: 0x6c7c58, wreck: .8, hood: true, hazard: true },
  { x: 71.5, z: 37.2, yaw: 68, kind: 'van', color: 0xd4d0c2, wreck: .4 },
  { x: 85.2, z: 20, yaw: 12, kind: 'sedan', color: 0x40566c, wreck: .4 },
  { x: 43.7, z: 50.6, yaw: 178, kind: 'pickup', color: 0x9c4a34, wreck: .9, hood: true },
  { x: 60.7, z: 47.2, yaw: 2, kind: 'sedan', color: 0xa89868 },
  { x: 29.5, z: 35.6, yaw: 90, kind: 'wagon', color: 0x8a8474, wreck: .5 },
  { x: 85.8, z: 57, yaw: 196, kind: 'pickup', color: 0x3c4c44, wreck: .3 },
];
/** kind, x0, z0, x1, z1 */
export const FENCES: ['wood' | 'picket' | 'chain', number, number, number, number][] = [
  ['wood', 2, 5, 23, 5], ['wood', 2, 5, 2, 17], ['wood', 2, 17, 3.9, 17], ['wood', 23, 5, 23, 22], ['wood', 20.6, 18, 23, 18],
  ['wood', 23, 5, 43, 5], ['chain', 43, 5, 43, 20], ['chain', 43, 5, 60, 5], ['picket', 24, 30.5, 30.6, 30.5], ['picket', 32.4, 30.5, 38, 30.5], ['picket', 24, 23, 24, 30.5],
  ['wood', 60, 5, 60, 20], ['wood', 60, 5, 80, 5], ['wood', 80, 5, 80, 26], ['wood', 76.8, 17, 80, 17],
  ['wood', 4, 61, 4, 71], ['wood', 4, 71, 24, 71], ['wood', 24, 53, 24, 71], ['wood', 22.6, 56, 24, 56], ['chain', 24, 71, 46, 71], ['picket', 27, 44.6, 33.6, 44.6], ['picket', 35.4, 44.6, 41, 44.6],
  ['wood', 46, 58, 46, 71], ['wood', 46, 71, 64, 71], ['wood', 64, 48, 64, 71], ['chain', 66, 49, 80, 49], ['chain', 80, 49, 80, 62],
];
export type Prop = [string, number, number, number, number?];
export const PROPS: Prop[] = [
  // street furniture
  ['streetlight', 21.4, 33.55, 0], ['streetlight', 43.6, 33.55, 0], ['streetlight', 67.5, 33.55, 0], ['streetlight', 13.4, 41.5, 180], ['streetlight', 36, 41.5, 180], ['streetlight', 58, 41.5, 180], ['streetlight', 81.5, 12, 90], ['streetlight', 81.5, 62, 90],
  ['stopsign', 81.4, 41.8, 90], ['stopsign', 81.4, 33.2, 90], ['speed', 6.6, 33.5, 90], ['hydrant', 63.4, 33.6, 0], ['hydrant', 26.4, 41.5, 0],
  ['mailbox', 14.7, 33.6, 0, 0x4a5a68], ['mailbox', 38.3, 33.6, 0, 0xc8c4b8], ['mailbox', 54.3, 33.6, 0, 0x8a3a30], ['mailbox', 72.3, 33.6, 0], ['mailbox', 10.3, 41.5, 180], ['mailbox', 46.2, 41.6, 160, 0x55585a], ['mailbox', 63.2, 41.5, 180, 0x4a5a68],
  ['bin', 20.4, 26.2, 0, 0x3a4a3c], ['bin', 20.4, 27, 0, 0x3c4654], ['bin', 43, 24, 270], ['bin', 58.9, 31.6, 20, 0x3c4654], ['bin', 72.4, 24.4, 0, 0x3a4a3c], ['bin', 10.2, 48.6, 90], ['bin', 47.2, 50.8, 0], ['bag', 20.9, 28, 0], ['bag', 21.3, 27.4, 0], ['bag', 58.6, 32.4, 0], ['bag', 47, 49.8, 0], ['bag', 46.8, 49.2, 0],
  // roadblocks and the evacuation that did not work
  ['jersey', 3.2, 35.6, 90], ['jersey', 3.4, 38.2, 86], ['jersey', 3.1, 40.4, 92], ['quarantine', 5, 36.6, 90], ['barricade', 5.6, 39.4, 84],
  ['jersey', 83.4, 3.4, 0], ['jersey', 86, 3.2, 4], ['jersey', 88.2, 3.6, 178], ['quarantine', 84.6, 5.2, 0], ['barricade', 87.2, 5.6, 6],
  ['jersey', 83.4, 72.8, 0], ['jersey', 86, 73, 3], ['jersey', 88, 72.6, 0], ['barricade', 84.4, 70.4, 8], ['quarantine', 87.4, 70.2, 186],
  ['suitcase', 38.6, 30.4, 30], ['suitcase', 42.8, 29.8, 80, 0x7a3a34], ['suitcase', 74.3, 38.9, 10], ['suitcase', 69.4, 35.2, 70, 0x4a5a5c], ['box', 38.5, 26.6, 10], ['box', 42.7, 31, 40], ['bike', 24.8, 38.8, 24],
  // yards
  ['shed', 20.6, 7.6, 0, 0x8a4a38], ['grill', 14.2, 14.4, 0], ['lawnchair', 11, 11.6, 40], ['lawnchair', 13, 11, -20, 0xb85a3c], ['birdbath', 6, 9, 0], ['woodpile', 5.6, 14.8, 0],
  ['swing', 29.5, 9, 0], ['trampoline', 38.6, 9, 0], ['picnic', 34.6, 13.2, 6], ['doghouse', 57.4, 8.2, 20], ['lawnchair', 50, 12, 10, 0xc8b04a], ['grill', 53, 14.6, 0], ['birdbath', 47.4, 28, 0],
  ['shed', 77.6, 7.6, 0, 0x7a8068], ['woodpile', 67.6, 13.8, 0], ['picnic', 69, 10.5, 90], ['lawnchair', 64.2, 28.6, 0, 0x5a8a7a],
  ['grave', 14, 66.4, 4], ['grave', 15.6, 66.2, -3], ['shed', 21.6, 68.4, 0, 0xa89878], ['woodpile', 9.4, 60.4, 0], ['picnic', 33, 65, 0], ['grill', 38.4, 60.6, 0], ['lawnchair', 30.4, 64.6, 80], ['doghouse', 43.6, 68, 0],
  ['tent', 58, 65.6, 25], ['log', 55.4, 67.6, 10], ['log', 54.2, 65, 70], ['stump', 57, 69, 0], ['bag', 61.2, 68, 0], ['box', 60.4, 63.8, 20],
  // playground
  ['swing', 70.2, 53, 0], ['slide', 75.4, 54.4, 0], ['bench', 72.6, 50.2, 0], ['bench', 78.8, 57, 270], ['picnic', 70, 60.4, 90], ['picnic', 75.4, 62.4, 84], ['bin', 67, 50.4, 0, 0x3a4a3c], ['stump', 67.6, 66, 0], ['log', 77, 67, 30],
];
export const TREES: ['maple' | 'oak' | 'green' | 'pine' | 'dead', number, number, number][] = [
  ['maple', 11.6, 32.0, .95], ['maple', 36.2, 32.4, 1], ['maple', 51.6, 32.2, 1.02], ['oak', 79, 31, 1.15], ['oak', 2.4, 42.6, 1], ['maple', 20.5, 43.6, 1.05], ['maple', 67, 43.8, .95],
  ['oak', 8.6, 9.4, 1.25], ['green', 17, 8.2, .9], ['maple', 25.6, 12.6, .9], ['dead', 41.2, 13.4, 1], ['oak', 48, 9.4, 1.15], ['pine', 58.4, 13, .9], ['green', 66, 8, 1], ['maple', 73.2, 9.6, 1.1], ['maple', 45, 27.4, .85],
  ['oak', 7.6, 66.6, 1.1], ['maple', 19, 64, 1], ['green', 27.4, 68, .9], ['oak', 40.6, 65.2, 1.15], ['dead', 49, 67.6, .9], ['maple', 62, 61.4, .95], ['maple', 78, 46.4, 1.1], ['green', 67.4, 57.6, .85], ['oak', 73.4, 67.6, 1.1], ['pine', 79, 70, 1], ['maple', 61.4, 24, .75], ['green', 23.2, 27.6, .8],
];
/** Foundation planting: x, z, scale */
export const BUSHES: [number, number, number][] = [[5, 25.8, .9], [6.2, 25.7, .8], [9.6, 25.8, .9], [14.6, 25.8, .85], [26, 26, .9], [27.2, 25.9, 1], [28.4, 26.1, .8], [35.6, 26, .9], [37, 26, .95], [45.8, 25.9, .8], [47, 26, .9], [52.6, 25.9, .85], [68.8, 25.9, .95], [70, 25.8, .85], [71.2, 26, .9], [22, 51, .8], [34.6, 60, .9], [32, 60, .8], [29.4, 60, .9], [57.4, 61, .85], [50, 61, .9], [51.4, 60.9, .8], [10.4, 60, .8], [19.6, 60, .9], [65, 46, 1], [66.2, 46.4, .8], [43.4, 58, .9]];
export const HEDGES: [number, number, number, number][] = [[3.4, 28, 4.6, 90], [59.8, 28.6, 5, 90], [25.8, 47, 4.6, 90], [63.4, 45.4, 3, 0]];
/** Road and yard stains: atlas layer, x, z, w, d, yaw, quadrant */
export const DECALS: ['decalA' | 'decalB' | 'skid', number, number, number, number, number, number][] = [
  ['decalB', 72.6, 39.3, 1.8, 1.8, 0, 0], ['decalB', 74.4, 39.6, 2.4, 1.8, 10, 1], ['decalB', 76.4, 39.9, 2.2, 1.6, 14, 1], ['decalB', 47.6, 37.6, 1.5, 1.5, 0, 0], ['decalB', 34, 29.4, 1.5, 1.5, 30, 0], ['decalB', 33, 31, 2.2, 1.5, 80, 1], ['decalB', 52.6, 48.6, 1.8, 1.8, 0, 0], ['decalB', 52.6, 46.6, 2.4, 1.6, 90, 1], ['decalB', 17.4, 31.8, 1.5, 1.5, 0, 2], ['decalB', 56.8, 29.6, 1.4, 1.4, 0, 2], ['decalB', 60.6, 44, 1.6, 1.6, 40, 2],
  ['decalB', 40, 32.4, 1.8, 1.8, 0, 3], ['decalB', 26.6, 36.8, 1.8, 1.8, 30, 3], ['decalB', 70, 34.8, 1.8, 1.8, 0, 3], ['decalB', 84, 36, 2, 2, 60, 3], ['decalB', 71, 57, 1.6, 1.6, 0, 3],
  ['skid', 51.4, 37.0, 7.2, .24, -14, 0], ['skid', 51.9, 38.4, 7, .24, -16, 0], ['skid', 77.6, 36.4, 6, .22, 6, 0], ['skid', 77.4, 37.8, 6.2, .22, 7, 0],
  ['decalA', 24, 37, 2.6, 2.6, 0, 2], ['decalA', 62, 38.6, 2.4, 2.4, 40, 2], ['decalA', 40.4, 24, 2, 2, 70, 2], ['decalA', 85, 30, 3, 3, 0, 2], ['decalA', 86, 47, 3, 3, 90, 2], ['decalA', 12, 39, 2.4, 2.4, 120, 2], ['decalA', 17.2, 27, 1.8, 1.8, 0, 2],
  ['decalA', 9.6, 34.5, 2.6, 1, 0, 3], ['decalA', 66, 40.4, 3, 1.2, 0, 3], ['decalA', 82.7, 26, 1.2, 3, 0, 3],
];
export const SPAWN = { house: 'h1', x: 2.9, z: 2.3, yaw: 40 }; // plan-local, beside the bed
