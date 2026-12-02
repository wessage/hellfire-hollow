// DVD Interface: disc drive commands and DMA into main memory.
import type { System } from '../system';
import type { SchedEvent } from '../scheduler';
import { INT } from '../constants';

export interface DiscSource {
  readonly size: number;
  /** Read bytes; may return synchronously or as a promise (browser files). */
  read(offset: number, len: number): Uint8Array | Promise<Uint8Array>;
}

export class DvdInterface {
  disr = 0;
  dicvr = 0;
  cmd = new Uint32Array(3);
  mar = 0;
  len = 0;
  dicr = 0;
  imm = 0;
  cfg = 0;
  disc: DiscSource | null = null;
  private ev: SchedEvent;
  private pending: (() => void) | null = null;
  /** count of read commands, for diagnostics */
  reads = 0;

  constructor(private sys: System) {
    this.ev = sys.sched.event('dvd', () => this.complete());
  }

  reset(): void {
    this.disr = 0; this.dicvr = 0; this.cmd.fill(0); this.mar = 0; this.len = 0; this.dicr = 0; this.imm = 0; this.cfg = 0;
    this.sys.sched.remove(this.ev);
    this.pending = null;
    this.update();
  }

  private update(): void {
    const s = this.disr, c = this.dicvr;
    const active = ((s & 0x04) && (s & 0x02)) || ((s & 0x10) && (s & 0x08)) || ((s & 0x40) && (s & 0x20)) || ((c & 0x04) && (c & 0x02));
    this.sys.pi.setInterrupt(INT.DI, !!active);
  }

  private complete(): void {
    if (this.pending) { const p = this.pending; this.pending = null; p(); }
    this.dicr &= ~1;
    this.disr |= 0x10; // TCINT
    this.update();
  }

  private finishIn(cycles: number, fn: (() => void) | null = null): void {
    this.pending = fn;
    this.sys.sched.schedule(this.ev, cycles);
  }

  /** DMA a region of the disc into RAM, then signal completion. */
  private dmaRead(offset: number, length: number, dest: number): void {
    const n = Math.min(length, this.len);
    const delay = 20000 + n * 24;
    if (!this.disc) { this.finishIn(delay); return; }
    this.reads++;
    const res = this.disc.read(offset, n);
    const write = (data: Uint8Array) => {
      this.sys.mem.dmaWrite(dest, data);
      this.mar = (this.mar + n) >>> 0;
      this.len = 0;
    };
    if (res instanceof Promise) {
      let data: Uint8Array | null = null;
      this.sys.blockOn(res.then(d => { data = d; }));
      this.finishIn(delay, () => { if (data) write(data); });
    } else {
      write(res);
      this.finishIn(delay);
    }
  }

  private execute(): void {
    const c0 = this.cmd[0] >>> 0;
    const op = c0 >>> 24;
    switch (op) {
      case 0xA8: {
        if ((c0 & 0xC0) === 0x40) this.dmaRead(0, 0x20, this.mar);
        else this.dmaRead((this.cmd[1] << 2) >>> 0, this.cmd[2] >>> 0, this.mar);
        break;
      }
      case 0x12: { // inquiry: drive revision information
        const info = new Uint8Array(0x20);
        info.set([0x00, 0x00, 0x00, 0x02, 0x20, 0x02, 0x04, 0x02, 0x61]);
        this.sys.mem.dmaWrite(this.mar, info.subarray(0, Math.min(0x20, this.len || 0x20)));
        this.finishIn(10000);
        break;
      }
      case 0xAB: this.finishIn(20000); break;               // seek
      case 0xE0: this.imm = 0; this.finishIn(2000); break; // request error
      case 0xE1: this.finishIn(2000); break;               // play audio stream
      case 0xE2: this.imm = 0; this.finishIn(2000); break; // audio status
      case 0xE3: this.finishIn(2000); break;               // stop motor
      case 0xE4: this.finishIn(2000); break;               // audio buffer config
      default:
        this.sys.log(`DVD: unknown command ${c0.toString(16)}`);
        this.finishIn(2000);
    }
  }

  r32(off: number): number {
    switch (off) {
      case 0x00: return this.disr;
      case 0x04: return this.dicvr;
      case 0x08: return this.cmd[0];
      case 0x0C: return this.cmd[1];
      case 0x10: return this.cmd[2];
      case 0x14: return this.mar;
      case 0x18: return this.len;
      case 0x1C: return this.dicr;
      case 0x20: return this.imm;
      case 0x24: return this.cfg;
    }
    return 0;
  }

  w32(off: number, v: number): void {
    v >>>= 0;
    switch (off) {
      case 0x00: {
        let s = this.disr;
        s = (s & ~(0x02 | 0x08 | 0x20)) | (v & (0x02 | 0x08 | 0x20));
        if (v & 0x04) s &= ~0x04;
        if (v & 0x10) s &= ~0x10;
        if (v & 0x40) s &= ~0x40;
        if (v & 0x01) {
          // break request: abort the running command
          this.sys.sched.remove(this.ev);
          this.pending = null;
          this.dicr &= ~1;
          s |= 0x40;
        }
        this.disr = s;
        this.update();
        break;
      }
      case 0x04: {
        let c = this.dicvr;
        c = (c & ~0x02) | (v & 0x02);
        if (v & 0x04) c &= ~0x04;
        this.dicvr = c;
        this.update();
        break;
      }
      case 0x08: this.cmd[0] = v; break;
      case 0x0C: this.cmd[1] = v; break;
      case 0x10: this.cmd[2] = v; break;
      case 0x14: this.mar = v & 0x03FFFFE0; break;
      case 0x18: this.len = v & 0x03FFFFE0; break;
      case 0x1C: this.dicr = v & 7; if (v & 1) this.execute(); break;
      case 0x20: this.imm = v; break;
      case 0x24: break;
    }
  }

  /** Open/close the lid (signals the cover interrupt). */
  setCover(open: boolean): void {
    this.dicvr = (this.dicvr & ~1) | (open ? 1 : 0) | 0x04;
    this.update();
  }

  save(): any { return { disr: this.disr, dicvr: this.dicvr, cmd: Array.from(this.cmd), mar: this.mar, len: this.len, dicr: this.dicr, imm: this.imm }; }
  load(o: any): void { this.disr = o.disr; this.dicvr = o.dicvr; this.cmd.set(o.cmd); this.mar = o.mar; this.len = o.len; this.dicr = o.dicr; this.imm = o.imm; this.update(); }
}
