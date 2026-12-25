import type { Skill } from './people';
/** What can be made, and what it takes. `use` is consumed; `need` lists tools, any one of each group. */
export type Group = 'Cooking' | 'Weapons' | 'Medical' | 'Useful' | 'Building';
export interface Recipe { id: string; name: string; group: Group; out: [string, number]; use: [string, number][]; need?: string[][]; skill?: [Skill, number]; xp: [Skill, number]; time: number; heat?: boolean; about?: string }
const TIN = 'beans|soup|tuna|peaches|chili|sardines|tomato', VEG = 'potato|carrot|onion|mushroom|cabbage|corn|tomato', BLADE = ['knife', 'breadknife', 'axe', 'stoneaxe'], HAMMER = ['hammer', 'stoneaxe'], POT = ['pot'], PAN = ['pan'];
export const RECIPES: Recipe[] = [
  // `a|b` in an ingredient means any of these
  { id: 'eggs', name: 'Fried eggs', group: 'Cooking', out: ['friedeggs', 1], use: [['egg', 2]], need: [PAN], xp: ['cooking', 12], time: 4, heat: true },
  { id: 'steak', name: 'Cooked meat', group: 'Cooking', out: ['cookedmeat', 1], use: [['meat', 1]], need: [PAN], xp: ['cooking', 14], time: 6, heat: true },
  { id: 'spud', name: 'Baked potato', group: 'Cooking', out: ['bakedpotato', 1], use: [['potato', 1]], xp: ['cooking', 10], time: 6, heat: true },
  { id: 'hotsoup', name: 'Hot soup', group: 'Cooking', out: ['hotsoup', 1], use: [['soup|beans', 1], ['~water', 1]], need: [POT, ['opener', 'knife', 'breadknife']], xp: ['cooking', 12], time: 4, heat: true },
  { id: 'coffee', name: 'Hot coffee', group: 'Cooking', out: ['hotcoffee', 1], use: [['~coffee', 1], ['~water', 1]], need: [POT], xp: ['cooking', 6], time: 3, heat: true },
  { id: 'pasta', name: 'Pasta dinner', group: 'Cooking', out: ['pastadish', 1], use: [['pasta', 1], ['~water', 1], [TIN + '|cheese|meat', 1]], need: [POT], skill: ['cooking', 1], xp: ['cooking', 24], time: 7, heat: true, about: 'Three helpings.' },
  { id: 'stew', name: 'Stew', group: 'Cooking', out: ['stew', 1], use: [[VEG, 2], ['meat|beans|cookedmeat', 1], ['~water', 1]], need: [POT], skill: ['cooking', 2], xp: ['cooking', 34], time: 9, heat: true, about: 'Four helpings, and the best mood lift there is.' },
  { id: 'jam', name: 'Berry preserve', group: 'Cooking', out: ['jam', 1], use: [['berries', 4]], need: [POT], skill: ['cooking', 3], xp: ['cooking', 26], time: 8, heat: true },
  { id: 'spear', name: 'Spear', group: 'Weapons', out: ['spear', 1], use: [['branch', 1]], need: [BLADE], xp: ['carpentry', 8], time: 4, about: 'Long reach. Will not last.' },
  { id: 'nailbat', name: 'Nailed bat', group: 'Weapons', out: ['nailbat', 1], use: [['bat', 1], ['nails', 5]], need: [HAMMER], xp: ['carpentry', 14], time: 5 },
  { id: 'stoneaxe', name: 'Stone axe', group: 'Weapons', out: ['stoneaxe', 1], use: [['branch', 1], ['stone', 1], ['rag', 1]], xp: ['upkeep', 14], time: 6, about: 'Cuts and hammers when nothing else will.' },
  { id: 'boil', name: 'Boiled bandage', group: 'Medical', out: ['bandage', 2], use: [['rag', 2], ['~water', 1]], need: [POT], xp: ['aid', 12], time: 4, heat: true, about: 'As good as the pharmacy kind.' },
  { id: 'poultice', name: 'Herbal poultice', group: 'Medical', out: ['poultice', 1], use: [['herbs', 2], ['rag', 1]], skill: ['forage', 1], xp: ['aid', 16], time: 4, about: 'Cleans a wound.' },
  { id: 'rags', name: 'Rags from a shirt', group: 'Medical', out: ['rag', 2], use: [['shirt', 1]], xp: ['aid', 2], time: 2 },
  { id: 'rigged', name: 'Rigged alarm clock', group: 'Useful', out: ['noisemaker', 1], use: [['clock', 1], ['battery', 1], ['tape', 1]], xp: ['upkeep', 18], time: 5, about: 'Throw it and every head on the block turns.' },
  { id: 'planks', name: 'Planks from branches', group: 'Useful', out: ['plank', 1], use: [['branch', 4]], need: [['saw', 'axe', 'stoneaxe']], xp: ['carpentry', 8], time: 6 },
  { id: 'torch', name: 'Kindling bundle', group: 'Useful', out: ['kindling', 1], use: [['branch', 2]], xp: ['forage', 3], time: 2, about: 'Burns longer than loose branches.' },
];
/** Things placed in the world. `edge` pieces snap to the metre grid like house walls; the rest stand where you put them. */
export interface Plan { id: string; name: string; edge: boolean; use: [string, number][]; need: string[][]; skill: number; hp: number; time: number; xp: number; w: number; d: number; h: number; about: string; store?: number; icon: string; /** never offered in the building list */ hidden?: boolean; /** must stand on bare ground */ soil?: boolean }
const HM = [HAMMER];
export const PLANS_: Plan[] = [
  { id: 'wall', name: 'Wooden wall', edge: true, use: [['plank', 3], ['nails', 4]], need: HM, skill: 1, hp: 130, time: 7, xp: 24, w: 1, d: .14, h: 2.3, icon: 'r 3 4 18 16 b08a58|l 3 8 20 8 1 7c5c38|l 3 12 20 12 1 7c5c38|l 3 16 20 16 1 7c5c38|r 4 3 3 18 8c6a40|r 17 3 3 18 8c6a40', about: 'Blocks bodies and sight. Joins house walls.' },
  { id: 'doorway', name: 'Wooden door', edge: true, use: [['plank', 4], ['nails', 6]], need: HM, skill: 2, hp: 110, time: 9, xp: 34, w: 1, d: .14, h: 2.3, icon: 'r 4 2 3 19 8c6a40|r 17 2 3 19 8c6a40|r 4 2 16 3 8c6a40|r 8 6 8 15 b08a58|l 11 6 11 20 1 7c5c38|r 8 9 8 2 8c6a40|r 13 13 2 2 3a3a36', about: 'Opens and shuts like any other door.' },
  { id: 'rail', name: 'Low barrier', edge: true, use: [['plank', 2], ['nails', 3]], need: HM, skill: 0, hp: 80, time: 4, xp: 12, w: 1, d: .12, h: .95, icon: 'r 3 9 3 12 8c6a40|r 18 9 3 12 8c6a40|r 3 10 18 3 b08a58|r 3 15 18 3 b08a58', about: 'You can vault it. They have to scramble.' },
  { id: 'stakes', name: 'Sharpened stakes', edge: false, use: [['branch', 4]], need: [['knife', 'breadknife', 'axe', 'stoneaxe', 'saw']], skill: 0, hp: 60, time: 6, xp: 14, w: 1.1, d: .8, h: .7, icon: 'l 3 20 9 5 2 8a6844|l 9 20 14 5 2 8a6844|l 15 20 20 5 2 8a6844|l 3 17 20 17 2 6a4c2e|r 8 4 2 2 e0cca0|r 13 4 2 2 e0cca0|r 19 4 2 2 e0cca0', about: 'Wounds and trips whatever walks into it.' },
  { id: 'crate', name: 'Storage crate', edge: false, use: [['plank', 3], ['nails', 3]], need: HM, skill: 0, hp: 60, time: 6, xp: 18, w: .9, d: .6, h: .65, store: 50, icon: 'r 3 8 18 13 b08a58|r 2 5 20 4 c8a070|l 3 13 20 13 1 7c5c38|l 3 17 20 17 1 7c5c38|r 3 8 3 13 8c6a40|r 18 8 3 13 8c6a40|r 11 9 2 3 7a7a76', about: 'Holds 50 kg.' },
  { id: 'barrel', name: 'Rain barrel', edge: false, use: [['plank', 4], ['nails', 4], ['tarp', 1]], need: HM, skill: 2, hp: 60, time: 9, xp: 30, w: .8, d: .8, h: 1.05, icon: 'r 5 6 14 15 a8804e|e 12 6 7 3 3f6f98|e 12 6 5 1 6a9ab0|l 9 9 9 20 1 7c5c38|l 14 9 14 20 1 7c5c38|r 5 10 14 2 6a6a66|r 5 17 14 2 6a6a66', about: 'Fills when it rains. Stand it outdoors.' },
  { id: 'campfire', name: 'Campfire', edge: false, use: [['branch', 3], ['stone', 4]], need: [], skill: 0, hp: 40, time: 5, xp: 8, w: .9, d: .9, h: .3, icon: 'l 5 19 18 15 3 6a4c2e|l 18 19 6 15 3 7a5a38|e 12 11 4 5 ff8a30|l 12 3 12 10 3 ff8a30|e 12 13 2 3 ffd060|e 4 20 2 1 8a8a84|e 20 20 2 1 8a8a84|e 12 21 3 1 8a8a84', about: 'Warmth, light and a place to cook. Needs a lighter.' },
  { id: 'bedroll', name: 'Bedroll', edge: false, use: [['sheet', 2], ['rag', 2]], need: [], skill: 0, hp: 30, time: 4, xp: 6, w: .8, d: 1.9, h: .12, icon: 'r 2 12 20 7 6f7f62|r 2 17 20 3 5c6a52|e 5 12 3 3 d8d0bc|r 9 12 2 7 5c6a52|r 16 12 2 7 5c6a52', about: 'Sleep anywhere you dare.' },
  { id: 'plot', name: 'Garden plot', edge: false, use: [], need: [['shovel']], skill: 0, hp: 40, time: 6, xp: 0, w: 1, d: 1, h: .14, soil: true, icon: 'r 3 9 18 11 5a4630|l 4 12 20 12 2 45351f|l 4 16 20 16 2 45351f|l 9 11 9 5 1 5f7a3c|e 7 6 2 1 6f8a48|e 11 5 2 1 6f8a48|l 16 11 16 7 1 5f7a3c|e 16 6 2 1 6f8a48', about: 'Turned soil. Plant seeds or a potato, keep it watered, keep it from freezing.' },
  { id: 'generator', name: 'Generator', edge: false, use: [['generator', 1]], need: [], skill: 0, hp: 90, time: 3, xp: 0, w: .8, d: .6, h: .65, icon: 'r 2 6 20 14 2c2e30|r 4 8 16 5 b0502c|r 4 13 8 6 6a6e70|r 13 13 7 6 44484c|e 8 16 2 2 1c1e20', about: 'Stand it outdoors within 5 meters of a house. Needs gasoline. Loud.' },
  { id: 'hearth', name: 'Fireplace', edge: false, use: [], need: [], skill: 0, hp: 9999, time: 1, xp: 0, w: .8, d: .4, h: .3, hidden: true, icon: 'r 3 3 18 18 8a4a38|r 7 9 10 12 1c1410|e 12 17 3 4 ff8a30', about: '' },
];
export const PLAN = Object.fromEntries(PLANS_.map(p => [p.id, p])) as Record<string, Plan>;
/** Wood recovered from furniture: planks, nails. Things that are not here cannot be taken apart. */
export const SALVAGE: Record<string, [number, number]> = { bookshelf: [3, 6], wardrobe: [4, 8], dresser: [3, 6], desk: [3, 5], diningtable: [3, 5], roundtable: [2, 4], coffee: [1, 3], chair: [1, 2], fallenchair: [1, 2], nightstand: [1, 3], tv: [2, 4], bed1: [2, 5], bed2: [3, 6], crib: [2, 4], workbench: [4, 6], piano: [5, 8], sofa: [1, 4], loveseat: [1, 3], armchair: [1, 2], uppers: [2, 4], counter: [2, 4], drawers: [2, 4], gondolaT: [3, 6], produce: [3, 5], register: [2, 4], toolrack: [3, 6], pallet: [3, 4], lumber: [2, 2], bench: [2, 3] };
export interface Crop { name: string; days: number; yield: [number, number]; item: string; seed: string; /** survives this temperature in Celsius */ frost: number; tall: number; color: number; fruit: number }
export const CROPS: Record<string, Crop> = {
  carrot: { name: 'Carrots', days: 5, yield: [3, 5], item: 'carrot', seed: 'seedCarrot', frost: -3, tall: .3, color: 0x6f8a48, fruit: 0xd8762c },
  cabbage: { name: 'Cabbages', days: 7, yield: [1, 3], item: 'cabbage', seed: 'seedCabbage', frost: -7, tall: .28, color: 0x7a9a58, fruit: 0xa8bc78 },
  tomato: { name: 'Tomatoes', days: 6, yield: [3, 6], item: 'tomato', seed: 'seedTomato', frost: 1, tall: .85, color: 0x5f7a3c, fruit: 0xb83428 },
  corn: { name: 'Corn', days: 8, yield: [2, 4], item: 'corn', seed: 'seedCorn', frost: 1, tall: 1.5, color: 0x7a8a40, fruit: 0xe0b83c },
  potato: { name: 'Potatoes', days: 7, yield: [3, 6], item: 'potato', seed: 'potato', frost: -2, tall: .4, color: 0x5a7038, fruit: 0xe8e4d0 },
};
/** Too heavy or plumbed in. */
export const FIXED = new Set(['sink', 'tub', 'toilet', 'vanity', 'fireplace', 'uppers', 'mirror', 'heater', 'counter', 'drawers', 'cooler', 'vending', 'armory', 'dinerbar', 'generator']);
export const FORAGE: [string, number, number, number][] = [['branch', 10, 1, 3], ['stone', 6, 1, 2], ['berries', 5, 1, 3], ['mushroom', 4, 1, 2], ['herbs', 3, 1, 2]];
