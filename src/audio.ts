export type Ambient = 'title' | 'camp' | 'valley' | 'forest';
export type SfxName = 'click' | 'place' | 'splash' | 'bend' | 'success' | 'talk' | 'walk' | 'spark' | 'knock';

const SCALES: Record<Ambient, number[]> = {
  title: [261.63, 293.66, 329.63, 392, 440],
  camp: [392, 440, 493.88, 587.33, 659.25],
  valley: [349.23, 392, 440, 523.25, 587.33],
  forest: [293.66, 349.23, 392, 440, 523.25],
};

const MELODY: Record<Ambient, number[]> = {
  title: [0, 2, 4, 2, 3, 4, 2, 1, 0, 2, 1, 0],
  camp: [0, 1, 2, 4, 2, 1, 0, 2, 3, 2, 1, 0],
  valley: [0, 2, 3, 4, 3, 2, 1, 2, 0, 1, 2, 4],
  forest: [0, 2, 1, 3, 2, 4, 2, 1, 0, 1, 0, 2],
};

class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicLevel = 0.72;
  private sfxLevel = 0.85;
  private muted = false;
  private ambientKind: Ambient | null = null;
  private nodes: AudioNode[] = [];
  private timers: number[] = [];
  private nextNote = 0;
  private step = 0;
  private scheduler: number | null = null;
  private started = false;
  private lastWalk = 0;

  unlock(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    if (!this.started && this.ambientKind) this.startBed(this.ambientKind);
  }

  setMix(music: number, sfx: number, muted: boolean): void {
    this.musicLevel = music;
    this.sfxLevel = sfx;
    this.muted = muted;
    this.applyGains();
  }

  ambient(kind: Ambient): void {
    if (this.ambientKind === kind && this.started) return;
    this.ambientKind = kind;
    if (this.ctx && this.ctx.state === 'running') this.startBed(kind);
  }

  sfx(name: SfxName): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || ctx.state !== 'running') return;
    if (name === 'walk') {
      const now = performance.now();
      if (now - this.lastWalk < 280) return;
      this.lastWalk = now;
    }
    const t = ctx.currentTime;
    if (name === 'click' || name === 'talk') {
      this.tone(name === 'talk' ? 520 : 640, t, 0.07, 'sine', 0.05);
      this.tone(name === 'talk' ? 660 : 880, t + 0.05, 0.08, 'sine', 0.04);
    } else if (name === 'place') {
      this.tone(180, t, 0.09, 'triangle', 0.07);
      this.noise(t, 0.06, 900, 0.04);
    } else if (name === 'splash') {
      this.noise(t, 0.28, 700, 0.12, 'lowpass');
      this.tone(220, t, 0.2, 'sine', 0.05);
    } else if (name === 'bend') {
      this.slide(240, 90, t, 0.35, 0.06);
    } else if (name === 'success') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, t + i * 0.09, 0.22, 'triangle', 0.06));
    } else if (name === 'spark') {
      this.tone(1200 + Math.random() * 400, t, 0.08, 'sine', 0.03);
    } else if (name === 'walk') {
      this.noise(t, 0.04, 300, 0.02, 'lowpass');
    } else if (name === 'knock') {
      this.tone(180, t, 0.05, 'triangle', 0.05);
      this.noise(t, 0.04, 400, 0.03, 'bandpass');
    }
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      const music = ctx.createGain();
      const sfx = ctx.createGain();
      music.connect(master);
      sfx.connect(master);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.musicGain = music;
      this.sfxGain = sfx;
      this.applyGains();
      return ctx;
    } catch {
      return null;
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.master || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const m = this.muted ? 0 : this.musicLevel * 0.9;
    const s = this.muted ? 0 : this.sfxLevel;
    this.master.gain.setTargetAtTime(1, now, 0.02);
    this.musicGain.gain.setTargetAtTime(m, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(s, now, 0.03);
  }

  private stopBed(): void {
    if (this.scheduler !== null) {
      window.clearInterval(this.scheduler);
      this.scheduler = null;
    }
    for (const id of this.timers) window.clearInterval(id);
    this.timers = [];
    for (const node of this.nodes) {
      try {
        const stoppable = node as AudioScheduledSourceNode;
        stoppable.stop?.();
        node.disconnect();
      } catch {
        /* already stopped */
      }
    }
    this.nodes = [];
    this.started = false;
  }

  private startBed(kind: Ambient): void {
    const ctx = this.ensure();
    if (!ctx || !this.musicGain) return;
    this.stopBed();
    this.ambientKind = kind;
    this.started = true;
    const scale = SCALES[kind];
    const melody = MELODY[kind];
    const padGain = ctx.createGain();
    padGain.gain.value = kind === 'forest' ? 0.03 : 0.045;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'forest' ? 900 : 1400;
    padGain.connect(filter);
    filter.connect(this.musicGain);
    this.nodes.push(filter, padGain);
    [0, 2, 4].forEach((deg, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = scale[deg] / 2;
      o.detune.value = (i - 1) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      o.connect(g);
      g.connect(padGain);
      o.start();
      this.nodes.push(o, g);
    });
    this.step = 0;
    this.nextNote = ctx.currentTime + 0.05;
    const stepDur = kind === 'forest' ? 0.62 : 0.5;
    this.scheduler = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      while (this.nextNote < this.ctx.currentTime + 0.25) {
        const deg = melody[this.step % melody.length];
        const freq = scale[deg];
        const accent = this.step % 4 === 0;
        this.tone(freq, this.nextNote, accent ? 0.42 : 0.28, 'triangle', accent ? 0.055 : 0.038, this.musicGain!);
        this.nextNote += stepDur;
        this.step += 1;
      }
    }, 80);
    if (kind === 'valley' || kind === 'title') this.loopNoise(kind === 'valley' ? 0.045 : 0.02, 480, 'bandpass', 0.7);
    if (kind === 'forest') {
      this.loopNoise(0.03, 500, 'lowpass', 0.4);
      this.timers.push(window.setInterval(() => this.cricket(), 700 + Math.random() * 500));
    }
    if (kind === 'camp') this.timers.push(window.setInterval(() => this.crackle(), 160));
  }

  private loopNoise(amount: number, freq: number, type: BiquadFilterType, q: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = amount;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = amount * 0.35;
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start();
    lfo.start();
    this.nodes.push(src, filter, g, lfo, lfoGain);
  }

  private crackle(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.noise(this.ctx.currentTime, 0.03 + Math.random() * 0.05, 1800, 0.03, 'highpass');
  }

  private cricket(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.musicGain) return;
    const t = this.ctx.currentTime;
    this.tone(3600 + Math.random() * 800, t, 0.035, 'sine', 0.02, this.musicGain);
  }

  private tone(freq: number, when: number, dur: number, type: OscillatorType, gain: number, dest?: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(dest ?? this.sfxGain ?? ctx.destination);
    o.start(when);
    o.stop(when + dur + 0.03);
  }

  private slide(from: number, to: number, when: number, dur: number, gain: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, when);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, to), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(when);
    o.stop(when + dur + 0.02);
  }

  private noise(when: number, dur: number, freq: number, gain: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(when);
    src.stop(when + dur + 0.02);
  }
}

export const audio = new AudioBus();
