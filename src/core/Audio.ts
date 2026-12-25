import { clamp } from './rng';

/** Bütün sesler Web Audio ile kodda üretilir; indirilecek ses dosyası yoktur. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambient!: GainNode;
  private ambientFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private volume = 0.7;
  private muted = false;
  private beat = 0;

  /** Tarayıcı kuralı gereği ilk tıklama olayının içinden çağrılmalıdır. */
  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const wind = c.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    this.ambientFilter = c.createBiquadFilter();
    this.ambientFilter.type = 'bandpass';
    this.ambientFilter.frequency.value = 320;
    this.ambientFilter.Q.value = 0.6;
    this.ambient = c.createGain();
    this.ambient.gain.value = 0;
    wind.connect(this.ambientFilter).connect(this.ambient).connect(this.master);
    wind.start();
    this.apply();
  }

  setVolume(v: number) {
    this.volume = v;
    this.apply();
  }
  setMuted(m: boolean) {
    this.muted = m;
    this.apply();
  }
  private apply() {
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }

  private burst(o: { t?: number; dur: number; gain: number; type?: BiquadFilterType; from: number; to?: number; q?: number; pan?: number }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + (o.t ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'lowpass';
    f.Q.value = o.q ?? 0.7;
    f.frequency.setValueAtTime(o.from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to ?? o.from), t + o.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(o.gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.dur);
    const p = c.createStereoPanner();
    p.pan.value = clamp(o.pan ?? 0, -1, 1);
    src.connect(f).connect(g).connect(p).connect(this.master);
    src.start(t, Math.random() * 1.2, o.dur + 0.05);
  }

  private tone(o: { t?: number; dur: number; gain: number; type?: OscillatorType; from: number; to?: number }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + (o.t ?? 0);
    const osc = c.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to ?? o.from), t + o.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  shot(heavy: boolean) {
    this.burst({ dur: 0.16, gain: 1.1, from: 7000, to: 700 });
    this.burst({ dur: 0.55, gain: 0.7, from: 1500, to: 120 });
    this.tone({ dur: 0.28, gain: 0.9, from: heavy ? 120 : 150, to: 38 });
    // Uzaklaşan yankılar
    [0.22, 0.47, 0.82, 1.25].forEach((t, i) => this.burst({ t, dur: 0.6 + i * 0.15, gain: 0.22 / (i + 1), from: 900 - i * 170, to: 110, pan: i % 2 ? 0.6 : -0.6 }));
  }
  boltOpen() {
    this.burst({ dur: 0.05, gain: 0.35, type: 'bandpass', from: 2600, q: 3 });
    this.burst({ t: 0.09, dur: 0.09, gain: 0.25, type: 'bandpass', from: 1700, to: 2600, q: 2 });
  }
  boltClose() {
    this.burst({ dur: 0.08, gain: 0.25, type: 'bandpass', from: 2400, to: 1500, q: 2 });
    this.burst({ t: 0.09, dur: 0.05, gain: 0.45, type: 'bandpass', from: 3100, q: 4 });
    this.tone({ t: 0.09, dur: 0.05, gain: 0.12, type: 'square', from: 210, to: 120 });
  }
  shell() {
    [0, 0.12, 0.2].forEach((t, i) => this.tone({ t, dur: 0.07, gain: 0.05 / (i + 1), type: 'triangle', from: 3300 + i * 400 }));
  }
  dry() {
    this.burst({ dur: 0.04, gain: 0.3, type: 'bandpass', from: 3500, q: 5 });
  }
  hitBody() {
    this.tone({ dur: 0.09, gain: 0.3, type: 'square', from: 520, to: 330 });
  }
  hitHead() {
    this.tone({ dur: 0.1, gain: 0.32, type: 'square', from: 880, to: 1320 });
    this.tone({ t: 0.07, dur: 0.22, gain: 0.3, type: 'triangle', from: 1760, to: 1740 });
  }
  /** X-ray: merminin havada ve dokuda süzülmesi. */
  whoosh() {
    this.burst({ dur: 0.5, gain: 0.4, type: 'bandpass', from: 300, to: 1500, q: 1.5 });
    this.tone({ dur: 1.6, gain: 0.35, from: 62, to: 34 });
  }
  crack() {
    [0, 0.035, 0.08].forEach((t, i) => this.burst({ t, dur: 0.07, gain: 0.7 / (i + 1), type: 'bandpass', from: 2300 - i * 500, to: 700, q: 2.5 }));
    this.tone({ dur: 0.1, gain: 0.3, type: 'triangle', from: 240, to: 90 });
  }
  squish() {
    this.burst({ dur: 0.24, gain: 0.7, from: 900, to: 160, q: 3 });
    this.tone({ dur: 0.18, gain: 0.3, from: 130, to: 55 });
  }
  /** Çarpma sesi mesafeye göre gecikir (ses hızı 340 m/sn). */
  impact(distance: number, metal: boolean) {
    const t = distance / 340;
    const gain = clamp(0.4 - distance / 1100, 0.06, 0.4);
    this.burst({ t, dur: 0.12, gain, from: metal ? 5200 : 1500, to: metal ? 2600 : 200, type: metal ? 'bandpass' : 'lowpass', q: metal ? 6 : 0.7 });
    if (metal) this.tone({ t, dur: 0.35, gain: gain * 0.4, type: 'triangle', from: 1900, to: 1500 });
  }
  explosion(distance: number) {
    const t = distance / 340, gain = clamp(1.2 - distance / 500, 0.4, 1.1);
    this.burst({ t, dur: 0.25, gain, from: 5000, to: 400 });
    this.burst({ t, dur: 1.5, gain: gain * 0.8, from: 900, to: 50 });
    this.tone({ t, dur: 0.9, gain, from: 95, to: 24 });
  }
  glass(distance: number) {
    const t = distance / 340;
    [0, 0.05, 0.13, 0.2].forEach((d, i) => this.tone({ t: t + d, dur: 0.12, gain: 0.09 / (i * 0.5 + 1), type: 'triangle', from: 3900 - i * 430, to: 2900 - i * 300 }));
    this.burst({ t, dur: 0.18, gain: 0.25, type: 'highpass', from: 4200 });
  }
  enemyShot(distance: number, pan: number) {
    this.burst({ dur: 0.05, gain: 0.5, type: 'highpass', from: 3200, pan });
    this.burst({ t: Math.min(0.6, distance / 340), dur: 0.4, gain: 0.4, from: 1800, to: 160, pan });
  }
  hurt() {
    this.tone({ dur: 0.25, gain: 0.55, type: 'sawtooth', from: 160, to: 55 });
    this.burst({ dur: 0.2, gain: 0.5, from: 900, to: 120 });
  }
  alarm() {
    [0, 0.28, 0.56].forEach((t) => {
      this.tone({ t, dur: 0.13, gain: 0.13, type: 'square', from: 740 });
      this.tone({ t: t + 0.13, dur: 0.13, gain: 0.13, type: 'square', from: 560 });
    });
  }
  notice() {
    this.tone({ dur: 0.12, gain: 0.14, type: 'square', from: 620, to: 700 });
  }
  glint() {
    this.tone({ dur: 0.5, gain: 0.16, type: 'triangle', from: 1900, to: 2700 });
  }
  click() {
    this.tone({ dur: 0.04, gain: 0.12, type: 'square', from: 430 });
  }
  buy() {
    [520, 660, 880].forEach((f, i) => this.tone({ t: i * 0.07, dur: 0.12, gain: 0.16, type: 'square', from: f }));
  }
  win() {
    [392, 494, 587, 784].forEach((f, i) => this.tone({ t: i * 0.12, dur: 0.3, gain: 0.2, type: 'triangle', from: f }));
  }
  lose() {
    [330, 262, 196].forEach((f, i) => this.tone({ t: i * 0.2, dur: 0.35, gain: 0.2, type: 'triangle', from: f }));
  }

  /** Rüzgâr uğultusu; nefes tutulunca kısılır ve yerini kalp atışına bırakır. */
  ambience(dt: number, windSpeed: number, holding: boolean, playing: boolean) {
    const c = this.ctx;
    if (!c) return;
    const level = playing ? (holding ? 0.012 : 0.035 + windSpeed * 0.012) : 0.03;
    this.ambient.gain.setTargetAtTime(level, c.currentTime, 0.25);
    this.ambientFilter.frequency.setTargetAtTime(holding ? 160 : 260 + windSpeed * 40, c.currentTime, 0.3);
    if (!holding || !playing) {
      this.beat = 0.1;
      return;
    }
    this.beat -= dt;
    if (this.beat <= 0) {
      this.beat = 0.85;
      this.tone({ dur: 0.13, gain: 0.55, from: 68, to: 40 });
      this.tone({ t: 0.2, dur: 0.12, gain: 0.35, from: 58, to: 36 });
    }
  }
}
