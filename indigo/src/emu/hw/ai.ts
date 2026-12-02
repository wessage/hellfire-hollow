// Audio Interface: sample rate control, disc-stream sample counter and its interrupt.
import type { System } from '../system';
import type { SchedEvent } from '../scheduler';
import { INT, CPU_HZ } from '../constants';

export class AudioInterface {
  control = 0;
  volume = 0;
  sampleCount = 0;
  intTiming = 0;
  private lastTime = 0;
  private ev: SchedEvent;

  constructor(private sys: System) {
    this.ev = sys.sched.event('ai-counter', () => this.checkTiming());
  }

  reset(): void {
    this.control = 0; this.volume = 0; this.sampleCount = 0; this.intTiming = 0;
    this.lastTime = this.sys.sched.now;
    this.sys.sched.remove(this.ev);
    this.update();
  }

  /** Audio DMA sample rate (AIDFR: 0 = 48 kHz, 1 = 32 kHz). */
  dmaRate(): number { return (this.control & 0x40) ? 32000 : 48000; }
  /** Disc stream sample rate (AISFR: 0 = 32 kHz, 1 = 48 kHz). */
  streamRate(): number { return (this.control & 0x02) ? 48000 : 32000; }

  private cyclesPerSample(): number { return CPU_HZ / this.streamRate(); }

  private currentCount(): number {
    if (!(this.control & 1)) return this.sampleCount;
    return (this.sampleCount + Math.floor((this.sys.sched.now - this.lastTime) / this.cyclesPerSample())) >>> 0;
  }

  private latch(): void {
    this.sampleCount = this.currentCount();
    this.lastTime = this.sys.sched.now;
  }

  private update(): void {
    this.sys.pi.setInterrupt(INT.AI, (this.control & 0x08) !== 0 && (this.control & 0x04) !== 0);
  }

  private schedule(): void {
    this.sys.sched.remove(this.ev);
    if (!(this.control & 1)) return;
    const now = this.currentCount();
    let diff = (this.intTiming - now) >>> 0;
    if (diff === 0) diff = 1;
    if (diff > 0x10000000) return;
    this.sys.sched.schedule(this.ev, Math.ceil(diff * this.cyclesPerSample()));
  }

  private checkTiming(): void {
    if ((this.control & 1) && this.currentCount() >= this.intTiming && !(this.control & 0x08)) {
      this.control |= 0x08;
      this.update();
    }
  }

  r32(off: number): number {
    switch (off) {
      case 0x00: return this.control;
      case 0x04: return this.volume;
      case 0x08: return this.currentCount();
      case 0x0C: return this.intTiming;
    }
    return 0;
  }

  w32(off: number, v: number): void {
    v >>>= 0;
    switch (off) {
      case 0x00: {
        this.latch();
        let c = this.control;
        c = (c & ~(0x01 | 0x02 | 0x04 | 0x10 | 0x40)) | (v & (0x01 | 0x02 | 0x04 | 0x10 | 0x40));
        if (v & 0x08) c &= ~0x08;
        if (v & 0x20) { this.sampleCount = 0; }
        this.control = c;
        this.update();
        this.schedule();
        break;
      }
      case 0x04: this.volume = v; break;
      case 0x08: this.sampleCount = v; this.lastTime = this.sys.sched.now; this.schedule(); break;
      case 0x0C: this.intTiming = v; this.schedule(); break;
    }
  }

  save(): any { this.latch(); return { control: this.control, volume: this.volume, sampleCount: this.sampleCount, intTiming: this.intTiming }; }
  load(o: any): void { Object.assign(this, o); this.lastTime = this.sys.sched.now; this.update(); this.schedule(); }
}
