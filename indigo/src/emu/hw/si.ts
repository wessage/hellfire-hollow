// Serial Interface: the four controller ports.
import type { System } from '../system';
import type { SchedEvent } from '../scheduler';
import { INT } from '../constants';

/** Button bits as the controller reports them. */
export const PAD = {
  LEFT: 0x0001, RIGHT: 0x0002, DOWN: 0x0004, UP: 0x0008, Z: 0x0010, R: 0x0020, L: 0x0040,
  USE_ORIGIN: 0x0080, A: 0x0100, B: 0x0200, X: 0x0400, Y: 0x0800, START: 0x1000, GET_ORIGIN: 0x2000,
} as const;

export class PadState {
  connected = true;
  buttons = 0;
  stickX = 0x80;
  stickY = 0x80;
  substickX = 0x80;
  substickY = 0x80;
  triggerL = 0;
  triggerR = 0;
  rumble = false;
}

export class SerialInterface {
  readonly pads: PadState[] = [new PadState(), new PadState(), new PadState(), new PadState()];
  private out = new Uint32Array(4);
  private inHi = new Uint32Array(4);
  private inLo = new Uint32Array(4);
  private mode = new Uint8Array(4);
  pollReg = 0;
  comcsr = 0;
  status = 0;
  exiClock = 0;
  readonly buf = new Uint8Array(128);
  private ev: SchedEvent;

  constructor(private sys: System) {
    this.ev = sys.sched.event('si-transfer', () => this.finishTransfer());
    for (let i = 1; i < 4; i++) this.pads[i].connected = false;
  }

  reset(): void {
    this.out.fill(0); this.inHi.fill(0); this.inLo.fill(0); this.mode.fill(3);
    this.pollReg = 0; this.comcsr = 0; this.status = 0; this.exiClock = 0; this.buf.fill(0);
    this.sys.sched.remove(this.ev);
    this.update();
  }

  private padHi(ch: number): number {
    const p = this.pads[ch];
    if (!p.connected) return 0x80000000;
    return (((p.buttons | PAD.USE_ORIGIN) & 0x3FFF) << 16 | (p.stickX & 0xFF) << 8 | (p.stickY & 0xFF)) >>> 0;
  }

  private padLo(ch: number): number {
    const p = this.pads[ch];
    if (!p.connected) return 0;
    const m = this.mode[ch];
    if (m === 3) return ((p.substickX & 0xFF) << 24 | (p.substickY & 0xFF) << 16 | (p.triggerL & 0xFF) << 8 | (p.triggerR & 0xFF)) >>> 0;
    if (m === 1) return ((p.substickX >> 4) << 28 | (p.substickY >> 4) << 24 | (p.triggerL & 0xFF) << 16 | (p.triggerR & 0xFF) << 8) >>> 0;
    if (m === 2) return ((p.substickX >> 4) << 28 | (p.substickY >> 4) << 24 | (p.triggerL >> 4) << 20 | (p.triggerR >> 4) << 16) >>> 0;
    if (m === 4) return ((p.substickX & 0xFF) << 24 | (p.substickY & 0xFF) << 16) >>> 0;
    return ((p.substickX & 0xFF) << 24 | (p.substickY & 0xFF) << 16 | (p.triggerL >> 4) << 12 | (p.triggerR >> 4) << 8) >>> 0;
  }

  /** Called by the VI once per field: latch fresh controller data. */
  poll(): void {
    for (let ch = 0; ch < 4; ch++) {
      this.inHi[ch] = this.padHi(ch);
      this.inLo[ch] = this.padLo(ch);
      this.status |= 0x20 << ((3 - ch) * 8); // RDSTn
    }
    this.update();
  }

  private update(): void {
    if (this.status & 0x20202020) this.comcsr |= 0x10000000; else this.comcsr &= ~0x10000000; // RDSTINT
    const rdst = (this.comcsr & 0x10000000) && (this.comcsr & 0x08000000);
    const tc = (this.comcsr & 0x80000000) && (this.comcsr & 0x40000000);
    this.sys.pi.setInterrupt(INT.SI, !!(rdst || tc));
  }

  /** Run a command in the SI I/O buffer against the selected device. Returns the response length or -1. */
  private runBuffer(ch: number, outLen: number): number {
    const p = this.pads[ch];
    if (!p.connected) return -1;
    const cmd = this.buf[0];
    const b = this.buf;
    switch (cmd) {
      case 0x00: case 0xFF: // id / reset
        b[0] = 0x09; b[1] = 0x00; b[2] = 0x00;
        return 3;
      case 0x40: { // direct poll
        this.mode[ch] = b[1];
        const hi = this.padHi(ch), lo = this.padLo(ch);
        for (let i = 0; i < 4; i++) { b[i] = (hi >>> (24 - i * 8)) & 0xFF; b[4 + i] = (lo >>> (24 - i * 8)) & 0xFF; }
        return 8;
      }
      case 0x41: case 0x42: { // origin / recalibrate
        b.set([0x00, 0x80, 0x80, 0x80, 0x80, 0x80, 0x00, 0x00, 0x00, 0x00]);
        return 10;
      }
      default:
        return 0;
    }
  }

  private startTransfer(): void {
    const ch = (this.comcsr >>> 1) & 3;
    let outLen = (this.comcsr >>> 16) & 0x7F; if (!outLen) outLen = 128;
    const res = this.runBuffer(ch, outLen);
    this.pendingResult = res;
    this.sys.sched.schedule(this.ev, 3000);
  }
  private pendingResult = 0;

  private finishTransfer(): void {
    if (!(this.comcsr & 1)) return;
    const ch = (this.comcsr >>> 1) & 3;
    this.comcsr &= ~1; // TSTART
    if (this.pendingResult < 0) {
      this.comcsr |= 0x20000000; // COMERR
      this.status |= 0x08 << ((3 - ch) * 8); // NOREP
    } else {
      this.comcsr &= ~0x20000000;
    }
    this.comcsr |= 0x80000000; // TCINT
    this.update();
  }

  r32(off: number): number {
    if (off >= 0x80) {
      const o = off - 0x80;
      return ((this.buf[o] << 24) | (this.buf[o + 1] << 16) | (this.buf[o + 2] << 8) | this.buf[o + 3]) >>> 0;
    }
    if (off < 0x30) {
      const ch = (off / 12) | 0, r = off % 12;
      if (r === 0) return this.out[ch];
      if (r === 4) {
        this.status &= ~(0x20 << ((3 - ch) * 8));
        this.update();
        return this.inHi[ch];
      }
      return this.inLo[ch];
    }
    switch (off) {
      case 0x30: return this.pollReg;
      case 0x34: return this.comcsr;
      case 0x38: return this.status;
      case 0x3C: return this.exiClock;
    }
    return 0;
  }

  peek32(off: number): number {
    if (off < 0x30 && off % 12 === 4) return this.inHi[(off / 12) | 0];
    return this.r32(off);
  }

  w32(off: number, v: number): void {
    v >>>= 0;
    if (off >= 0x80) {
      const o = off - 0x80;
      this.buf[o] = v >>> 24; this.buf[o + 1] = v >>> 16; this.buf[o + 2] = v >>> 8; this.buf[o + 3] = v;
      return;
    }
    if (off < 0x30) {
      const ch = (off / 12) | 0, r = off % 12;
      if (r === 0) this.out[ch] = v;
      return;
    }
    switch (off) {
      case 0x30: this.pollReg = v; break;
      case 0x34: {
        const keep = this.comcsr & (0x80000000 | 0x20000000 | 0x10000000 | 1);
        let n = (v & (0x40000000 | 0x08000000 | 0x007F0000 | 0x00007F00 | 0x6)) | keep;
        if (v & 0x80000000) n &= ~0x80000000; // clear TCINT
        this.comcsr = n >>> 0;
        if (v & 1) { this.comcsr |= 1; this.startTransfer(); }
        this.update();
        break;
      }
      case 0x38: {
        // write-1-to-clear error bits, WR sends output buffers
        const clearMask = v & 0x0F0F0F0F;
        this.status &= ~clearMask;
        if (v & 0x80000000) {
          for (let ch = 0; ch < 4; ch++) {
            const o = this.out[ch];
            if (((o >>> 16) & 0xFF) === 0x40) {
              this.mode[ch] = (o >>> 8) & 0xFF;
              this.pads[ch].rumble = (o & 3) === 1;
            }
          }
          this.status &= ~(0x80000000 | 0x10101010);
        }
        this.status >>>= 0;
        break;
      }
      case 0x3C: this.exiClock = v; break;
    }
  }

  save(): any {
    return { out: Array.from(this.out), inHi: Array.from(this.inHi), inLo: Array.from(this.inLo), mode: Array.from(this.mode), pollReg: this.pollReg, comcsr: this.comcsr, status: this.status, buf: Array.from(this.buf) };
  }
  load(o: any): void {
    this.out.set(o.out); this.inHi.set(o.inHi); this.inLo.set(o.inLo); this.mode.set(o.mode);
    this.pollReg = o.pollReg; this.comcsr = o.comcsr; this.status = o.status; this.buf.set(o.buf);
    this.update();
  }
}
