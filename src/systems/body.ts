import { clamp } from '../core/math';
import { BASE_MODS, type Mods } from '../data/people';
/** Injuries, needs and the slow ways to die. Pure state and rules: no rendering, no input. */
export const PARTS = ['Head', 'Neck', 'Chest', 'Abdomen', 'Left upper arm', 'Left forearm', 'Left hand', 'Right upper arm', 'Right forearm', 'Right hand', 'Left thigh', 'Left shin', 'Left foot', 'Right thigh', 'Right shin', 'Right foot'] as const;
/** How often a grabbing zombie reaches each part. */
const REACH = [4, 5, 12, 6, 12, 16, 12, 12, 16, 12, 4, 2, 1, 4, 2, 1];
export type Wound = 'scratch' | 'laceration' | 'bite' | 'glass';
export const WOUND_NAME: Record<Wound, string> = { scratch: 'Scratch', laceration: 'Deep cut', bite: 'Bite', glass: 'Glass cut' };
const SPEC: Record<Wound, { hp: number; bleed: number; pain: number; heal: number; carry: number }> = { scratch: { hp: 3, bleed: .25, pain: .12, heal: 22, carry: .07 }, laceration: { hp: 8, bleed: .85, pain: .3, heal: 60, carry: .25 }, bite: { hp: 15, bleed: 1.15, pain: .5, heal: 96, carry: 1 }, glass: { hp: 5, bleed: .7, pain: .25, heal: 40, carry: 0 } };
export interface Injury { part: number; kind: Wound; heal: number; bleed: number; /** 0 none, otherwise cleanliness of the dressing */ band: number; clean: boolean; fester: number }
export type InfectionRule = 'all' | 'bites' | 'off';
export interface BodyState { hp: number; hunger: number; thirst: number; tired: number; stamina: number; panic: number; drunk: number; pills: number; virus: number; sick: number; injuries: Injury[]; cause: string; /** 0 comfortable, 1 freezing */ cold: number; wet: number; /** morale: 0 broken, .5 ordinary, 1 bright */ joy: number; poison: number; /** hours since a smoker last smoked */ smoke: number }
export const fresh = (): BodyState => ({ hp: 100, hunger: .12, thirst: .15, tired: .1, stamina: 100, panic: 0, drunk: 0, pills: 0, virus: 0, sick: 0, injuries: [], cause: '', cold: 0, wet: 0, joy: .6, poison: 0, smoke: 0 });
export interface Mood { key: string; name: string; level: 1 | 2 | 3; tip: string }

/** Weather and shelter as the skin feels them. */
export interface Air { temp: number; rain: number; warmth: number; fire: boolean; inside: boolean }
export const ROOM: Air = { temp: 18, rain: 0, warmth: 5, fire: false, inside: true };
export class Body {
  mods: Mods = { ...BASE_MODS }; /** fitness and sprinting levels */ fit = 3; dash = 0; s: BodyState = fresh(); rule: InfectionRule = 'all'; constructor(private rnd: () => number = Math.random) {}
  get dead() { return this.s.hp <= 0; }
  get bleeding() { return this.s.injuries.reduce((t, i) => t + (i.band ? 0 : i.bleed), 0); }
  get pain() { return clamp(this.s.injuries.reduce((t, i) => t + SPEC[i.kind].pain * i.heal * (i.band ? .7 : 1) + i.fester * .4, 0) - this.s.pills * .8 - this.s.drunk * .3, 0, 1); }
  private limb(ids: number[]) { return clamp(this.s.injuries.reduce((t, i) => t + (ids.includes(i.part) ? SPEC[i.kind].pain * i.heal : 0), 0) * (1 - this.s.pills * .6), 0, .7); }
  /** 1 = full speed. */
  get legs() { const s = this.s; return clamp(1 - this.limb([10, 11, 12, 13, 14, 15]) * .8 - this.pain * .12 - Math.max(0, s.hunger - .8) * .8 - Math.max(0, s.tired - .75) * .7 - s.sick * .25 - Math.max(0, s.cold - .6) * .4, .4, 1); }
  /** 1 = full strength behind a swing. */
  get arms() { const s = this.s; return clamp((1 - this.limb([4, 5, 6, 7, 8, 9]) * .7 - this.pain * .15 - Math.max(0, s.tired - .6) * .6 - Math.max(0, s.hunger - .7) * .6 - s.sick * .3 - Math.max(0, s.cold - .5) * .4) * (s.stamina < 25 ? .55 + s.stamina * .018 : 1), .25, 1); }
  get steady() { const s = this.s; return clamp(1 - s.panic * .45 - this.pain * .3 - Math.max(0, s.cold - .35) * .5 - s.drunk * .5 - this.limb([4, 5, 6, 7, 8, 9]) * .4 - Math.max(0, s.tired - .6) * .5, .2, 1); }
  get canSprint() { return this.s.stamina > 4 && this.legs > .5; }
  use(st: number) { this.s.stamina = clamp(this.s.stamina - st * (1 - (this.fit - 3) * .05), 0, 100); }
  hurt(n: number, cause: string) { if (this.dead) return; this.s.hp = Math.max(0, this.s.hp - n); if (this.dead) this.s.cause = cause; }

  /** A zombie got hold of you. Returns null when clothing turned it. */
  attack(armour: { chest: number; arms: number }, crowd: number): Injury | null {
    let k = this.rnd() * REACH.reduce((a, b) => a + b, 0), part = REACH.findIndex(w => (k -= w) <= 0); if (part < 0) part = 5;
    const r = this.rnd() - (crowd > 2 ? .14 : 0), kind: Wound = r < .13 ? 'bite' : r < .4 ? 'laceration' : 'scratch', ar = part === 2 || part === 3 ? armour.chest : part >= 4 && part <= 9 ? armour.arms : 0;
    if (this.rnd() < ar) { this.s.panic = clamp(this.s.panic + .1, 0, 1); return null; } return this.wound(part, kind, crowd);
  }
  wound(part: number, kind: Wound, crowd = 1): Injury {
    const q = SPEC[kind], i: Injury = { part, kind, heal: 1, bleed: q.bleed * (.7 + this.rnd() * .6) * (part === 1 ? 2 : 1), band: 0, clean: false, fester: 0 }; this.s.injuries.push(i); this.s.panic = clamp(this.s.panic + .25 * this.mods.panic, 0, 1); this.s.joy = clamp(this.s.joy - (kind === 'bite' ? .2 : .06), 0, 1);
    if (this.s.virus === 0 && kind !== 'glass' && this.rule !== 'off' && (this.rule === 'all' || kind === 'bite') && this.rnd() < q.carry) this.s.virus = .001;
    this.hurt(q.hp * (part <= 1 ? 1.6 : 1) * (1 + Math.max(0, crowd - 2) * .35), kind === 'glass' ? 'Bled out on broken glass' : crowd > 2 ? 'Dragged down by a crowd' : 'Torn apart'); return i;
  }
  bandage(i: Injury, clean: number) { i.band = clean; }
  disinfect(i: Injury) { i.clean = true; i.fester = Math.max(0, i.fester - .25); this.s.panic = clamp(this.s.panic + .05, 0, 1); }

  /** `h` is elapsed game hours, `dt` real seconds. */
  update(h: number, dt: number, o: { effort: 'sprint' | 'move' | 'rest' | 'sleep'; heavy: number; threat: number; air?: Air }) {
    const s = this.s, M = this.mods, air = o.air ?? ROOM; if (this.dead) return; const sleep = o.effort === 'sleep';
    s.hunger = clamp(s.hunger + h / 34 * M.hunger * (sleep ? .6 : 1), 0, 1); s.thirst = clamp(s.thirst + h / 22 * M.thirst * (sleep ? .6 : 1), 0, 1); s.tired = clamp(s.tired + (sleep ? -h / 7.5 * M.sleep * (s.joy < .2 ? .7 : 1) : h / 19), 0, 1);
    s.drunk = clamp(s.drunk - h * .3, 0, 1); s.pills = clamp(s.pills - h * .22, 0, 1);
    const rec = (1 - s.tired * .5) * (1 - s.sick * .4) * (1 - o.heavy * .5) * (1 + (this.fit - 3) * .06) * (1 - s.cold * .4) * (s.joy < .25 ? .8 : 1); s.stamina = clamp(s.stamina + dt * (o.effort === 'sprint' ? -6.2 * (1 + o.heavy) * (1 - this.dash * .05) * (1 - (this.fit - 3) * .04) : o.effort === 'move' ? 2.6 * rec : 6.5 * rec), 0, 100);
    s.panic = clamp(s.panic + dt * (o.threat > 0 ? .09 * o.threat * M.panic : s.joy > .7 ? -.1 : -.07), 0, 1);
    let drain = 0, worst = '', w = 0; const lose = (n: number, c: string) => { drain += n; if (n > w) { w = n; worst = c; } };
    for (const i of s.injuries) {
      if (!i.band) lose(i.bleed * h * 17, 'Bled out'); i.bleed = Math.max(0, i.bleed - h * (i.band ? .5 : .13));
      const dirty = !i.clean && (i.band ? i.band < .8 : true) && i.kind !== 'scratch'; if (dirty && i.heal > .25) i.fester = clamp(i.fester + h * .016, 0, 1); else i.fester = clamp(i.fester - h * .02, 0, 1);
      i.heal -= h / SPEC[i.kind].heal * (i.band ? 1.8 : 1) * (sleep ? 1.5 : 1) * M.heal * (i.fester > .4 ? .3 : 1); if (i.fester > .5) lose((i.fester - .5) * h * 5, 'Died of an infected wound');
    }
    s.injuries = s.injuries.filter(i => i.heal > 0);
    if (s.virus > 0) { s.virus = clamp(s.virus + h / 58, 0, 1); if (s.virus > .55) lose((s.virus - .5) * h * 9, 'Turned'); if (s.virus >= 1) lose(100, 'Turned'); }
    s.sick = clamp(Math.max(s.virus > .2 ? (s.virus - .2) * 1.25 : 0, ...s.injuries.map(i => i.fester - .2), s.poison * .75), 0, 1);
    s.poison = clamp(s.poison - h * .09, 0, 1); if (s.poison > .5) { lose((s.poison - .4) * h * 7, 'Food poisoning'); s.thirst = clamp(s.thirst + h * .03, 0, 1); }
    // rain soaks you, wet cloth steals heat, and cold wears you down
    s.wet = clamp(s.wet + h * (air.rain > .05 ? air.rain * 2.4 * (1 - Math.min(.6, air.warmth * .045)) : -(air.fire ? 2.2 : air.inside ? .55 : .3)), 0, 1);
    const felt = air.temp + air.warmth - s.wet * 9 + (air.fire ? 16 : 0) + (o.effort === 'sprint' ? 8 : o.effort === 'move' ? 3 : 0), chill = clamp((13 - felt) / 17, 0, 1); s.cold += (chill - s.cold) * (1 - Math.exp(-h * (chill > s.cold ? .55 : 1.9))); if (s.cold > .82) lose((s.cold - .78) * h * 40, 'Froze to death');
    // morale drifts to where your circumstances put it
    s.smoke = M.smoker ? Math.min(48, s.smoke + h) : 0; const rest = clamp(.55 - Math.max(0, s.hunger - .4) * .5 - Math.max(0, s.thirst - .4) * .4 - s.wet * .12 - s.cold * .25 - this.pain * .25 - s.sick * .3 - Math.max(0, s.tired - .7) * .4 - (s.smoke > 6 ? Math.min(.3, (s.smoke - 6) * .03) : 0) + (air.fire ? .08 : 0), .02, 1); s.joy = clamp(s.joy + (rest - s.joy) * (1 - Math.exp(-h * .13)), 0, 1);
    if (s.hunger > .92) lose((s.hunger - .9) * h * 22, 'Starved'); if (s.thirst > .88) lose((s.thirst - .86) * h * 45, 'Died of thirst');
    if (drain > 0) this.hurt(drain, worst); else if (s.hunger < .75 && s.thirst < .75 && s.cold < .7 && s.poison < .3) s.hp = clamp(s.hp + h * (sleep ? 4.5 : 1.8), 0, 100);
  }
  moods(heavy: number): Mood[] {
    const s = this.s, out: Mood[] = [], m = (key: string, v: number, a: [number, number, number], names: [string, string, string], tip: string) => { const l = v >= a[2] ? 3 : v >= a[1] ? 2 : v >= a[0] ? 1 : 0; if (l) out.push({ key, level: l as 1 | 2 | 3, name: names[l - 1], tip }); };
    m('bleed', this.bleeding, [.01, .7, 1.6], ['Bleeding', 'Bleeding badly', 'Bleeding out'], 'Bandage it'); m('pain', this.pain, [.15, .4, .7], ['Sore', 'In pain', 'Agony'], 'Painkillers help');
    m('panic', s.panic, [.25, .5, .8], ['Uneasy', 'Scared', 'Panicking'], 'Get out of sight'); m('sick', s.sick, [.05, .35, .65], ['Queasy', 'Feverish', 'Dying'], 'Rest, or worse');
    m('thirst', s.thirst, [.4, .65, .86], ['Thirsty', 'Parched', 'Dying of thirst'], 'Find a tap'); m('hunger', s.hunger, [.4, .65, .9], ['Peckish', 'Hungry', 'Starving'], 'Eat something'); m('tired', s.tired, [.55, .75, .92], ['Tired', 'Exhausted', 'Falling asleep'], 'Sleep in a bed');
    m('cold', s.cold, [.25, .5, .75], ['Chilly', 'Cold', 'Freezing'], s.wet > .3 ? 'Get dry and near a fire' : 'Get inside or near a fire'); m('wet', s.wet, [.25, .6, .9], ['Damp', 'Wet', 'Soaked'], 'Get out of the rain'); m('low', 1 - s.joy, [.62, .78, .9], ['Low', 'Miserable', 'Broken'], this.mods.smoker && s.smoke > 6 ? 'You need a cigarette' : 'A hot meal or a book helps');
    m('heavy', heavy, [.001, .25, .5], ['Loaded down', 'Overloaded', 'Crushed'], 'Drop something'); m('winded', 1 - s.stamina / 100, [.72, .88, .97], ['Winded', 'Gasping', 'Spent'], 'Stand still'); m('drunk', s.drunk, [.3, .55, .8], ['Buzzed', 'Drunk', 'Hammered'], ''); return out;
  }
}
