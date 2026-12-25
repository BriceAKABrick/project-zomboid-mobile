import { JOBS, MAX_LEVEL, NOBODY, SKILLS, SKILL_IDS, levelOf, modsOf, startLevels, xpFor, type Mods, type Skill, type Who } from '../data/people';
import { ITEMS } from '../data/items';
export interface SkillSave { who: Who; xp: Record<string, number>; read: string[] }
/** Who the survivor is and what they have learned. Experience comes only from doing the thing. */
export class Skills {
  who: Who = NOBODY; mods: Mods = modsOf(NOBODY); xp = {} as Record<Skill, number>; read: Skill[] = []; rate = 1; /** set by morale each frame */ mood = 1; private lvl = {} as Record<Skill, number>; onUp: (s: Skill, l: number) => void = () => {};
  constructor() { this.begin(NOBODY); }
  begin(who: Who) { this.who = structuredClone(who); this.mods = modsOf(who); this.read = []; const s = startLevels(who); for (const k of SKILL_IDS) { this.xp[k] = xpFor(s[k]); this.lvl[k] = s[k]; } }
  lv(s: Skill) { return this.lvl[s]; }
  /** 0..1 of the way to the next level. */
  progress(s: Skill) { const l = this.lvl[s]; return l >= MAX_LEVEL ? 1 : (this.xp[s] - xpFor(l)) / (xpFor(l + 1) - xpFor(l)); }
  booked(s: Skill) { return this.read.includes(s) && this.lvl[s] < 5; }
  gain(s: Skill, n: number) { if (this.lvl[s] >= MAX_LEVEL) return; this.xp[s] += n * this.rate * this.mods.xp * this.mood * (this.booked(s) ? 2.5 : 1); const l = levelOf(this.xp[s]); if (l > this.lvl[s]) { this.lvl[s] = l; this.onUp(s, l); } }
  get job() { return JOBS[this.who.job] ?? JOBS.none; }
  save(): SkillSave { return { who: this.who, xp: Object.fromEntries(SKILL_IDS.map(k => [k, Math.round(this.xp[k] * 10) / 10])), read: this.read }; }
  load(s?: SkillSave) { this.begin(s?.who ?? NOBODY); if (!s) return; for (const k of SKILL_IDS) if (s.xp[k] !== undefined) { this.xp[k] = s.xp[k]; this.lvl[k] = levelOf(s.xp[k] + .06); } this.read = (s.read ?? []).filter((r): r is Skill => r in SKILLS); }
}
const BLADES = new Set(['knife', 'breadknife', 'driver', 'axe', 'stoneaxe', 'saw', 'spear']);
export const weaponSkill = (id: string): Skill => ITEMS[id].weapon?.gun ? 'aim' : BLADES.has(id) ? 'blade' : 'blunt';
