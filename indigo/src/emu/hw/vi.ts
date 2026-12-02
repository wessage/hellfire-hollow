// Video Interface: TV timing, retrace interrupts and the external frame buffer (XFB) scanout.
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
  halfLine = 0;
  private lastLineStart = 0;
  private ev: SchedEvent;
  frames = 0;
  pal = false;

  constructor(private sys: System) {
    this.ev = sys.sched.event('vi', () => this.tick());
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
    if (pal) {
      this.set32(0x0C, (6 << 16) | 604); this.set32(0x10, (5 << 16) | 605);
    } else {
      this.set32(0x0C, (5 << 16) | 502); this.set32(0x10, (4 << 16) | 503);
    }
    this.set32(0x30, ((1 << 28) | ((pal ? 313 : 263) << 16) | 430) >>> 0); // DI0
    this.set32(0x34, ((1 << 28) | (1 << 16) | 1) >>> 0);   // DI1
    R[0x48 >> 1] = (40 << 8) | 40;                     // HSW: WPL/STD
    this.halfLine = 0;
    this.lastLineStart = this.sys.sched.now;
    this.sys.sched.schedule(this.ev, this.ticksPerHalfLine());
    this.updateInterrupts();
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

  /** Half lines in the odd field (first field of a frame). */
  oddHalfLines(): number { const n = this.fieldHalfLines(0x0C); return n > 100 ? n : (this.pal ? 625 : 525); }
  evenHalfLines(): number { const n = this.fieldHalfLines(0x10); return n > 100 ? n : (this.pal ? 625 : 525); }

  private tick(): void {
    const odd = this.oddHalfLines(), even = this.evenHalfLines();
    if (this.halfLine === 0 || this.halfLine === odd) {
      this.present();
      this.sys.si.poll();
    }
    this.halfLine++;
    if (this.halfLine >= odd + even) this.halfLine = 0;
    if (!(this.halfLine & 1)) this.lastLineStart = this.sys.sched.now;

    const hlw = this.hlw;
    const line = 1 + (this.halfLine >> 1);
    let changed = false;
    for (let i = 0; i < 4; i++) {
      const hi = this.regs[(0x30 >> 1) + i * 2];
      const lo = this.regs[(0x30 >> 1) + i * 2 + 1];
      const vct = hi & 0x7FF, hct = lo & 0x7FF;
      const target = hct > hlw ? 1 : 0;
      if (vct === line && (this.halfLine & 1) === target && !(hi & 0x8000)) {
        this.regs[(0x30 >> 1) + i * 2] = hi | 0x8000;
        changed = true;
      }
    }
    if (changed) this.updateInterrupts();
    this.sys.sched.schedule(this.ev, this.ticksPerHalfLine());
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
      case 0x2C: return 1 + (this.halfLine >> 1);
      case 0x2E: {
        const tphl = this.ticksPerHalfLine();
        const v = 1 + Math.floor(this.hlw * (this.sys.sched.now - this.lastLineStart) / tphl);
        return Math.max(1, Math.min(v, this.hlw * 2));
      }
      case 0x6E: return 0; // no component cable
      default: return this.regs[(off & 0x7F) >> 1];
    }
  }

  w16(off: number, v: number): void {
    off &= 0x7F;
    if (off === 0x2C || off === 0x2E) return;
    const old = this.regs[off >> 1];
    this.regs[off >> 1] = v;
    if (off >= 0x30 && off <= 0x3E && !(off & 2)) this.updateInterrupts();
    if (off === 0x02 && (v & 2) && !(old & 2)) {
      // VI reset bit
      this.regs[1] &= ~2;
    }
    if (off === 0x06 || off === 0x6C) {
      // timing changed: keep the beam where it is, adjust the next event
      this.sys.sched.schedule(this.ev, this.ticksPerHalfLine());
    }
  }

  save(): any { return { regs: Array.from(this.regs), halfLine: this.halfLine, pal: this.pal }; }
  load(o: any): void { this.regs.set(o.regs); this.halfLine = o.halfLine; this.pal = o.pal; this.sys.sched.schedule(this.ev, this.ticksPerHalfLine()); }
}
