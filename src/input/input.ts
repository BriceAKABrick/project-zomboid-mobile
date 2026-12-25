import { clamp } from '../core/math';
export interface InputHost { zoomBy(k: number): void; tap(x: number, y: number): void; key(k: string): void; stickView(on: boolean, cx: number, cy: number, dx: number, dy: number): void; active(): boolean; touched(): void; mouse(button: number, down: boolean, x: number, y: number): void }

/** Floating thumb-stick on the left, pinch anywhere, tap on the world, plus keyboard and mouse. */
export class Input {
  x = 0; y = 0; private keys = new Set<string>(); private pts = new Map<number, { x: number; y: number; x0: number; y0: number; t: number; moved: boolean }>(); private stick: number | null = null; private pinch = 0; shift = false;
  constructor(el: HTMLElement, private h: InputHost) {
    el.addEventListener('pointerdown', e => {
      if (!h.active()) return; if (e.pointerType !== 'mouse') h.touched(); e.preventDefault(); if (e.pointerType === 'mouse') { h.mouse(e.button, true, e.clientX, e.clientY); return; }
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture */ }
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false });
      const engaged = this.stick !== null && this.pts.get(this.stick)?.moved;
      if (this.pts.size === 2 && !engaged) { this.drop(); this.pinch = this.span(); }
      else if (e.pointerType !== 'mouse' && this.stick === null && e.clientX < innerWidth * .46 && !this.pinch) { this.stick = e.pointerId; h.stickView(true, e.clientX, e.clientY, 0, 0); }
    });
    el.addEventListener('pointermove', e => {
      const p = this.pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (Math.hypot(p.x - p.x0, p.y - p.y0) > 9) p.moved = true;
      if (this.pinch && this.pts.size >= 2) { const s = this.span(); if (s > 10) { h.zoomBy(s / this.pinch); this.pinch = s; } return; }
      if (e.pointerId === this.stick) {
        let dx = p.x - p.x0, dy = p.y - p.y0; const l = Math.hypot(dx, dy), R = 48;
        if (l > R * 1.7) { const k = (l - R * 1.7) / l; p.x0 += dx * k; p.y0 += dy * k; dx = p.x - p.x0; dy = p.y - p.y0; } // the base trails a runaway thumb
        const m = Math.min(1, Math.hypot(dx, dy) / R), a = Math.atan2(dy, dx); this.x = Math.cos(a) * m; this.y = -Math.sin(a) * m; h.stickView(true, p.x0, p.y0, Math.cos(a) * m * R, Math.sin(a) * m * R);
      }
    });
    el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && e.buttons && h.active()) h.mouse(-1, true, e.clientX, e.clientY); });
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') { h.mouse(e.button, false, e.clientX, e.clientY); return; }
      const p = this.pts.get(e.pointerId); if (!p) return; this.pts.delete(e.pointerId);
      if (e.pointerId === this.stick) this.drop(); if (this.pts.size < 2) { const was = this.pinch; this.pinch = 0; if (was) return; }
      if (e.type === 'pointerup' && !p.moved && performance.now() - p.t < 300 && h.active()) h.tap(p.x, p.y);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { if (h.active()) { e.preventDefault(); h.zoomBy(Math.exp(-e.deltaY * .0012)); } }, { passive: false });
    addEventListener('keydown', e => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; const k = e.key.toLowerCase(); this.shift = e.shiftKey; if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k) && h.active()) e.preventDefault(); if (!e.repeat) h.key(k); this.keys.add(k); });
    addEventListener('keyup', e => { this.shift = e.shiftKey; this.keys.delete(e.key.toLowerCase()); });
    addEventListener('blur', () => this.reset());
    for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
  }
  private span() { const [a, b] = [...this.pts.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
  private drop() { this.stick = null; this.x = this.y = 0; this.h.stickView(false, 0, 0, 0, 0); }
  reset() { this.keys.clear(); this.pts.clear(); this.pinch = 0; this.shift = false; this.drop(); }
  get keyboard() { return this.keys.size > 0; }
  /** Combined stick/keys vector in screen space, y up. */
  vector(): [number, number] {
    const k = (...n: string[]) => (n.some(q => this.keys.has(q)) ? 1 : 0), x = this.x + k('d', 'arrowright') - k('a', 'arrowleft'), y = this.y + k('w', 'arrowup') - k('s', 'arrowdown'), l = Math.hypot(x, y);
    return l > 1 ? [x / l, y / l] : [clamp(x, -1, 1), clamp(y, -1, 1)];
  }
}
