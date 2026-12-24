import { ICON, SHIELD } from './icons';
import { BEARDS, HAIR_COLORS, HAIR_STYLES, HATS, PACKS, PANTS, SHOES, SKINS, TOPS, TOP_COLORS, type Appearance } from '../art/human';
import type { SaveGame } from '../save/save';
import type { Act } from '../world/interact';
import type { PixelSize, Quality } from '../render/renderer';

export interface Settings { volume: number; vibrate: boolean; quality: 'auto' | Quality; pixel: PixelSize; scale: number; opacity: number; fps: boolean; layout: Record<string, [number, number]> }
export const DEFAULTS: Settings = { volume: .8, vibrate: true, quality: 'auto', pixel: 'standard', scale: 1, opacity: .9, fps: false, layout: {} };
export interface Host {
  settings: Settings; applySettings(): void; blip(): void;
  openCreator(slot: number): void; setLook(a: Appearance): void; spin(d: number): void; begin(name: string, dayLength: number): void; randomLook(): Appearance;
  load(slot: number): void; deleteSave(slot: number): Promise<void>; slots(): Promise<(SaveGame | null)[]>; persistent(): boolean;
  pause(): void; resume(): void; quit(): void; act(i: number): void; run(): void; sneak(): void; torch(): void; describe(s: SaveGame): string;
}
const E = <K extends keyof HTMLElementTagNameMap>(tag: K, p: Record<string, unknown> = {}, ...kids: (Node | string)[]) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (k === 'html') e.innerHTML = String(v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (v !== false) e.setAttribute(k, v === true ? '' : String(v)); } e.append(...kids); return e; };
const hexc = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** Default thumb positions, measured in px from the bottom-right corner to the button centre. */
const BTN: Record<string, { x: number; y: number; d: number; icon: string; label: string }> = { bAct: { x: 74, y: 78, d: 92, icon: '', label: 'Interact' }, bRun: { x: 172, y: 56, d: 62, icon: ICON.run, label: 'Sprint' }, bSneak: { x: 158, y: 134, d: 58, icon: ICON.sneak, label: 'Sneak' }, bTorch: { x: 60, y: 172, d: 52, icon: ICON.torch, label: 'Flashlight' } };

/** All DOM: HUD, touch buttons and menus. It knows nothing about the simulation beyond the Host interface. */
export class UI {
  root = document.getElementById('ui')!; hud = E('div', { id: 'hud', class: 'hide' }); private watch = E('div', { id: 'watch' }); private place = E('div', { id: 'place', role: 'status' }); private sayEl = E('div', { id: 'say', role: 'status' }); private fpsEl = E('div', { id: 'fps' }); private alt = E('div', { id: 'alt' }); private stick = E('div', { id: 'stick', class: 'touch' }, E('div')); private btn: Record<string, HTMLButtonElement> = {}; private scr: HTMLElement | null = null; private sayT = 0; private placeT = 0; private actKey = ''; private last = '';
  constructor(private h: Host) {
    for (const [id, b] of Object.entries(BTN)) { const e = E('button', { id, class: 'tb touch', 'aria-label': b.label, html: b.icon }); this.btn[id] = e; this.hud.append(e); }
    const press = (id: string, f: () => void) => this.btn[id].addEventListener('pointerdown', ev => { if (document.body.classList.contains('editing')) return; ev.preventDefault(); ev.stopPropagation(); f(); });
    press('bAct', () => h.act(0)); press('bRun', () => h.run()); press('bSneak', () => h.sneak()); press('bTorch', () => h.torch());
    this.hud.append(this.watch, this.place, this.sayEl, this.fpsEl, this.alt, this.stick, E('div', { id: 'rot' }, 'Turn your phone sideways for the full view'), E('div', { id: 'keys', html: '<b>WASD</b> move &nbsp;<b>Shift</b> sprint &nbsp;<b>C</b> sneak<br><b>E</b> interact &nbsp;<b>Q</b> second action &nbsp;<b>F</b> flashlight<br><b>Wheel</b> zoom &nbsp;<b>Esc</b> menu' }), E('button', { id: 'menuBtn', 'aria-label': 'Pause menu', html: ICON.menu, onclick: () => h.pause() }));
    this.root.append(this.hud); this.layout(); addEventListener('resize', () => this.layout());
  }
  layout() {
    const s = this.h.settings; document.documentElement.style.setProperty('--op', String(s.opacity));
    for (const [id, b] of Object.entries(BTN)) { const [ox, oy] = s.layout[id] ?? [b.x * s.scale, b.y * s.scale], d = b.d * s.scale, W = innerWidth, H = innerHeight, x = Math.max(d / 2 + 4, Math.min(W - d / 2 - 4, ox)), y = Math.max(d / 2 + 4, Math.min(H - d / 2 - 4, oy)), e = this.btn[id]; e.style.setProperty('--d', String(d)); e.style.right = `calc(${x - d / 2}px + var(--sr))`; e.style.bottom = `calc(${y - d / 2}px + var(--sb))`; if (id === 'bAct') { this.alt.style.right = `calc(${x - d / 2}px + var(--sr))`; this.alt.style.bottom = `calc(${y + d / 2 + 76 * s.scale}px + var(--sb))`; } }
    this.stickRest();
  }
  private stickRest() { this.stick.className = 'touch'; this.stick.style.left = 'calc(104px + var(--sl))'; this.stick.style.top = 'auto'; this.stick.style.bottom = 'calc(34px + var(--sb))'; this.stick.style.marginTop = '0'; (this.stick.firstChild as HTMLElement).style.transform = ''; }
  stickView(on: boolean, cx: number, cy: number, dx: number, dy: number) { if (!on) return this.stickRest(); this.stick.className = 'touch on'; this.stick.style.left = cx + 'px'; this.stick.style.top = cy + 'px'; this.stick.style.bottom = 'auto'; this.stick.style.marginTop = '-62px'; (this.stick.firstChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; }
  touch(on: boolean) { document.body.classList.toggle('desk', !on); }
  clock(day: number, time: string, weather: string) { const k = day + time + weather; if (k !== this.last) { this.last = k; this.watch.innerHTML = `<b>${time}</b><br><span>Day ${day}, ${weather.toLowerCase()}</span>`; } }
  fps(t: string) { if (this.fpsEl.textContent !== t) this.fpsEl.textContent = t; }
  say(t: string) { this.sayEl.textContent = t; this.sayEl.classList.add('on'); clearTimeout(this.sayT); this.sayT = window.setTimeout(() => this.sayEl.classList.remove('on'), 2600); }
  placeName(a: string, b: string) { this.place.replaceChildren(a, E('small', {}, b)); this.place.classList.add('on'); clearTimeout(this.placeT); this.placeT = window.setTimeout(() => this.place.classList.remove('on'), 2400); }
  toggles(run: boolean, sneak: boolean, torch: boolean) { for (const [id, v] of [['bRun', run], ['bSneak', sneak], ['bTorch', torch]] as const) { this.btn[id].classList.toggle('on', v); this.btn[id].setAttribute('aria-pressed', String(v)); } }
  actions(list: Act[]) {
    const key = list.map(a => a.key + a.label).join('|') + document.body.classList.contains('desk'); if (key === this.actKey) return; this.actKey = key; const a = list[0], b = this.btn.bAct;
    b.classList.toggle('idle', !a); b.innerHTML = a ? ICON[a.icon] + `<i>${a.label}</i>` : ''; b.setAttribute('aria-label', a ? a.label : 'Nothing to interact with');
    const desk = document.body.classList.contains('desk');
    this.alt.replaceChildren(...list.slice(desk ? 0 : 1, 3).map((x, i) => E('button', { html: ICON[x.icon] + (desk && i < 2 ? `<b style="color:var(--sign)">${'EQ'[i]}</b> ` : '') + x.label, onpointerdown: (e: Event) => { e.preventDefault(); e.stopPropagation(); this.h.act(desk ? i : i + 1); } })));
    if (desk) { this.alt.style.right = '18px'; this.alt.style.bottom = '108px'; }
  }
  private open(e: HTMLElement) { this.scr?.remove(); this.scr = e; this.root.append(e); }
  closeScreen() { this.scr?.remove(); this.scr = null; }
  get screenOpen() { return !!this.scr; }
  play(on: boolean) { this.hud.classList.toggle('hide', !on); document.body.classList.toggle('playing', on); }
  private mi(t: string, f: () => void, o: { small?: string; pri?: boolean; off?: boolean } = {}) { return E('button', { class: 'mi' + (o.pri ? ' pri' : ''), disabled: !!o.off, onclick: () => { this.h.blip(); f(); } }, t, ...(o.small ? [E('small', {}, o.small)] : [])); }

  async title() {
    this.play(false); const s = await this.h.slots(), used = s.filter((x): x is SaveGame => !!x).sort((a, b) => b.updated - a.updated)[0], free = s.findIndex(x => !x) + 1;
    this.open(E('div', { class: 'scr shade', id: 'title' }, E('div', { class: 'col' }, E('h1', { class: 'logo', html: SHIELD + '<span>DEAD<br>COUNTY</span>' }), E('p', { class: 'tag' }, 'Nobody is coming. See how long you last.'),
      ...(used ? [this.mi('Continue', () => this.h.load(used.slot), { pri: true, small: this.h.describe(used) })] : []), this.mi('New survivor', () => (free ? this.h.openCreator(free) : void this.saves(true)), { pri: !used }), ...(used ? [this.mi('Saved games', () => void this.saves(false))] : []), this.mi('Settings', () => this.settings(() => void this.title()))),
      E('div', { class: 'ver' }, this.h.persistent() ? 'Phase 1 build 0.1.0' : 'This browser is blocking storage, so progress will not be kept')));
  }
  async saves(replace: boolean) {
    const s = await this.h.slots();
    this.open(E('div', { class: 'scr dark' }, E('div', { class: 'pan' }, E('div', { class: 'hd' }, E('h2', {}, replace ? 'All three slots are full. Replace one?' : 'Saved games'), E('button', { class: 'btn', onclick: () => void this.title() }, 'Back')), E('div', { class: 'body' }, ...s.map((g, i) => E('div', { class: 'slot' }, E('div', {}, E('b', {}, g ? g.player.name : 'Empty'), E('span', {}, g ? this.h.describe(g) : `Slot ${i + 1}`)), ...(g ? [E('button', { class: 'btn', onclick: () => this.confirm(`Delete ${g.player.name}?`, 'This save cannot be recovered.', 'Delete', () => void this.h.deleteSave(g.slot).then(() => this.saves(replace)), true) }, 'Delete')] : []), g && !replace ? E('button', { class: 'btn y', onclick: () => this.h.load(g.slot) }, 'Load') : g ? E('button', { class: 'btn y', onclick: () => this.h.openCreator(g.slot) }, 'Replace') : E('button', { class: 'btn y', onclick: () => this.h.openCreator(i + 1) }, 'New')))))));
  }
  confirm(t: string, p: string, yes: string, f: () => void, danger = false) { const d = E('div', { class: 'scr dark', style: 'z-index:9' }, E('div', { class: 'dlg', role: 'alertdialog' }, E('h2', {}, t), E('p', {}, p), E('div', {}, E('button', { class: 'btn', onclick: () => d.remove() }, 'Cancel'), E('button', { class: 'btn ' + (danger ? 'r' : 'y'), onclick: () => { d.remove(); f(); } }, yes)))); this.root.append(d); }

  creator(a: Appearance) {
    let day = 1; const D = [30, 60, 120], DN = ['30 minutes', '1 hour', '2 hours'], name = E('input', { type: 'text', maxlength: 20, value: a.sex === 'm' ? 'Walt Hargrove' : 'June Hargrove', 'aria-label': 'Name', autocomplete: 'off' });
    const body = E('div', { class: 'body' }), draw = () => {
      const row = (label: string, k: keyof Appearance, names: string[] | null, cols?: number[]) => { const n = (names ?? cols)!.length, step = (d: number) => { this.h.blip(); (a[k] as number) = ((a[k] as number) + d + n) % n; this.h.setLook(a); draw(); }, v = a[k] as number; return E('div', { class: 'row' }, E('span', { class: 'lb' }, label), E('div', { class: 'pick' }, E('button', { 'aria-label': `Previous ${label}`, onclick: () => step(-1) }, '‹'), cols ? E('output', { html: `<i style="background:${hexc(cols[v])}"></i>${names ? names[v] : `${v + 1} of ${n}`}` }) : E('output', {}, names![v]), E('button', { 'aria-label': `Next ${label}`, onclick: () => step(1) }, '›'))); };
      const top = body.scrollTop, flip = () => { this.h.blip(); a.sex = a.sex === 'm' ? 'f' : 'm'; if (a.sex === 'f') a.beard = 0; if (name.value === 'Walt Hargrove' || name.value === 'June Hargrove') name.value = a.sex === 'm' ? 'Walt Hargrove' : 'June Hargrove'; this.h.setLook(a); draw(); };
      body.replaceChildren(E('div', { class: 'row' }, E('span', { class: 'lb' }, 'Name'), name), E('div', { class: 'row' }, E('span', { class: 'lb' }, 'Body'), E('div', { class: 'pick' }, E('button', { 'aria-label': 'Previous body', onclick: flip }, '‹'), E('output', {}, a.sex === 'm' ? 'Male' : 'Female'), E('button', { 'aria-label': 'Next body', onclick: flip }, '›'))),
        row('Skin', 'skin', null, SKINS), row('Hair', 'hair', HAIR_STYLES), row('Hair color', 'hairColor', null, HAIR_COLORS), ...(a.sex === 'm' ? [row('Facial hair', 'beard', BEARDS)] : []), row('Hat', 'hat', HATS), row('Top', 'top', TOPS), row('Top color', 'topColor', null, TOP_COLORS), row('Pants', 'pants', null, PANTS), row('Boots', 'shoes', null, SHOES), row('Backpack', 'pack', PACKS),
        E('div', { class: 'row' }, E('span', { class: 'lb' }, 'Day length', E('small', {}, 'Real time per game day')), E('div', { class: 'pick' }, E('button', { 'aria-label': 'Shorter days', onclick: () => { day = (day + 2) % 3; draw(); } }, '‹'), E('output', {}, DN[day]), E('button', { 'aria-label': 'Longer days', onclick: () => { day = (day + 1) % 3; draw(); } }, '›')))); body.scrollTop = top;
    }; draw();
    const spin = E('div', { id: 'spin' }, E('p', {}, 'Drag to turn')); let px: number | null = null; spin.addEventListener('pointerdown', e => { px = e.clientX; try { spin.setPointerCapture(e.pointerId); } catch { /* ignore */ } }); spin.addEventListener('pointermove', e => { if (px !== null) { this.h.spin((e.clientX - px) * .012); px = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) spin.addEventListener(n, () => (px = null));
    this.play(false); this.open(E('div', { class: 'scr', id: 'creator' }, spin, E('div', { class: 'side' }, E('div', { class: 'hd' }, E('h2', {}, 'Who were you?')), body, E('div', { class: 'foot' }, E('button', { class: 'btn', onclick: () => void this.title() }, 'Back'), E('button', { class: 'btn', onclick: () => { Object.assign(a, this.h.randomLook()); this.h.setLook(a); draw(); } }, 'Randomize'), E('button', { class: 'btn y', onclick: () => this.h.begin(name.value.trim() || 'Survivor', D[day]) }, 'Start')))));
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
