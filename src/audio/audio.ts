import type { Surface } from '../world/world';
/** Every sound is synthesised at runtime: no samples, nothing to download. */
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private amb: Record<string, { g: GainNode; f?: BiquadFilterNode }> = {}; private vol = .8; private nextCrow = 14; private nextCricket = 1; private nextFar = 40;
  unlock() {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume(); return; }
    try { this.c = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.c; this.out = c.createGain(); this.out.gain.value = this.vol; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.bed('wind', 'lowpass', 320, .6); this.bed('rain', 'bandpass', 2600, .4); this.bed('roof', 'lowpass', 700, .8); this.bed('leaves', 'highpass', 3800, .5); this.bed('road', 'lowpass', 420, .7); this.motor();
  }
  private eng: { o: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null; private gen: GainNode | null = null;
  /** Two detuned saws through a low filter for cars, and a flat drone for generators. Silent until asked. */
  private motor() { const c = this.c!, mk = (f: number, type: OscillatorType) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }, f = c.createBiquadFilter(), g = c.createGain(), o = mk(38, 'sawtooth'), o2 = mk(57, 'square'); f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(this.out); this.eng = { o, o2, f, g }; const h = mk(62, 'sawtooth'), hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 340; this.gen = c.createGain(); this.gen.gain.value = 0; h.connect(hf).connect(this.gen).connect(this.out); }
  /** `rev` 0..1 while an engine runs, -1 when it does not; `roll` is speed 0..1; `drone` is how near a generator is, 0..1. */
  engine(rev: number, roll: number, drone: number) { const c = this.c; if (!c || c.state !== 'running' || !this.eng) return; const t = c.currentTime, e = this.eng; e.g.gain.setTargetAtTime(rev < 0 ? 0 : .07 + rev * .09, t, .08); if (rev >= 0) { const f = 36 + rev * 74; e.o.frequency.setTargetAtTime(f, t, .09); e.o2.frequency.setTargetAtTime(f * 1.5, t, .09); e.f.frequency.setTargetAtTime(210 + rev * 620, t, .1); } this.amb.road.g.gain.setTargetAtTime(roll * .16, t, .12); this.amb.road.f!.frequency.setTargetAtTime(260 + roll * 700, t, .15); this.gen!.gain.setTargetAtTime(drone * .11, t, .3); }
  setVolume(v: number) { this.vol = v; if (this.c) this.out.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  suspend(s: boolean) { if (this.c) void (s ? this.c.suspend() : this.c.resume()); }
  private bed(n: string, type: BiquadFilterType, f: number, q: number) { const c = this.c!, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = .8 + Math.random() * .3; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(0, Math.random() * 2); this.amb[n] = { g, f: fl }; }
  private hit(o: { f: number; f1?: number; q?: number; type?: BiquadFilterType; dur: number; vol: number; at?: number; attack?: number; pan?: number }) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.noise; f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.f, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur); f.Q.value = o.q ?? 1; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack ?? .004)); g.gain.exponentialRampToValueAtTime(.0001, t + o.dur); p.pan.value = o.pan ?? 0;
    s.connect(f).connect(g).connect(p).connect(this.out); s.start(t, Math.random() * 2, o.dur + .05);
  }
  private tone(o: { f: number; f1?: number; type?: OscillatorType; dur: number; vol: number; at?: number; attack?: number; pan?: number; wob?: number }) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), lp = c.createBiquadFilter();
    s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f1) s.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur); if (o.wob) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 17; lg.gain.value = o.wob; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + o.dur); }
    lp.type = 'lowpass'; lp.frequency.value = 2400; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack ?? .01)); g.gain.exponentialRampToValueAtTime(.0001, t + o.dur); p.pan.value = o.pan ?? 0; s.connect(lp).connect(g).connect(p).connect(this.out); s.start(t); s.stop(t + o.dur + .05);
  }
  step(s: Surface, loud: number) {
    const v = loud * .2, r = .88 + Math.random() * .24;
    if (s === 'hard') { this.hit({ f: 1500 * r, q: .8, dur: .06, vol: v }); this.hit({ f: 170 * r, type: 'lowpass', dur: .08, vol: v * 1.3 }); }
    else if (s === 'wood') { this.hit({ f: 210 * r, type: 'lowpass', dur: .11, vol: v * 2.3 }); this.hit({ f: 900 * r, q: 2, dur: .04, vol: v * .5 }); if (Math.random() < .07) this.tone({ f: 240 * r, f1: 310 * r, type: 'sawtooth', dur: .22, vol: .012 * loud }); }
    else if (s === 'tile') { this.hit({ f: 2100 * r, q: 1.4, dur: .045, vol: v * .8 }); this.hit({ f: 260 * r, type: 'lowpass', dur: .07, vol: v }); }
    else if (s === 'carpet') this.hit({ f: 240 * r, type: 'lowpass', dur: .12, vol: v * 1.2 });
    else { const l = s === 'leaves' ? 1.5 : .75; this.hit({ f: 3300 * r, q: .6, dur: .13, vol: v * l * .55, attack: .02 }); this.hit({ f: 5200 * r, q: .8, dur: .09, vol: v * l * .4, at: .05, attack: .02 }); this.hit({ f: 190 * r, type: 'lowpass', dur: .09, vol: v * .9 }); }
  }
  door(open: boolean) { if (open) { this.hit({ f: 2600, q: 4, dur: .04, vol: .16 }); this.tone({ f: 190, f1: 330, type: 'sawtooth', dur: .38, vol: .022, at: .07, wob: 9 }); } else { this.tone({ f: 300, f1: 200, type: 'sawtooth', dur: .2, vol: .015, wob: 8 }); this.hit({ f: 160, type: 'lowpass', dur: .18, vol: .55, at: .22 }); this.hit({ f: 1900, q: 3, dur: .05, vol: .18, at: .24 }); } }
  garage() { for (let i = 0; i < 9; i++) this.hit({ f: 500 + Math.random() * 500, q: 3, dur: .1, vol: .14, at: i * .1 }); this.hit({ f: 120, type: 'lowpass', dur: 1, vol: .3 }); }
  locked() { this.hit({ f: 1800, q: 5, dur: .05, vol: .22 }); this.hit({ f: 1500, q: 5, dur: .05, vol: .22, at: .11 }); this.hit({ f: 230, type: 'lowpass', dur: .09, vol: .3, at: .11 }); }
  unlock_() { this.hit({ f: 2300, q: 6, dur: .04, vol: .25 }); this.hit({ f: 1300, q: 5, dur: .06, vol: .25, at: .07 }); }
  window(open: boolean) { this.hit({ f: 700, f1: open ? 1300 : 420, q: 2, dur: .32, vol: .13, attack: .06 }); this.hit({ f: 260, type: 'lowpass', dur: .1, vol: .3, at: .3 }); }
  smash() { this.hit({ f: 300, type: 'lowpass', dur: .12, vol: .8 }); this.hit({ f: 5200, type: 'highpass', dur: .35, vol: .5 }); for (let i = 0; i < 16; i++) this.tone({ f: 1900 + Math.random() * 3800, type: 'triangle', dur: .05 + Math.random() * .16, vol: .045, at: .03 + Math.random() * .5, pan: Math.random() - .5 }); }
  climb() { this.hit({ f: 420, q: .7, dur: .28, vol: .12, attack: .08 }); this.hit({ f: 170, type: 'lowpass', dur: .14, vol: .5, at: .78 }); }
  click() { this.hit({ f: 2800, q: 5, dur: .025, vol: .2 }); }
  ui() { this.hit({ f: 1200, q: 3, dur: .03, vol: .08 }); }
  /** Everything the dead and the fighting make, placed left to right and by distance. */
  at(k: 'moan' | 'alert' | 'bash' | 'glass' | 'wood' | 'thud' | 'step' | 'snarl' | 'swing' | 'hit' | 'stab' | 'crack' | 'rip' | 'hurt' | 'load' | 'item' | 'eat' | 'drink' | 'alarm' | 'death' | 'knock' | 'learn' | 'cardoor' | 'crank' | 'ignite' | 'horn' | 'crash' | 'ratchet' | 'far' | 'heli' | 'static', pan: number, v: number) {
    if (v < .01) return; const r = .85 + Math.random() * .3;
    switch (k) {
      case 'moan': { const f = 88 * r, d = 1.1 + Math.random() * .9; this.voice(f, f * (.72 + Math.random() * .5), d, .085 * v, pan, 420 + Math.random() * 260); break; }
      case 'alert': this.voice(120 * r, 190 * r, .9, .16 * v, pan, 900); break; case 'snarl': this.voice(150 * r, 85 * r, .42, .15 * v, pan, 1100); break;
      case 'bash': this.hit({ f: 150 * r, type: 'lowpass', dur: .22, vol: .9 * v, pan }); this.hit({ f: 620 * r, q: 1.5, dur: .08, vol: .3 * v, pan }); break;
      case 'glass': this.hit({ f: 5200, type: 'highpass', dur: .35, vol: .5 * v, pan }); for (let i = 0; i < 10; i++) this.tone({ f: 1900 + Math.random() * 3600, type: 'triangle', dur: .1, vol: .04 * v, at: Math.random() * .4, pan }); break;
      case 'wood': this.hit({ f: 420, type: 'lowpass', dur: .3, vol: v, pan }); for (let i = 0; i < 5; i++) this.hit({ f: 900 + Math.random() * 1400, q: 2, dur: .06, vol: .35 * v, at: Math.random() * .22, pan }); break;
      case 'thud': this.hit({ f: 130 * r, type: 'lowpass', dur: .2, vol: .8 * v, pan }); break; case 'step': this.hit({ f: 900 * r, q: .7, dur: .1, vol: .1 * v, pan }); break;
      case 'swing': this.hit({ f: 420, f1: 1300, q: 1.2, dur: .2, vol: .2 * v, attack: .07 }); break;
      case 'hit': this.hit({ f: 210 * r, type: 'lowpass', dur: .14, vol: 1.0 * v }); this.hit({ f: 950 * r, q: 1, dur: .06, vol: .45 * v }); break; case 'stab': this.hit({ f: 1700 * r, q: .8, dur: .09, vol: .35 * v }); this.hit({ f: 240, type: 'lowpass', dur: .1, vol: .6 * v }); break;
      case 'crack': this.hit({ f: 1300 * r, q: 1.6, dur: .05, vol: .6 * v }); this.hit({ f: 340, type: 'lowpass', dur: .2, vol: .9 * v, at: .02 }); this.hit({ f: 700, q: .6, dur: .16, vol: .3 * v, at: .05 }); break;
      case 'rip': this.hit({ f: 2200, f1: 3600, q: .7, dur: .22, vol: .22 * (v || 1), attack: .03 }); break; case 'hurt': this.voice(190 * r, 130, .34, .26, 0, 1400); break; case 'death': this.voice(170, 60, 1.8, .3, 0, 900); break;
      case 'load': this.hit({ f: 2400, q: 6, dur: .03, vol: .3 * v }); this.hit({ f: 1100, q: 5, dur: .04, vol: .28 * v, at: .07 }); break; case 'item': this.hit({ f: 1300 * r, q: .8, dur: .06, vol: .16 * v }); break;
      case 'eat': for (let i = 0; i < 3; i++) this.hit({ f: 1500 * r, q: 1, dur: .07, vol: .14 * v, at: i * .16 }); break; case 'drink': for (let i = 0; i < 3; i++) this.tone({ f: 260, f1: 180, dur: .09, vol: .09 * v, at: i * .2 }); break;
      case 'knock': this.hit({ f: 980 * r, q: 2.4, dur: .06, vol: .75 * v, pan }); this.hit({ f: 260 * r, type: 'lowpass', dur: .1, vol: .7 * v, pan }); break;
      case 'learn': this.tone({ f: 392, type: 'triangle', dur: .16, vol: .09 * v }); this.tone({ f: 523, type: 'triangle', dur: .3, vol: .09 * v, at: .13 }); break;
      case 'cardoor': this.hit({ f: 210, type: 'lowpass', dur: .16, vol: .9 * v }); this.hit({ f: 1500, q: 3, dur: .05, vol: .3 * v, at: .02 }); break;
      case 'crank': for (let i = 0; i < 5; i++) { this.tone({ f: 95, f1: 80, type: 'sawtooth', dur: .1, vol: .13 * v, at: i * .13, wob: 20 }); this.hit({ f: 700, q: 1.5, dur: .07, vol: .12 * v, at: i * .13 }); } break;
      case 'ignite': this.tone({ f: 60, f1: 120, type: 'sawtooth', dur: .7, vol: .24 * v, attack: .06, wob: 9 }); this.hit({ f: 380, type: 'lowpass', dur: .8, vol: .35 * v, attack: .05 }); break;
      case 'horn': this.tone({ f: 392, type: 'square', dur: .5, vol: .16 * v }); this.tone({ f: 494, type: 'square', dur: .5, vol: .14 * v }); break;
      case 'crash': this.hit({ f: 260, f1: 90, type: 'lowpass', dur: .5, vol: 1.5 * v }); this.hit({ f: 1900, q: .7, dur: .28, vol: .6 * v }); for (let i = 0; i < 6; i++) this.tone({ f: 500 + Math.random() * 1500, type: 'triangle', dur: .16, vol: .05 * v, at: Math.random() * .3 }); break;
      case 'ratchet': for (let i = 0; i < 5; i++) this.hit({ f: 2300 * r, q: 6, dur: .025, vol: .26 * v, at: i * .055, pan }); break;
      case 'far': this.hit({ f: 520, f1: 110, type: 'lowpass', dur: .7, vol: .34 * v, pan }); break;
      case 'heli': for (let i = 0; i < 70; i++) { const e = Math.sin((i / 70) * Math.PI); this.hit({ f: 130, type: 'lowpass', dur: .09, vol: .5 * v * e, at: i * .1, pan: (i / 35 - 1) * .8 }); } break;
      case 'static': this.hit({ f: 1700, f1: 2300, q: .6, dur: .6, vol: .09 * v, attack: .1 }); this.voice(140 * r, 120, .5, .035 * v, 0, 1200); break;
      case 'alarm': this.tone({ f: 1250, type: 'square', dur: .2, vol: .16 * v, pan }); this.tone({ f: 940, type: 'square', dur: .2, vol: .16 * v, at: .24, pan }); break;
    }
  }
  /** A throat: buzzy source through a formant, with breath on top. */
  private voice(f: number, f1: number, dur: number, vol: number, pan: number, formant: number) {
    const c = this.c; if (!c || c.state !== 'running' || this.voices > 9) return; this.voices++; const t = c.currentTime, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.12, t + dur * .3); o.frequency.exponentialRampToValueAtTime(f1, t + dur); l.frequency.value = 21 + Math.random() * 14; lg.gain.value = f * .17; l.connect(lg).connect(o.frequency); b.type = 'bandpass'; b.Q.value = 2.2; b.frequency.setValueAtTime(formant * .7, t); b.frequency.linearRampToValueAtTime(formant, t + dur * .35); b.frequency.linearRampToValueAtTime(formant * .55, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol * 2.4), t + dur * .22); g.gain.exponentialRampToValueAtTime(.0001, t + dur); p.pan.value = pan; o.connect(b).connect(g).connect(p).connect(this.out); o.start(t); l.start(t); o.stop(t + dur + .05); l.stop(t + dur + .05); o.onended = () => { this.voices--; }; this.hit({ f: formant * 1.6, q: .8, dur: dur * .8, vol: vol * .8, attack: dur * .25, pan });
  }
  private voices = 0;
  gun(big: boolean, inside: boolean) { this.hit({ f: 3200, f1: 500, type: 'lowpass', dur: big ? .2 : .13, vol: 1.3 }); this.hit({ f: 190, f1: 50, type: 'lowpass', dur: big ? .5 : .32, vol: 1.4 }); this.hit({ f: 900, f1: 180, type: 'lowpass', dur: inside ? .5 : 1.7, vol: inside ? .4 : .28, at: .06, attack: .02 }); if (big) { this.hit({ f: 1500, q: 4, dur: .05, vol: .4, at: .42 }); this.hit({ f: 1100, q: 4, dur: .05, vol: .4, at: .55 }); } }
  thunder(delay: number) { this.hit({ f: 900, f1: 90, type: 'lowpass', dur: .7, vol: .55, at: delay, attack: .03 }); this.hit({ f: 210, f1: 45, type: 'lowpass', dur: 4.2, vol: .75, at: delay + .15, attack: .3 }); this.hit({ f: 120, f1: 50, type: 'lowpass', dur: 3, vol: .5, at: delay + 1.2, attack: .5 }); }
  update(dt: number, e: { wind: number; rain: number; dark: number; inside: boolean; quiet: boolean; cold?: boolean }) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime, set = (n: string, v: number, f?: number) => { this.amb[n].g.gain.setTargetAtTime(v, t, .35); if (f) this.amb[n].f!.frequency.setTargetAtTime(f, t, .8); }, i = e.inside ? .35 : 1, gust = .6 + .4 * Math.sin(t * .31) * Math.sin(t * .13 + 1);
    set('wind', .055 * (.5 + e.wind) * gust * i, 230 + 170 * gust * e.wind); set('leaves', .009 * (.3 + e.wind) * gust * (e.inside ? .1 : 1)); set('rain', .1 * e.rain * (e.inside ? .16 : 1)); set('roof', .22 * e.rain * (e.inside ? 1 : .22));
    if ((this.nextCrow -= dt) < 0) { this.nextCrow = 16 + Math.random() * 40; if (e.dark < .4 && e.rain < .3) { const p = Math.random() * 1.6 - .8; for (let k = 0; k < 2 + Math.random() * 3; k++) this.tone({ f: 640, f1: 430, type: 'sawtooth', dur: .26, vol: .02 * i, at: k * .42, wob: 70, pan: p }); } }
    if ((this.nextCricket -= dt) < 0) { this.nextCricket = .5 + Math.random() * .8; if (e.dark > .5 && e.rain < .2 && !e.cold) { const p = Math.random() * 1.8 - .9, f = 3900 + Math.random() * 700; for (let k = 0; k < 4; k++) this.tone({ f, type: 'sine', dur: .035, vol: .02 * i, at: k * .05, pan: p }); } }
    if ((this.nextFar -= dt) < 0) { this.nextFar = 50 + Math.random() * 90; const p = Math.random() * 1.6 - .8, q = Math.random(); if (q < .45) { for (let k = 0; k < 1 + Math.random() * 4; k++) { this.hit({ f: 420, f1: 120, type: 'lowpass', dur: .6, vol: .11 * i, at: k * (.5 + Math.random() * .7), pan: p }); } } else if (q < .75) this.tone({ f: 190, f1: 120, type: 'sawtooth', dur: 1.7, vol: .014 * i, attack: .5, wob: 14, pan: p }); else for (let k = 0; k < 5; k++) this.tone({ f: 330, f1: 210, type: 'square', dur: .11, vol: .014 * i, at: k * .32 + Math.random() * .1, pan: p }); }
  }
}
