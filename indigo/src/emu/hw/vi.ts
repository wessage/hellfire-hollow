// Video Interface: TV timing, retrace interrupts and the external frame buffer (XFB) scanout.
// The beam position is derived from time; events are only scheduled at half-lines where
// something happens (a field starts or a display interrupt matches).
import type { System } from '../system';
import type { SchedEvent } from '../scheduler';
import { CPU_HZ, INT } from '../constants';

export interface FrameInfo {
  /** physical address of the top (odd) field */
  top: number;
  /** physical address of the bottom (even) field */
  bottom: number;
  /** width in pixels */
  width: number;
  /** active lines per field */
  lines: number;
  /** bytes between consecutive lines of the same field */
  stride: number;
  interlaced: boolean;
  enabled: boolean;
  pal: boolean;
}

export class VideoInterface {
  readonly regs = new Uint16Array(0x80);
  /** half-line where the current frame started counting (time base) */
  private frameStart = 0;
  /** half-line number (0..total-1) reached by the last processed event */
  halfLine = 0;
  private ev: SchedEvent;
  frames = 0;
  pal = false;

  constructor(private sys: System) {
    this.ev = sys.sched.event('vi', () => this.onEvent());
  }

  reset(pal: boolean): void {
    this.pal = pal;
    this.regs.fill(0);
    const R = this.regs;
    // values the IPL leaves behind before a game takes over
    R[0x00 >> 1] = (pal ? 5 : 6);                      // EQU, ACV=0
    R[0x02 >> 1] = 1 | ((pal ? 1 : 0) << 8);            // ENB, FMT
    this.set32(0x04, ((71 << 24) | (105 << 16) | (pal ? 432 : 429)) >>> 0); // HTR0: HCS HCE HLW
    this.set32(0x08, ((373 << 17) | (162 << 7) | 64) >>> 0); // HTR1
    if (pal) { this.set32(0x0C, (6 << 16) | 604); this.set32(0x10, (5 << 16) | 605); }
    else { this.set32(0x0C, (5 << 16) | 502); this.set32(0x10, (4 << 16) | 503); }
    this.set32(0x30, ((1 << 28) | ((pal ? 313 : 263) << 16) | 430) >>> 0); // DI0
    this.set32(0x34, ((1 << 28) | (1 << 16) | 1) >>> 0);   // DI1
    R[0x48 >> 1] = (40 << 8) | 40;                     // HSW: WPL/STD
    this.halfLine = 0;
    this.frameStart = this.sys.sched.now;
    this.updateInterrupts();
    this.scheduleAfter(this.totalHalfLines() - 1);
  }

  private get32(off: number): number { return ((this.regs[off >> 1] << 16) | this.regs[(off >> 1) + 1]) >>> 0; }
  private set32(off: number, v: number): void { this.regs[off >> 1] = v >>> 16; this.regs[(off >> 1) + 1] = v & 0xFFFF; }

  get hlw(): number { return (this.regs[0x06 >> 1] & 0x3FF) || (this.pal ? 432 : 429); }

  ticksPerHalfLine(): number {
    const clk = (this.regs[0x6C >> 1] & 1) ? 54_000_000 : 27_000_000;
    return Math.max(100, Math.round(2 * CPU_HZ / clk * this.hlw));
  }

  private fieldHalfLines(vtOff: number): number {
    const vtr = this.regs[0];
    const equ = vtr & 0xF, acv = (vtr >>> 4) & 0x3FF;
    const prb = this.regs[(vtOff >> 1) + 1] & 0x3FF;
    const psb = this.regs[vtOff >> 1] & 0x3FF;
    return 3 * equ + prb + 2 * acv + psb;
  }

  oddHalfLines(): number { const n = this.fieldHalfLines(0x0C); return n > 100 ? n : (this.pal ? 625 : 525); }
  evenHalfLines(): number { const n = this.fieldHalfLines(0x10); return n > 100 ? n : (this.pal ? 625 : 525); }
  totalHalfLines(): number { return this.oddHalfLines() + this.evenHalfLines(); }

  /** Half-line the beam is on right now (0..total-1). */
  private currentHalfLine(): number {
    const tph = this.ticksPerHalfLine();
    const n = Math.floor((this.sys.sched.now - this.frameStart) / tph);
    const total = this.totalHalfLines();
    return ((n % total) + total) % total;
  }

  /** The half-line (0..total-1) at which display interrupt i fires, or -1. */
  private diHalfLine(i: number): number {
    const hi = this.regs[(0x30 >> 1) + i * 2], lo = this.regs[(0x30 >> 1) + i * 2 + 1];
    const vct = hi & 0x7FF, hct = lo & 0x7FF;
    if (!vct) return -1;
    const target = hct > this.hlw ? 1 : 0;
    const hl = (vct - 1) * 2 + target;
    return hl < this.totalHalfLines() ? hl : -1;
  }

  private onEvent(): void {
    const odd = this.oddHalfLines();
    const hl = this.currentHalfLine();
    this.halfLine = hl;
    if (hl === 0 || hl === odd) {
      this.present();
      this.sys.si.poll();
    }
    let changed = false;
    for (let i = 0; i < 4; i++) {
      if (this.diHalfLine(i) === hl) {
        const k = (0x30 >> 1) + i * 2;
        if (!(this.regs[k] & 0x8000)) { this.regs[k] |= 0x8000; changed = true; }
      }
    }
    if (changed) this.updateInterrupts();
    // keep the time base from growing forever
    const tph = this.ticksPerHalfLine(), total = this.totalHalfLines();
    if (hl === 0 && this.sys.sched.now - this.frameStart > total * tph) {
      this.frameStart += Math.floor((this.sys.sched.now - this.frameStart) / (total * tph)) * total * tph;
    }
    this.scheduleAfter(hl);
  }

  private scheduleAfter(hl: number): void {
    const total = this.totalHalfLines(), odd = this.oddHalfLines();
    const tph = this.ticksPerHalfLine();
    const elapsed = Math.floor((this.sys.sched.now - this.frameStart) / tph);
    let best = Infinity;
    const consider = (t: number) => {
      if (t < 0) return;
      let d = t - hl;
      if (d <= 0) d += total;
      if (d < best) best = d;
    };
    consider(0); consider(odd);
    for (let i = 0; i < 4; i++) consider(this.diHalfLine(i));
    this.sys.sched.scheduleAt(this.ev, this.frameStart + (elapsed + best) * tph);
  }

  updateInterrupts(): void {
    let active = false;
    for (let i = 0; i < 4; i++) {
      const hi = this.regs[(0x30 >> 1) + i * 2];
      if ((hi & 0x8000) && (hi & 0x1000)) active = true;
    }
    this.sys.pi.setInterrupt(INT.VI, active);
  }

  xfbAddr(off: number): number {
    const v = this.get32(off);
    const fbb = v & 0xFFFFFF;
    return ((v & 0x10000000) ? (fbb << 5) : fbb) >>> 0;
  }

  frameInfo(): FrameInfo {
    const R = this.regs;
    const dcr = R[1];
    const hsw = R[0x48 >> 1];
    const wpl = (hsw >>> 8) & 0x7F, std = hsw & 0xFF;
    const acv = (R[0] >>> 4) & 0x3FF;
    return {
      top: this.xfbAddr(0x1C),
      bottom: this.xfbAddr(0x24),
      width: wpl * 16,
      lines: acv,
      stride: std * 32,
      interlaced: (dcr & 4) === 0,
      enabled: (dcr & 1) !== 0 && acv > 0 && wpl > 0,
      pal: ((dcr >>> 8) & 3) === 1,
    };
  }

  private present(): void {
    this.frames++;
    this.sys.presentFrame(this.frameInfo());
  }

  r16(off: number): number {
    switch (off) {
      case 0x2C: return 1 + (this.currentHalfLine() >> 1);
      case 0x2E: {
        const tph = this.ticksPerHalfLine();
        const into = (this.sys.sched.now - this.frameStart) % (tph * 2);
        const v = 1 + Math.floor(this.hlw * 2 * into / (tph * 2));
        return Math.max(1, Math.min(v, this.hlw * 2));
      }
      case 0x6E: return 0; // no component cable
      default: return this.regs[(off & 0x7F) >> 1];
    }
  }

  w16(off: number, v: number): void {
    off &= 0x7F;
    if (off === 0x2C || off === 0x2E) return;
    this.regs[off >> 1] = v;
    if (off >= 0x30 && off <= 0x3E) { if (!(off & 2)) this.updateInterrupts(); this.reschedule(); }
    else if (off === 0x02 && (v & 2)) this.regs[1] &= ~2; // reset bit
    else if (off === 0x06 || off === 0x6C || off <= 0x12) this.reschedule();
  }

  private reschedule(): void {
    this.sys.sched.remove(this.ev);
    this.scheduleAfter(this.currentHalfLine());
  }

  save(): any { return { regs: Array.from(this.regs), halfLine: this.halfLine, pal: this.pal, frameStart: this.frameStart }; }
  load(o: any): void { this.regs.set(o.regs); this.halfLine = o.halfLine; this.pal = o.pal; this.frameStart = o.frameStart ?? this.sys.sched.now; this.reschedule(); }
}
