import type { LayerName } from './layers';
/**
 * Floor plans are plain data. Each character is a 1x1 m cell belonging to a room; walls are derived wherever two
 * different rooms meet. z grows toward the front of the house (south).
 */
export type Side = 'N' | 'S' | 'E' | 'W';
export type DoorKind = 'front' | 'back' | 'int' | 'arch' | 'garage';
export interface OpeningDef { x: number; z: number; s: Side; w?: number }
export interface DoorDef extends OpeningDef { k: DoorKind; locked?: boolean }
/** [prop, x, z, facing, tint?]. In `wall` lists the coordinate behind the prop is the wall line and is snapped. */
export type ItemDef = [string, number, number, number, number?];
export interface RoomDef { name: string; floor: LayerName; floorTint?: number; wall: LayerName; wallTint: number }
export interface Plan {
  name: string; cells: string[]; rooms: Record<string, RoomDef>; doors: DoorDef[]; windows: OpeningDef[];
  wall: ItemDef[]; free: ItemDef[]; rugs: [number, number, number, number, number][]; // x z w d tint
  roofs: [number, number, number, number, 'x' | 'z'][]; porch?: [number, number, number, number]; chimney?: [number, number];
}
const R = (name: string, floor: LayerName, wall: LayerName, wallTint: number, floorTint = 0xffffff): RoomDef => ({ name, floor, wall, wallTint, floorTint });

export const PLANS: Record<string, Plan> = {
  ranch: {
    name: 'Ranch house',
    cells: [
      'BBBBTTTKKKKGGGG',
      'BBBBTTTKKKKGGGG',
      'BBBBTTTKKKKGGGG',
      'BBBBHHHKKKKGGGG',
      'CCCCHLLLLLLGGGG',
      'CCCCHLLLLLLGGGG',
      'CCCCHLLLLLLGGGG',
      'CCCCLLLLLLLGGGG',
      'CCCCLLLLLLLGGGG',
    ],
    rooms: {
      B: R('Main bedroom', 'carpet', 'wallpaper', 0xc8b89a, 0xb8a486), C: R("Kid's room", 'carpet', 'plaster', 0x9ab0b8, 0x8a96a4), T: R('Bathroom', 'tile', 'tile', 0xc4d4cc, 0xd8d8cc),
      K: R('Kitchen', 'lino', 'plaster', 0xe0cf9c), H: R('Hallway', 'woodfloor', 'plaster', 0xd6c8a8), L: R('Living room', 'woodfloor', 'plaster', 0xcbb68e), G: R('Garage', 'concrete', 'planks', 0xc8b89c),
    },
    doors: [
      { x: 8, z: 8, s: 'S', k: 'front' }, { x: 8, z: 0, s: 'N', k: 'back' }, { x: 4, z: 3, s: 'W', k: 'int' }, { x: 4, z: 5, s: 'W', k: 'int' }, { x: 5, z: 3, s: 'N', k: 'int' },
      { x: 6, z: 3, s: 'E', k: 'arch' }, { x: 8, z: 3, s: 'S', w: 2, k: 'arch' }, { x: 4, z: 6, s: 'S', k: 'arch' }, { x: 10, z: 3, s: 'E', k: 'int' }, { x: 12, z: 8, s: 'S', w: 3, k: 'garage' },
    ],
    windows: [{ x: 1, z: 0, s: 'N', w: 2 }, { x: 0, z: 6, s: 'W' }, { x: 1, z: 8, s: 'S', w: 2 }, { x: 5, z: 0, s: 'N' }, { x: 9, z: 0, s: 'N' }, { x: 5, z: 8, s: 'S', w: 2 }, { x: 10, z: 8, s: 'S' }, { x: 14, z: 3, s: 'E' }],
    wall: [
      ['bed2', 1.5, 0, 0], ['nightstand', .42, 0, 0], ['nightstand', 2.6, 0, 0], ['wardrobe', 0, 3.2, 90], ['dresser', 4, 1.5, 270],
      ['bed1', 1, 4, 0], ['desk', 0, 7.5, 90], ['bookshelf', 2.9, 4, 0],
      ['tub', 4, 1.1, 90], ['toilet', 5.5, 0, 0], ['vanity', 6.4, 0, 0], ['mirror', 6.4, 0, 0],
      ['fridge', 7.5, 0, 0], ['sink', 9.5, 0, 0], ['counter', 10.42, 0, 0], ['stove', 11, 1.35, 270], ['drawers', 11, 2.24, 270], ['uppers', 11, 2.24, 270],
      ['tv', 5, 5.5, 90], ['bookshelf', 11, 7.9, 270], ['plant', 4, 8.5, 90], ['floorlamp', 5, 6.65, 90],
      ['workbench', 13.2, 0, 0], ['shelf', 11, 1.5, 90], ['heater', 14.6, 0, 0], ['shelf', 15, 5.2, 270], ['box', 11, 6.2, 90], ['box', 11, 6.8, 90],
    ],
    free: [['officechair', .95, 7.4, 250], ['toys', 2.5, 6.9, 20], ['coffee', 6.5, 5.5, 90], ['sofa', 7.75, 5.5, 270], ['armchair', 6.3, 7.35, 170], ['diningtable', 9.95, 5.75, 90], ['chair', 9.2, 5.35, 90], ['chair', 9.2, 6.2, 90], ['chair', 10.7, 5.35, 270], ['chair', 10.7, 6.2, 270], ['laundry', 2.9, 2.8, 0]],
    rugs: [[2.3, 2.6, 2.2, 1.5, 0x8a5a4c], [6.6, 5.6, 2.3, 2.6, 0x7a4a3c], [2.4, 6.5, 1.7, 1.7, 0x5a7a8a]],
    roofs: [[0, 0, 11, 9, 'x'], [11, 0, 15, 9, 'z']],
  },
  bungalow: {
    name: 'Bungalow',
    cells: [
      'KKKKKBBBBB',
      'KKKKKBBBBB',
      'KKKKKBBBBB',
      'KKKKKBBBBB',
      'LLLLLHTTTT',
      'LLLLLHTTTT',
      'LLLLLHCCCC',
      'LLLLLLCCCC',
      'LLLLLLCCCC',
      'LLLLLLCCCC',
    ],
    rooms: {
      K: R('Kitchen', 'lino', 'floral', 0xf0e2c0), B: R('Bedroom', 'carpet', 'wallpaper', 0xb8a8b0, 0x9a8a90), T: R('Bathroom', 'tile', 'tile', 0xd8c8c4, 0xc8d0d0), H: R('Hallway', 'woodfloor', 'plaster', 0xc8b898),
      C: R('Study', 'woodfloor', 'wallpaper', 0x8a9a7c, 0xd8c8b8), L: R('Living room', 'woodfloor', 'plaster', 0xb8a888),
    },
    doors: [
      { x: 2, z: 9, s: 'S', k: 'front' }, { x: 1, z: 0, s: 'N', k: 'back' }, { x: 2, z: 3, s: 'S', w: 2, k: 'arch' }, { x: 5, z: 6, s: 'S', k: 'arch' }, { x: 5, z: 4, s: 'N', k: 'int' }, { x: 6, z: 5, s: 'W', k: 'int' }, { x: 6, z: 6, s: 'W', k: 'int' },
    ],
    windows: [{ x: 3, z: 0, s: 'N' }, { x: 0, z: 1, s: 'W' }, { x: 7, z: 0, s: 'N', w: 2 }, { x: 9, z: 1, s: 'E' }, { x: 9, z: 7, s: 'E', w: 2 }, { x: 7, z: 9, s: 'S', w: 2 }, { x: 0, z: 6, s: 'W', w: 2 }, { x: 4, z: 9, s: 'S', w: 2 }, { x: 0, z: 9, s: 'S' }],
    wall: [
      ['drawers', 2.5, 0, 0], ['sink', 3.5, 0, 0], ['counter', 4.42, 0, 0], ['stove', 5, 1.35, 270], ['fridge', 5, 2.25, 270], ['uppers', 2.5, 0, 0],
      ['bed2', 8, 0, 0], ['nightstand', 6.9, 0, 0], ['nightstand', 9.1, 0, 0], ['wardrobe', 5, 1.4, 90], ['dresser', 10, 3.0, 270],
      ['tub', 8.95, 4, 0], ['toilet', 7.65, 4, 0], ['vanity', 6.75, 4, 0], ['mirror', 6.75, 4, 0],
      ['desk', 8.6, 6, 0], ['bookshelf', 10, 9.2, 270], ['bookshelf', 7.35, 6, 0], ['loveseat', 6, 8.6, 90],
      ['tv', 1.0, 4, 0], ['bookshelf', 5, 5, 270], ['floorlamp', 0, 9.5, 90], ['plant', 3.5, 10, 180], ['piano', 6, 9.05, 270],
    ],
    free: [['roundtable', 1.5, 2.55, 0], ['chair', 1.5, 3.3, 180], ['chair', .75, 2.5, 90], ['sofa', 1.25, 7.0, 180], ['coffee', 1.2, 5.85, 0], ['armchair', 3.6, 5.9, 280], ['officechair', 8.6, 7.25, 190], ['box', 9.6, 6.4, 10]],
    rugs: [[1.5, 6, 2.6, 1.8, 0x5a6a5a], [8, 2.6, 2.4, 1.4, 0x7a5a6a], [8.2, 7.9, 2, 1.5, 0x8a5a3c]],
    roofs: [[0, 0, 10, 10, 'x']], porch: [.6, 10, 5.4, 11.6], chimney: [4.6, 2.6],
  },
  family: {
    name: 'Family house',
    cells: [
      'BBBBTTTWWKKKK',
      'BBBBTTTWWKKKK',
      'BBBBTTTWWKKKK',
      'BBBBHHHHHKKKK',
      'CCCCHHHHHDDDD',
      'CCCCLLLLLDDDD',
      'CCCCLLLLLDDDD',
      'CCCCLLLLLDDDD',
      'CCCCLLLLLDDDD',
    ],
    rooms: {
      B: R('Main bedroom', 'carpet', 'floral', 0xe8dcc4, 0xa89a80), C: R('Kids’ room', 'carpet', 'plaster', 0xb0b888, 0x7a8a6c), T: R('Bathroom', 'tile', 'tile', 0xb8c8d4, 0xe0dcd0), W: R('Laundry', 'lino', 'plaster', 0xd8d4c4),
      K: R('Kitchen', 'lino', 'plaster', 0xc8d0a8), H: R('Hallway', 'woodfloor', 'plaster', 0xd8ccb0), L: R('Living room', 'woodfloor', 'wallpaper', 0xc89a78), D: R('Dining room', 'woodfloor', 'wallpaper', 0xa8b0a0),
    },
    doors: [
      { x: 6, z: 8, s: 'S', k: 'front' }, { x: 8, z: 0, s: 'N', k: 'back' }, { x: 4, z: 3, s: 'W', k: 'int' }, { x: 4, z: 4, s: 'W', k: 'int' }, { x: 5, z: 3, s: 'N', k: 'int' }, { x: 7, z: 3, s: 'N', k: 'int' },
      { x: 9, z: 3, s: 'W', k: 'arch' }, { x: 10, z: 3, s: 'S', w: 2, k: 'arch' }, { x: 9, z: 6, s: 'W', w: 2, k: 'arch' }, { x: 6, z: 4, s: 'S', w: 2, k: 'arch' },
    ],
    windows: [{ x: 1, z: 0, s: 'N', w: 2 }, { x: 0, z: 6, s: 'W', w: 2 }, { x: 1, z: 8, s: 'S', w: 2 }, { x: 5, z: 0, s: 'N' }, { x: 11, z: 0, s: 'N' }, { x: 12, z: 5, s: 'E', w: 2 }, { x: 10, z: 8, s: 'S', w: 2 }, { x: 4, z: 8, s: 'S' }, { x: 7, z: 8, s: 'S', w: 2 }],
    wall: [
      ['bed2', 1.95, 0, 0], ['nightstand', .85, 0, 0], ['nightstand', 3.05, 0, 0], ['wardrobe', 0, 3.1, 90], ['dresser', 4, 1.6, 270],
      ['bed1', .85, 4, 0], ['bed1', 0, 8.35, 90], ['desk', 4, 7.3, 270],
      ['tub', 4, 1.1, 90], ['toilet', 5.5, 0, 0], ['vanity', 6.4, 0, 0], ['mirror', 6.4, 0, 0], ['washer', 7, .75, 90], ['dryer', 7, 1.5, 90],
      ['fridge', 9.55, 0, 0], ['drawers', 10.55, 0, 0], ['sink', 11.5, 0, 0], ['counter', 12.44, 0, 0], ['stove', 13, 1.35, 270], ['counter', 13, 2.24, 270], ['uppers', 13, 2.24, 270], ['uppers', 10.5, 0, 0],
      ['fireplace', 4, 7, 90], ['bookshelf', 5.2, 5, 0], ['plant', 9, 8.6, 270], ['dresser', 13, 8.2, 270, 0x5b3c28],
    ],
    free: [['officechair', 3.0, 7.2, 100], ['toys', 2.3, 6.3, 0], ['coffee', 6.2, 7, 90], ['sofa', 7.5, 7, 270], ['armchair', 5.6, 8.25, 160], ['diningtable', 11.1, 6.3, 90], ['chair', 10.35, 5.9, 90], ['chair', 10.35, 6.75, 90], ['chair', 11.85, 5.9, 270], ['chair', 11.85, 6.75, 270], ['chair', 11.1, 5.25, 0]],
    rugs: [[2, 2.7, 2.4, 1.4, 0x6a7a8a], [6.3, 7, 2.2, 2.6, 0x8a4a3c], [11.1, 6.3, 2.6, 3, 0x6a5a4a], [2.2, 6.4, 1.8, 1.6, 0xb08a4a]],
    roofs: [[0, 0, 13, 9, 'x']], porch: [4.4, 9, 9.6, 10.8], chimney: [3.7, 7],
  },
  starter: {
    name: 'Starter home',
    cells: [
      'BBBBTTKKK',
      'BBBBTTKKK',
      'BBBBTTKKK',
      'BBBBHHKKK',
      'LLLLLLLLL',
      'LLLLLLLLL',
      'LLLLLLLLL',
      'LLLLLLLLL',
    ],
    rooms: {
      B: R('Bedroom', 'carpet', 'plaster', 0xc0a890, 0x8a7a6c), T: R('Bathroom', 'tile', 'tile', 0xd0ccb4, 0xd8d0c4), K: R('Kitchen', 'lino', 'plaster', 0xd8b890), H: R('Hallway', 'woodfloor', 'plaster', 0xc8bca0), L: R('Living room', 'woodfloor', 'plaster', 0xa8b0a4),
    },
    doors: [{ x: 4, z: 7, s: 'S', k: 'front' }, { x: 6, z: 0, s: 'N', k: 'back' }, { x: 4, z: 3, s: 'W', k: 'int' }, { x: 4, z: 3, s: 'N', k: 'int' }, { x: 5, z: 3, s: 'S', k: 'arch' }, { x: 7, z: 3, s: 'S', k: 'arch' }],
    windows: [{ x: 1, z: 0, s: 'N', w: 2 }, { x: 5, z: 0, s: 'N' }, { x: 7, z: 0, s: 'N' }, { x: 1, z: 7, s: 'S', w: 2 }, { x: 6, z: 7, s: 'S', w: 2 }, { x: 0, z: 5, s: 'W', w: 2 }, { x: 8, z: 5, s: 'E', w: 2 }],
    wall: [
      ['bed2', 2, 0, 0], ['nightstand', .9, 0, 0], ['nightstand', 3.1, 0, 0], ['wardrobe', 0, 3.1, 90],
      ['tub', 4, 1.1, 90], ['toilet', 5.5, 0, 0], ['vanity', 6, 2.3, 270],
      ['sink', 7.5, 0, 0], ['counter', 8.42, 0, 0], ['stove', 9, 1.35, 270], ['drawers', 9, 2.24, 270], ['fridge', 9, 3.3, 270], ['uppers', 9, 2.24, 270],
      ['tv', 2, 4, 0], ['bookshelf', 3.5, 4, 0], ['floorlamp', 0, 7.5, 90], ['plant', 9, 7.6, 270],
    ],
    free: [['sofa', 2, 6.6, 180], ['coffee', 2, 5.6, 0], ['roundtable', 7.3, 6, 0], ['chair', 6.55, 6, 90], ['chair', 8.05, 6, 270]],
    rugs: [[2, 5.7, 2.6, 1.7, 0x4a5a6a], [2, 2.7, 2, 1.2, 0x8a7a5a]],
    roofs: [[0, 0, 9, 8, 'x']], porch: [3.2, 8, 5.8, 9.5],
  },
};
