import { CROSS, DRIVES, LOTS, ROAD, WORLD_D, WORLD_W } from '../data/neighborhood';
import { World } from '../world/world';
import type { Session } from '../game/session';
import { E } from './dom';
import { ICON } from './icons';
const PAPER = '#cbbd96', INK = '#2c2a20', ROADC = '#efe6c8', LOT = '#ddd1ab', WOOD = '#a3a878', GRASS = '#bfb98c';
const SHOP: Record<string, string> = { t1: 'Gas', t2: 'Market', t3: 'Hardware', t4: 'Sheriff', t5: 'Clinic', t6: 'Diner', t7: 'Fire' };
/** A road map the survivor draws as they go. Places nobody has walked past stay blank paper. */
export class MapUI {
  el: HTMLElement | null = null; private base: HTMLCanvasElement | null = null; private key = ''; private t = 0; private s: Session | null = null; private cv!: HTMLCanvasElement;
  constructor(private root: HTMLElement, private onClose: () => void) {}
  get open() { return !!this.el; }
  show(s: Session) { this.close(); this.s = s; this.cv = E('canvas', { 'aria-label': 'Map of the places you have seen' }); this.el = E('div', { id: 'map' }, this.cv, E('button', { class: 'x', 'aria-label': 'Close map', html: ICON.cancel, onclick: () => this.close() })); this.el.addEventListener('pointerdown', e => { e.stopPropagation(); }); this.root.append(this.el); this.key = ''; this.t = 0; this.tick(); }
  close() { if (!this.el) return; this.el.remove(); this.el = null; this.onClose(); }
  /** Ground, woods and streets never change, so they are painted once at 4 px per meter and scaled. */
  private ground(): HTMLCanvasElement {
    if (this.base) return this.base; const c = document.createElement('canvas'), k = 4; c.width = WORLD_W * k; c.height = WORLD_D * k; const g = c.getContext('2d')!; g.fillStyle = GRASS; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = WOOD; for (let z = 0; z < WORLD_D; z++) for (let x = 0; x < WORLD_W; x++) if (World.forestness(x + .5, z + .5) > 0) g.fillRect(x * k, z * k, k, k); g.fillStyle = '#8b9268'; for (let i = 0; i < 2600; i++) { const x = (i * 7919) % (WORLD_W * 10) / 10, z = (i * 104729) % (WORLD_D * 10) / 10; if (World.forestness(x, z) > 0) { g.beginPath(); g.arc(x * k, z * k, 3.4, 0, 7); g.fill(); } }
    const box = (x0: number, z0: number, x1: number, z1: number) => g.fillRect(x0 * k, z0 * k, (x1 - x0) * k, (z1 - z0) * k); g.fillStyle = LOT; for (const l of LOTS) box(l[0], l[1], l[2], l[3]); for (const d of DRIVES) box(d[0], d[1], d[2], d[3]);
    g.fillStyle = INK; box(0, ROAD.z0 - .3, WORLD_W, ROAD.z1 + .3); box(CROSS.x0 - .3, 0, CROSS.x1 + .3, WORLD_D); g.fillStyle = ROADC; box(0, ROAD.z0, WORLD_W, ROAD.z1); box(CROSS.x0, 0, CROSS.x1, WORLD_D); return (this.base = c);
  }
  tick() {
    const s = this.s; if (!this.el || !s || performance.now() - this.t < 200) return; this.t = performance.now(); const p = s.player, w = s.world, W = innerWidth, H = innerHeight, q = Math.min(3, devicePixelRatio || 1), k = Math.min((W - 34) / WORLD_W, (H - 34) / WORLD_D) * q, key = `${p.x.toFixed(1)},${p.z.toFixed(1)},${p.yaw.toFixed(1)},${W},${H},${w.garage.list.map(v => (v.x + v.z) | 0).join()}`; if (key === this.key) return; this.key = key;
    const c = this.cv, g = (c.width = Math.round(WORLD_W * k), c.height = Math.round(WORLD_D * k), c.style.width = `${WORLD_W * k / q}px`, c.style.height = `${WORLD_D * k / q}px`, c.getContext('2d')!), C = 8, X = (n: number) => n * k;
    g.imageSmoothingEnabled = true; g.drawImage(this.ground(), 0, 0, c.width, c.height); g.lineJoin = 'round'; const font = (px: number) => `700 ${Math.round(px * q)}px RC, "Roboto Condensed", sans-serif`;
    for (const b of w.buildings) { const { x, z } = b.def; g.fillStyle = b.def.id[0] === 't' ? '#8a4a38' : '#6d6550'; g.strokeStyle = INK; g.lineWidth = q; g.fillRect(X(x), X(z), X(b.W), X(b.D)); g.strokeRect(X(x), X(z), X(b.W), X(b.D)); }
    for (const v of w.garage.list) if (v.moved && v !== s.drive.car) { g.save(); g.translate(X(v.x), X(v.z)); g.rotate(-v.yaw); g.fillStyle = '#24507a'; g.fillRect(-X(1), -X(2.3), X(2), X(4.6)); g.restore(); }
    for (const o of w.built.list) if (['crate', 'campfire', 'bedroll', 'plot', 'generator'].includes(o.kind)) { g.fillStyle = o.kind === 'plot' ? '#55702c' : '#24507a'; g.fillRect(X(o.x) - 2 * q, X(o.z) - 2 * q, 4 * q, 4 * q); }
    // unseen country
    g.fillStyle = PAPER; for (let j = 0; j * C < WORLD_D; j++) for (let i = 0; i * C < WORLD_W; i++) if (!s.county.known(i * C + 1, j * C + 1)) g.fillRect(Math.floor(X(i * C)), Math.floor(X(j * C)), Math.ceil(X(C)) + 1, Math.ceil(X(C)) + 1);
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (const b of w.buildings) { const x = b.def.x + b.W / 2, z = b.def.z + b.D / 2; if (!s.county.known(x, z)) continue; const t = SHOP[b.def.id] ?? (b.def.address.match(/^\d+/)?.[0] ?? ''); g.font = font(12); g.lineWidth = 3 * q; g.strokeStyle = 'rgba(44,42,32,.85)'; g.strokeText(t, X(x), X(z)); g.fillStyle = '#f4ecd2'; g.fillText(t, X(x), X(z)); }
    g.fillStyle = INK; g.font = font(11); if (s.county.known(40, 37)) g.fillText('ORCHARD LANE', X(40), X(37.5)); if (s.county.known(85, 20)) { g.save(); g.translate(X(85.5), X(17)); g.rotate(-Math.PI / 2); g.fillText('COUNTY RD 9', 0, 0); g.restore(); } if (s.county.known(120, 37)) g.fillText('MAIN STREET', X(132), X(37.5));
    g.save(); g.translate(X(p.x), X(p.z)); g.rotate(-p.yaw); g.fillStyle = '#c02c1c'; g.strokeStyle = '#fff4dc'; g.lineWidth = 1.5 * q; g.beginPath(); g.moveTo(0, 9 * q); g.lineTo(6 * q, -6 * q); g.lineTo(0, -2.5 * q); g.lineTo(-6 * q, -6 * q); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
