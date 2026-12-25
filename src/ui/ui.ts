import { ICON, MOOD, SHIELD } from './icons';
import { E } from './dom';
import { PackUI } from './pack';
import { iconURL } from '../art/icons';
import type { Session } from '../game/session';
import { DEFAULT_RULES, JOBS, PRESETS, SKILLS, TRAITS, pointsLeft, type Rules, type Skill, type Who } from '../data/people';
import { def } from '../systems/inventory';
import type { Mood } from '../systems/body';
import { BEARDS, HAIR_COLORS, HAIR_STYLES, HATS, PACKS, PANTS, SHOES, SKINS, TOPS, TOP_COLORS, type Appearance } from '../art/human';
import type { SaveGame } from '../save/save';
import type { Act } from '../world/interact';
import type { PixelSize, Quality } from '../render/renderer';

export interface Settings { volume: number; vibrate: boolean; quality: 'auto' | Quality; pixel: PixelSize; scale: number; opacity: number; fps: boolean; layout: Record<string, [number, number]>; /** bumped when the default button map changes, so old custom positions cannot overlap new buttons */ lay: number }
export const DEFAULTS: Settings = { volume: .8, vibrate: true, quality: 'auto', pixel: 'standard', scale: 1, opacity: .9, fps: false, layout: {}, lay: 2 };
export interface Host {
  settings: Settings; applySettings(): void; blip(): void;
  openCreator(slot: number): void; setLook(a: Appearance): void; spin(d: number): void; begin(name: string, dayLength: number, rules: Rules, who: Who): void; randomLook(): Appearance;
  load(slot: number): void; deleteSave(slot: number): Promise<void>; slots(): Promise<(SaveGame | null)[]>; persistent(): boolean;
  pause(): void; resume(): void; quit(): void; act(i: number): void; run(): void; sneak(): void; torch(): void; attack(down: boolean): void; shove(): void; aim(): void; bag(): void; wield(i: number): void; describe(s: SaveGame): string;
}
const hexc = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** Default thumb positions, measured in px from the bottom-right corner to the button centre. */
const BTN: Record<string, { x: number; y: number; d: number; icon: string; label: string }> = {
  bAtk: { x: 70, y: 70, d: 92, icon: ICON.fist, label: 'Attack' }, bAct: { x: 167, y: 56, d: 76, icon: '', label: 'Interact' }, bShove: { x: 54, y: 162, d: 56, icon: ICON.shove, label: 'Shove' }, bAim: { x: 134, y: 144, d: 56, icon: ICON.aim, label: 'Aim' },
  bRun: { x: 245, y: 44, d: 56, icon: ICON.run, label: 'Sprint' }, bSneak: { x: 222, y: 114, d: 50, icon: ICON.sneak, label: 'Sneak' }, bTorch: { x: 112, y: 212, d: 46, icon: ICON.torch, label: 'Flashlight' }, bBag: { x: 50, y: 230, d: 50, icon: ICON.bag, label: 'Inventory' },
};

/** All DOM: HUD, touch buttons and menus. It knows nothing about the simulation beyond the Host interface. */
export class UI {
  root = document.getElementById('ui')!; hud = E('div', { id: 'hud', class: 'hide' }); private watch = E('div', { id: 'watch' }); private place = E('div', { id: 'place', role: 'status' }); private sayEl = E('div', { id: 'say', role: 'status' }); private fpsEl = E('div', { id: 'fps' }); private alt = E('div', { id: 'alt' }); private stick = E('div', { id: 'stick', class: 'touch' }, E('div')); private btn: Record<string, HTMLButtonElement> = {}; private scr: HTMLElement | null = null; private sayT = 0; private placeT = 0; private actKey = ''; private bars = E('div', { id: 'bars' }, E('i', { class: 'hp' }), E('i', { class: 'st' })); private moods = E('div', { id: 'moods' }); private hot = E('div', { id: 'hot' }); private prog = E('div', { id: 'prog' }, E('span'), E('i')); private ret = E('div', { id: 'ret' }); private moodKey = ''; private hotKey = ''; pack: PackUI; private last = '';
  constructor(private h: Host) {
    for (const [id, b] of Object.entries(BTN)) { const e = E('button', { id, class: 'tb touch', 'aria-label': b.label, html: b.icon }); this.btn[id] = e; this.hud.append(e); }
    const press = (id: string, f: () => void) => this.btn[id].addEventListener('pointerdown', ev => { if (document.body.classList.contains('editing')) return; ev.preventDefault(); ev.stopPropagation(); f(); });
    press('bAct', () => h.act(0)); press('bShove', () => h.shove()); press('bAim', () => h.aim()); press('bBag', () => h.bag()); press('bAtk', () => h.attack(true)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) this.btn.bAtk.addEventListener(n, () => h.attack(false)); this.btn.bAtk.addEventListener('pointerdown', e => { try { this.btn.bAtk.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }); this.pack = new PackUI(this.hud, () => document.body.classList.remove('bagging'), () => h.blip()); press('bRun', () => h.run()); press('bSneak', () => h.sneak()); press('bTorch', () => h.torch());
    this.hud.append(this.watch, this.bars, this.moods, this.hot, this.prog, this.ret, this.place, this.sayEl, this.fpsEl, this.alt, this.stick, E('div', { id: 'rot' }, 'Turn your phone sideways for the full view'), E('div', { id: 'keys', html: '<b>Click</b> or <b>Space</b> attack &nbsp;<b>V</b> shove &nbsp;<b>Right mouse</b> aim &nbsp;<b>R</b> reload<br><b>E</b> interact &nbsp;<b>Q</b> second action &nbsp;<b>Tab</b> inventory &nbsp;<b>1-4</b> weapons<br><b>Shift</b> sprint &nbsp;<b>C</b> sneak &nbsp;<b>F</b> flashlight' }), E('button', { id: 'menuBtn', 'aria-label': 'Pause menu', html: ICON.menu, onclick: () => h.pause() }));
    this.root.append(this.hud); this.layout(); addEventListener('resize', () => this.layout());
  }
  layout() {
    const s = this.h.settings; document.documentElement.style.setProperty('--op', String(s.opacity));
    for (const [id, b] of Object.entries(BTN)) { const [ox, oy] = s.layout[id] ?? [b.x * s.scale, b.y * s.scale], d = b.d * s.scale, W = innerWidth, H = innerHeight, x = Math.max(d / 2 + 4, Math.min(W - d / 2 - 4, ox)), y = Math.max(d / 2 + 4, Math.min(H - d / 2 - 4, oy)), e = this.btn[id]; e.style.setProperty('--d', String(d)); e.style.right = `calc(${x - d / 2}px + var(--sr))`; e.style.bottom = `calc(${y - d / 2}px + var(--sb))`; if (id === 'bAct') { { const r = Math.min(257 * s.scale, W * .46); this.alt.style.right = `calc(${r}px + var(--sr))`; this.alt.style.bottom = 'calc(66px + var(--sb))'; this.alt.style.maxWidth = `calc(${W - r - 176}px - var(--sl) - var(--sr))`; } } }
    { const W = innerWidth, need = 283 * s.scale, tight = W > innerHeight && W / 2 - 101 < need; this.hot.style.left = tight ? 'auto' : ''; this.hot.style.right = tight ? `${need}px` : ''; this.hot.style.transform = tight ? 'none' : ''; }
    this.stickRest();
  }
  private stickRest() { this.stick.className = 'touch'; this.stick.style.left = 'calc(104px + var(--sl))'; this.stick.style.top = 'auto'; this.stick.style.bottom = 'calc(34px + var(--sb))'; this.stick.style.marginTop = '0'; (this.stick.firstChild as HTMLElement).style.transform = ''; }
  stickView(on: boolean, cx: number, cy: number, dx: number, dy: number) { if (!on) return this.stickRest(); this.stick.className = 'touch on'; this.stick.style.left = cx + 'px'; this.stick.style.top = cy + 'px'; this.stick.style.bottom = 'auto'; this.stick.style.marginTop = '-62px'; (this.stick.firstChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; }
  touch(on: boolean) { document.body.classList.toggle('desk', !on); }
  clock(day: number, time: string, weather: string) { const k = day + time + weather; if (k !== this.last) { this.last = k; this.watch.innerHTML = `<b>${time}</b><br><span>Day ${day}, ${weather.toLowerCase()}</span>`; } }
  fps(t: string) { if (this.fpsEl.textContent !== t) this.fpsEl.textContent = t; }
  say(t: string) { this.sayEl.textContent = t; this.sayEl.classList.add('on'); clearTimeout(this.sayT); this.sayT = window.setTimeout(() => this.sayEl.classList.remove('on'), 2600); }
  placeName(a: string, b: string) { this.place.replaceChildren(a, E('small', {}, b)); this.place.classList.add('on'); clearTimeout(this.placeT); this.placeT = window.setTimeout(() => this.place.classList.remove('on'), 2400); }
  toggles(run: boolean, sneak: boolean, torch: boolean, aim: boolean) { for (const [id, v] of [['bRun', run], ['bSneak', sneak], ['bTorch', torch], ['bAim', aim]] as const) { this.btn[id].classList.toggle('on', v); this.btn[id].setAttribute('aria-pressed', String(v)); } }
  actions(list: Act[]) {
    const key = list.map(a => a.key + a.label).join('|') + document.body.classList.contains('desk'); if (key === this.actKey) return; this.actKey = key; const a = list[0], b = this.btn.bAct;
    b.classList.toggle('idle', !a); b.innerHTML = a ? ICON[a.icon] + `<i>${a.label}</i>` : ''; b.setAttribute('aria-label', a ? a.label : 'Nothing to interact with');
    const desk = document.body.classList.contains('desk');
    this.alt.replaceChildren(...list.slice(desk ? 0 : 1, 3).map((x, i) => E('button', { html: ICON[x.icon] + (desk && i < 2 ? `<b style="color:var(--sign)">${'EQ'[i]}</b> ` : '') + x.label, onpointerdown: (e: Event) => { e.preventDefault(); e.stopPropagation(); this.h.act(desk ? i : i + 1); } })));
    if (desk) { this.alt.style.right = '18px'; this.alt.style.bottom = '108px'; this.alt.style.maxWidth = 'none'; }
  }
  openBag(s: Session, c?: Parameters<PackUI['show']>[1], tab?: 'items' | 'body' | 'skills' | 'make', group?: string) { document.body.classList.add('bagging'); this.pack.show(s, c, tab, group); }
  /** Everything on the HUD that follows the survivor's state. Cheap: the DOM is touched only on change. */
  status(s: Session, moods: Mood[], reticle: { x: number; y: number; r: number } | null) {
    const b = s.body.s, hp = this.bars.children[0] as HTMLElement, st = this.bars.children[1] as HTMLElement, h1 = (b.hp / 100).toFixed(2), h2 = (b.stamina / 100).toFixed(2); if (hp.dataset.v !== h1) { hp.dataset.v = h1; hp.style.setProperty('--c', h1); hp.classList.toggle('full', b.hp > 99.5); } if (st.dataset.v !== h2) { st.dataset.v = h2; st.style.setProperty('--c', h2); st.classList.toggle('full', b.stamina > 97); }
    const mk = moods.map(m => m.key + m.level).join(); if (mk !== this.moodKey) { this.moodKey = mk; this.moods.replaceChildren(...moods.map(m => E('button', { class: `m${m.level}`, 'aria-label': m.name, title: m.name, html: MOOD[m.key], onclick: () => this.say(`${m.name}.${m.tip ? ' ' + m.tip + '.' : ''}`) }))); }
    const arms = s.arms.slice(0, 4), hk = arms.map(i => i.id + (i === s.hand) + (i.a ?? '') + Math.ceil((i.c ?? 1) * 10)).join() + this.root.dataset.x; if (hk !== this.hotKey) { this.hotKey = hk; this.hot.replaceChildren(...arms.map((i, n) => E('button', { class: i === s.hand ? 'on' : '', 'aria-label': `${def(i).name}${i === s.hand ? ', in hand' : ''}`, onpointerdown: (e: Event) => { e.preventDefault(); e.stopPropagation(); this.h.wield(n); } }, E('img', { src: iconURL(i.id), alt: '', draggable: false }), ...(def(i).weapon!.gun ? [E('b', {}, String(i.a ?? 0))] : []), E('i', { style: `--c:${i.c ?? 1}` })))); const w = s.hand ? def(s.hand).weapon : null, ic = !w ? ICON.fist : w.gun ? (s.hand!.a ? ICON.gun : ICON.reload) : w.style === 'stab' ? ICON.stab : ICON.swing; if (this.btn.bAtk.innerHTML !== ic) this.btn.bAtk.innerHTML = ic; }
    const t = s.task; this.prog.classList.toggle('on', !!t); if (t) { if (this.prog.firstChild!.textContent !== t.label) this.prog.firstChild!.textContent = t.label; (this.prog.lastChild as HTMLElement).style.setProperty('--c', String(Math.min(1, t.t / t.dur))); }
    this.ret.style.display = reticle ? 'block' : 'none'; if (reticle) { this.ret.style.transform = `translate(${reticle.x.toFixed(1)}px,${reticle.y.toFixed(1)}px)`; this.ret.style.setProperty('--r', reticle.r.toFixed(1) + 'px'); } this.pack.tick();
  }
  sleepShade(on: boolean) { this.hud.classList.toggle('asleep', on); }
  death(o: { name: string; lasted: string; kills: number; cause: string; perma: boolean }) {
    this.pack.close(); this.play(false); this.open(E('div', { class: 'scr dead' }, E('div', { class: 'col' }, E('h1', { class: 'fate' }, `${o.name} is dead`), E('dl', {}, E('dt', {}, 'Lasted'), E('dd', {}, o.lasted), E('dt', {}, 'Put down'), E('dd', {}, o.kills === 1 ? '1 of them' : `${o.kills} of them`), E('dt', {}, 'Cause'), E('dd', {}, o.cause)), this.mi('New survivor', () => this.h.openCreator(0), { pri: true }), ...(o.perma ? [] : [this.mi('Load last save', () => this.h.load(0))]), this.mi('Main menu', () => this.h.quit()))));
  }
  private open(e: HTMLElement) { this.scr?.remove(); this.scr = e; this.root.append(e); }
  closeScreen() { this.scr?.remove(); this.scr = null; }
  get screenOpen() { return !!this.scr; }
  play(on: boolean) { if (!on) this.pack.close(); this.hud.classList.toggle('hide', !on); document.body.classList.toggle('playing', on); }
  private mi(t: string, f: () => void, o: { small?: string; pri?: boolean; off?: boolean } = {}) { return E('button', { class: 'mi' + (o.pri ? ' pri' : ''), disabled: !!o.off, onclick: () => { this.h.blip(); f(); } }, t, ...(o.small ? [E('small', {}, o.small)] : [])); }

  async title() {
    this.play(false); const s = await this.h.slots(), used = s.filter((x): x is SaveGame => !!x).sort((a, b) => b.updated - a.updated)[0], free = s.findIndex(x => !x) + 1;
    this.open(E('div', { class: 'scr shade', id: 'title' }, E('div', { class: 'col' }, E('h1', { class: 'logo', html: SHIELD + '<span>DEAD<br>COUNTY</span>' }), E('p', { class: 'tag' }, 'Nobody is coming. See how long you last.'),
      ...(used ? [this.mi('Continue', () => this.h.load(used.slot), { pri: true, small: this.h.describe(used) })] : []), this.mi('New survivor', () => (free ? this.h.openCreator(free) : void this.saves(true)), { pri: !used }), ...(used ? [this.mi('Saved games', () => void this.saves(false))] : []), this.mi('Settings', () => this.settings(() => void this.title()))),
      E('div', { class: 'ver' }, this.h.persistent() ? 'Version 0.3.0' : 'This browser is blocking storage, so progress will not be kept')));
  }
  async saves(replace: boolean) {
    const s = await this.h.slots();
    this.open(E('div', { class: 'scr dark' }, E('div', { class: 'pan' }, E('div', { class: 'hd' }, E('h2', {}, replace ? 'All three slots are full. Replace one?' : 'Saved games'), E('button', { class: 'btn', onclick: () => void this.title() }, 'Back')), E('div', { class: 'body' }, ...s.map((g, i) => E('div', { class: 'slot' }, E('div', {}, E('b', {}, g ? g.player.name : 'Empty'), E('span', {}, g ? this.h.describe(g) : `Slot ${i + 1}`)), ...(g ? [E('button', { class: 'btn', onclick: () => this.confirm(`Delete ${g.player.name}?`, 'This save cannot be recovered.', 'Delete', () => void this.h.deleteSave(g.slot).then(() => this.saves(replace)), true) }, 'Delete')] : []), g && !replace ? E('button', { class: 'btn y', onclick: () => this.h.load(g.slot) }, 'Load') : g ? E('button', { class: 'btn y', onclick: () => this.h.openCreator(g.slot) }, 'Replace') : E('button', { class: 'btn y', onclick: () => this.h.openCreator(i + 1) }, 'New')))))));
  }
  confirm(t: string, p: string, yes: string, f: () => void, danger = false) { const d = E('div', { class: 'scr dark', style: 'z-index:9' }, E('div', { class: 'dlg', role: 'alertdialog' }, E('h2', {}, t), E('p', {}, p), E('div', {}, E('button', { class: 'btn', onclick: () => d.remove() }, 'Cancel'), E('button', { class: 'btn ' + (danger ? 'r' : 'y'), onclick: () => { d.remove(); f(); } }, yes)))); this.root.append(d); }

  creator(a: Appearance) {
    let day = 1, tab: 'look' | 'job' | 'traits' | 'world' = 'look', rules: Rules = { ...DEFAULT_RULES }; const who: Who = { job: 'none', traits: [] }; const D = [30, 60, 120], DN = ['30 minutes', '1 hour', '2 hours'], WALT = 'Walt Hargrove', JUNE = 'June Hargrove', name = E('input', { type: 'text', maxlength: 20, value: a.sex === 'm' ? WALT : JUNE, 'aria-label': 'Name', autocomplete: 'off' });
    const body = E('div', { class: 'body' }), tabs = E('div', { class: 'ctabs', role: 'tablist' }), pts = E('output', { class: 'pts' }), go = E('button', { class: 'btn y', onclick: () => { if (pointsLeft(who) < 0) { tab = 'traits'; draw(true); return; } this.h.begin(name.value.trim() || 'Survivor', D[day], rules, who); } }, 'Start');
    const bonus = (sk: Partial<Record<Skill, number>> = {}) => Object.entries(sk).map(([k, v]) => `${SKILLS[k as Skill][0]} ${v! > 0 ? '+' : ''}${v}`).join(', ');
    const pickRow = (label: string, small: string, out: Node, step: (d: number) => void) => E('div', { class: 'row' }, E('span', { class: 'lb' }, label, ...(small ? [E('small', {}, small)] : [])), E('div', { class: 'pick' }, E('button', { 'aria-label': `Previous ${label}`, onclick: () => { this.h.blip(); step(-1); } }, '‹'), out, E('button', { 'aria-label': `Next ${label}`, onclick: () => { this.h.blip(); step(1); } }, '›')));
    const look = () => {
      const row = (label: string, k: keyof Appearance, names: string[] | null, cols?: number[]) => { const n = (names ?? cols)!.length, v = a[k] as number; return pickRow(label, '', cols ? E('output', { html: `<i style="background:${hexc(cols[v])}"></i>${names ? names[v] : `${v + 1} of ${n}`}` }) : E('output', {}, names![v]), d => { (a[k] as number) = (v + d + n) % n; this.h.setLook(a); draw(); }); };
      const flip = () => { a.sex = a.sex === 'm' ? 'f' : 'm'; if (a.sex === 'f') a.beard = 0; if (name.value === WALT || name.value === JUNE) name.value = a.sex === 'm' ? WALT : JUNE; this.h.setLook(a); draw(); };
      return [E('div', { class: 'row' }, E('span', { class: 'lb' }, 'Name'), name), pickRow('Body', '', E('output', {}, a.sex === 'm' ? 'Male' : 'Female'), flip), row('Skin', 'skin', null, SKINS), row('Hair', 'hair', HAIR_STYLES), row('Hair color', 'hairColor', null, HAIR_COLORS), ...(a.sex === 'm' ? [row('Facial hair', 'beard', BEARDS)] : []), row('Hat', 'hat', HATS), row('Top', 'top', TOPS), row('Top color', 'topColor', null, TOP_COLORS), row('Pants', 'pants', null, PANTS), row('Boots', 'shoes', null, SHOES), row('Backpack', 'pack', PACKS)];
    };
    const opt = (on: boolean, off: boolean, title: string, small: string, n: number, f: () => void) => E('button', { class: 'pk' + (on ? ' on' : '') + (off ? ' off' : ''), 'aria-pressed': String(on), onclick: () => { this.h.blip(); f(); draw(); } }, E('span', {}, title, E('small', {}, small)), E('b', { class: n > 0 ? 'plus' : n < 0 ? 'minus' : '' }, n > 0 ? `+${n}` : String(n || '')));
    const jobs = () => Object.entries(JOBS).map(([k, j]) => opt(who.job === k, false, j.name, [j.about, bonus(j.skills), j.perk].filter(Boolean).join('. ').replace(/\.\. /g, '. '), j.pts, () => { who.job = k; if (j.look) { a.top = j.look.top; a.topColor = j.look.topColor; if (j.look.hat !== undefined) a.hat = j.look.hat; this.h.setLook(a); } }));
    const traits = () => { const list = (good: boolean) => Object.entries(TRAITS).filter(([, t]) => t.pts < 0 === good).map(([k, t]) => { const on = who.traits.includes(k), clash = !!t.not && who.traits.includes(t.not); return opt(on, clash, t.name, clash ? `Not with ${TRAITS[t.not!].name.toLowerCase()}` : t.about, t.pts, () => { if (on) who.traits = who.traits.filter(q => q !== k); else if (!clash) who.traits.push(k); }); }); return [E('h3', {}, 'Strengths cost points'), ...list(true), E('h3', {}, 'Weaknesses give points'), ...list(false)]; };
    const world = () => {
      const pick = <K extends keyof Rules>(label: string, small: string, k: K, vals: Rules[K][], names: string[]) => { const i = vals.indexOf(rules[k]); return pickRow(label, small, E('output', {}, names[i] ?? String(rules[k])), d => { rules[k] = vals[((i < 0 ? 0 : i) + d + vals.length) % vals.length]; draw(); }); }, same = (r: Rules) => (Object.keys(r) as (keyof Rules)[]).every(k => r[k] === rules[k]);
      return [...PRESETS.map(p => opt(same(p.rules), false, p.name, p.about, 0, () => { rules = { ...p.rules }; })), E('h3', {}, 'Or set it yourself'), pickRow('Day length', 'Real time per game day', E('output', {}, DN[day]), d => { day = (day + d + 3) % 3; draw(); }),
        pick('Zombies', '', 'zombies', [0, 25, 60, 120, 200], ['None', 'Few', 'Normal', 'Many', 'Overrun']), pick('Speed', '', 'speed', ['slow', 'normal', 'fast'], ['Slow', 'Normal', 'Sprinters']), pick('Strength', 'How much they take and give', 'strength', [.7, 1, 1.4], ['Weak', 'Normal', 'Strong']), pick('Senses', 'Sight and hearing', 'senses', [.7, 1, 1.25, 1.3], ['Dull', 'Normal', 'Sharp', 'Keen']), pick('Infection', 'What can turn you', 'infection', ['all', 'bites', 'off'], ['Any wound', 'Bites only', 'Off']),
        pick('Loot', '', 'loot', [.5, .7, 1, 1.6], ['Rare', 'Scarce', 'Normal', 'Plenty']), pick('Learning', 'Experience gained', 'xp', [.7, .8, 1, 1.5, 3], ['Very slow', 'Slow', 'Normal', 'Fast', 'Very fast']), pick('Rain', '', 'weather', [.6, 1, 1.5], ['Dry', 'Normal', 'Wet']), pick('Starting supplies', 'Bat, hammer, food, bandages', 'kit', [true, false], ['Yes', 'No']), pick('Permanent death', 'Dying deletes the save', 'permadeath', [true, false], ['On', 'Off'])];
    };
    const draw = (fresh = false) => {
      const top = fresh ? 0 : body.scrollTop, left = pointsLeft(who); pts.textContent = left < 0 ? `${-left} points over` : `${left} ${left === 1 ? 'point' : 'points'} left`; pts.className = 'pts' + (left < 0 ? ' bad' : ''); go.classList.toggle('dim', left < 0);
      tabs.replaceChildren(...([['look', 'Look'], ['job', 'Job'], ['traits', 'Traits'], ['world', 'World']] as const).map(([k, n]) => E('button', { role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': String(k === tab), onclick: () => { this.h.blip(); tab = k; draw(true); } }, n)), pts); body.replaceChildren(...(tab === 'look' ? look() : tab === 'job' ? jobs() : tab === 'traits' ? traits() : world())); body.scrollTop = top;
    }; draw(true);
    const spin = E('div', { id: 'spin' }, E('p', {}, 'Drag to turn')); let px: number | null = null; spin.addEventListener('pointerdown', e => { px = e.clientX; try { spin.setPointerCapture(e.pointerId); } catch { /* ignore */ } }); spin.addEventListener('pointermove', e => { if (px !== null) { this.h.spin((e.clientX - px) * .012); px = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) spin.addEventListener(n, () => (px = null));
    const random = () => { Object.assign(a, this.h.randomLook()); if (name.value === WALT || name.value === JUNE) name.value = a.sex === 'm' ? WALT : JUNE; this.h.setLook(a); tab = 'look'; draw(); };
    this.play(false); this.open(E('div', { class: 'scr', id: 'creator' }, spin, E('div', { class: 'side' }, tabs, body, E('div', { class: 'foot' }, E('button', { class: 'btn', onclick: () => void this.title() }, 'Back'), E('button', { class: 'btn', onclick: random }, 'Random look'), go))));
  }
  pauseMenu(sub: string) { this.open(E('div', { class: 'scr shade' }, E('div', { class: 'col' }, E('h2', {}, 'Paused'), E('p', { class: 'tag' }, sub), this.mi('Resume', () => this.h.resume(), { pri: true }), this.mi('Settings', () => this.settings(() => this.pauseMenu(sub))), this.mi('Save and quit', () => this.h.quit())))); }
  settings(back: () => void) {
    const s = this.h.settings, set = () => this.h.applySettings();
    const pick = <T>(label: string, small: string, get: () => T, vals: T[], names: string[], put: (v: T) => void) => { const o = E('output', {}, names[vals.indexOf(get())]), step = (d: number) => { this.h.blip(); const i = (vals.indexOf(get()) + d + vals.length) % vals.length; put(vals[i]); o.textContent = names[i]; set(); }; return E('div', { class: 'row' }, E('span', { class: 'lb' }, label, ...(small ? [E('small', {}, small)] : [])), E('div', { class: 'pick' }, E('button', { 'aria-label': `Previous ${label}`, onclick: () => step(-1) }, '‹'), o, E('button', { 'aria-label': `Next ${label}`, onclick: () => step(1) }, '›'))); };
    const range = (label: string, get: number, min: number, max: number, put: (v: number) => void) => { const i = E('input', { type: 'range', min, max, step: .05, value: get, 'aria-label': label }); i.addEventListener('input', () => { put(Number(i.value)); set(); }); return E('div', { class: 'row' }, E('span', { class: 'lb' }, label), i); };
    this.open(E('div', { class: 'scr dark' }, E('div', { class: 'pan' }, E('div', { class: 'hd' }, E('h2', {}, 'Settings'), E('button', { class: 'btn', onclick: back }, 'Done')), E('div', { class: 'body' }, range('Volume', s.volume, 0, 1, v => (s.volume = v)),
      pick<Settings['quality']>('Graphics', 'Auto lowers shadows if the game runs slowly', () => s.quality, ['auto', 'low', 'medium', 'high'], ['Auto', 'Low', 'Medium', 'High'], v => (s.quality = v)), pick<PixelSize>('Pixel size', '', () => s.pixel, ['fine', 'standard', 'chunky'], ['Fine', 'Standard', 'Chunky'], v => (s.pixel = v)),
      pick('Vibration', '', () => s.vibrate, [true, false], ['On', 'Off'], v => (s.vibrate = v)), range('Button size', s.scale, .75, 1.35, v => { s.scale = v; s.layout = {}; }), range('Button opacity', s.opacity, .3, 1, v => (s.opacity = v)),
      E('div', { class: 'row' }, E('span', { class: 'lb' }, 'Button positions'), E('button', { class: 'btn', onclick: () => this.editLayout(back) }, 'Move buttons')), pick('Frame rate counter', '', () => s.fps, [false, true], ['Off', 'On'], v => (s.fps = v))))));
  }
  private editLayout(back: () => void) {
    const s = this.h.settings, wasDesk = document.body.classList.contains('desk'), wasHid = this.hud.classList.contains('hide'); this.touch(true); this.hud.classList.remove('hide'); document.body.classList.add('editing'); this.btn.bAct.classList.remove('idle'); this.btn.bAct.innerHTML = ICON.door + '<i>Interact</i>'; this.actKey = '';
    const off: (() => void)[] = [], end = () => { off.forEach(f => f()); document.body.classList.remove('editing'); if (wasHid) this.hud.classList.add('hide'); if (wasDesk) this.touch(false); this.h.applySettings(); this.settings(back); };
    for (const [id, e] of Object.entries(this.btn)) { let id0: number | null = null; const mv = (v: PointerEvent) => { if (v.pointerId !== id0) return; s.layout[id] = [Math.round(innerWidth - v.clientX), Math.round(innerHeight - v.clientY)]; this.layout(); }, dn = (v: PointerEvent) => { id0 = v.pointerId; try { e.setPointerCapture(v.pointerId); } catch { /* ignore */ } }, up = () => (id0 = null); e.addEventListener('pointerdown', dn); e.addEventListener('pointermove', mv); e.addEventListener('pointerup', up); off.push(() => { e.removeEventListener('pointerdown', dn); e.removeEventListener('pointermove', mv); e.removeEventListener('pointerup', up); }); }
    this.open(E('div', { class: 'scr', id: 'edit' }, E('div', { class: 'bar' }, 'Drag the buttons where you want them', E('button', { class: 'btn', onclick: () => { s.layout = {}; this.layout(); } }, 'Reset'), E('button', { class: 'btn y', onclick: end }, 'Done'))));
  }
  intro(lines: string[]) { const e = E('div', { class: 'scr', id: 'intro' }, E('div', {}, ...lines.map(l => E('p', {}, l)))); this.root.append(e); const go = () => { e.classList.add('out'); setTimeout(() => e.remove(), 1500); }; e.addEventListener('pointerdown', go); setTimeout(go, 3600); }
  fatal(m: string) { this.root.append(E('div', { id: 'err' }, E('div', {}, E('h2', {}, 'Dead County could not start'), E('p', {}, m)))); }
}
