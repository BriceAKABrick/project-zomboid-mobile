import type { InfectionRule } from '../systems/body';
import type { Speed } from '../entities/zombies';
/** Skills. Only ones that change something in play today are listed. */
export const SKILLS = {
  strength: ['Strength', 'Carry more, hit harder'], fitness: ['Fitness', 'Tire slower, recover faster'], sprint: ['Sprinting', 'Run faster for longer'], sneak: ['Sneaking', 'Quieter steps, harder to spot'],
  blunt: ['Blunt weapons', 'Damage, speed and knockdowns'], blade: ['Blades', 'Damage, speed and critical hits'], aim: ['Aiming', 'Hit more often with guns'], reload: ['Reloading', 'Load faster'], upkeep: ['Maintenance', 'Weapons last longer, better repairs'],
  carpentry: ['Carpentry', 'Stronger, faster building; unlocks plans'], cooking: ['Cooking', 'Meals fill you more; unlocks dishes'], aid: ['First aid', 'Faster, cleaner treatment'], forage: ['Foraging', 'Find more in the woods'],
  mechanics: ['Mechanics', 'Repair cars, hotwire, waste less'], electrical: ['Electrical', 'Generators, hotwiring, radios'], farming: ['Farming', 'Bigger harvests, hardier crops'],
} as const;
export type Skill = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as Skill[];
export const MAX_LEVEL = 10;
/** Total experience needed to reach a level. */
export const xpFor = (l: number) => Math.round(70 * (Math.pow(1.42, l) - 1) / .42);
export const levelOf = (xp: number) => { let l = 0; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; };

/** Numbers that jobs and traits push around. Everything here is read somewhere in the simulation. */
export interface Mods { cap: number; noise: number; seen: number; panic: number; hunger: number; thirst: number; heal: number; turn: number; xp: number; sleep: number; build: number; hear: number; night: number; gut: boolean; alarm: boolean; smoker: boolean; speed: number; steady: number; carry: number }
export const BASE_MODS: Mods = { cap: 1, noise: 1, seen: 1, panic: 1, hunger: 1, thirst: 1, heal: 1, turn: 0, xp: 1, sleep: 1, build: 1, hear: 0, night: 0, gut: false, alarm: false, smoker: false, speed: 1, steady: 1, carry: 1 };
export interface Job { name: string; pts: number; about: string; perk: string; skills: Partial<Record<Skill, number>>; mods?: Partial<Mods>; kit: string[]; look?: { top: number; topColor: number; hat?: number } }
export const JOBS: Record<string, Job> = {
  none: { name: 'Unemployed', pts: 8, about: 'No training, no baggage. Points to spend elsewhere.', perk: '', skills: {}, kit: [] },
  police: { name: 'Police officer', pts: 0, about: 'Trained to stay calm with a gun in hand.', perk: 'Steadier aim', skills: { aim: 3, reload: 2, sprint: 1 }, mods: { steady: 1.12, panic: .8 }, kit: [] },
  fire: { name: 'Firefighter', pts: 0, about: 'Strong, fit, used to breaking doors.', perk: 'Carries 3 kg more', skills: { strength: 1, fitness: 1, blade: 2, sprint: 1 }, mods: { carry: 3 }, kit: [], look: { top: 2, topColor: 3 } },
  mechanic: { name: 'Mechanic', pts: 2, about: 'Keeps things working past their time.', perk: 'Weapons wear 25% slower', skills: { mechanics: 5, upkeep: 3, blunt: 1 }, kit: ['wrench', 'parts'], look: { top: 2, topColor: 5 } },
  carpenter: { name: 'Carpenter', pts: 0, about: 'Every house on the block is raw material.', perk: 'Builds 25% faster', skills: { carpentry: 4, blunt: 1 }, mods: { build: 1.25 }, kit: ['hammer'] },
  farmer: { name: 'Farmer', pts: 2, about: 'Early mornings, long days, knows what grows.', perk: 'Finds food outdoors', skills: { farming: 5, forage: 2, strength: 1, fitness: 1 }, kit: ['seedCarrot', 'seedCabbage'], look: { top: 0, topColor: 1, hat: 1 } },
  doctor: { name: 'Doctor', pts: 0, about: 'Knows exactly how bad it is.', perk: 'Wounds heal 20% faster', skills: { aid: 5, blade: 1 }, mods: { heal: 1.2 }, kit: ['bandage', 'bandage'] },
  builder: { name: 'Construction worker', pts: 1, about: 'Hammer, nails, thick arms.', perk: 'Starts with nails', skills: { carpentry: 2, strength: 1, blunt: 2 }, kit: ['nails'], look: { top: 2, topColor: 3, hat: 1 } },
  electrician: { name: 'Electrician', pts: 2, about: 'Alarm systems were half the job.', perk: 'Never sets off house alarms', skills: { electrical: 5, upkeep: 1, carpentry: 1 }, mods: { alarm: true }, kit: ['driver', 'tape'] },
  chef: { name: 'Chef', pts: 2, about: 'Good with heat and better with knives.', perk: 'Never sickened by food', skills: { cooking: 5, blade: 2 }, mods: { gut: true }, kit: ['knife'] },
};
export interface Trait { name: string; pts: number; about: string; skills?: Partial<Record<Skill, number>>; mods?: Partial<Mods>; not?: string }
/** Negative points cost, positive points give. */
export const TRAITS: Record<string, Trait> = {
  strong: { name: 'Strong', pts: -6, about: 'Strength +3', skills: { strength: 3 }, not: 'weak' }, athletic: { name: 'Athletic', pts: -6, about: 'Fitness +3, Sprinting +1', skills: { fitness: 3, sprint: 1 }, not: 'unfit' },
  thick: { name: 'Thick skinned', pts: -5, about: 'One wound in five fails to break the skin', mods: { turn: .2 }, not: 'thin' }, learner: { name: 'Fast learner', pts: -5, about: 'Learn 30% faster', mods: { xp: 1.3 }, not: 'slow' },
  graceful: { name: 'Light footed', pts: -4, about: 'Footsteps carry 40% less', mods: { noise: .6 }, not: 'clumsy' }, plain: { name: 'Inconspicuous', pts: -4, about: 'Spotted from 20% closer', mods: { seen: .8 }, not: 'obvious' }, packer: { name: 'Organized', pts: -4, about: 'Carry 25% more', mods: { cap: 1.25 }, not: 'messy' },
  ears: { name: 'Keen hearing', pts: -4, about: 'Sense the dead through walls nearby', mods: { hear: 9 }, not: 'deaf' }, brave: { name: 'Brave', pts: -3, about: 'Panic builds half as fast', mods: { panic: .5 }, not: 'coward' }, healer: { name: 'Fast healer', pts: -3, about: 'Wounds heal 35% faster', mods: { heal: 1.35 }, not: 'frail' },
  eyes: { name: 'Night eyes', pts: -2, about: 'Darkness is a little less dark', mods: { night: 1 } }, camel: { name: 'Low thirst', pts: -2, about: 'Thirst builds 30% slower', mods: { thirst: .7 }, not: 'dry' }, bird: { name: 'Light eater', pts: -2, about: 'Hunger builds 25% slower', mods: { hunger: .75 }, not: 'eater' }, handy: { name: 'Handy', pts: -3, about: 'Carpentry +2, Maintenance +1', skills: { carpentry: 2, upkeep: 1 } }, scout: { name: 'Former scout', pts: -3, about: 'Foraging +2, First aid +1', skills: { forage: 2, aid: 1 } },
  weak: { name: 'Weak', pts: 6, about: 'Strength -3', skills: { strength: -3 }, not: 'strong' }, unfit: { name: 'Out of shape', pts: 6, about: 'Fitness -3', skills: { fitness: -3 }, not: 'athletic' },
  thin: { name: 'Thin skinned', pts: 5, about: 'Wounds land more often', mods: { turn: -.2 }, not: 'thick' }, slow: { name: 'Slow learner', pts: 5, about: 'Learn 30% slower', mods: { xp: .7 }, not: 'learner' }, messy: { name: 'Disorganized', pts: 4, about: 'Carry 20% less', mods: { cap: .8 }, not: 'packer' },
  clumsy: { name: 'Clumsy', pts: 3, about: 'Footsteps carry 40% further', mods: { noise: 1.4 }, not: 'graceful' }, obvious: { name: 'Conspicuous', pts: 3, about: 'Spotted from 20% further', mods: { seen: 1.2 }, not: 'plain' }, coward: { name: 'Nervous', pts: 3, about: 'Panic builds twice as fast', mods: { panic: 2 }, not: 'brave' }, frail: { name: 'Slow healer', pts: 3, about: 'Wounds heal 30% slower', mods: { heal: .7 }, not: 'healer' }, smoker: { name: 'Smoker', pts: 3, about: 'Morale sinks without cigarettes', mods: { smoker: true } }, deaf: { name: 'Hard of hearing', pts: 3, about: 'Quieter world: you hear zombies late', mods: { hear: -1 }, not: 'ears' },
  dry: { name: 'High thirst', pts: 2, about: 'Thirst builds 35% faster', mods: { thirst: 1.35 }, not: 'camel' }, eater: { name: 'Big appetite', pts: 2, about: 'Hunger builds 35% faster', mods: { hunger: 1.35 }, not: 'bird' }, restless: { name: 'Restless sleeper', pts: 2, about: 'Sleep restores 30% less', mods: { sleep: .7 } },
};
export interface Who { job: string; traits: string[] }
export const NOBODY: Who = { job: 'none', traits: [] };
export const pointsLeft = (w: Who) => (JOBS[w.job]?.pts ?? 0) + w.traits.reduce((s, t) => s + (TRAITS[t]?.pts ?? 0), 0);
export function startLevels(w: Who): Record<Skill, number> { const o = Object.fromEntries(SKILL_IDS.map(s => [s, s === 'strength' || s === 'fitness' ? 3 : 0])) as Record<Skill, number>; for (const src of [JOBS[w.job], ...w.traits.map(t => TRAITS[t])]) for (const [k, v] of Object.entries(src?.skills ?? {})) o[k as Skill] = Math.max(0, Math.min(MAX_LEVEL, o[k as Skill] + v!)); return o; }
export function modsOf(w: Who): Mods { const m = { ...BASE_MODS }; for (const src of [JOBS[w.job], ...w.traits.map(t => TRAITS[t])]) for (const [k, v] of Object.entries(src?.mods ?? {})) { const key = k as keyof Mods; if (typeof v === 'boolean') (m[key] as boolean) = v; else if (key === 'turn' || key === 'hear' || key === 'night') (m[key] as number) += v as number; else if (key === 'carry') m.carry = (m.carry === 1 ? 0 : m.carry) + (v as number); else (m[key] as number) *= v as number; } if (m.carry === 1) m.carry = 0; return m; }

export interface Rules { zombies: number; speed: Speed; strength: number; senses: number; infection: InfectionRule; loot: number; xp: number; weather: number; kit: boolean; permadeath: boolean; /** power and water last up to this many days; -1 keeps them on */ grid: number; season: 'spring' | 'summer' | 'autumn' | 'winter'; /** share of cars that still run, and how much is in the tank */ cars: number }
export const DEFAULT_RULES: Rules = { zombies: 60, speed: 'normal', strength: 1, senses: 1, infection: 'all', loot: 1, xp: 1, weather: 1, kit: false, permadeath: true, grid: 14, season: 'autumn', cars: 1 };
export const PRESETS: { name: string; about: string; rules: Rules }[] = [
  { name: 'First steps', about: 'Few, slow, half blind. Dying is not the end.', rules: { ...DEFAULT_RULES, grid: 30, season: 'spring', cars: 1.6, zombies: 25, speed: 'slow', strength: .7, senses: .7, infection: 'bites', loot: 1.6, xp: 1.5, weather: .6, kit: true, permadeath: false } },
  { name: 'Survivor', about: 'How it is meant to be played.', rules: DEFAULT_RULES },
  { name: 'Lean year', about: 'A normal horde and very little left to find.', rules: { ...DEFAULT_RULES, loot: .5, weather: 1.5, cars: .5 } },
  { name: 'Hardcore', about: 'Twice the dead, sharper senses, thinner shelves.', rules: { ...DEFAULT_RULES, zombies: 120, senses: 1.25, loot: .7, xp: .8, grid: 7 } },
  { name: 'No hope', about: 'Two hundred sprinters. You will not see morning.', rules: { ...DEFAULT_RULES, zombies: 200, speed: 'fast', strength: 1.4, senses: 1.3, loot: .5, xp: .7, weather: 1.5, grid: 0, season: 'winter', cars: .5 } },
  { name: 'Empty county', about: 'Nobody left at all. Build in peace.', rules: { ...DEFAULT_RULES, zombies: 0, permadeath: false, grid: 30, season: 'spring' } },
];
