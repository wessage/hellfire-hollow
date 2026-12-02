// Menu sounds, synthesized live with Web Audio (no recorded samples).

type Voice = 'tick' | 'bell' | 'pad' | 'blip';

export class Synth {
  ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private wet: GainNode | null = null;
  volume = 0.5;
  enabled = true;

  /** Create the audio context; call from a user gesture. */
  start(ctx?: AudioContext | null): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); return; }
    try {
      const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
      this.ctx = ctx ?? new AC();
    } catch { this.ctx = null; return; }
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(c.destination);
    // a small feedback delay network gives the chimes some space
    this.wet = c.createGain();
    this.wet.gain.value = 0.32;
    const d1 = c.createDelay(1), d2 = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter();
    d1.delayTime.value = 0.113; d2.delayTime.value = 0.171; fb.gain.value = 0.42;
    lp.type = 'lowpass'; lp.frequency.value = 3200;
    this.wet.connect(d1); d1.connect(d2); d2.connect(lp); lp.connect(fb); fb.connect(d1);
    lp.connect(this.out);
  }

  setVolume(v: number): void { this.volume = v; if (this.out) this.out.gain.value = v; }

  private ready(): AudioContext | null {
    if (!this.enabled || !this.ctx || !this.out) return null;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { });
    return this.ctx;
  }

  private tone(freq: number, dur: number, voice: Voice, when = 0, gain = 0.3): void {
    const c = this.ready();
    if (!c || !this.out || !this.wet) return;
    const t = c.currentTime + when;
    const g = c.createGain();
    g.connect(this.out); g.connect(this.wet);
    const oscs: OscillatorNode[] = [];
    const add = (type: OscillatorType, f: number, amp: number) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.frequency.value = f; og.gain.value = amp;
      o.connect(og); og.connect(g); oscs.push(o);
    };
    switch (voice) {
      case 'tick': add('sine', freq, 1); add('sine', freq * 3.01, 0.25); add('triangle', freq * 2, 0.2); break;
      case 'bell': add('sine', freq, 1); add('sine', freq * 2.76, 0.35); add('sine', freq * 5.4, 0.12); break;
      case 'pad': add('triangle', freq, 0.7); add('sine', freq * 1.005, 0.6); add('sine', freq * 2, 0.15); break;
      case 'blip': add('square', freq, 0.18); add('sine', freq, 0.8); break;
    }
    const attack = voice === 'pad' ? 0.06 : 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    for (const o of oscs) { o.start(t); o.stop(t + attack + dur + 0.05); }
  }

  /** semitones above A4 */
  private hz(semi: number): number { return 440 * Math.pow(2, semi / 12); }

  note(semi: number, dur: number, voice: Voice = 'bell'): void { this.tone(this.hz(semi), dur, voice, 0, voice === 'pad' ? 0.18 : 0.22); }

  thud(): void {
    const c = this.ready();
    if (!c || !this.out) return;
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + 0.3);
  }

  whoosh(): void {
    const c = this.ready();
    if (!c || !this.out || !this.wet) return;
    const t = c.currentTime, len = 0.45;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(2600, t + len);
    g.gain.value = 0.22;
    src.connect(bp); bp.connect(g); g.connect(this.out); g.connect(this.wet);
    src.start(t);
  }

  /** the closing chord of the boot sequence */
  chord(): void {
    const notes = [-9, -2, 3, 7, 10, 14];
    notes.forEach((n, i) => this.tone(this.hz(n), 2.4, i < 2 ? 'pad' : 'bell', i * 0.07, i < 2 ? 0.16 : 0.13));
  }

  move(): void { this.tone(this.hz(17), 0.07, 'blip', 0, 0.1); }
  select(): void { this.tone(this.hz(19), 0.09, 'bell', 0, 0.16); this.tone(this.hz(26), 0.16, 'bell', 0.06, 0.13); }
  back(): void { this.tone(this.hz(14), 0.08, 'bell', 0, 0.14); this.tone(this.hz(7), 0.14, 'bell', 0.05, 0.12); }
  error(): void { this.tone(this.hz(-6), 0.18, 'blip', 0, 0.12); this.tone(this.hz(-7), 0.22, 'blip', 0.1, 0.12); }
  open(): void { [7, 12, 16, 19].forEach((n, i) => this.tone(this.hz(n), 0.25, 'bell', i * 0.045, 0.1)); }
  power(): void { this.tone(this.hz(-21), 0.5, 'pad', 0, 0.2); this.tone(this.hz(-9), 0.6, 'bell', 0.05, 0.08); }
}
