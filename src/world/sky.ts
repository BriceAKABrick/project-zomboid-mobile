import { clamp, damp, lerp, rng, smooth, type V3 } from '../core/math';
import type { Sky } from '../render/renderer';

export type WeatherKind = 'clear' | 'overcast' | 'rain' | 'storm' | 'fog';
export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: 'Clear', overcast: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog' };
const TARGET: Record<WeatherKind, { cloud: number; rain: number; fog: number; wind: number }> = {
  clear: { cloud: 0, rain: 0, fog: 0, wind: .35 }, overcast: { cloud: .75, rain: 0, fog: .06, wind: .6 }, rain: { cloud: .9, rain: .65, fog: .16, wind: .9 }, storm: { cloud: 1, rain: 1, fog: .2, wind: 1.9 }, fog: { cloud: .7, rain: 0, fog: .95, wind: .12 },
};
export interface TimeState { minutes: number; weather: WeatherKind; next: number; wet: number; roll: number }
export const START_MIN = 15 * 60 + 40; // first afternoon
const SUNRISE = 6.9, SUNSET = 18.6;

/** Clock, weather and the light they produce. */
export class Environment {
  s: TimeState = { minutes: START_MIN, weather: 'clear', next: START_MIN + 420, wet: .12, roll: 0 };
  cloud = 0; rain = 0; fog = 0; wind = .35; flash = 0; dayLengthMin = 60; /** 1 = normal; higher brings more rain */ freq = 1; private flashT = 6; onThunder: (d: number) => void = () => {};
  constructor(private seed: number) {}
  get day() { return Math.floor(this.s.minutes / 1440) + 1; }
  get hour() { return (this.s.minutes % 1440) / 60; }
  clock() { const m = Math.floor(this.s.minutes % 1440), h = Math.floor(m / 60), h12 = h % 12 || 12; return `${h12}:${String(Math.floor(m % 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
  setWeather(w: WeatherKind) { this.s.weather = w; this.s.next = this.s.minutes + 180; }
  snap() { const t = TARGET[this.s.weather]; Object.assign(this, t); }
  update(dt: number, advance: boolean) {
    if (advance) this.s.minutes += (dt * 1440) / (this.dayLengthMin * 60);
    if (this.s.minutes >= this.s.next) {
      this.s.roll++; const r = rng(this.seed * 31 + this.s.roll * 977), v = Math.pow(r(), 1 / this.freq), c = this.s.weather;
      this.s.weather = c === 'storm' ? 'rain' : c === 'rain' ? (v < .4 ? 'storm' : 'overcast') : v < .36 ? 'clear' : v < .62 ? 'overcast' : v < .82 ? 'rain' : 'fog';
      this.s.next = this.s.minutes + (this.s.weather === 'clear' ? 360 : 150) + r() * 300;
    }
    const t = TARGET[this.s.weather], k = .12;
    this.cloud = damp(this.cloud, t.cloud, k, dt); this.rain = damp(this.rain, t.rain, k, dt); this.fog = damp(this.fog, t.fog + this.dawnMist(), k, dt); this.wind = damp(this.wind, t.wind, k, dt);
    this.s.wet = clamp(this.s.wet + dt * (this.rain > .1 ? .02 * this.rain : -.0022), 0, 1);
    this.flash = Math.max(0, this.flash - dt * 3.4);
    if (this.s.weather === 'storm' && this.rain > .6) { this.flashT -= dt; if (this.flashT < 0) { this.flash = .8 + Math.random() * .4; this.flashT = 5 + Math.random() * 14; this.onThunder(.4 + Math.random() * 2.2); } }
  }
  /** Air temperature outdoors in Celsius. October, and slowly getting colder. */
  get temp() { return 9.5 + 6 * Math.cos(((this.hour - 15) / 24) * Math.PI * 2) - this.cloud * 1.5 - this.rain * 2 - Math.min(8, (this.day - 1) * .2); }
  private dawnMist() { const h = this.hour; return .28 * smooth(4.5, 6.5, h) * (1 - smooth(7.6, 9.5, h)); }
  /** 0 = noon, 1 = deep night. */
  get dark() { const h = this.hour; return clamp(1 - smooth(6.1, 7.7, h) + smooth(17.7, 19.4, h) + this.cloud * .12, 0, 1); }
  sky(): Sky {
    const h = this.hour, c = this.cloud, t = clamp((h - SUNRISE) / (SUNSET - SUNRISE), 0, 1), day = h > SUNRISE && h < SUNSET;
    let dir: V3, col: V3;
    if (day) {
      // step the sun every couple of game minutes so shadow edges hold still between moves
      const q = Math.round(t * 420) / 420, az = q * Math.PI, el = Math.max(.16, Math.sin(q * Math.PI) * .8);
      dir = [Math.cos(az) * Math.cos(el), Math.sin(el), (Math.sin(az) * .75 + .32) * Math.cos(el)];
      const low = 1 - smooth(.12, .62, Math.sin(t * Math.PI)), k = smooth(0, .07, t) * smooth(0, .07, 1 - t) * (1 - c * .9);
      col = [lerp(2.7, 2.75, low) * k, lerp(2.42, 1.5, low) * k, lerp(1.95, .66, low) * k];
    } else {
      dir = [-.42, .74, .52]; const n = (h >= SUNSET ? smooth(SUNSET + .3, SUNSET + 1.5, h) : 1 - smooth(SUNRISE - 1.2, SUNRISE - .2, h)) * (1 - c * .85); col = [.16 * n, .22 * n, .34 * n];
    }
    const l = Math.hypot(...dir); dir = [dir[0] / l, dir[1] / l, dir[2] / l];
    const d = 1 - clamp(1 - smooth(6.0, 7.6, h) + smooth(17.9, 19.5, h), 0, 1), dusk = Math.max(0, 1 - Math.abs(h - 18.3) / 1.3) + Math.max(0, 1 - Math.abs(h - 7) / 1.2);
    const m3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    let sky = m3([.045, .062, .105], [.74, .84, 1.0], d); sky = m3(sky, [.62, .46, .54], Math.min(1, dusk) * .45 * (1 - c)); sky = m3(sky, m3([.05, .06, .085], [.8, .85, .9], d), c * .85);
    const bounce: V3 = [sky[0] * .52, sky[1] * .47, sky[2] * .37];
    const ambIn = m3([.05, .055, .08], [.76, .73, .69], d * (1 - c * .25));
    const fogCol = m3([.05, .06, .085], [.6, .62, .62], d).map((v, i) => v + dusk * [.08, .03, -.02][i]) as V3;
    return { sunDir: dir, sunCol: col, sky, bounce, ambIn, fogCol, night: 1 - d };
  }
}
