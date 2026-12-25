import { ITEMS, ITEM_IDS } from '../data/items';
import { PLAN } from '../data/craft';
import { Tex, hex } from './textures';
/** Item pixel icons: rasterised from the drawing programs in data/items.ts, then lit from the top left and outlined. */
const S = 24, cache = new Map<string, Uint8ClampedArray>();
export function iconPixels(id: string): Uint8ClampedArray {
  const hit = cache.get(id); if (hit) return hit;
  const d = new Uint8ClampedArray(S * S * 4), put = (x: number, y: number, c: number[]) => { x |= 0; y |= 0; if (x < 1 || y < 1 || x > 22 || y > 22) return; const i = (y * S + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
  for (const op of (ITEMS[id] ?? PLAN[id]).icon.split('|')) {
    const p = op.split(' '), c = hex(parseInt(p[p.length - 1], 16)), n = p.slice(1, -1).map(Number);
    if (p[0] === 'r') for (let y = 0; y < n[3]; y++) for (let x = 0; x < n[2]; x++) put(n[0] + x, n[1] + y, c);
    if (p[0] === 'e') for (let y = -n[3]; y <= n[3]; y++) for (let x = -n[2]; x <= n[2]; x++) if ((x / (n[2] + .4)) ** 2 + (y / (n[3] + .4)) ** 2 <= 1) put(n[0] + x, n[1] + y, c);
    if (p[0] === 'l') { const L = Math.max(Math.abs(n[2] - n[0]), Math.abs(n[3] - n[1])) * 2, w = n[4]; for (let i = 0; i <= L; i++) { const x = n[0] + (n[2] - n[0]) * i / L, y = n[1] + (n[3] - n[1]) * i / L; for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (w < 4 || (a + b > 0 && a + b < 2 * w - 2)) put(x - w / 2 + a + .5, y - w / 2 + b + .5, c); } }
  }
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && d[(y * S + x) * 4 + 3] > 0, src = d.slice(), was = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && src[(y * S + x) * 4 + 3] > 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (was(x, y)) { const k = (!was(x - 1, y) || !was(x, y - 1) ? 1.24 : !was(x + 1, y) || !was(x, y + 1) ? .72 : 1) * (.96 + ((x * 7 + y * 13) % 5) * .02); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } else if (was(x - 1, y) || was(x + 1, y) || was(x, y - 1) || was(x, y + 1)) { d[i] = 20; d[i + 1] = 18; d[i + 2] = 15; d[i + 3] = 255; } } void on;
  cache.set(id, d); return d;
}
const urls = new Map<string, string>();
export function iconURL(id: string): string { let u = urls.get(id); if (!u) { const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(iconPixels(id)), S, S), 0, 0); u = c.toDataURL(); urls.set(id, u); } return u; }
/** 25 icons per 128px layer, so dropped items lie in the world with the same art. */
export const iconSlot = (id: string) => { const i = ITEM_IDS.indexOf(id); return { page: (i / 25) | 0, x: (i % 25 % 5) * 25, y: ((i % 25 / 5) | 0) * 25 }; };
export function iconPage(page: number): Tex { const t = new Tex(false); ITEM_IDS.forEach(id => { const s = iconSlot(id); if (s.page !== page) return; const d = iconPixels(id); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (d[i + 3]) t.px(s.x + x, s.y + y, [d[i], d[i + 1], d[i + 2]]); } }); return t; }
