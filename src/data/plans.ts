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
  roofs: [number, number, number, number, 'x' | 'z'][]; porch?: [number, number, number, number]; chimney?: [number, number]; /** shops and public buildings: flat roof, a lettered sign, no curtains or family photos. The number picks the row in the sign layer. */ sign?: number;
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
  // ---- Main Street
  gas: {
    name: 'Gas station', sign: 0,
    cells: ['KKKKTTTOOOOO', 'KKKKTTTOOOOO', 'KKKKTTTOOOOO', ...Array(6).fill('SSSSSSSSSSSS')],
    rooms: { S: R('Shop', 'tile', 'plaster', 0xd8d4c4, 0xe0dcd0), K: R('Stockroom', 'concrete', 'plaster', 0xb8b4a8), T: R('Restroom', 'tile', 'tile', 0xc4d0d0, 0xd0d4d0), O: R('Office', 'lino', 'plaster', 0xc8bc9c) },
    doors: [{ x: 5, z: 8, s: 'S', k: 'front' }, { x: 1, z: 0, s: 'N', k: 'back' }, { x: 2, z: 2, s: 'S', k: 'int' }, { x: 5, z: 2, s: 'S', k: 'int' }, { x: 9, z: 2, s: 'S', k: 'int' }],
    windows: [{ x: 1, z: 8, s: 'S', w: 2 }, { x: 8, z: 8, s: 'S', w: 2 }, { x: 10, z: 8, s: 'S', w: 2 }, { x: 11, z: 5, s: 'E', w: 2 }, { x: 0, z: 5, s: 'W', w: 2 }, { x: 9, z: 0, s: 'N', w: 2 }],
    wall: [['cooler', 0, 4.1, 90], ['cooler', 0, 7.6, 90], ['shelf', 0, 1.6, 90], ['shelf', 3.2, 0, 0], ['toilet', 5.5, 0, 0], ['vanity', 6.3, 0, 0], ['desk', 10.4, 0, 0], ['filing', 12, 1.8, 270], ['shelf', 7, 1.6, 90], ['autoshelf', 11.2, 3, 0], ['vending', 12, 7.7, 270]],
    free: [['gondola', 3.4, 5.2, 90], ['gondola', 6.2, 5.2, 90], ['register', 9.7, 5.2, 90], ['officechair', 10.4, 1.3, 180]], rugs: [], roofs: [],
  },
  market: {
    name: 'Grocery store', sign: 1,
    cells: [...Array(4).fill('KKKKKKKKKKKKKKOOOOOO'), ...Array(9).fill('SSSSSSSSSSSSSSSSSSSS')],
    rooms: { S: R('Sales floor', 'tile', 'plaster', 0xd4d8cc, 0xe4e2d8), K: R('Stockroom', 'concrete', 'plaster', 0xa8a89c), O: R('Office', 'carpet', 'plaster', 0xc8bc9c, 0x8a8f94) },
    doors: [{ x: 9, z: 12, s: 'S', w: 1, k: 'front' }, { x: 2, z: 0, s: 'N', k: 'back' }, { x: 6, z: 3, s: 'S', k: 'int' }, { x: 16, z: 3, s: 'S', k: 'int' }, { x: 13, z: 1, s: 'E', k: 'int' }],
    windows: [{ x: 1, z: 12, s: 'S', w: 2 }, { x: 4, z: 12, s: 'S', w: 2 }, { x: 6, z: 12, s: 'S', w: 2 }, { x: 12, z: 12, s: 'S', w: 2 }, { x: 15, z: 12, s: 'S', w: 2 }, { x: 17, z: 12, s: 'S', w: 2 }, { x: 19, z: 8, s: 'E', w: 2 }, { x: 17, z: 0, s: 'N', w: 2 }],
    wall: [['cooler', 0, 5.4, 90], ['cooler', 0, 7.1, 90], ['cooler', 0, 8.8, 90], ['cooler', 9.4, 4, 0], ['cooler', 11.1, 4, 0], ['cooler', 12.8, 4, 0], ['pallet', 1.2, 2.2, 90], ['shelf', 5, 0, 0], ['shelf', 6.5, 0, 0], ['shelf', 9, 0, 0], ['pallet', 11.4, 0, 0], ['desk', 18.4, 0, 0], ['filing', 20, 2.6, 270], ['filing', 20, 1.9, 270], ['bookshelf', 15, 4, 180], ['vending', 20, 6, 270]],
    free: [['gondola', 3.4, 7.6, 90], ['gondola', 3.4, 9.6, 90], ['gondola', 6.2, 7.6, 90], ['gondola', 6.2, 9.6, 90], ['gondola', 9, 7.6, 90], ['gondola', 11.8, 7.6, 90], ['produce', 14.8, 6.6, 0], ['produce', 17, 6.6, 0], ['register', 13.4, 10.4, 90], ['register', 15.8, 10.4, 90], ['officechair', 18.2, 1.4, 160], ['cart', 18.4, 11.3, 20], ['cart', 7.6, 11.5, 80]], rugs: [], roofs: [],
  },
  hardware: {
    name: 'Hardware store', sign: 2,
    cells: [...Array(4).fill('KKKKKKKKKOOOOO'), ...Array(7).fill('SSSSSSSSSSSSSS')],
    rooms: { S: R('Shop floor', 'woodfloor', 'planks', 0xb8a88c, 0xc8b8a0), K: R('Storeroom', 'concrete', 'plaster', 0xa8a89c), O: R('Workshop', 'concrete', 'planks', 0xb0a48c) },
    doors: [{ x: 6, z: 10, s: 'S', k: 'front' }, { x: 1, z: 0, s: 'N', k: 'back' }, { x: 4, z: 3, s: 'S', k: 'int' }, { x: 11, z: 3, s: 'S', k: 'int' }],
    windows: [{ x: 1, z: 10, s: 'S', w: 2 }, { x: 3, z: 10, s: 'S', w: 2 }, { x: 9, z: 10, s: 'S', w: 2 }, { x: 11, z: 10, s: 'S', w: 2 }, { x: 13, z: 7, s: 'E', w: 2 }, { x: 11, z: 0, s: 'N', w: 2 }],
    wall: [['toolrack', 1.1, 4, 0], ['toolrack', 2.6, 4, 0], ['toolrack', 7, 4, 0], ['autoshelf', 8.6, 4, 0], ['toolrack', 0, 6.6, 90], ['seedrack', 0, 8.6, 90], ['lumber', 3.6, 0, 0], ['lumber', 6.4, 0, 0], ['pallet', 9, 2.4, 270], ['workbench', 11.6, 0, 0], ['toolrack', 14, 1.8, 270], ['shelf', 14, 5.6, 270]],
    free: [['gondolaT', 4, 7, 90], ['gondolaT', 6.8, 7, 90], ['gondolaT', 9.6, 7, 90], ['register', 11.8, 8.4, 90]], rugs: [], roofs: [],
  },
  sheriff: {
    name: 'Sheriff station', sign: 3,
    cells: [...Array(5).fill('TTTJJJJRRRRRAAAA'), ...Array(6).fill('YYYYYYYOOOOOOOOO')],
    rooms: { Y: R('Lobby', 'tile', 'plaster', 0xb8b8a4, 0xc8ccc8), O: R('Office', 'carpet', 'plaster', 0xb4aa94, 0x7a828c), T: R('Restroom', 'tile', 'tile', 0xc4d0d0, 0xd0d4d0), J: R('Holding cell', 'concrete', 'concrete', 0xb0b0a8), R: R('Locker room', 'lino', 'plaster', 0x9cabb0), A: R('Armory', 'concrete', 'plaster', 0x9a9a90) },
    doors: [{ x: 3, z: 10, s: 'S', k: 'front' }, { x: 9, z: 0, s: 'N', k: 'back' }, { x: 1, z: 4, s: 'S', k: 'int' }, { x: 5, z: 4, s: 'S', k: 'int' }, { x: 9, z: 4, s: 'S', k: 'int' }, { x: 14, z: 4, s: 'S', k: 'int' }, { x: 6, z: 7, s: 'E', w: 2, k: 'arch' }],
    windows: [{ x: 0, z: 10, s: 'S', w: 2 }, { x: 8, z: 10, s: 'S', w: 2 }, { x: 12, z: 10, s: 'S', w: 2 }, { x: 15, z: 7, s: 'E', w: 2 }, { x: 0, z: 7, s: 'W', w: 2 }, { x: 1, z: 0, s: 'N' }],
    wall: [['toilet', .6, 0, 0], ['toilet', 1.8, 0, 0], ['vanity', 3, 2.6, 270], ['bed1', 3.7, 0, 0], ['toilet', 6.4, 0, 0], ['locker', 7, 1.4, 90], ['locker', 7, 2.4, 90], ['locker', 11, 0, 0], ['locker', 12, 1.6, 270], ['locker', 12, 2.6, 270], ['armory', 13, 0, 0], ['armory', 14.6, 0, 0], ['armory', 16, 2, 270], ['shelf', 12, 2.2, 90], ['bench', 0, 7.6, 90], ['filing', 7.9, 11, 180], ['filing', 11.4, 5, 0], ['filing', 12.1, 5, 0], ['vending', 3.4, 5, 0]],
    free: [['register', 3.4, 7.4, 0], ['desk', 9.8, 8.4, 0], ['officechair', 9.6, 9.1, 180], ['desk', 13, 8.4, 0], ['officechair', 12.8, 9.1, 180], ['bench', 9.4, 2.4, 90]], rugs: [], roofs: [],
  },
  clinic: {
    name: 'Clinic', sign: 4,
    cells: [...Array(6).fill('XXXXXDDDDDDDPPPP'), ...Array(5).fill('HHHHHHHHHHOOOOOO')],
    rooms: { H: R('Waiting room', 'lino', 'plaster', 0xb4c4bc, 0xd0d8d0), O: R('Office', 'carpet', 'plaster', 0xc0c0ac, 0x8a949a), X: R('Exam room', 'tile', 'tile', 0xc8d8d4, 0xe0e4e0), D: R('Ward', 'lino', 'plaster', 0xb8ccc8, 0xc8d4d0), P: R('Pharmacy', 'tile', 'plaster', 0xd0d8d0, 0xd8dcd8) },
    doors: [{ x: 4, z: 10, s: 'S', k: 'front' }, { x: 7, z: 0, s: 'N', k: 'back' }, { x: 3, z: 5, s: 'S', k: 'int' }, { x: 7, z: 5, s: 'S', k: 'int' }, { x: 13, z: 5, s: 'S', k: 'int' }, { x: 9, z: 8, s: 'E', k: 'int' }],
    windows: [{ x: 1, z: 10, s: 'S', w: 2 }, { x: 6, z: 10, s: 'S', w: 2 }, { x: 12, z: 10, s: 'S', w: 2 }, { x: 15, z: 8, s: 'E', w: 2 }, { x: 0, z: 2, s: 'W', w: 2 }, { x: 0, z: 8, s: 'W', w: 2 }, { x: 9, z: 0, s: 'N', w: 2 }, { x: 2, z: 0, s: 'N', w: 2 }],
    wall: [['medcab', 5, 1.4, 270], ['vanity', 5, 3, 270], ['gurney', 1.1, 0, 0], ['medcab', .5, 6, 180], ['gurney', 6, 0, 0], ['gurney', 11, 0, 0], ['gurney', 10.9, 6, 180], ['medcab', 5, 3.6, 90], ['pharmacy', 12.9, 0, 0], ['pharmacy', 14.5, 0, 0], ['pharmacy', 16, 2.2, 270], ['pharmacy', 16, 4, 270], ['medcab', 12, 2.4, 90], ['bench', 0, 7.6, 90], ['bench', 1.6, 6, 0], ['filing', 11, 6, 0], ['filing', 11.7, 6, 0], ['filing', 15.6, 6, 0]],
    free: [['register', 6.4, 8.6, 0], ['desk', 13, 8.4, 0], ['officechair', 13, 9.2, 180], ['plant', 9.4, 10.4, 0]], rugs: [], roofs: [],
  },
  diner: {
    name: 'Diner', sign: 5,
    cells: [...Array(4).fill('KKKKKKKKKKTTTT'), ...Array(5).fill('NNNNNNNNNNNNNN')],
    rooms: { N: R('Dining room', 'tile', 'planks', 0xc8a89c, 0xd8c8bc), K: R('Kitchen', 'lino', 'tile', 0xd8d8d0, 0xc8c8c0), T: R('Restroom', 'tile', 'tile', 0xc4d0d0, 0xd0d4d0) },
    doors: [{ x: 6, z: 8, s: 'S', k: 'front' }, { x: 1, z: 0, s: 'N', k: 'back' }, { x: 8, z: 3, s: 'S', k: 'int' }, { x: 11, z: 3, s: 'S', k: 'int' }],
    windows: [{ x: 1, z: 8, s: 'S', w: 2 }, { x: 3, z: 8, s: 'S', w: 2 }, { x: 9, z: 8, s: 'S', w: 2 }, { x: 11, z: 8, s: 'S', w: 2 }, { x: 13, z: 6, s: 'E', w: 2 }, { x: 0, z: 6, s: 'W', w: 2 }],
    wall: [['fridge', 3, 0, 0], ['fridge', 3.9, 0, 0], ['stove', 5, 0, 0], ['stove', 5.8, 0, 0], ['counter', 6.8, 0, 0], ['sink', 7.8, 0, 0], ['drawers', 8.8, 0, 0], ['shelf', 0, 2.8, 90], ['counter', 3.4, 4, 180], ['counter', 4.4, 4, 180], ['toilet', 12.6, 0, 0], ['toilet', 13.5, 0, 0], ['vanity', 14, 2.8, 270], ['vending', 14, 4.7, 270]],
    free: [['dinerbar', 3.6, 5.3, 0], ['stool', 2.4, 6.1, 0], ['stool', 3.2, 6.1, 0], ['stool', 4, 6.1, 0], ['stool', 4.8, 6.1, 0], ['booth', 1.3, 7.9, 0], ['booth', 9.2, 7.8, 0], ['booth', 11.6, 7.8, 0], ['register', 8, 5, 90]], rugs: [], roofs: [],
  },
  firehouse: {
    name: 'Fire station', sign: 6,
    cells: [...Array(6).fill('GGGGGGGGGGBBBBBB'), ...Array(5).fill('GGGGGGGGGGKKKKKK')],
    rooms: { G: R('Engine bay', 'concrete', 'brick', 0xffffff, 0xd0d0c8), B: R('Bunk room', 'lino', 'plaster', 0xb4b0a0, 0xb8bcb8), K: R('Day room', 'lino', 'plaster', 0xd0c4a4, 0xc0b8a8) },
    doors: [{ x: 13, z: 10, s: 'S', k: 'front' }, { x: 9, z: 0, s: 'N', k: 'back' }, { x: 1, z: 10, s: 'S', w: 3, k: 'garage' }, { x: 6, z: 10, s: 'S', w: 3, k: 'garage' }, { x: 9, z: 8, s: 'E', k: 'int' }, { x: 12, z: 5, s: 'S', k: 'int' }],
    windows: [{ x: 11, z: 10, s: 'S' }, { x: 15, z: 10, s: 'S' }, { x: 15, z: 7, s: 'E', w: 2 }, { x: 15, z: 2, s: 'E', w: 2 }, { x: 12, z: 0, s: 'N', w: 2 }, { x: 4, z: 0, s: 'N', w: 2 }],
    wall: [['firelocker', 0, 2, 90], ['firelocker', 0, 3.1, 90], ['firelocker', 0, 4.2, 90], ['firelocker', 0, 5.3, 90], ['workbench', 6.6, 0, 0], ['shelf', 10, 3, 270], ['shelf', 10, 4.4, 270], ['bed1', 10.7, 0, 0], ['bed1', 15.3, 0, 0], ['nightstand', 11.6, 0, 0], ['nightstand', 14.4, 0, 0], ['locker', 10, 4.6, 90], ['fridge', 15.4, 6, 0], ['stove', 14.5, 6, 0], ['sink', 13.5, 6, 0], ['bookshelf', 10, 10.2, 90]],
    free: [['generator', 5, 5, 20], ['roundtable', 14, 8.7, 0], ['chair', 13.2, 8.7, 90], ['chair', 14.8, 8.7, 270]], rugs: [], roofs: [],
  },
};
