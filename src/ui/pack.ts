import { iconURL } from '../art/icons';
import { PARTS, WOUND_NAME, type Injury } from '../systems/body';
import { containerName, def, label, weigh, type Container, type Item } from '../systems/inventory';
import type { Session } from '../game/session';
import { E } from './dom';
import { SKILLS, SKILL_IDS, TRAITS, MAX_LEVEL } from '../data/people';
import { PLANS_, RECIPES, SALVAGE, FIXED, PLAN, type Plan, type Recipe } from '../data/craft';
import { pieceName } from '../systems/making';
type Tab = 'items' | 'body' | 'skills' | 'make';
type Pick = { r: Recipe } | { p: Plan } | null;

/** Body figure regions: x, y, w, h in a 60x120 box, facing the viewer (so the survivor's left is on the right). */
const FIG: [number, number, number, number][] = [[23, 2, 14, 15], [26, 17, 8, 5], [19, 22, 22, 18], [20, 40, 20, 14], [42, 23, 7, 16], [43, 39, 6, 15], [43, 54, 6, 8], [11, 23, 7, 16], [11, 39, 6, 15], [11, 54, 6, 8], [31, 54, 9, 24], [31, 78, 8, 24], [31, 102, 9, 7], [20, 54, 9, 24], [21, 78, 8, 24], [20, 102, 9, 7]];
const kg = (n: number) => (n < .095 ? n.toFixed(2) : n.toFixed(1));

/** Two panes over the live world: what you carry on the left, what is in reach on the right. The game does not pause. */
export class PackUI {
  el: HTMLElement | null = null; private s!: Session; private tab: Tab = 'items'; private pick: Pick = null; private group = ''; private cur = ''; private sel: Item | null = null; private sig = ''; private ghost: HTMLElement | null = null; private t = 0; private dragging = false; private canPut = false;
  constructor(private root: HTMLElement, private onClose: () => void, private blip: () => void) {}
  get open() { return !!this.el; }
  show(s: Session, c?: Container, tab: Tab = 'items', group = '') { if (group && group !== this.group) { this.group = group; this.pick = null; } this.s = s; this.tab = tab; this.sel = null; this.cur = c?.id ?? ''; if (!this.el) { this.el = E('div', { id: 'bag' }); const born = performance.now(); // the tap that opened the bag must not also press what appears under the thumb
      this.el.addEventListener('click', e => { if (performance.now() - born < 380) { e.stopPropagation(); e.preventDefault(); } }, true); this.root.append(this.el); } this.sig = ''; this.tick(true); }
  close() { if (!this.el) return; this.el.remove(); this.el = null; this.ghost?.remove(); this.ghost = null; this.dragging = false; this.onClose(); }
  /** Rebuilds only when something it shows has changed. */
  tick(force = false) {
    if (!this.el || (this.dragging && !force)) return; const now = performance.now(); if (!force && now - this.t < 180) return; this.t = now; const s = this.s, near = s.near(); if (!near.some(c => c.id === this.cur)) { const f = near[0]; this.cur = f?.id ?? 'floor'; if (this.sel && !s.inv.includes(this.sel)) this.sel = null; } const box = near.find(c => c.id === this.cur) ?? null;
    const b = s.body.s, k = JSON.stringify([this.tab, this.cur, near.map(c => c.id), s.inv, box ? s.peek(box) : 0, s.hand && s.inv.indexOf(s.hand), s.pack?.id, s.hat?.id, s.top?.id, this.sel && [s.inv.indexOf(this.sel), box && s.peek(box).indexOf(this.sel)], !!s.atTap, b.injuries.map(i => [i.part, i.kind, i.band, i.clean, Math.round(i.heal * 20), i.fester > .15]), this.tab === 'body' ? [b.hp, b.hunger, b.thirst, b.tired, b.stamina / 4, b.cold, b.wet, b.joy].map(v => Math.round(v * (v > 1 ? 1 : 25))) : 0, this.tab === 'skills' ? SKILL_IDS.map(q => Math.round(s.skills.xp[q] / 4)) : 0, this.tab === 'make' ? [s.make.heat, near.map(c => c.items), s.make.nearPieces().map(p => p.id), s.make.nearBuilt().map(q => [q.id, Math.round(q.hp)]), !!s.task, s.atTap ? 1 : 0] : 0]); if (k === this.sig && !force) return; this.sig = k; this.draw(near, box);
  }
  private draw(near: Container[], box: Container | null) {
    this.canPut = !!box;
    const s = this.s, scroll = [...this.el!.querySelectorAll('.list')].map(l => l.scrollTop), over = s.load_ > s.capacity;
    const left = E('section', { class: 'pane mine', 'aria-label': 'Carrying' }, E('header', { class: 'mt' }, this.tabBtn('items', 'Bag'), this.tabBtn('body', 'Body'), this.tabBtn('skills', 'Skills'), this.tabBtn('make', 'Make'), E('span', { class: 'kg' + (over ? ' over' : '') }, `${kg(s.load_)} / ${s.capacity} kg`)), ...(this.tab === 'items' ? this.mine(box) : [this.tab === 'body' ? this.bodyView() : this.tab === 'skills' ? this.skillView() : this.makeView()]));
    if (this.tab === 'make') { this.el!.replaceChildren(left, this.planView()); this.el!.querySelectorAll('.list').forEach((l, i) => (l.scrollTop = scroll[i] ?? 0)); return; }
    const list = box ? s.peek(box) : [], right = E('section', { class: 'pane there', 'aria-label': 'Within reach' }, E('header', {}, E('div', { class: 'tabs' }, ...near.map(c => E('button', { class: c.id === this.cur ? 'on' : '', onclick: () => { this.blip(); this.cur = c.id; this.sel = null; this.tick(true); } }, containerName(c))), ...(near.length ? [] : [E('span', { class: 'none' }, 'Nothing in reach')])), E('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.close() }, '×')),
      E('div', { class: 'list' }, ...list.map(i => this.row(i, box!)), ...(box && !list.length ? [E('p', { class: 'none' }, 'Empty')] : []), ...(box ? [] : [E('p', { class: 'none' }, 'Stand next to a cabinet, car or body to search it. Anything you drop lands at your feet.')])), ...(box && list.length ? [this.detail(box), E('footer', {}, E('button', { class: 'btn', onclick: () => { for (const i of [...s.peek(box)]) if (!s.grab(box, i)) break; this.tick(true); } }, 'Take all'))] : []));
    this.el!.replaceChildren(left, right); this.el!.querySelectorAll('.list').forEach((l, i) => (l.scrollTop = scroll[i] ?? 0));
  }
  private tabBtn(t: Tab, name: string) { return E('button', { class: this.tab === t ? 'on' : '', onclick: () => { this.blip(); this.tab = t; this.tick(true); } }, name); }
  private mine(box: Container | null) {
    const s = this.s, worn = ([['pack', s.pack], ['hat', s.hat], ['top', s.top]] as const).filter(w => w[1]);
    return [E('div', { class: 'list' }, ...s.inv.map(i => this.row(i, null)), ...(s.inv.length ? [] : [E('p', { class: 'none' }, 'Your hands are empty')]), ...worn.map(([slot, it]) => E('div', { class: 'it worn' }, E('img', { src: iconURL(it!.id), alt: '' }), E('div', { class: 'nm' }, def(it!).name, E('small', {}, 'Worn')), E('button', { class: 'mv', onclick: () => { s.strip(slot); this.tick(true); } }, 'Take off')))), ...(this.sel && s.inv.includes(this.sel) ? [this.detail(null, box)] : [])];
  }
  private row(i: Item, from: Container | null) {
    const s = this.s, d = def(i), held = s.hand === i, n = E('div', { class: 'it' + (this.sel === i ? ' sel' : '') + (held ? ' held' : ''), role: 'button', tabindex: 0 }, E('img', { src: iconURL(i.id), alt: '', draggable: false }), E('div', { class: 'nm' }, label(i) + (i.n > 1 ? ` ×${i.n}` : ''), E('small', {}, held ? 'In hand' : i.u !== undefined && d.uses! > 1 ? `${i.u} of ${d.uses} left` : d.weapon?.gun ? `${i.a ?? 0} of ${d.weapon.gun.mag} loaded` : `${kg(weigh(i))} kg`)), ...(i.c !== undefined ? [E('i', { class: 'cond', style: `--c:${i.c}`, title: `Condition ${Math.round(i.c * 100)}%` })] : []), E('button', { class: 'mv', 'aria-label': from ? `Take ${d.name}` : `Move ${d.name}`, onclick: (e: Event) => { e.stopPropagation(); this.move(i, from); } }, from ? 'Take' : this.canPut ? 'Put' : 'Drop'));
    n.addEventListener('click', () => { if (this.dragging) return; this.blip(); this.sel = this.sel === i ? null : i; this.tick(true); }); this.drag(n, i, from); return n;
  }
  private move(i: Item, from: Container | null) { const s = this.s; if (from) s.grab(from, i); else { const b = s.near().find(c => c.id === this.cur); if (b) s.stow(b, i); else { s.drop(i); this.cur = ''; } } if (this.sel === i) this.sel = null; this.tick(true); }
  /** Sideways drags carry the item; vertical ones scroll the list. */
  private drag(n: HTMLElement, i: Item, from: Container | null) {
    let x0 = 0, y0 = 0, id = -1; n.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('button')) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; });
    n.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (!this.dragging && Math.abs(e.clientX - x0) > 14 && Math.abs(e.clientX - x0) > Math.abs(e.clientY - y0) * 1.2) { this.dragging = true; try { n.setPointerCapture(id); } catch { /* synthetic */ } this.ghost = E('img', { id: 'ghost', src: iconURL(i.id), alt: '' }); this.root.append(this.ghost); n.classList.add('lift'); } if (this.dragging && this.ghost) { this.ghost.style.transform = `translate(${e.clientX - 32}px,${e.clientY - 32}px)`; const z = this.zone(e.clientX, e.clientY); this.el?.setAttribute('data-over', z); } });
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; if (!this.dragging) return; const z = this.zone(e.clientX, e.clientY); this.ghost?.remove(); this.ghost = null; this.el?.removeAttribute('data-over'); n.classList.remove('lift'); if (e.type === 'pointerup') { const s = this.s; if (from && z === 'mine') s.grab(from, i); else if (!from && z === 'there') { this.dragging = false; this.move(i, null); return; } else if (z === 'ground') { if (from) { if (s.grab(from, i)) { const mine = s.inv.find(q => q === i) ?? s.inv.find(q => q.id === i.id); if (mine) s.drop(mine, Math.min(i.n || 1, mine.n)); } } else s.drop(i); } } setTimeout(() => { this.dragging = false; this.tick(true); }, 0); };
    n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
  }
  private zone(x: number, y: number): 'mine' | 'there' | 'ground' { const hit = (q: string) => { const r = this.el?.querySelector(q)?.getBoundingClientRect(); return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }; return hit('.mine') ? 'mine' : hit('.there') ? 'there' : 'ground'; }
  private detail(from: Container | null, box?: Container | null): HTMLElement {
    const i = this.sel, s = this.s; if (!i || (from && !s.peek(from).includes(i))) return E('div', { class: 'det off' }); const d = def(i), v = from ? [{ label: 'Take', run: () => void s.grab(from, i) }] : s.verbs(i), split = i.n > 1 && (from || box);
    return E('div', { class: 'det' }, E('p', {}, d.desc), E('div', { class: 'vb' }, ...v.map((q, k) => E('button', { class: 'btn' + (k ? '' : ' y'), onclick: () => { this.blip(); q.run(); this.tick(true); } }, q.label)), ...(split ? [E('button', { class: 'btn', onclick: () => { if (from) s.grab(from, i, Math.ceil(i.n / 2)); else s.stow(box!, i, Math.ceil(i.n / 2)); this.tick(true); } }, from ? 'Take half' : 'Put half')] : []), ...(from ? [] : [E('button', { class: 'btn', onclick: () => { s.drop(i); this.sel = null; this.tick(true); } }, 'Drop')])));
  }
  private bodyView() {
    const s = this.s, b = s.body.s, by = (p: number) => b.injuries.filter(i => i.part === p), col = (p: number) => { const l = by(p); if (!l.length) return '#5c6152'; if (l.some(i => !i.band && i.bleed > .05)) return '#c4442e'; if (l.some(i => i.kind === 'bite')) return '#9c3a58'; return l.every(i => i.band) ? '#d8cfb4' : '#c07a34'; };
    const svg = `<svg viewBox="0 0 60 112" role="img" aria-label="Body diagram">${FIG.map(([x, y, w, h], p) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${p === 0 ? 5 : 2}" fill="${col(p)}"/>`).join('')}</svg>`;
    const bar = (n: string, v: number, bad: boolean) => E('div', { class: 'need' + (bad ? ' bad' : '') }, E('span', {}, n), E('i', { style: `--c:${Math.max(0, Math.min(1, v))}` }));
    const wound = (i: Injury) => { const st = [i.band ? 'bandaged' : i.bleed > .05 ? 'bleeding' : 'open', ...(i.fester > .15 ? ['festering'] : i.clean ? ['clean'] : [])].join(', '), cure = s.inv.find(q => def(q).med === 'bandage'), wash = s.inv.find(q => def(q).med === 'disinfect'); return E('div', { class: 'wd' }, E('div', {}, `${WOUND_NAME[i.kind]}, ${PARTS[i.part].toLowerCase()}`, E('small', {}, st)), ...(!i.band && cure ? [E('button', { class: 'btn y', onclick: () => { s.treat(i, cure); } }, 'Bandage')] : []), ...(!i.clean && wash ? [E('button', { class: 'btn', onclick: () => { s.treat(i, wash); } }, 'Clean')] : [])); };
    return E('div', { class: 'list body2' }, E('div', { class: 'fig', html: svg }), E('div', { class: 'needs' }, bar('Health', b.hp / 100, b.hp < 40), bar('Stamina', b.stamina / 100, b.stamina < 20), bar('Food', 1 - b.hunger, b.hunger > .65), bar('Water', 1 - b.thirst, b.thirst > .65), bar('Rest', 1 - b.tired, b.tired > .75), bar('Warmth', 1 - b.cold, b.cold > .5), bar('Dry', 1 - b.wet, b.wet > .6), bar('Mood', b.joy, b.joy < .25)), E('p', { class: 'air' }, this.airText()), E('div', { class: 'wds' }, ...(b.injuries.length ? b.injuries.map(wound) : [E('p', { class: 'none' }, 'No injuries')]), ...(b.injuries.some(i => !i.band) && !s.inv.some(q => def(q).med === 'bandage') ? [E('p', { class: 'none' }, 'Rip up a sheet or shirt to make bandages')] : [])));
  }
  private airText() { const a = this.s.air, f = Math.round(a.temp * 1.8 + 32); return `${a.inside ? 'Indoors' : a.rain > .1 ? 'Out in the rain' : 'Outdoors'}, ${f}°F${a.fire ? ', by a fire' : ''}`; }
  private skillView() {
    const k = this.s.skills, w = k.who; return E('div', { class: 'list' }, E('p', { class: 'who' }, E('b', {}, k.job.name), w.traits.length ? w.traits.map(t => TRAITS[t]?.name ?? '').join(', ') : 'No traits'),
      ...SKILL_IDS.map(q => { const l = k.lv(q); return E('div', { class: 'sk' }, E('div', {}, SKILLS[q][0], E('small', {}, k.booked(q) ? 'Learning faster from a book' : SKILLS[q][1])), E('span', { class: 'pips', 'aria-label': `Level ${l} of ${MAX_LEVEL}` }, ...Array.from({ length: MAX_LEVEL }, (_, i) => E('i', { style: `--c:${i < l ? 1 : i === l ? k.progress(q).toFixed(2) : 0}` }))), E('b', {}, String(l))); }));
  }
  /** Everything that can be made, grouped, with what is possible now listed first in each group. */
  private makeView() {
    const m = this.s.make, G = ['Building', 'Cooking', 'Weapons', 'Medical', 'Useful', 'Nearby'], g = this.group || (this.group = 'Building'), pieces = m.nearPieces(), built = m.nearBuilt();
    const chips = E('div', { class: 'chips' }, ...G.map(n => E('button', { class: n === g ? 'on' : '', onclick: () => { this.blip(); this.group = n; this.pick = null; this.el!.querySelector('.mine .list')!.scrollTop = 0; this.tick(true); } }, n)));
    const row = (id: string, name: string, why: string, on: boolean, f: () => void) => E('button', { class: 'it mk' + (on ? ' sel' : '') + (why ? ' no' : ''), onclick: () => { this.blip(); f(); this.tick(true); } }, E('img', { src: iconURL(id), alt: '' }), E('div', { class: 'nm' }, name, E('small', {}, why || 'Ready to make')));
    let rows: Node[];
    if (g === 'Building') rows = PLANS_.map(p => row(p.id, p.name, m.blockPlan(p), !!this.pick && 'p' in this.pick && this.pick.p === p, () => (this.pick = { p })));
    else if (g === 'Nearby') rows = [...built.map(q => E('div', { class: 'near' }, E('div', { class: 'nm' }, PLAN[q.kind].name, E('small', {}, q.hp < q.max ? `Damaged, ${Math.round(q.hp / q.max * 100)}%` : 'Sound')), ...(q.hp < q.max * .95 && PLAN[q.kind].need.length ? [this.quick('Repair', () => m.mend(q))] : []), ...(q.lit ? [this.quick('Put out', () => m.douse(q))] : []), this.quick('Take down', () => m.takeDown(q)))), ...pieces.map(p => E('div', { class: 'near' }, E('div', { class: 'nm' }, pieceName(p.kind), E('small', {}, SALVAGE[p.kind] ? SALVAGE[p.kind][0] > 1 ? `Up to ${SALVAGE[p.kind][0]} planks` : 'One plank' : 'No use as wood')), ...(FIXED.has(p.kind) ? [] : [this.quick('Move', () => m.lift(p))]), ...(SALVAGE[p.kind] ? [this.quick('Take apart', () => m.salvage(p))] : []))), ...(pieces.length + built.length ? [] : [E('p', { class: 'none' }, 'Stand next to furniture or something you built to move it, mend it or take it apart.')])];
    else rows = RECIPES.filter(r => r.group === g).map(r => row(r.out[0], r.name, m.block(r), !!this.pick && 'r' in this.pick && this.pick.r === r, () => (this.pick = { r })));
    return E('div', { class: 'mkw' }, chips, E('div', { class: 'list' }, ...rows));
  }
  /** A button that starts work and gets the bag out of the way. */
  private quick(t: string, f: () => void) { return E('button', { class: 'btn', onclick: () => { this.blip(); this.close(); f(); } }, t); }
  private planView(): HTMLElement {
    const s = this.s, m = s.make, k = this.pick, x = E('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.close() }, '×'); if (!k) return E('section', { class: 'pane there' }, E('header', {}, E('h4', {}, this.group === 'Nearby' ? 'What is around you' : 'Pick something to make'), x), E('p', { class: 'none', style: 'align-self:start' }, this.group === 'Nearby' ? 'Taking furniture apart gives planks and nails. It is loud work.' : 'Materials count from your bag and from anything you have already opened within reach.'));
    const d = 'r' in k ? k.r : k.p, plan = 'p' in k ? k.p : null, rec = 'r' in k ? k.r : null, why = plan ? m.blockPlan(plan) : m.block(rec!), line = (t: string, ok: boolean, n = '') => E('li', { class: ok ? 'ok' : 'no' }, t, ...(n ? [E('b', {}, n)] : [])), sk = plan ? (plan.skill ? ['carpentry', plan.skill] as const : null) : rec!.skill ?? null;
    return E('section', { class: 'pane there', 'aria-label': d.name }, E('header', {}, E('h4', {}, d.name), x), E('div', { class: 'list plan' }, ...(d.about ? [E('p', {}, d.about)] : rec ? [E('p', {}, def({ id: rec.out[0], n: 1 }).desc)] : []), E('ul', {}, ...m.needs(d.use).map(q => line(q.label, q.have >= q.want, `${Math.min(q.have, 99)} / ${q.want}`)), ...m.toolNeeds(d.need).map(q => line(q.label, q.ok, q.ok ? 'have it' : 'tool')), ...(rec?.heat ? [line('Stove or lit fire', m.heat, m.heat ? 'in reach' : '')] : []), ...(sk ? [line(`${SKILLS[sk[0]][0]} ${sk[1]}`, s.skills.lv(sk[0]) >= sk[1], `you: ${s.skills.lv(sk[0])}`)] : []))),
      E('footer', {}, E('button', { class: 'btn' + (why ? '' : ' y'), disabled: !!why || !!s.task, onclick: () => { this.blip(); if (plan) { this.close(); m.startPlan(plan); } else { m.craft(rec!); this.tick(true); } } }, why || (plan ? 'Choose a spot' : s.task ? 'Working' : rec!.out[1] > 1 ? `Make ${rec!.out[1]}` : 'Make'))));
  }
}
