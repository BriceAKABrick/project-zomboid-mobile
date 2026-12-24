import { Renderer, type FrameInput } from './render/renderer';
import { Mesh } from './render/gl';
import { screenToWorldDir, viewX, viewY } from './render/camera';
import { World } from './world/world';
import { Environment, WEATHER_NAMES } from './world/sky';
import { Player } from './entities/player';
import { Input } from './input/input';
import { DEFAULTS, UI, type Host, type Settings } from './ui/ui';
import { SAVE_VERSION, Store, type SaveGame } from './save/save';
import { Sound } from './audio/audio';
import { actionsNear, type Act } from './world/interact';
import { DEFAULT_LOOK, humanMesh, humanTexture, randomLook, type Appearance } from './art/human';
import { L } from './data/layers';
import { SPAWN } from './data/neighborhood';
import { clamp, damp } from './core/math';

const SEED = 1993;
type Mode = 'title' | 'creator' | 'play' | 'paused';

class Game implements Host {
  settings: Settings = structuredClone(DEFAULTS); store = new Store(); sound = new Sound(); env = new Environment(SEED);
  mode: Mode = 'title'; player = new Player(); world!: World; r!: Renderer; ui: UI; input: Input;
  private body!: Mesh; private cam = { x: 20, y: 1, z: 36, ppm: 34 }; private zoom = 38; private slot = 1; private created = 0; private played = 0; private saveT = 0; private time = 0; private last = 0; private acts: Act[] = []; private place = ''; private fade = 0; private look0: Appearance = { ...DEFAULT_LOOK }; private visKey = ''; private inside = 0; private fpsAcc = 0; private fpsN = 0; private slow = 0; private sight = 0; private saving = false; private look: [number, number] = [0, 0]; private stop = 0; dirty = false; frames = 0;

  constructor() {
    this.ui = new UI(this);
    this.input = new Input(document.getElementById('view')!, { active: () => this.mode === 'play', zoomBy: k => { this.zoom = clamp(this.zoom * k, 22, 84); }, tap: (x, y) => this.tap(x, y), key: k => this.key(k), stickView: (...a) => this.ui.stickView(...a), touched: () => this.ui.touch(true) });
    this.ui.touch(matchMedia('(pointer:coarse)').matches);
  }
  async start() {
    const canvas = document.getElementById('view') as HTMLCanvasElement;
    try { this.r = new Renderer(canvas); this.world = new World(this.r.gl, SEED); } catch (e) { console.error(e); this.ui.fatal(`This device could not set up the 3D view. ${(e as Error).message}`); return; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); void this.save().finally(() => location.reload()); });
    this.body = new Mesh(this.r.gl, undefined, true); await this.store.open();
    const s = await this.store.get<Settings>('kv', 'settings').catch(() => undefined); if (s) this.settings = { ...structuredClone(DEFAULTS), ...s }; this.applySettings(false);
    this.env.onThunder = d => this.sound.thunder(d); this.player.onStep = (sf, l) => this.sound.step(sf, l);
    this.toTitle(); addEventListener('resize', () => this.resize()); this.resize();
    addEventListener('pointerdown', () => this.sound.unlock()); addEventListener('keydown', () => this.sound.unlock());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.input.reset(); void this.save(); this.sound.suspend(true); } else { this.last = 0; this.sound.suspend(false); } });
    addEventListener('pagehide', () => void this.save());
    if (new URLSearchParams(location.search).has('manual')) return; // test harness steps frames itself
    const loop = (t: number) => { requestAnimationFrame(loop); const dt = this.last ? (t - this.last) / 1000 : .016; this.last = t; this.perf(dt); this.frame(Math.min(.05, dt)); }; requestAnimationFrame(loop);
  }
  private resize() { this.r.resize(innerWidth, innerHeight, Math.min(4, devicePixelRatio || 1)); }
  applySettings(save = true) { const s = this.settings; this.sound.setVolume(s.volume); if (this.r) { this.r.pixel = s.pixel; if (s.quality !== 'auto') this.r.quality = s.quality; else if (save && this.slow < 1) this.r.quality = 'high'; this.resize(); } this.ui.layout(); if (save) void this.store.put('kv', 'settings', s).catch(() => {}); }
  private perf(dt: number) {
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc < 1) return; const f = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; this.ui.fps(this.settings.fps ? `${Math.round(f)} fps, ${this.r.w}×${this.r.h}, ${this.r.stats.draws} draws, ${Math.round(this.r.stats.tris / 1000)}k tris` : '');
    if (this.settings.quality !== 'auto' || this.mode !== 'play' || document.hidden) return; this.stop = f < 44 ? this.stop + 1 : 0; if (this.stop >= 4) { this.stop = 0; this.slow++; this.r.quality = this.r.quality === 'high' ? 'medium' : 'low'; }
  }

  // ---------------------------------------------------------------- flow
  private toTitle() { this.mode = 'title'; this.fade = 0; this.env.s = { minutes: 17.55 * 60, weather: 'clear', next: 1e9, wet: .35, roll: 0 }; this.env.snap(); this.env.fog = .16; this.world.restore(null); this.time = 0; void this.ui.title(); }
  openCreator(slot: number) { this.slot = slot; this.mode = 'creator'; this.fade = 0; this.env.s = { minutes: 16.4 * 60, weather: 'clear', next: 1e9, wet: .1, roll: 0 }; this.env.snap(); this.world.restore(null); this.look0 = { ...DEFAULT_LOOK }; Object.assign(this.player, { x: 30.6, z: 40, yaw: .95, sneak: false, run: false, torch: false }); this.player.y = -.1; this.look_(this.look0); this.ui.creator(this.look0); }
  private look_(a: Appearance) { this.player.look = { ...a }; this.player.anim.setBody(a.sex); this.body.set(humanMesh(a)); this.r.setLayer(L.human, humanTexture(a)); }
  randomLook() { return randomLook(Math.random); }
  setLook(a: Appearance) { this.look_(a); }
  spin(d: number) { this.player.yaw += d; }
  begin(name: string, dayLength: number) {
    this.world.restore(null); this.env = Object.assign(new Environment(SEED + Date.now() % 9973), { onThunder: (d: number) => this.sound.thunder(d) }); this.env.dayLengthMin = dayLength; this.env.snap(); const b = this.world.buildings.find(q => q.def.id === SPAWN.house)!;
    this.player.load({ name, look: this.look0, x: b.wx(SPAWN.x), z: b.wz(SPAWN.z), yaw: SPAWN.yaw * Math.PI / 180, torch: false, sneak: false }); this.player.y = this.world.col.height(this.player.x, this.player.z); this.created = Date.now(); this.played = 0; this.zoom = 40; this.enter(); void this.save(true);
    this.ui.intro(['October 9.', 'The sirens stopped sometime this morning.']); this.fullscreen();
  }
  load(slot: number) {
    void this.store.slots().then(s => { const g = s[slot - 1]; if (!g) return; this.slot = slot; this.world.restore(g.world); this.env = Object.assign(new Environment(g.seed), { onThunder: (d: number) => this.sound.thunder(d) }); this.env.s = { ...g.time }; this.env.dayLengthMin = g.dayLength; this.env.cloud = g.cloud; this.env.rain = g.rain; this.env.fog = g.fog; this.player.load(g.player); this.player.y = this.world.col.height(g.player.x, g.player.z); this.look_(g.player.look); this.created = g.created; this.played = g.played; this.zoom = g.zoom; this.enter(); this.fullscreen(); });
  }
  private enter() { this.mode = 'play'; this.fade = 0; this.saveT = 0; this.place = ''; this.visKey = ''; this.input.reset(); this.cam.x = this.player.x; this.cam.z = this.player.z; this.cam.y = this.player.y + .9; this.cam.ppm = this.zoom; this.ui.closeScreen(); this.ui.play(true); }
  private fullscreen() { if (!matchMedia('(pointer:coarse)').matches || document.fullscreenElement) return; const o = screen.orientation as ScreenOrientation & { lock?: (s: string) => Promise<void> }; void document.documentElement.requestFullscreen?.().then(() => o?.lock?.('landscape')).catch(() => {}); }
  pause() { if (this.mode !== 'play') return; this.mode = 'paused'; this.input.reset(); void this.save(true); this.ui.play(false); this.ui.pauseMenu(`${this.player.name}, day ${this.env.day}, ${this.env.clock()}. Progress saved.`); }
  resume() { this.mode = 'play'; this.last = 0; this.ui.closeScreen(); this.ui.play(true); }
  quit() { void this.save(true).then(() => this.toTitle()); }
  slots() { return this.store.slots(); }
  deleteSave(n: number) { return this.store.del('saves', String(n)); }
  persistent() { return this.store.persistent; }
  describe(s: SaveGame) { const m = Math.floor(s.played / 60), d = Math.floor(s.time.minutes / 1440) + 1; return `${s.player.name}, day ${d}, ${m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`} played`; }
  async save(force = false) {
    if ((this.mode !== 'play' && !force) || this.saving || !this.created) return; this.saving = true;
    const g: SaveGame = { version: SAVE_VERSION, slot: this.slot, created: this.created, updated: Date.now(), played: this.played, seed: SEED, dayLength: this.env.dayLengthMin, zoom: this.zoom, player: this.player.state(), world: this.world.serialize(), time: { ...this.env.s }, cloud: this.env.cloud, rain: this.env.rain, fog: this.env.fog };
    try { await this.store.put('saves', String(this.slot), g); } catch (e) { console.warn('save failed', e); this.ui.say('Could not save. Your device storage may be full.'); } finally { this.saving = false; }
  }

  // ---------------------------------------------------------------- input
  blip() { this.sound.ui(); }
  act(i: number) { if (this.mode === 'play') { this.acts = this.near(); this.acts[i]?.run(); } }
  private near() { return actionsNear({ world: this.world, player: this.player, sound: this.sound, say: s => this.ui.say(s), buzz: ms => { if (this.settings.vibrate) navigator.vibrate?.(ms); }, changed: () => { this.dirty = true; this.visKey = ''; } }); }
  run() { this.player.run = !this.player.run; if (this.player.run) this.player.sneak = false; }
  sneak() { this.player.sneak = !this.player.sneak; if (this.player.sneak) this.player.run = false; }
  torch() { this.player.torch = !this.player.torch; this.sound.click(); }
  private key(k: string) { if (k === 'escape') { if (this.mode === 'play') this.pause(); else if (this.mode === 'paused') this.resume(); return; } if (this.mode !== 'play') return; if (k === 'e') this.act(0); else if (k === 'q') this.act(1); else if (k === 'f') this.torch(); else if (k === 'c') this.sneak(); }
  /** Tapping a door, window or switch uses it if it is in reach. */
  private tap(sx: number, sy: number) {
    const k = this.cam.ppm * this.r.scale / Math.min(4, devicePixelRatio || 1), cx = viewX(this.cam.x, this.cam.z), cy = viewY(this.cam.x, this.cam.y, this.cam.z), hit = (x: number, y: number, z: number) => Math.hypot(innerWidth / 2 + (viewX(x, z) - cx) * k - sx, innerHeight / 2 - (viewY(x, y, z) - cy) * k - sy);
    const best = this.near().map(a => ({ a, d: hit(a.x, a.y, a.z) })).filter(o => o.d < Math.max(46, k * .9)).sort((p, q) => p.d - q.d)[0]; if (best) { best.a.run(); return; }
    let far = 1e9; for (const o of [...this.world.doors.values(), ...this.world.windows.values()]) far = Math.min(far, hit(o.x, 1.2, o.z)); if (far < 34) this.ui.say('Too far away.');
  }

  // ---------------------------------------------------------------- frame
  frame(dt: number) {
    const p = this.player, w = this.world, e = this.env; this.time += dt; this.frames++; let inB = null as ReturnType<World['buildingAt']>;
    if (this.mode === 'play') {
      this.played += dt; let [jx, jy] = this.input.vector(); const m = Math.hypot(jx, jy); if (this.input.shift && m > .1) { p.run = true; p.sneak = false; } else if (this.input.keyboard && !this.input.shift) p.run = false; if (m < .1) p.run = p.run && !this.input.keyboard && (this.idle += dt) < 1.2; else this.idle = 0;
      const d = m > .01 ? screenToWorldDir(jx, jy) : [0, 0]; p.update(dt, [d[0] * m, d[1] * m], w); e.update(dt, true);
      inB = w.buildingAt(p.x, p.z); const room = inB ? inB.plan.rooms[inB.roomAt(p.x, p.z)]?.name ?? '' : '', key = inB ? inB.def.id + room : ''; if (key !== this.place) { if (key) this.ui.placeName(room, inB!.def.address); this.place = key; }
      const lx = Math.sin(p.yaw) * p.speed * .16, lz = Math.cos(p.yaw) * p.speed * .16; this.look = [damp(this.look[0], lx, 2.2, dt), damp(this.look[1], lz, 2.2, dt)]; this.cam.x = damp(this.cam.x, p.x + this.look[0], 9, dt); this.cam.z = damp(this.cam.z, p.z + this.look[1], 9, dt); this.cam.y = damp(this.cam.y, p.y + .9, 9, dt); this.cam.ppm = damp(this.cam.ppm, this.zoom, 12, dt); if (Math.abs(this.cam.ppm - this.zoom) < .05) this.cam.ppm = this.zoom;
      if (this.frames % 6 === 0) { this.acts = this.near(); this.ui.actions(this.acts); } this.ui.toggles(p.run, p.sneak, p.torch); this.ui.clock(e.day, e.clock(), WEATHER_NAMES[e.s.weather]);
      if ((this.saveT += dt) > 30 || (this.dirty && this.saveT > 4)) { this.saveT = 0; this.dirty = false; void this.save(); }
    } else if (this.mode === 'title') { e.update(dt, false); const a = this.time * .035; this.cam.x = 33 + Math.sin(a) * 9; this.cam.z = 33.5 + Math.cos(a * .7) * 2.4; this.cam.y = 1; this.cam.ppm = 36; }
    else if (this.mode === 'creator') { e.update(dt, false); p.speed = 0; p.anim.update(dt, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: 0, run: false, sneak: false, torch: false, turn: 0, action: null }); const port = innerHeight > innerWidth, ppm = this.r.h / (port ? 5.2 : 2.65); this.cam.ppm = ppm; const off = port ? [0, -1.5] : [innerWidth * .25 / (innerWidth) * this.r.w / ppm, 0]; this.cam.x = p.x + off[0] * Math.SQRT1_2; this.cam.z = p.z - off[0] * Math.SQRT1_2; this.cam.y = p.y + .92 + off[1]; }
    else inB = w.buildingAt(p.x, p.z);
    const playing = this.mode === 'play' || this.mode === 'paused'; if (this.mode !== 'paused') w.update(dt, playing ? inB : null);
    this.inside = damp(this.inside, inB ? 1 : 0, 9, dt); this.fade = Math.min(1, this.fade + dt * .9); this.sight = playing ? 1 : 0;
    if (playing) { const k = `${p.x.toFixed(2)},${p.z.toFixed(2)}`; if (k !== this.visKey) { this.visKey = k; w.col.visibility(p.x, p.z, w.vis); } } else w.vis.fill(99);
    this.sound.update(dt, { wind: e.wind, rain: e.rain, dark: e.dark, inside: !!inB, quiet: false });
    const show = this.mode !== 'title';
    const f: FrameInput = { chunks: w.chunks, buildings: w.views, skins: show ? [{ mesh: this.body, bones: p.anim.bones, inside: !!inB, x: p.x, z: p.z }] : [], lights: w.lights(this.time, e.dark, 1), sky: e.sky(), cam: this.cam, player: show ? { x: p.x, y: p.y, z: p.z, inside: this.inside } : { x: -200, y: 0, z: -200, inside: 0 }, vis: w.vis, flash: { x: Math.sin(p.yaw), z: Math.cos(p.yaw), k: show && p.torch ? (inB ? .3 : .12) + (inB ? .7 : .88) * e.dark : 0 }, time: this.time, wind: e.wind, wet: e.s.wet, rain: e.rain, fog: e.fog, lightning: e.flash, sight: this.sight, fade: this.fade };
    this.r.render(f);
  }
  private idle = 0;
}
const g = new Game();
if (location.search.includes('debug') || location.search.includes('manual')) (window as unknown as Record<string, unknown>).__dc = g;
void g.start();
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('./sw.js').catch(() => {});
