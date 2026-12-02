// Web Audio output for the console's audio DMA stream (16-bit big-endian stereo).

export class AudioOut {
  ctx: AudioContext | null = null;
  private node: ScriptProcessorNode | null = null;
  private gain: GainNode | null = null;
  private ring = new Float32Array(1 << 16);    // interleaved stereo
  private rd = 0;
  private wr = 0;
  private phase = 0;
  private lastL = 0;
  private lastR = 0;
  volume = 0.8;
  muted = false;
  mono = false;
  swap = false;
  /** emulation speed hint: below 1 we stretch nothing, just accept gaps */
  enabled = true;

  private get outRate(): number { return this.ctx ? this.ctx.sampleRate : 48000; }

  /** Must be called from a user gesture at least once (browser autoplay rules). */
  start(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC({ latencyHint: 'interactive' });
    } catch { return; }
    const ctx = this.ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = this.volume;
    this.gain.connect(ctx.destination);
    this.node = ctx.createScriptProcessor(2048, 0, 2);
    this.node.onaudioprocess = (e) => this.fill(e.outputBuffer);
    this.node.connect(this.gain);
  }

  setVolume(v: number): void { this.volume = v; if (this.gain) this.gain.gain.value = this.muted ? 0 : v; }
  setMuted(m: boolean): void { this.muted = m; if (this.gain) this.gain.gain.value = m ? 0 : this.volume; }

  private available(): number { return (this.wr - this.rd + this.ring.length) % this.ring.length; }

  private fill(buf: AudioBuffer): void {
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const ring = this.ring, mask = ring.length - 1;
    let rd = this.rd;
    const n = L.length;
    for (let i = 0; i < n; i++) {
      if (rd === this.wr) {
        // underrun: fade toward silence
        this.lastL *= 0.995; this.lastR *= 0.995;
        L[i] = this.lastL; R[i] = this.lastR;
        continue;
      }
      const l = ring[rd], r = ring[rd + 1];
      rd = (rd + 2) & mask;
      L[i] = l; R[i] = r;
      this.lastL = l; this.lastR = r;
    }
    this.rd = rd;
  }

  /** Queue `frames` stereo frames from RAM at `addr` sampled at `rate` Hz (null = silence). */
  push(ram: Uint8Array | null, addr: number, frames: number, rate: number): void {
    if (!this.ctx || !this.enabled) return;
    const ring = this.ring, mask = ring.length - 1;
    // keep latency bounded: drop input when more than ~250 ms is queued
    if (this.available() > this.outRate * 2 * 0.25) return;
    const step = rate / this.outRate;
    let wr = this.wr;
    for (let f = 0; f < frames; f++) {
      let l = 0, r = 0;
      if (ram) {
        const o = addr + f * 4;
        l = ((ram[o] << 24) >> 16 | ram[o + 1]) / 32768;
        r = ((ram[o + 2] << 24) >> 16 | ram[o + 3]) / 32768;
        if (this.swap) { const t = l; l = r; r = t; }
        if (this.mono) { l = r = (l + r) * 0.5; }
      }
      // linear resampler from `rate` to the output rate
      while (this.phase < 1) {
        const a = this.phase;
        ring[wr] = this.prevL + (l - this.prevL) * a;
        ring[wr + 1] = this.prevR + (r - this.prevR) * a;
        wr = (wr + 2) & mask;
        this.phase += step;
      }
      this.phase -= 1;
      this.prevL = l; this.prevR = r;
    }
    this.wr = wr;
  }
  private prevL = 0;
  private prevR = 0;

  clear(): void { this.rd = this.wr = 0; this.phase = 0; }

  suspend(): void { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume(): void { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
}
