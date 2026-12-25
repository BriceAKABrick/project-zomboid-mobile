import type { PlayerState } from '../entities/player';
import type { WorldState } from '../world/world';
import type { TimeState } from '../world/sky';
import type { SessionSave } from '../game/session';

export const SAVE_VERSION = 4;
export interface SaveGame { version: number; slot: number; created: number; updated: number; played: number; seed: number; dayLength: number; zoom: number; player: PlayerState; world: WorldState; time: TimeState; cloud: number; rain: number; fog: number; /** null in saves from before the dead arrived */ session: SessionSave | null }
/** migrations[n] upgrades a version-n save to version n+1. Never edit an old one; add the next. */
const migrations: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // 0.1 saves have no body, belongings or zombies. The game rolls a fresh start around the survivor when it sees null.
  1: s => ({ ...s, session: null }),
  // 0.2 survivors had no trade, skills or crafting. They carry on as unemployed with average strength; furniture stands where it always did.
  2: s => ({ ...s, world: { ...(s.world as object), furn: {}, built: [] }, session: s.session ? { ...(s.session as object), people: { who: { job: 'none', traits: [] }, xp: {}, read: [] }, picked: {} } : null }),
  // 0.3 worlds had scenery for cars, endless power and no Main Street. The game sees that `county` and `cars` are missing and starts them from today; autumn goes on where it was.
  3: s => ({ ...s, time: { ...(s.time as object), start: 281, snow: 0 } }),
};
export function migrate(raw: Record<string, unknown>): SaveGame | null {
  let s = raw, v = Number(s.version); if (!Number.isInteger(v) || v < 1 || v > SAVE_VERSION) return null;
  while (v < SAVE_VERSION) { const m = migrations[v]; if (!m) return null; s = m(s); v++; s.version = v; }
  return s as unknown as SaveGame;
}

/** IndexedDB with an in-memory fallback so private browsing still plays (it just cannot persist). */
export class Store {
  persistent = true; private db: IDBDatabase | null = null; private mem = new Map<string, unknown>();
  async open() {
    try {
      this.db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('dead-county', 1); r.onupgradeneeded = () => { r.result.createObjectStore('saves'); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); setTimeout(() => no(new Error('timeout')), 4000); });
      this.db.onversionchange = () => this.db?.close();
    } catch { this.persistent = false; }
  }
  private tx<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((ok, no) => { const t = this.db!.transaction(store, mode), r = f(t.objectStore(store)); let v: T; r.onsuccess = () => (v = r.result); t.oncomplete = () => ok(v); t.onerror = t.onabort = () => no(t.error); });
  }
  async get<T>(store: 'saves' | 'kv', key: string): Promise<T | undefined> { if (!this.db) return this.mem.get(store + key) as T; return this.tx(store, 'readonly', s => s.get(key)) as Promise<T>; }
  async put(store: 'saves' | 'kv', key: string, v: unknown) { if (!this.db) { this.mem.set(store + key, structuredClone(v)); return; } await this.tx(store, 'readwrite', s => s.put(v, key)); }
  async del(store: 'saves' | 'kv', key: string) { if (!this.db) { this.mem.delete(store + key); return; } await this.tx(store, 'readwrite', s => s.delete(key)); }
  async slots(): Promise<(SaveGame | null)[]> { return Promise.all([1, 2, 3].map(async n => { const r = await this.get<Record<string, unknown>>('saves', String(n)); return r ? migrate(r) : null; })); }
}
