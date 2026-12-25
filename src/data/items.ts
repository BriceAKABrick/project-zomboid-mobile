/**
 * Item definitions. Icons are written as tiny drawing programs on a 24x24 grid and get their outline and light from the
 * painter in art/icons.ts: r x y w h colour | e cx cy rx ry colour | l x0 y0 x1 y1 width colour
 */
export interface WeaponDef { dmg: number; range: number; time: number; stam: number; multi: number; knock: number; down: number; wear: number; style: 'swing' | 'stab'; crit: number; mesh: MeshKind; gun?: { ammo: string; mag: number; dmg: number; pellets: number; range: number; noise: number; reload: number; steady: number } }
export type MeshKind = 'knife' | 'hammer' | 'bat' | 'crowbar' | 'axe' | 'pan' | 'driver' | 'club' | 'plank' | 'wrench' | 'pin' | 'revolver' | 'shotgun' | 'spear' | 'nailbat' | 'stoneaxe' | 'saw';
export interface ItemDef {
  name: string; kg: number; cat: 'Weapon' | 'Ammo' | 'Medical' | 'Food' | 'Drink' | 'Tool' | 'Clothing' | 'Junk'; icon: string; desc: string; stack?: number;
  weapon?: WeaponDef; food?: number; water?: number; /** drinks and bottles hold several uses */ uses?: number; refill?: boolean; opener?: boolean; opens?: boolean; booze?: number; wake?: number;
  med?: 'bandage' | 'disinfect' | 'pain' | 'antibiotic'; clean?: number; rip?: number; wear?: { slot: 'pack' | 'hat' | 'top'; v: number }; cap?: number; calm?: number; /** lifts (or lowers) morale */ joy?: number; /** hot food warms you */ hot?: boolean; /** chance of making you ill if eaten */ risk?: number; teach?: import('./people').Skill; toss?: 'thud' | 'glass' | 'clock';
}
const W = (dmg: number, range: number, time: number, stam: number, multi: number, knock: number, down: number, wear: number, style: 'swing' | 'stab', crit: number, mesh: MeshKind): WeaponDef => ({ dmg, range, time, stam, multi, knock, down, wear, style, crit, mesh });

export const ITEMS: Record<string, ItemDef> = {
  // ---- weapons: dmg, range, seconds, stamina, targets, knockback, knockdown, wear per hit, style, crit
  knife: { name: 'Kitchen knife', kg: .3, cat: 'Weapon', opens: true, desc: 'Short and quick. Deadly from behind.', icon: 'l 6 18 9 15 4 5b3a26|l 10 14 18 6 4 c8ccca|l 11 14 18 7 1 eef2f0', weapon: W(34, .85, .5, 5, 1, .25, .04, .035, 'stab', .14, 'knife') },
  breadknife: { name: 'Bread knife', kg: .2, cat: 'Weapon', opens: true, desc: 'Meant for loaves. Bends easily.', icon: 'l 5 19 8 16 4 3a2c26|l 9 15 19 5 3 b8bcba|l 10 15 19 6 1 e4e8e6', weapon: W(26, .85, .5, 5, 1, .2, .03, .06, 'stab', .1, 'knife') },
  driver: { name: 'Screwdriver', kg: .2, cat: 'Weapon', desc: 'Ugly work, but it goes in.', icon: 'l 5 19 11 13 5 c8402c|l 12 12 19 5 2 b0b4b2', weapon: W(28, .8, .52, 5, 1, .2, .03, .02, 'stab', .12, 'driver') },
  hammer: { name: 'Claw hammer', kg: .9, cat: 'Weapon', desc: 'Carpentry tool. Skulls count.', icon: 'l 6 20 15 9 3 a8743c|r 10 4 11 5 7c8284|r 18 3 4 7 969c9e', weapon: W(38, .95, .72, 8, 1, .35, .16, .012, 'swing', .1, 'hammer') },
  wrench: { name: 'Pipe wrench', kg: 1.3, cat: 'Weapon', desc: 'Heavy, slow and almost unbreakable.', icon: 'l 6 20 15 9 4 b03a2a|r 13 3 7 4 8c9294|r 16 8 6 3 8c9294', weapon: W(42, .95, .82, 10, 1, .45, .22, .006, 'swing', .1, 'wrench') },
  pin: { name: 'Rolling pin', kg: .7, cat: 'Weapon', desc: 'Better than nothing.', icon: 'l 4 20 20 4 2 8a5a34|l 7 17 17 7 6 d0a468', weapon: W(26, .95, .66, 7, 1, .35, .12, .04, 'swing', .05, 'pin') },
  pan: { name: 'Frying pan', kg: 1.2, cat: 'Weapon', desc: 'Loud, honest, hard to break.', icon: 'l 4 20 11 13 3 2a2a2c|e 15 9 7 7 3c3e42|e 15 9 5 5 55585c', weapon: W(28, .95, .72, 8, 1, .5, .2, .012, 'swing', .05, 'pan') },
  plank: { name: 'Plank', kg: 1.5, cat: 'Weapon', desc: 'A board with splinters. It will snap.', icon: 'l 4 20 20 4 6 b08a58|l 5 19 19 5 1 8c6a40', weapon: W(32, 1.15, .85, 10, 2, .5, .22, .09, 'swing', .05, 'plank') },
  club: { name: 'Golf club', kg: .8, cat: 'Weapon', desc: 'Long reach. The shaft will not last.', icon: 'l 4 20 18 6 2 a8acae|l 4 20 8 16 3 2c2c2e|r 16 3 6 4 8a8e90', weapon: W(38, 1.3, .8, 9, 2, .4, .16, .06, 'swing', .1, 'club') },
  bat: { name: 'Baseball bat', kg: 1, cat: 'Weapon', desc: 'Keeps them at arm\'s length and puts them down.', icon: 'l 4 20 11 13 3 8a5a30|l 11 13 19 5 5 c89450', weapon: W(41, 1.2, .86, 11, 2, .55, .24, .02, 'swing', .1, 'bat') },
  crowbar: { name: 'Crowbar', kg: 1.6, cat: 'Weapon', desc: 'Will outlive you.', icon: 'l 5 19 17 7 3 a03428|l 17 7 20 8 3 a03428|r 4 18 4 3 7c8284', weapon: W(42, 1.1, .8, 9, 1, .45, .22, .004, 'swing', .12, 'crowbar') },
  axe: { name: 'Hand axe', kg: 1.7, cat: 'Weapon', desc: 'The best thing you could hope to find in a shed.', icon: 'l 6 21 15 8 3 9a6a38|r 13 3 4 8 6c7274|r 17 2 4 10 b8bec0', weapon: W(70, 1.05, .95, 13, 1, .5, .3, .02, 'swing', .2, 'axe') },
  saw: { name: 'Hand saw', kg: .8, cat: 'Weapon', desc: 'Turns branches into boards. A poor weapon.', icon: 'l 4 18 18 7 5 b0b4b2|l 4 20 18 10 1 6a6e70|r 15 3 7 8 a8743c|r 17 5 3 4 1a1a16', weapon: W(24, .9, .75, 7, 1, .25, .05, .05, 'swing', .08, 'saw') },
  spear: { name: 'Spear', kg: .9, cat: 'Weapon', desc: 'Keeps them a body length away. Snaps soon enough.', icon: 'l 4 20 18 6 2 9a7040|l 17 7 21 3 3 d8c8a0|l 9 15 11 13 3 6a4a28', weapon: W(40, 1.6, .74, 8, 1, .35, .08, .085, 'stab', .16, 'spear') },
  nailbat: { name: 'Nailed bat', kg: 1.2, cat: 'Weapon', desc: 'The bat, with an argument attached.', icon: 'l 4 20 11 13 3 8a5a30|l 11 13 19 5 5 c89450|r 20 9 2 2 c8ccca|r 14 4 2 2 c8ccca|r 17 12 2 2 c8ccca', weapon: W(54, 1.2, .9, 11, 2, .5, .24, .03, 'swing', .18, 'nailbat') },
  stoneaxe: { name: 'Stone axe', kg: 1.4, cat: 'Weapon', desc: 'Branch, rock and rag. Does the work of an axe and a hammer, badly.', icon: 'l 6 21 15 8 3 8a6238|e 16 7 5 4 7c7c78|l 12 11 16 9 2 c8c0ac', weapon: W(46, 1, .92, 12, 1, .45, .24, .06, 'swing', .12, 'stoneaxe') },
  revolver: { name: '.38 revolver', kg: .9, cat: 'Weapon', desc: 'Six shots. Everyone on the block will hear each one.', icon: 'r 9 7 13 4 4a4e54|e 11 11 4 4 5c6066|l 8 11 5 19 5 5a3a26|l 13 14 15 12 1 3a3c40', weapon: { ...W(16, .8, .6, 6, 1, .3, .08, .004, 'swing', 0, 'revolver'), gun: { ammo: 'ammo38', mag: 6, dmg: 95, pellets: 1, range: 13, noise: 48, reload: .62, steady: .97 } } },
  shotgun: { name: 'Pump shotgun', kg: 3.2, cat: 'Weapon', desc: 'Clears a doorway. Then fills the street.', icon: 'l 3 19 8 15 5 6a4428|l 8 15 21 5 3 3e4246|l 11 14 16 10 5 6a4428', weapon: { ...W(26, 1, .8, 9, 1, .6, .25, .004, 'swing', 0, 'shotgun'), gun: { ammo: 'shells', mag: 5, dmg: 46, pellets: 7, range: 9, noise: 62, reload: .72, steady: .72 } } },
  ammo38: { name: '.38 rounds', kg: .015, cat: 'Ammo', stack: 60, desc: 'For a .38 revolver.', icon: 'r 5 9 4 10 c89a3c|r 5 6 4 4 a86038|r 10 9 4 10 c89a3c|r 10 6 4 4 a86038|r 15 9 4 10 c89a3c|r 15 6 4 4 a86038' },
  shells: { name: 'Shotgun shells', kg: .04, cat: 'Ammo', stack: 40, desc: '12 gauge buckshot.', icon: 'r 5 6 5 9 b03428|r 5 15 5 4 c89a3c|r 13 6 5 9 b03428|r 13 15 5 4 c89a3c' },
  // ---- medical
  rag: { name: 'Clean rag', kg: .05, cat: 'Medical', stack: 20, med: 'bandage', clean: .55, desc: 'Stops bleeding. Not very clean.', icon: 'r 5 7 14 11 c8c0ac|l 6 10 17 9 1 a89f88|l 7 14 18 13 1 a89f88' },
  bandage: { name: 'Bandage', kg: .05, cat: 'Medical', stack: 10, med: 'bandage', clean: 1, desc: 'Sterile. Stops bleeding and speeds healing.', icon: 'e 12 12 8 7 ece6d6|e 12 12 3 3 b8b0a0|r 11 4 2 4 b03a2a|r 9 5 6 2 b03a2a' },
  antiseptic: { name: 'Antiseptic', kg: .2, cat: 'Medical', uses: 4, med: 'disinfect', desc: 'Stings. Prevents wounds from festering.', icon: 'r 8 8 8 13 8a5a34|r 10 4 4 4 e8e2d2|r 8 12 8 5 e8e2d2|r 11 12 2 5 b03a2a' },
  painkillers: { name: 'Painkillers', kg: .05, cat: 'Medical', uses: 6, med: 'pain', desc: 'Takes the edge off for a few hours.', icon: 'r 7 8 10 13 e0862c|r 6 4 12 4 ece6d6|r 7 12 10 5 ece6d6' },
  antibiotics: { name: 'Antibiotics', kg: .05, cat: 'Medical', uses: 4, med: 'antibiotic', desc: 'Clears a festering wound. Does nothing for bites.', icon: 'r 7 8 10 13 3f7a9c|r 6 4 12 4 ece6d6|r 7 12 10 5 ece6d6|r 9 14 6 1 3f7a9c' },
  // ---- food (food and water restore a fraction of the bar)
  beans: { name: 'Canned beans', kg: .5, cat: 'Food', food: .34, water: .04, opener: true, desc: 'Needs a can opener or a knife.', icon: 'r 6 5 12 15 b8bcba|r 6 8 12 9 a8442c|r 8 10 8 4 e0c890|e 12 5 6 2 d8dcda' },
  soup: { name: 'Canned soup', kg: .5, cat: 'Food', food: .26, water: .14, opener: true, desc: 'Needs a can opener or a knife.', icon: 'r 6 5 12 15 b8bcba|r 6 8 12 5 b03428|r 6 13 12 4 ece6d6|e 12 5 6 2 d8dcda' },
  tuna: { name: 'Canned tuna', kg: .25, cat: 'Food', food: .2, opener: true, desc: 'Needs a can opener or a knife.', icon: 'r 4 10 16 8 b8bcba|r 4 12 16 4 3a6a94|e 12 10 8 3 d8dcda' },
  peaches: { name: 'Canned peaches', kg: .5, cat: 'Food', food: .24, water: .16, opener: true, desc: 'Needs a can opener or a knife.', icon: 'r 6 5 12 15 b8bcba|r 6 8 12 9 d89a3c|e 12 12 3 3 e8b86a|e 12 5 6 2 d8dcda' },
  cereal: { name: 'Cereal', kg: .4, cat: 'Food', food: .3, uses: 3, desc: 'Dry, stale, fine.', icon: 'r 6 3 12 18 d8a030|r 8 5 8 5 b03428|e 12 15 4 3 ece6d6' },
  bread: { name: 'Bread', kg: .5, cat: 'Food', food: .3, uses: 3, desc: 'Going hard at the edges.', icon: 'e 8 10 4 4 b87a3c|e 15 10 5 4 b87a3c|r 5 10 15 9 c8904c|r 7 12 11 6 dcb070' },
  apple: { name: 'Apple', kg: .15, cat: 'Food', food: .09, water: .06, desc: 'Off one of the trees that named the street.', icon: 'e 12 14 7 7 b03428|e 10 12 2 2 d86a50|l 12 7 13 3 2 5b3a26|e 16 5 3 1 5f7a3c' },
  cheese: { name: 'Cheese', kg: .3, cat: 'Food', food: .24, desc: 'The fridge still works. For now.', icon: 'l 4 16 19 8 5 e0b040|r 4 14 16 6 d8a030|e 9 17 1 1 a87820|e 15 16 1 1 a87820' },
  leftovers: { name: 'Leftovers', kg: .5, cat: 'Food', food: .4, joy: .05, desc: 'Somebody\'s last normal dinner.', icon: 'r 3 10 18 9 8ab0b8|r 3 8 18 3 c84a38|r 5 12 14 5 c08a50' },
  chips: { name: 'Potato chips', kg: .2, cat: 'Food', food: .16, desc: 'Loud bag.', icon: 'r 6 4 12 17 c84a2c|r 6 4 12 2 a03420|r 6 19 12 2 a03420|e 12 12 4 4 e0b850' },
  chocolate: { name: 'Chocolate bar', kg: .1, cat: 'Food', food: .11, calm: .15, joy: .06, desc: 'Settles the nerves a little.', icon: 'r 4 9 16 8 5a3422|r 4 9 8 8 a8322a|l 14 9 14 16 1 3e2216|l 17 9 17 16 1 3e2216' },
  jerky: { name: 'Beef jerky', kg: .1, cat: 'Food', food: .15, desc: 'Never goes bad.', icon: 'l 5 16 18 7 5 7a3424|l 7 19 20 11 4 642a1e' },
  peanut: { name: 'Peanut butter', kg: .5, cat: 'Food', food: .5, uses: 5, desc: 'A lot of days in one jar.', icon: 'r 6 8 12 13 b87a3c|r 6 4 12 4 b03428|r 6 11 12 6 ece6d6' },
  crackers: { name: 'Crackers', kg: .15, cat: 'Food', food: .13, desc: 'Dry. Bring water.', icon: 'r 5 6 9 9 d8b070|r 10 10 9 9 c89a58|e 8 9 1 1 a87840|e 13 13 1 1 a87840|e 16 16 1 1 a87840' },
  egg: { name: 'Egg', kg: .06, cat: 'Food', food: .05, risk: .35, joy: -.08, desc: 'Better cooked.', icon: 'e 12 13 6 7 e8d8bc|e 10 10 2 2 f8f0dc' },
  meat: { name: 'Ground beef', kg: .5, cat: 'Food', food: .22, risk: .75, joy: -.15, desc: 'Raw. Cook it.', icon: 'r 3 9 18 10 e0dcd0|r 5 10 14 7 a83c34|l 7 12 16 12 1 c86458|l 7 15 15 15 1 c86458' },
  potato: { name: 'Potato', kg: .2, cat: 'Food', food: .1, joy: -.06, desc: 'Bake it, or put it in a stew.', icon: 'e 12 13 8 6 b08c54|e 9 11 1 1 7a5c32|e 14 15 1 1 7a5c32|e 16 11 1 1 7a5c32' },
  carrot: { name: 'Carrot', kg: .1, cat: 'Food', food: .07, water: .02, desc: 'Good raw, better in a stew.', icon: 'l 5 19 14 10 5 d8762c|l 14 10 17 7 3 d8762c|l 16 7 20 3 2 5f7a3c|l 17 8 21 7 2 5f7a3c' },
  onion: { name: 'Onion', kg: .15, cat: 'Food', food: .05, joy: -.05, desc: 'Every good stew starts here.', icon: 'e 12 14 7 6 c08a4a|l 12 3 12 9 2 b09a5a|l 9 10 8 17 1 9a6a34|l 15 10 16 17 1 9a6a34' },
  pasta: { name: 'Dry pasta', kg: .5, cat: 'Food', food: .1, joy: -.12, desc: 'Needs boiling.', icon: 'r 6 4 12 17 3a6a94|r 8 9 8 9 e0c060|l 10 9 10 17 1 b89438|l 13 9 13 17 1 b89438' },
  berries: { name: 'Berries', kg: .05, cat: 'Food', food: .05, water: .03, risk: .06, desc: 'Probably fine.', icon: 'e 9 14 3 3 5a2c5c|e 15 13 3 3 6a3468|e 12 18 3 3 4a2450|l 12 4 11 11 2 5f7a3c|e 15 6 3 2 5f7a3c' },
  mushroom: { name: 'Mushrooms', kg: .05, cat: 'Food', food: .05, risk: .3, desc: 'Risky raw. A stew makes them safe.', icon: 'e 9 9 6 4 b08a5c|r 7 11 4 8 e0d4bc|e 17 13 4 3 a07a4c|r 16 15 3 5 e0d4bc' },
  friedeggs: { name: 'Fried eggs', kg: .15, cat: 'Food', food: .26, joy: .1, hot: true, desc: 'Almost a normal morning.', icon: 'e 12 13 9 7 3c3e42|e 11 13 6 4 f0ece0|e 9 13 2 2 e0a030|e 14 13 2 2 e0a030' },
  cookedmeat: { name: 'Cooked meat', kg: .4, cat: 'Food', food: .5, joy: .14, hot: true, desc: 'Smells like a cookout.', icon: 'e 12 13 9 6 7a4428|e 11 12 6 3 98603a|l 7 14 16 10 1 4a2616' },
  bakedpotato: { name: 'Baked potato', kg: .2, cat: 'Food', food: .24, joy: .07, hot: true, desc: 'Plain and hot.', icon: 'e 12 13 8 6 9a7440|e 12 12 5 2 ecdca0|e 12 11 2 1 f4e8b8' },
  hotsoup: { name: 'Hot soup', kg: .6, cat: 'Food', food: .36, water: .22, uses: 2, joy: .09, hot: true, desc: 'Warms you from the inside.', icon: 'e 12 14 9 6 d8d4c8|e 12 12 8 3 b8502c|l 9 3 10 7 1 c8c8c0|l 14 3 15 7 1 c8c8c0' },
  pastadish: { name: 'Pasta dinner', kg: 1, cat: 'Food', food: 1, uses: 3, joy: .13, hot: true, desc: 'Enough to share, if there were anyone.', icon: 'e 12 14 10 6 d8d4c8|e 12 12 8 4 e0c060|e 12 10 4 2 b03c28' },
  stew: { name: 'Stew', kg: 1.6, cat: 'Food', food: 1.7, water: .4, uses: 4, joy: .2, hot: true, desc: 'A pot of the old world.', icon: 'r 4 9 16 11 55585c|e 12 9 8 3 8a5430|e 9 9 1 1 d8762c|e 14 8 1 1 e0c890|r 2 11 2 3 3c3e42|r 20 11 2 3 3c3e42' },
  jam: { name: 'Berry preserve', kg: .4, cat: 'Food', food: .4, uses: 4, joy: .09, desc: 'Keeps for years.', icon: 'r 6 8 12 13 6a2448|r 6 5 12 3 c8b088|r 8 12 8 5 ece6d6' },
  // ---- drink
  water: { name: 'Water bottle', kg: .15, cat: 'Drink', water: .2, uses: 4, refill: true, desc: 'Refill it at any tap while the water runs.', icon: 'r 8 7 8 14 8cb8c8|r 10 3 4 4 3a6a94|r 8 11 8 4 ece6d6|r 9 8 2 12 c0e0e8' },
  soda: { name: 'Soda', kg: .35, cat: 'Drink', water: .18, food: .05, wake: .04, desc: 'Warm and flat.', icon: 'r 7 4 10 17 b03428|r 7 10 10 4 ece6d6|e 12 4 5 1 d0d4d2' },
  juice: { name: 'Orange juice', kg: .6, cat: 'Drink', water: .26, food: .04, uses: 2, desc: 'Half a carton.', icon: 'r 6 7 12 14 e0862c|r 8 3 8 4 ece6d6|e 12 14 3 3 f0b050' },
  milk: { name: 'Milk', kg: .8, cat: 'Drink', water: .24, food: .07, uses: 2, desc: 'Smells all right.', icon: 'r 6 7 12 14 e8e4d8|r 8 3 8 4 3a6a94|r 6 12 12 4 3a6a94' },
  beer: { name: 'Beer', kg: .4, cat: 'Drink', water: .1, booze: .2, calm: .25, toss: 'glass', joy: .04, desc: 'Steadies the hands, slows the head.', icon: 'r 7 9 10 12 7a4a24|r 10 3 4 6 7a4a24|r 7 12 10 5 e0c080' },
  whiskey: { name: 'Whiskey', kg: .9, cat: 'Drink', uses: 5, water: .02, booze: .35, calm: .45, med: 'disinfect', desc: 'Drink it or pour it on a wound.', icon: 'r 6 8 12 13 a8622a|r 10 3 4 5 a8622a|r 10 2 4 2 2a2a2c|r 6 12 12 5 e8dcc0' },
  hotcoffee: { name: 'Hot coffee', kg: .3, cat: 'Drink', water: .12, wake: .3, joy: .1, hot: true, desc: 'Worth the noise of the kettle.', icon: 'r 5 9 11 11 3a6a94|e 10 9 5 2 4a2c1a|r 16 11 4 2 3a6a94|r 18 13 2 4 3a6a94|r 16 16 4 2 3a6a94|l 8 3 9 6 1 c8c8c0|l 12 3 13 6 1 c8c8c0' },
  coffee: { name: 'Instant coffee', kg: .2, cat: 'Drink', uses: 6, water: .02, wake: .14, desc: 'Straight from the jar if you have to.', icon: 'r 6 7 12 14 5a3422|r 6 3 12 4 b03428|r 6 11 12 5 e0c080' },
  // ---- tools
  opener: { name: 'Can opener', kg: .1, cat: 'Tool', opens: true, desc: 'Worth more than money now.', icon: 'l 4 19 13 10 3 b03428|l 7 21 15 12 3 b03428|e 16 8 4 4 a8acae|e 16 8 1 1 55585c' },
  tape: { name: 'Duct tape', kg: .2, cat: 'Tool', uses: 4, desc: 'Repairs a worn weapon.', icon: 'e 12 12 8 8 9a9ea0|e 12 12 4 4 3a3c3e|e 12 12 3 3 c8b088' },
  pot: { name: 'Cooking pot', kg: 1, cat: 'Tool', desc: 'Boils water, soup, pasta, bandages.', icon: 'r 4 9 16 11 7c8084|e 12 9 8 2 3c3e42|r 1 11 3 3 3c3e42|r 20 11 3 3 3c3e42' },
  branch: { name: 'Branch', kg: .4, cat: 'Tool', stack: 20, desc: 'Fuel, a spear, or a quarter of a plank.', icon: 'l 4 20 20 5 3 7a5a38|l 12 13 13 6 2 7a5a38|l 9 16 4 12 2 6a4c2e' },
  stone: { name: 'Stone', kg: .4, cat: 'Tool', stack: 10, toss: 'thud', desc: 'Throw it to draw attention somewhere else.', icon: 'e 12 14 8 6 8a8a84|e 9 11 3 2 a4a49c' },
  tarp: { name: 'Plastic tarp', kg: .6, cat: 'Tool', desc: 'Catches rain in a barrel.', icon: 'r 4 6 16 13 3a6a94|l 4 10 19 10 1 2c5274|l 4 14 19 14 1 2c5274|r 4 6 3 3 c8ccca' },
  kindling: { name: 'Kindling bundle', kg: .7, cat: 'Tool', stack: 6, desc: 'Feeds a fire for hours.', icon: 'l 4 17 19 9 3 7a5a38|l 5 20 20 12 3 8a6844|l 4 13 18 5 3 6a4c2e|l 11 8 14 18 2 c8b088' },
  clock: { name: 'Alarm clock', kg: .3, cat: 'Junk', desc: 'With a battery and some tape it could be made to go off anywhere.', icon: 'e 12 13 7 7 b03428|e 12 13 5 5 ece6d6|l 12 13 12 9 1 1a1a1a|l 12 13 15 14 1 1a1a1a|e 7 5 2 2 b8bcba|e 17 5 2 2 b8bcba' },
  noisemaker: { name: 'Rigged alarm clock', kg: .4, cat: 'Tool', toss: 'clock', desc: 'Throw it. It rings for fifteen seconds.', icon: 'e 12 13 7 7 b03428|e 12 13 5 5 ece6d6|r 5 15 14 4 9a9ea0|l 12 13 12 9 1 1a1a1a|e 7 5 2 2 b8bcba|e 17 5 2 2 b8bcba' },
  herbs: { name: 'Herbs', kg: .02, cat: 'Tool', stack: 20, desc: 'Yarrow and plantain. Makes a poultice.', icon: 'l 12 20 12 6 1 5f7a3c|e 8 9 3 2 6f8a48|e 16 10 3 2 6f8a48|e 8 14 3 2 5f7a3c|e 16 15 3 2 5f7a3c|e 12 5 2 2 e8e4d0' },
  poultice: { name: 'Herbal poultice', kg: .05, cat: 'Medical', med: 'disinfect', stack: 6, desc: 'Cleans a wound without the sting.', icon: 'r 5 8 14 10 c8c0ac|e 12 13 4 3 6f8a48|l 6 10 17 9 1 a89f88' },
  bkCarp: { name: 'Home Carpentry', kg: .5, cat: 'Tool', teach: 'carpentry', desc: 'Read it to learn carpentry two and a half times faster, up to level 5.', icon: 'r 5 3 14 18 a8743c|r 7 5 10 6 ece6d6|l 9 10 14 6 2 7c8284|r 5 3 2 18 6a4424' },
  bkCook: { name: 'Family Cookbook', kg: .5, cat: 'Tool', teach: 'cooking', desc: 'Read it to learn cooking two and a half times faster, up to level 5.', icon: 'r 5 3 14 18 b03428|r 7 5 10 6 ece6d6|e 12 8 3 2 d8762c|r 5 3 2 18 74201a' },
  bkAid: { name: 'First Aid Manual', kg: .5, cat: 'Tool', teach: 'aid', desc: 'Read it to learn first aid two and a half times faster, up to level 5.', icon: 'r 5 3 14 18 e0dccf|r 11 5 3 9 b03428|r 8 8 9 3 b03428|r 5 3 2 18 a8a496' },
  bkForage: { name: 'Wild Harvest', kg: .5, cat: 'Tool', teach: 'forage', desc: 'Read it to learn foraging two and a half times faster, up to level 5.', icon: 'r 5 3 14 18 4a6a3c|r 7 5 10 6 ece6d6|e 12 8 2 2 5a2c5c|r 5 3 2 18 2e4426' },
  bkTools: { name: 'Tool Care Weekly', kg: .3, cat: 'Tool', teach: 'upkeep', desc: 'Read it to learn maintenance two and a half times faster, up to level 5.', icon: 'r 5 3 14 18 3a5a78|r 7 5 10 6 ece6d6|l 9 10 15 6 2 b03428|r 5 3 2 18 24394f' },
  nails: { name: 'Nails', kg: .01, cat: 'Junk', stack: 100, desc: 'Every board you put up needs a few.', icon: 'l 5 19 14 10 2 a8acae|r 13 7 4 4 a8acae|l 11 20 19 12 2 8a8e90|r 18 9 4 4 8a8e90' },
  lighter: { name: 'Lighter', kg: .03, cat: 'Tool', desc: 'Lights a campfire.', icon: 'r 8 10 8 11 3a6a94|r 8 7 8 3 b8bcba|e 13 4 2 2 e0a030' },
  battery: { name: 'Batteries', kg: .1, cat: 'Junk', stack: 12, desc: 'Double A. Fits an alarm clock.', icon: 'r 5 6 5 14 2a2a2c|r 5 6 5 5 c8883c|r 13 6 5 14 2a2a2c|r 13 6 5 5 c8883c' },
  // ---- clothing and bags
  sheet: { name: 'Bed sheet', kg: .6, cat: 'Junk', rip: 5, desc: 'Rips into rags.', icon: 'r 4 6 16 13 dcd4c0|l 4 10 19 10 1 b8b09a|l 4 14 19 14 1 b8b09a|r 4 6 3 13 ece6d6' },
  shirt: { name: 'Old shirt', kg: .3, cat: 'Junk', rip: 2, desc: 'Rips into rags.', icon: 'r 7 5 10 15 5a7a94|l 4 10 8 6 4 5a7a94|l 20 10 16 6 4 5a7a94|r 10 5 4 2 3a5268' },
  schoolbag: { name: 'School bag', kg: .8, cat: 'Clothing', wear: { slot: 'pack', v: 1 }, cap: 8, desc: 'Carries 8 kg more when worn.', icon: 'r 6 6 12 15 40566c|r 8 13 8 6 5a7490|r 9 3 6 3 2c3c4c' },
  hikingbag: { name: 'Hiking pack', kg: 1.6, cat: 'Clothing', wear: { slot: 'pack', v: 2 }, cap: 16, desc: 'Carries 16 kg more when worn.', icon: 'r 5 5 14 16 5c6848|r 7 13 10 6 788660|r 5 2 14 4 8a9470' },
  cap: { name: 'Ball cap', kg: .1, cat: 'Clothing', wear: { slot: 'hat', v: 1 }, desc: 'Keeps the sun off.', icon: 'e 11 12 7 6 394a5c|r 4 12 14 4 394a5c|r 14 14 8 3 2c3a48' },
  beanie: { name: 'Beanie', kg: .1, cat: 'Clothing', wear: { slot: 'hat', v: 2 }, desc: 'Warm.', icon: 'e 12 11 8 8 6a4438|r 4 13 16 5 845848' },
  jacket: { name: 'Work jacket', kg: 1.8, cat: 'Clothing', wear: { slot: 'top', v: 2 }, desc: 'Thick canvas. Turns some scratches and bites on the arms and chest.', icon: 'r 6 5 12 16 8a6a44|l 3 13 8 6 5 8a6a44|l 21 13 16 6 5 8a6a44|l 12 6 12 20 1 5a4228|r 9 4 6 3 5a4228' },
  // ---- things people kept
  wallet: { name: 'Wallet', kg: .1, cat: 'Junk', desc: 'Forty dollars and a video store card.', icon: 'r 4 7 16 12 6a4428|r 4 7 16 2 845838|r 14 11 6 4 4a2e1a' },
  photo: { name: 'Family photo', kg: .02, cat: 'Junk', desc: 'Everyone is squinting into the sun.', icon: 'r 4 5 16 14 ece6d6|r 6 7 12 9 8ab0b8|r 8 11 3 5 b03428|r 13 10 3 6 3a5268' },
  book: { name: 'Paperback', kg: .3, cat: 'Junk', calm: .25, joy: .16, desc: 'An hour somewhere else. Lifts your mood.', icon: 'r 6 3 12 18 3a5a48|r 7 4 10 5 d8c890|r 6 3 2 18 2a4234|r 17 4 2 16 ece6d6' },
  smokes: { name: 'Cigarettes', kg: .02, cat: 'Junk', uses: 8, calm: .3, desc: 'Settles the nerves.', icon: 'r 6 7 12 14 ece6d6|r 6 7 12 5 b03428|r 8 3 2 5 f4f0e4|r 12 2 2 6 f4f0e4' },
  toy: { name: 'Stuffed bear', kg: .2, cat: 'Junk', desc: 'One eye missing.', icon: 'e 12 15 6 6 a8763c|e 12 8 5 5 b8864c|e 7 4 2 2 a8763c|e 17 4 2 2 a8763c|r 10 7 1 1 1a1a1a' },
};
export type ItemId = string;
for (const d of Object.values(ITEMS)) if ((d.cat === 'Food' || d.cat === 'Drink') && !d.uses) d.stack = 12; // identical tins and bottles share a row
export const ITEM_IDS = Object.keys(ITEMS);

/** Loot. Each entry is item, weight, min, max. `n` is how many draws a full container gets. Keys may be prop or prop:room. */
type Row = [string, number, number?, number?];
export interface Table { n: [number, number]; empty: number; rows: Row[] }
const T = (a: number, b: number, empty: number, ...rows: Row[]): Table => ({ n: [a, b], empty, rows });
export const LOOT: Record<string, Table> = {
  fridge: T(3, 6, .05, ['egg', 5, 2, 6], ['meat', 4], ['carrot', 3, 1, 4], ['onion', 2, 1, 2], ['leftovers', 4], ['cheese', 5], ['milk', 4], ['juice', 4], ['soda', 6, 1, 3], ['beer', 5, 1, 4], ['apple', 4, 1, 3], ['water', 3]),
  counter: T(1, 3, .2, ['pot', 5], ['potato', 3, 1, 4], ['onion', 2, 1, 3], ['pasta', 3], ['beans', 5, 1, 2], ['soup', 5, 1, 2], ['tuna', 4], ['cereal', 4], ['crackers', 4], ['peanut', 2], ['pan', 4], ['coffee', 3], ['bread', 3]),
  uppers: T(1, 3, .2, ['pasta', 4], ['beans', 6, 1, 3], ['soup', 6, 1, 3], ['peaches', 4, 1, 2], ['tuna', 4, 1, 2], ['chips', 3], ['whiskey', 2], ['coffee', 3], ['cereal', 4], ['peanut', 2]),
  drawers: T(2, 4, .05, ['knife', 6], ['breadknife', 5], ['opener', 6], ['pin', 4], ['lighter', 3], ['battery', 3, 1, 4], ['tape', 1.5], ['rag', 5, 1, 2]),
  sink: T(1, 2, .35, ['rag', 6, 1, 3], ['wrench', 1.5], ['water', 3]),
  stove: T(1, 1, .3, ['pan', 8], ['pot', 6]),
  nightstand: T(1, 2, .3, ['clock', 4], ['book', 5], ['painkillers', 3], ['photo', 4], ['smokes', 3], ['wallet', 3], ['revolver', .5], ['ammo38', .7, 6, 14], ['chocolate', 2]),
  dresser: T(1, 3, .15, ['shirt', 8, 1, 3], ['sheet', 7], ['cap', 2], ['beanie', 2], ['wallet', 2], ['photo', 2]),
  wardrobe: T(1, 3, .1, ['shirt', 7, 1, 3], ['jacket', 2.4], ['schoolbag', 2.5], ['hikingbag', .9], ['cap', 3], ['sheet', 9], ['bat', 1.6], ['club', 1.2], ['shotgun', .3], ['shells', .5, 5, 12]),
  desk: T(1, 3, .2, ['battery', 4, 1, 4], ['book', 5], ['tape', 2], ['chocolate', 3], ['photo', 2], ['driver', 1.4]),
  bookshelf: T(1, 3, .1, ['book', 9], ['bkCarp', 1.4], ['bkCook', 1.4], ['bkAid', 1.2], ['bkForage', 1.2], ['bkTools', 1.2], ['photo', 4], ['toy', 2]),
  vanity: T(1, 2, .3, ['rag', 5, 1, 2], ['antiseptic', 3], ['bandage', 3, 1, 2], ['painkillers', 3]),
  mirror: T(1, 3, .12, ['painkillers', 6], ['bandage', 6, 1, 3], ['antiseptic', 5], ['antibiotics', 2.2]),
  washer: T(0, 2, .4, ['shirt', 8, 1, 2], ['sheet', 4]), dryer: T(0, 2, .4, ['shirt', 8, 1, 3], ['sheet', 5]),
  workbench: T(3, 6, 0, ['saw', 4], ['tarp', 2], ['bkTools', .8], ['hammer', 6], ['driver', 6], ['wrench', 4], ['nails', 6, 10, 40], ['tape', 5], ['crowbar', 2.4], ['axe', .8], ['battery', 2, 1, 4]),
  shelf: T(2, 5, .05, ['saw', 2], ['tarp', 3], ['nails', 5, 10, 30], ['tape', 4], ['hammer', 3], ['plank', 5], ['crowbar', 1.8], ['axe', .8], ['water', 2], ['bat', 2], ['club', 2], ['rag', 3, 1, 3]),
  box: T(0, 3, .25, ['book', 4], ['toy', 4], ['sheet', 3], ['photo', 3], ['beans', 2, 1, 2], ['shirt', 3]),
  suitcase: T(1, 3, .05, ['shirt', 8, 1, 3], ['photo', 3], ['painkillers', 2], ['chocolate', 2], ['wallet', 3], ['jacket', 1]),
  shed: T(4, 7, 0, ['saw', 4], ['tarp', 4], ['axe', 4], ['hammer', 4], ['nails', 5, 15, 50], ['plank', 7, 1, 2], ['crowbar', 3], ['wrench', 3], ['tape', 4], ['driver', 3]),
  bin: T(0, 3, .3, ['chips', 2], ['rag', 3], ['bread', 1], ['breadknife', .6], ['soda', 2]),
  mailbox: T(0, 1, .7, ['book', 2], ['photo', 2], ['battery', 1, 1, 2]),
  trunk: T(1, 3, .2, ['wrench', 4], ['crowbar', 4], ['tape', 3], ['rag', 4, 1, 3], ['water', 3], ['jacket', 1.5], ['club', 2], ['bat', 1.5], ['beer', 2, 1, 6]),
  tent: T(3, 5, 0, ['pot', 4], ['tarp', 3], ['bkForage', 1.5], ['beans', 6, 1, 3], ['water', 5], ['jerky', 5, 1, 2], ['hikingbag', 2], ['lighter', 3], ['bandage', 3, 1, 2], ['axe', 1]),
  corpse: T(0, 2, .45, ['wallet', 6], ['smokes', 4], ['photo', 4], ['chocolate', 2], ['lighter', 3], ['knife', .7], ['bandage', 1], ['ammo38', .5, 2, 8], ['jerky', 1.5]),
};
/** Readable names for containers. */
export const CONTAINER_NAME: Record<string, string> = { fridge: 'Fridge', counter: 'Counter', uppers: 'Wall cabinet', drawers: 'Kitchen drawers', sink: 'Under the sink', stove: 'Oven', nightstand: 'Nightstand', dresser: 'Dresser', wardrobe: 'Wardrobe', desk: 'Desk', bookshelf: 'Bookshelf', vanity: 'Bathroom cabinet', mirror: 'Medicine cabinet', washer: 'Washer', dryer: 'Dryer', workbench: 'Workbench', shelf: 'Shelves', box: 'Box', suitcase: 'Suitcase', shed: 'Shed', bin: 'Trash bin', mailbox: 'Mailbox', trunk: 'Trunk', tent: 'Tent', crate: 'Crate', corpse: 'Body', floor: 'Ground' };
