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
import { DEFAULT_LOOK, humanMesh, humanTexture, randomLook, zombieLook, type Appearance } from './art/human';
import { Session, DEFAULT_RULES, type Hooks, type Rules } from './game/session';
import { Horde, VARIANTS, type ZHost } from './entities/zombies';
import { Fx } from './systems/fx';
import { model } from './world/built';
import { FURNITURE } from './art/furniture';
import { Cat, MeshBuilder } from './render/mesh';
import { rng } from './core/math';
import type { Who } from './data/people';
import { L, type LayerName } from './data/layers';
import { SPAWN } from './data/neighborhood';
import { angDiff, clamp, damp } from './core/math';

const SEED = 1993;
type Mode = 'title' | 'creator' | 'play' | 'paused' | 'dead';

class Game implements Host {
  settings: Settings = structuredClone(DEFAULTS); store = new Store(); sound = new Sound(); env = new Environment(SEED);
  mode: Mode = 'title'; player = new Player(); world!: World; r!: Renderer; ui: UI; input: Input;
  session: Session | null = null; private fx!: Fx; private dead: Mesh[] = []; private extras = new Horde(); private dying = 0; private shakeT = 0; private ghost: ZHost | null = null;
  private cars: Mesh[] = []; private built!: Mesh; private stirred!: Mesh; private preview!: Mesh; private previewKey = ''; private body!: Mesh; private cam = { x: 20, y: 1, z: 36, ppm: 34 }; private zoom = 38; private slot = 1; private created = 0; private played = 0; private saveT = 0; private time = 0; private last = 0; private acts: Act[] = []; private place = ''; private fade = 0; private look0: Appearance = { ...DEFAULT_LOOK }; private visKey = ''; private inside = 0; private fpsAcc = 0; private fpsN = 0; private slow = 0; private sight = 0; private saving = false; private look: [number, number] = [0, 0]; private stop = 0; dirty = false; frames = 0;

  constructor() {
    this.ui = new UI(this);
    this.input = new Input(document.getElementById('view')!, { active: () => this.mode === 'play', zoomBy: k => { this.zoom = clamp(this.zoom * k, 22, 84); }, tap: (x, y) => this.tap(x, y), mouse: (b, d, x, y) => this.mouse(b, d, x, y), key: k => this.key(k), stickView: (...a) => this.ui.stickView(...a), touched: () => this.ui.touch(true) });
    this.ui.touch(matchMedia('(pointer:coarse)').matches);
  }
  async start() {
    const canvas = document.getElementById('view') as HTMLCanvasElement;
    try { this.r = new Renderer(canvas); this.world = new World(this.r.gl, SEED); } catch (e) { console.error(e); this.ui.fatal(`This device could not set up the 3D view. ${(e as Error).message}`); return; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); void this.save().finally(() => location.reload()); });
    this.body = new Mesh(this.r.gl, undefined, true); this.built = new Mesh(this.r.gl, undefined, true); this.stirred = new Mesh(this.r.gl, undefined, true); this.preview = new Mesh(this.r.gl, undefined, true); this.cars = this.world.garage.list.map(() => new Mesh(this.r.gl, undefined, true)); this.fx = new Fx(this.r.gl, this.world); this.world.onChange = () => { this.visKey = ''; }; for (let v = 0; v < VARIANTS; v++) this.dead.push(new Mesh(this.r.gl, humanMesh(zombieLook(v), L[`z${v}` as LayerName], null, true))); await this.store.open();
    const s = await this.store.get<Settings>('kv', 'settings').catch(() => undefined); if (s) { this.settings = { ...structuredClone(DEFAULTS), ...s }; if (s.lay !== DEFAULTS.lay) { this.settings.layout = {}; this.settings.lay = DEFAULTS.lay; } } this.applySettings(false);
    this.env.onThunder = d => this.sound.thunder(d); this.player.onStep = (sf, l) => { this.sound.step(sf, l); this.session?.tread(l > .9 ? 9 : l > .3 ? 3.2 : .8); };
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
  private toTitle() { this.mode = 'title'; this.fade = 0; this.env.s = { minutes: 17.55 * 60, weather: 'clear', next: 1e9, wet: .35, roll: 0 }; this.env.snap(); this.env.fog = .16; this.session = null; this.fx.clear(); this.world.restore(null); this.world.overgrow(0); this.world.grid = this.world.blink = true; this.world.buildings.forEach((b, i) => { b.live = true; this.world.touch(i); }); this.time = 0; this.ghost = { world: this.world, prey: { x: -90, z: -90, yaw: 0, speed: 0, sneak: false, torch: false, dead: true, run: false }, dark: 0, bite() {}, sound() {}, onDeath() {} }; this.extras.populate(this.world, { count: 46, speed: 'normal' }, 77, -90, -90); for (let i = 0; i < 9; i++) { const z = this.extras.spawn(30 + (i * 5.3) % 15, 34.8 + (i * 2.7) % 5.6); z.yaw = i * 1.9; } void this.ui.title(); }
  openCreator(slot: number) { if (slot) this.slot = slot; this.session = null; this.fx.clear(); this.mode = 'creator'; this.fade = 0; this.env.s = { minutes: 16.4 * 60, weather: 'clear', next: 1e9, wet: .1, roll: 0 }; this.env.snap(); this.world.restore(null); this.look0 = { ...DEFAULT_LOOK }; Object.assign(this.player, { x: 30.6, z: 40, yaw: .95, sneak: false, run: false, torch: false }); this.player.y = -.1; this.look_(this.look0); this.ui.creator(this.look0); }
  private look_(a: Appearance, keep = false) { if (!keep) this.player.look = { ...a }; this.player.anim.setBody(a.sex); this.body.set(humanMesh(a, L.human, this.session?.weaponMesh ?? null)); this.r.setLayer(L.human, humanTexture(a)); }
  private hooks(): Hooks { return { say: s => this.ui.say(s), radio: l => this.ui.radio(l), buzz: ms => { if (this.settings.vibrate) navigator.vibrate?.(ms); }, dirty: () => { this.dirty = true; }, died: () => this.died(), bag: () => this.bag() }; }
  private died() { this.dying = 2.8; this.ui.pack.close(); this.input.reset(); if (this.session!.rules.permadeath) { this.created = 0; void this.store.del('saves', String(this.slot)); } }
  private summary() { const s = this.session!, m = s.survived, d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24, n = (v: number, w: string) => `${v} ${w}${v === 1 ? '' : 's'}`; this.mode = 'dead'; this.ui.death({ name: this.player.name, lasted: d ? `${n(d, 'day')}, ${n(h, 'hour')}` : h ? `${n(h, 'hour')}, ${n(Math.floor(m % 60), 'minute')}` : n(Math.floor(m), 'minute'), kills: s.kills, cause: s.body.s.cause || 'Unknown', perma: s.rules.permadeath }); }
  randomLook() { return randomLook(Math.random); }
  setLook(a: Appearance) { this.look_(a); }
  spin(d: number) { this.player.yaw += d; }
  begin(name: string, dayLength: number, rules: Rules, who: Who) {
    this.world.restore(null); this.env = Object.assign(new Environment(SEED + Date.now() % 9973), { onThunder: (d: number) => this.sound.thunder(d) }); this.env.dayLengthMin = dayLength; this.env.snap(); const b = this.world.buildings.find(q => q.def.id === SPAWN.house)!;
    this.player.load({ name, look: this.look0, x: b.wx(SPAWN.x), z: b.wz(SPAWN.z), yaw: SPAWN.yaw * Math.PI / 180, torch: false, sneak: false }); this.player.y = this.world.col.height(this.player.x, this.player.z); this.created = Date.now(); this.played = 0; this.zoom = 40; this.session = new Session(this.world, this.player, this.env, this.sound, this.fx, this.hooks()); this.session.start(rules, this.look0, who, true); this.enter(); void this.save(true);
    this.ui.intro([`${this.env.date()}.`, rules.grid === 0 ? 'The lights went out before the sirens did.' : 'The sirens stopped sometime this morning.']); this.fullscreen();
  }
  load(slot: number) {
    slot ||= this.slot;
    void this.store.slots().then(s => { const g = s[slot - 1]; if (!g) return; this.slot = slot; this.world.restore(g.world); this.env = Object.assign(new Environment(g.seed), { onThunder: (d: number) => this.sound.thunder(d) }); this.env.s = { ...g.time }; this.env.dayLengthMin = g.dayLength; this.env.cloud = g.cloud; this.env.rain = g.rain; this.env.fog = g.fog; this.player.load(g.player); this.player.y = this.world.col.height(g.player.x, g.player.z); this.fx.clear(); this.session = new Session(this.world, this.player, this.env, this.sound, this.fx, this.hooks()); if (g.session) this.session.load(g.session); else { this.session.start(DEFAULT_RULES, g.player.look); setTimeout(() => this.ui.say('You are not alone out here any more.'), 1500); } this.created = g.created; this.played = g.played; this.zoom = g.zoom; this.enter(); this.fullscreen(); });
  }
  private enter() { const c = this.session!.county; c.refresh(true); c.stage = c.overgrowth; this.world.overgrow(c.stage); this.mode = 'play'; this.dying = 0; this.fade = 0; this.saveT = 0; this.place = ''; this.visKey = ''; this.input.reset(); this.cam.x = this.player.x; this.cam.z = this.player.z; this.cam.y = this.player.y + .9; this.cam.ppm = this.zoom; this.ui.closeScreen(); this.ui.play(true); }
  private fullscreen() { if (!matchMedia('(pointer:coarse)').matches || document.fullscreenElement) return; const o = screen.orientation as ScreenOrientation & { lock?: (s: string) => Promise<void> }; void document.documentElement.requestFullscreen?.().then(() => o?.lock?.('landscape')).catch(() => {}); }
  pause() { if (this.mode !== 'play' || this.session?.over) return; if (this.session) { this.session.attackHeld = false; this.session.wake(); this.session.make.cancel(); } this.mode = 'paused'; this.input.reset(); void this.save(true); this.ui.play(false); this.ui.pauseMenu(`${this.player.name}, day ${this.env.day}, ${this.env.clock()}. Progress saved.`); }
  resume() { this.mode = 'play'; this.last = 0; this.ui.closeScreen(); this.ui.play(true); }
  quit() { if (this.mode === 'dead') { this.toTitle(); return; } void this.save(true).then(() => this.toTitle()); }
  slots() { return this.store.slots(); }
  deleteSave(n: number) { return this.store.del('saves', String(n)); }
  persistent() { return this.store.persistent; }
  describe(s: SaveGame) { const m = Math.floor(s.played / 60), d = Math.floor(s.time.minutes / 1440) + 1; return `${s.player.name}, day ${d}, ${m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`} played`; }
  async save(force = false) {
    if ((this.mode !== 'play' && !force) || this.session?.over || this.saving || !this.created) return; this.saving = true;
    const g: SaveGame = { version: SAVE_VERSION, slot: this.slot, created: this.created, updated: Date.now(), played: this.played, seed: SEED, dayLength: this.env.dayLengthMin, zoom: this.zoom, player: this.player.state(), world: this.world.serialize(), time: { ...this.env.s }, cloud: this.env.cloud, rain: this.env.rain, fog: this.env.fog, session: this.session?.save() ?? null };
    try { await this.store.put('saves', String(this.slot), g); } catch (e) { console.warn('save failed', e); this.ui.say('Could not save. Your device storage may be full.'); } finally { this.saving = false; }
  }

  // ---------------------------------------------------------------- input
  blip() { this.sound.ui(); }
  attack(down: boolean) { const s = this.session; if (!s || this.mode !== 'play') return; if (s.drive.car) { s.drive.car.brake = down; return; } if (s.make.placing) { if (down) s.make.place(); return; } s.attackHeld = down; if (down) s.attack(true); }
  shove() { if (this.mode === 'play') this.session?.shove(); }
  aim() { const s = this.session; if (s && !s.drive.car && this.mode === 'play') s.aim = !s.aim; }
  bag(id?: string) { const s = this.session; if (!s || s.over || s.asleep || this.mode !== 'play') return; if (this.ui.pack.open && !id) { this.ui.pack.close(); return; } this.ui.openBag(s, id ? s.near().find(c => c.id === id) : undefined); }
  map() { const s = this.session; if (s && !s.over && !s.asleep && this.mode === 'play') this.ui.openMap(s); }
  wield(i: number) { const s = this.session, it = s?.arms[i]; if (s && it && this.mode === 'play') s.equip(s.hand === it ? null : it); }
  private proj(x: number, y: number, z: number): [number, number] { const k = this.cam.ppm * this.r.scale / Math.min(4, devicePixelRatio || 1); return [innerWidth / 2 + (viewX(x, z) - viewX(this.cam.x, this.cam.z)) * k, innerHeight / 2 - (viewY(x, y, z) - viewY(this.cam.x, this.cam.y, this.cam.z)) * k]; }
  private mouse(b: number, down: boolean, x: number, y: number) {
    const s = this.session, p = this.player; if (!s) return; if (b === 2) { s.aim = down; return; } if (!down) { if (b === 0) s.attackHeld = false; return; }
    const [px, py] = this.proj(p.x, p.y + .9, p.z), d = screenToWorldDir(x - px, -(y - py)); if (b === 0) { const hit = this.near().map(a => ({ a, d: Math.hypot(this.proj(a.x, a.y, a.z)[0] - x, this.proj(a.x, a.y, a.z)[1] - y) })).filter(o => o.d < 30).sort((q, w) => q.d - w.d)[0]; if (hit && !s.target) { hit.a.run(); return; } p.yaw += angDiff(p.yaw, Math.atan2(d[0], d[1])); this.attack(true); } else if (s.attackHeld && !p.fighting) p.yaw += angDiff(p.yaw, Math.atan2(d[0], d[1]));
  }
  act(i: number) { if (this.mode === 'play') { this.acts = this.near(); this.acts[i]?.run(); } }
  private near() { return actionsNear({ session: this.session!, bag: id => this.bag(id), hood: () => { if (!this.session!.over) this.ui.openBag(this.session!, undefined, 'make', 'Nearby'); }, cook: () => { if (!this.session!.over) this.ui.openBag(this.session!, undefined, 'make', 'Cooking'); }, world: this.world, player: this.player, sound: this.sound, say: s => this.ui.say(s), buzz: ms => { if (this.settings.vibrate) navigator.vibrate?.(ms); }, changed: () => { this.dirty = true; this.visKey = ''; } }); }
  run() { if (this.session?.drive.car) return; this.player.run = !this.player.run; if (this.player.run) { this.player.sneak = false; if (this.session) { this.session.aim = false; if (!this.session.body.canSprint) { this.player.run = false; this.ui.say('Too winded to run.'); } } } }
  sneak() { if (this.session?.drive.car) return; this.player.sneak = !this.player.sneak; if (this.player.sneak) this.player.run = false; }
  torch() { if (this.session?.drive.car) { this.session.drive.lamps(); return; } this.player.torch = !this.player.torch; this.sound.click(); }
  private key(k: string) { if (k === 'escape') { if (this.session?.make.placing) this.session.make.cancel(); else if (this.ui.map.open) this.ui.map.close(); else if (this.ui.pack.open) this.ui.pack.close(); else if (this.mode === 'play') this.pause(); else if (this.mode === 'paused') this.resume(); return; } if (this.mode !== 'play') return; if (k === 'e') this.act(0); else if (k === 'q') this.act(1); else if (k === 'f') this.torch(); else if (k === 'c') this.sneak(); else if (k === 'v') this.shove(); else if (k === 'r') { if (this.session?.make.placing) this.session.make.rotate(); else this.session?.reload(); } else if (k === 'tab' || k === 'i') this.bag(); else if (k === 'm') this.map(); else if (k === 'h' && this.session?.drive.car) this.session.drive.horn(); else if (k === ' ') this.attack(true); else if (k >= '1' && k <= '4') this.wield(Number(k) - 1); }
  /** Tapping a door, window or switch uses it if it is in reach. */
  private tap(sx: number, sy: number) {
    if (this.session?.asleep) { this.session.wake('You force yourself awake.'); return; } const k = this.cam.ppm * this.r.scale / Math.min(4, devicePixelRatio || 1), hit = (x: number, y: number, z: number) => { const [a, b] = this.proj(x, y, z); return Math.hypot(a - sx, b - sy); };
    const best = this.near().map(a => ({ a, d: hit(a.x, a.y, a.z) })).filter(o => o.d < Math.max(46, k * .9)).sort((p, q) => p.d - q.d)[0]; if (best) { best.a.run(); return; }
    let far = 1e9; for (const o of [...this.world.doors.values(), ...this.world.windows.values()]) far = Math.min(far, hit(o.x, 1.2, o.z)); if (far < 34) this.ui.say('Too far away.');
  }

  // ---------------------------------------------------------------- frame
  frame(dt: number) {
    const p = this.player, w = this.world, e = this.env; this.time += dt; this.frames++; let inB = null as ReturnType<World['buildingAt']>;
    if (this.mode === 'play') {
      const s = this.session!; if (this.dying > 0) { this.dying -= dt; if (this.dying <= 0) this.summary(); } this.played += dt; let [jx, jy] = this.input.vector(); if (s.asleep || s.over) jx = jy = 0; if (s.asleep && this.input.keyboard) s.wake('You force yourself awake.'); const m = Math.hypot(jx, jy); const v = s.drive.car; if (v) p.run = false; else if (this.input.shift && m > .1) { p.run = true; p.sneak = false; } else if (this.input.keyboard && !this.input.shift) p.run = false; if (m < .1) p.run = p.run && !this.input.keyboard && (this.idle += dt) < 1.2; else this.idle = 0;
      const d = m > .01 ? screenToWorldDir(jx, jy) : [0, 0]; if (v) s.drive.move(dt, [d[0] * m, d[1] * m]); else p.update(dt, [d[0] * m, d[1] * m], w); e.update(dt, true); s.update(dt); if (s.lookChanged) { s.lookChanged = false; this.look_(s.look(p.look), true); }
      inB = w.buildingAt(p.x, p.z); const room = inB ? inB.plan.rooms[inB.roomAt(p.x, p.z)]?.name ?? '' : '', key = inB ? inB.def.id + room : ''; if (key !== this.place) { if (key) this.ui.placeName(room, inB!.def.address); this.place = key; }
      const ahead = v ? v.v * .42 : p.speed * .16, lx = Math.sin(p.yaw) * ahead, lz = Math.cos(p.yaw) * ahead, zoom = v ? this.zoom * clamp(.8 - Math.abs(v.v) * .016, .56, .8) : this.zoom; this.look = [damp(this.look[0], lx, 2.2, dt), damp(this.look[1], lz, 2.2, dt)]; this.cam.x = damp(this.cam.x, p.x + this.look[0], 9, dt); this.cam.z = damp(this.cam.z, p.z + this.look[1], 9, dt); this.cam.y = damp(this.cam.y, p.y + .9, 9, dt); this.cam.ppm = damp(this.cam.ppm, zoom, this.wasIn === !!v ? v ? 1.6 : 12 : 3, dt); if (Math.abs(this.cam.ppm - zoom) < .05) { this.cam.ppm = zoom; this.wasIn = !!v; } if (v) this.wasIn = true;
      if (this.frames % 6 === 0) { this.acts = this.near(); this.ui.actions(this.acts); } this.ui.toggles(p.run, p.sneak, v ? v.lamps : p.torch, s.aim); this.ui.wheel(v ? { v: v.v, fuel: v.fuel, on: v.on, lamps: v.lamps, brake: v.brake, flat: v.tires.some(t => t < .08) } : null); { let rt = null; if (s.target && s.gun) { const [rx, ry] = this.proj(s.target.x, s.target.y + 1.3, s.target.z); rt = { x: rx, y: ry, r: 9 + (1 - s.steady * s.body.steady) * 26 }; } this.ui.status(s, s.body.moods(s.heavy), rt); this.ui.sleepShade(s.asleep); } this.ui.clock(e.day, e.clock(), e.snowing ? 'Snow' : WEATHER_NAMES[e.s.weather]);
      if ((this.saveT += dt) > 30 || (this.dirty && this.saveT > 4)) { this.saveT = 0; this.dirty = false; void this.save(); }
    } else if (this.mode === 'dead') { const s = this.session!; p.update(dt, [0, 0], w); e.update(dt, true); s.update(dt); inB = w.buildingAt(p.x, p.z); this.cam.ppm = damp(this.cam.ppm, 58, .5, dt); this.cam.y = damp(this.cam.y, p.y + .3, 1, dt); }
    else if (this.mode === 'title') { e.update(dt, false); this.ghost!.dark = e.dark; this.extras.update(dt, this.ghost!); for (const z of this.extras.list) z.alpha = 1; const a = this.time * .035; this.cam.x = 33 + Math.sin(a) * 9; this.cam.z = 33.5 + Math.cos(a * .7) * 2.4; this.cam.y = 1; this.cam.ppm = 36; }
    else if (this.mode === 'creator') { e.update(dt, false); p.speed = 0; p.anim.update(dt, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: 0, run: false, sneak: false, torch: false, turn: 0, action: null }); const port = innerHeight > innerWidth, ppm = this.r.h / (port ? 5.2 : 2.65); this.cam.ppm = ppm; const off = port ? [0, -1.5] : [innerWidth * .25 / (innerWidth) * this.r.w / ppm, 0]; this.cam.x = p.x + off[0] * Math.SQRT1_2; this.cam.z = p.z - off[0] * Math.SQRT1_2; this.cam.y = p.y + .92 + off[1]; }
    else inB = w.buildingAt(p.x, p.z);
    const playing = this.mode === 'play' || this.mode === 'paused' || this.mode === 'dead', S = this.session; if (this.mode !== 'paused') this.fx.update(dt, S?.piles ?? []); const sh = S && !matchMedia('(prefers-reduced-motion: reduce)').matches ? S.shake * S.shake * .13 : 0; this.shakeT += dt * 60; const cam = sh > .0005 ? { ...this.cam, x: this.cam.x + Math.sin(this.shakeT * 1.7) * sh, z: this.cam.z + Math.cos(this.shakeT * 2.3) * sh } : this.cam; if (this.mode !== 'paused') w.update(dt, playing ? inB : null);
    this.inside = damp(this.inside, inB ? 1 : 0, 9, dt); this.fade = S?.asleep ? damp(this.fade, .1, 2, dt) : Math.min(1, this.fade + dt * .9); this.sight = playing ? 1 : 0;
    if (playing) { const k = `${p.x.toFixed(2)},${p.z.toFixed(2)}`; if (k !== this.visKey) { this.visKey = k; w.col.visibility(p.x, p.z, w.vis); } } else w.vis.fill(99);
    this.sound.update(dt, { wind: e.wind, rain: e.snowing ? 0 : e.rain, dark: e.dark, inside: !!inB, quiet: false, cold: e.temp < 8 }); { const v = playing && this.mode !== 'paused' ? S?.drive.car : null; let g = 0; if (S && this.mode === 'play') for (const q of w.built.list) if (q.kind === 'generator' && q.lit) g = Math.max(g, Math.pow(Math.max(0, 1 - Math.hypot(q.x - p.x, q.z - p.z) / 24), 1.6)); this.sound.engine(v?.on ? clamp(.12 + Math.abs(v.v) / 17, 0, 1) : -1, v ? Math.abs(v.v) / 16 : 0, g); }
    for (const v of w.garage.list) if (v.dirty) { v.dirty = false; this.cars[v.i].set(w.garage.mesh(v)); }
    if (w.built.dirty) { w.built.dirty = false; this.built.set(w.built.mesh(false)); } if (w.built.stir) { w.built.stir = false; this.stirred.set(w.built.mesh(true)); }
    const pl = S?.make.placing ?? null, pk = pl ? `${pl.x},${pl.z},${pl.yaw.toFixed(2)},${pl.ok},${pl.busy}` : ''; if (pk !== this.previewKey) { this.previewKey = pk; this.preview.set(this.ghostMesh(pl)); }
    const show = this.mode !== 'title';
    const horde = S ? S.horde.list : this.mode === 'title' ? this.extras.list : [], R = (this.r.w / 2 + this.r.h) / this.cam.ppm + 2, wheel = S?.drive.car ?? null, skins: FrameInput['skins'] = show && !wheel ? [{ mesh: this.body, bones: p.anim.bones, inside: !!inB, x: p.x, z: p.z }] : []; for (const z of horde) if (z.alpha > .02 && Math.abs(z.x - this.cam.x) + Math.abs(z.z - this.cam.z) < R * 1.5) skins.push({ mesh: this.dead[z.v], bones: z.rig.bones, inside: !!w.buildingAt(z.x, z.z), x: z.x, z: z.z, alpha: z.alpha, flash: z.flash }); const lamps = w.lights(this.time, e.dark, 1); if (this.fx.light) { const l = this.fx.light; lamps.push({ x: l.x, y: l.y, z: l.z, r: 9, color: [2.7, 2, 1.05], ...(inB ? { room: inB.rooms.get(inB.roomAt(p.x, p.z))!.box } : {}) }); } const low = S && !S.over ? clamp((45 - S.body.s.hp) / 45, 0, 1) : S?.over ? 1 : 0;
    const f: FrameInput = { cast: [this.built, this.stirred, ...w.garage.list.filter(v => Math.abs(v.x - this.cam.x) + Math.abs(v.z - this.cam.z) < R * 1.6).map(v => this.cars[v.i])], fx: pl ? [...this.fx.meshes, this.preview] : this.fx.meshes, hurt: clamp((S?.hurt ?? 0) * .6 + low * (.5 + .12 * Math.sin(this.time * 5)), 0, 1), chunks: w.chunks, buildings: w.views, skins, lights: lamps, sky: this.eyes(e.sky()), cam, player: show ? { x: p.x, y: p.y, z: p.z, inside: this.inside } : { x: -200, y: 0, z: -200, inside: 0 }, vis: w.vis, flash: { x: Math.sin(p.yaw), z: Math.cos(p.yaw), k: wheel ? (wheel.lamps && wheel.batt > .02 ? .1 + .95 * e.dark : 0) : show && p.torch ? (inB ? .3 : .12) + (inB ? .7 : .88) * e.dark : 0 }, time: this.time, wind: e.wind, wet: e.s.wet * (1 - (e.s.snow ?? 0) * .6), rain: e.snowing ? 0 : e.rain, flakes: e.snowing ? e.rain : 0, snow: e.s.snow ?? 0, green: e.leaves.green, bare: e.leaves.bare, fog: e.fog, lightning: e.flash, sight: this.sight, fade: this.fade };
    this.r.render(f);
  }
  /** What is about to be placed, with its footprint marked green where it fits and red where it does not. */
  private ghostMesh(pl: NonNullable<Session['make']['placing']> | null): MeshBuilder {
    const b = new MeshBuilder(); if (!pl) return b; const y = this.world.col.height(pl.x, pl.z), c = pl.ok || pl.busy ? 0x7ac05a : 0xd0452e, d = pl.plan ?? FURNITURE[pl.piece!.kind]; b.interior = !!this.world.buildingAt(pl.x, pl.z); b.cat = Cat.Prop;
    b.at(pl.x, y, pl.z, pl.yaw * 180 / Math.PI, () => { if (pl.plan) model(b, pl.plan.id, { t: 0 }, c); else FURNITURE[pl.piece!.kind].build(b, rng(pl.piece!.seed), pl.piece!.tint); const w = d.w / 2 + .06, h = d.d / 2 + .06, e = .035; for (const [x0, z0, x1, z1] of [[-w, -h, w, -h + e], [-w, h - e, w, h], [-w, -h, -w + e, h], [w - e, -h, w, h]]) b.box(x0, .05, z0, x1, .085, z1, L.plain, { tint: c, glow: .55 }); }); return b;
  }
  private eyes(s: FrameInput['sky']): FrameInput['sky'] { if (!this.session?.skills.mods.night) return s; const k = 1 + s.night * .7; return { ...s, sky: s.sky.map(v => v * k) as typeof s.sky, ambIn: s.ambIn.map(v => v * k) as typeof s.ambIn, bounce: s.bounce.map(v => v * k) as typeof s.bounce }; }
  private idle = 0; private wasIn = false;
}
const g = new Game();
if (location.search.includes('debug') || location.search.includes('manual')) (window as unknown as Record<string, unknown>).__dc = g;
void g.start();
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('./sw.js').catch(() => {});
