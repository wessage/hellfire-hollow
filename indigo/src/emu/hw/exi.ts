// External Interface: memory card slots, the IPL chip (RTC, SRAM, UART) and the debug port.
import type { System } from '../system';
import { INT, MEM1_SIZE } from '../constants';

export interface ExiDevice {
  /** chip select changed (true when selected) */
  select(on: boolean): void;
  /** exchange one byte: receives the written byte, returns the read byte */
  transfer(byte: number, write: boolean): number;
  present(): boolean;
  /** device wants to raise EXI interrupt */
  interrupt?(): boolean;
  clearInterrupt?(): void;
  /** optional block transfers (memory cards) */
  dmaRead?(len: number): Uint8Array;
  dmaWrite?(data: Uint8Array): void;
  attach?(sys: System): void;
}

class NullDevice implements ExiDevice {
  select(): void { }
  transfer(): number { return 0xFF; }
  present(): boolean { return false; }
}

/** Seconds between 1970-01-01 and 2000-01-01 */
const GC_EPOCH = 946684800;

/** Mask ROM + RTC + SRAM + UART (channel 0, device 1). */
export class IplDevice implements ExiDevice {
  readonly sram = new Uint8Array(64);
  private cmd = 0;
  private cmdBytes = 0;
  private cursor = 0;
  private uartLine = '';
  /** RTC offset in seconds added to the host clock. */
  rtcBias = 0;
  onUart: ((line: string) => void) | null = null;
  rom: Uint8Array | null = null;

  constructor() { this.defaultSram(false); }

  defaultSram(pal: boolean, language = 0, stereo = true): void {
    const s = this.sram;
    s.fill(0);
    // 0x00 checksum, 0x02 inverse checksum, 0x04 ead0, 0x08 ead1, 0x0C counter bias,
    // 0x10 display offset, 0x11 ntd (bit 6 = EURGB60), 0x12 language, 0x13 flags
    s[0x11] = pal ? 0 : 0;
    s[0x12] = language;
    s[0x13] = 0x2C | (stereo ? 0x04 : 0);  // bit 2: stereo, bit 3: ?, bit 5: "IPL setup done"
    this.fixChecksum();
  }

  fixChecksum(): void {
    const s = this.sram;
    let c1 = 0, c2 = 0;
    for (let i = 0; i < 4; i++) {
      const w = (s[0x0C + i * 2] << 8) | s[0x0D + i * 2];
      c1 = (c1 + w) & 0xFFFF;
      c2 = (c2 + (w ^ 0xFFFF)) & 0xFFFF;
    }
    s[0] = c1 >> 8; s[1] = c1 & 0xFF; s[2] = c2 >> 8; s[3] = c2 & 0xFF;
  }

  rtcSeconds(): number {
    const now = new Date();
    const local = Math.floor(now.getTime() / 1000) - now.getTimezoneOffset() * 60;
    return (local - GC_EPOCH + this.rtcBias) >>> 0;
  }

  select(on: boolean): void {
    if (on) { this.cmdBytes = 0; this.cursor = 0; this.cmd = 0; }
    else if (this.uartLine.length > 4096) this.flushUart();
  }

  present(): boolean { return true; }

  private flushUart(): void {
    if (this.uartLine.length) {
      if (this.onUart) this.onUart(this.uartLine);
      this.uartLine = '';
    }
  }

  transfer(byte: number, write: boolean): number {
    if (this.cmdBytes < 4) {
      this.cmd = ((this.cmd << 8) | (byte & 0xFF)) >>> 0;
      this.cmdBytes++;
      return 0;
    }
    const isWrite = (this.cmd & 0x80000000) !== 0;
    const addr = this.cmd & 0x7FFFFFFF;
    let out = 0;
    if ((addr & 0x7FFFFF00) === 0x20000000) {
      // RTC
      const t = this.rtcSeconds();
      const i = this.cursor & 3;
      if (!isWrite) out = (t >>> (24 - i * 8)) & 0xFF;
    } else if (addr >= 0x20000100 && addr < 0x20001000) {
      const base = (addr - 0x20000100) >>> 6;
      const i = (base + this.cursor) & 63;
      if (isWrite) this.sram[i] = byte & 0xFF; else out = this.sram[i];
    } else if ((addr & 0x7FFFFF00) === 0x20010000) {
      // UART (debug text output)
      if (isWrite) {
        const c = byte & 0xFF;
        if (c === 0x0A || c === 0x0D) this.flushUart();
        else if (c !== 0) this.uartLine += String.fromCharCode(c);
      }
    } else if (addr < 0x20000000) {
      const off = ((addr >>> 6) + this.cursor) >>> 0;
      if (!isWrite && this.rom && off < this.rom.length) out = this.rom[off];
    }
    this.cursor++;
    return out;
  }
}

/** One EXI channel with up to three chip selects. */
class ExiChannel {
  status = 0;
  dmaAddr = 0;
  dmaLen = 0;
  control = 0;
  imm = 0;
  devices: ExiDevice[] = [new NullDevice(), new NullDevice(), new NullDevice()];

  constructor(public id: number, private exi: ExternalInterface) { }

  selected(): ExiDevice | null {
    const cs = (this.status >>> 7) & 7;
    if (cs & 1) return this.devices[0];
    if (cs & 2) return this.devices[1];
    if (cs & 4) return this.devices[2];
    return null;
  }

  r32(off: number): number {
    switch (off) {
      case 0x00: {
        let v = this.status & ~0x1000;
        if (this.id < 2 && this.devices[0].present()) v |= 0x1000; // EXT: card present
        return v >>> 0;
      }
      case 0x04: return this.dmaAddr;
      case 0x08: return this.dmaLen;
      case 0x0C: return this.control;
      case 0x10: return this.imm;
    }
    return 0;
  }

  w32(off: number, v: number): void {
    v >>>= 0;
    switch (off) {
      case 0x00: {
        let s = this.status;
        s = (s & ~0x1) | (v & 0x1);           // EXIINTMASK
        if (v & 0x2) s &= ~0x2;               // EXIINT clear
        s = (s & ~0x4) | (v & 0x4);           // TCINTMASK
        if (v & 0x8) s &= ~0x8;               // TCINT clear
        s = (s & ~0x70) | (v & 0x70);         // CLK
        if (this.id < 2) {
          s = (s & ~0x400) | (v & 0x400);     // EXTINTMASK
          if (v & 0x800) s &= ~0x800;         // EXTINT clear
        }
        if (this.id === 0) s = (s & ~0x2000) | (v & 0x2000); // ROMDIS
        const oldCs = (this.status >>> 7) & 7, newCs = (v >>> 7) & 7;
        s = (s & ~0x380) | (newCs << 7);
        this.status = s >>> 0;
        if (oldCs !== newCs) {
          for (let d = 0; d < 3; d++) {
            const was = (oldCs >> d) & 1, now = (newCs >> d) & 1;
            if (was !== now) this.devices[d].select(!!now);
          }
        }
        this.exi.updateInterrupts();
        break;
      }
      case 0x04: this.dmaAddr = v & 0x03FFFFE0; break;
      case 0x08: this.dmaLen = v & 0x03FFFFE0; break;
      case 0x0C: {
        this.control = v;
        if (v & 1) this.run();
        break;
      }
      case 0x10: this.imm = v; break;
    }
  }

  private run(): void {
    const dev = this.selected();
    const rw = (this.control >>> 2) & 3;
    if (dev) {
      if (!(this.control & 2)) {
        // immediate
        const len = ((this.control >>> 4) & 3) + 1;
        let data = this.imm >>> 0, result = 0;
        for (let i = 0; i < len; i++) {
          const b = (data >>> 24) & 0xFF;
          data = (data << 8) >>> 0;
          const r = dev.transfer(b, rw !== 0);
          result |= (r & 0xFF) << (24 - i * 8);
        }
        if (rw !== 1) this.imm = result >>> 0;
      } else {
        const mem = this.exi.sys.mem;
        const a = this.dmaAddr & 0x01FFFFFF, n = this.dmaLen;
        if (rw === 0) {
          let tmp: Uint8Array;
          if (dev.dmaRead) tmp = dev.dmaRead(n);
          else { tmp = new Uint8Array(n); for (let i = 0; i < n; i++) tmp[i] = dev.transfer(0, false); }
          if (a + n <= MEM1_SIZE) mem.dmaWrite(a, tmp);
        } else if (dev.dmaWrite) {
          dev.dmaWrite(mem.u8.slice(a, Math.min(a + n, MEM1_SIZE)));
        } else {
          for (let i = 0; i < n && a + i < MEM1_SIZE; i++) dev.transfer(mem.u8[a + i], true);
        }
      }
    }
    this.control &= ~1;
    this.status |= 0x8; // TCINT
    this.exi.updateInterrupts();
  }

  causing(): boolean {
    const s = this.status;
    const dev = this.selected();
    if (dev && dev.interrupt && dev.interrupt()) this.status |= 0x2;
    else if (this.id < 2 && this.devices[0].interrupt && this.devices[0].interrupt()) this.status |= 0x2;
    return !!(((this.status & 0x2) && (this.status & 0x1)) || ((s & 0x8) && (s & 0x4)) || ((s & 0x800) && (s & 0x400)));
  }
}

export class ExternalInterface {
  readonly ch: ExiChannel[];
  readonly ipl = new IplDevice();

  constructor(public sys: System) {
    this.ch = [new ExiChannel(0, this), new ExiChannel(1, this), new ExiChannel(2, this)];
    this.ch[0].devices[1] = this.ipl;
  }

  reset(): void {
    for (const c of this.ch) { c.status = 0; c.dmaAddr = 0; c.dmaLen = 0; c.control = 0; c.imm = 0; }
    this.updateInterrupts();
  }

  /** Insert or remove a memory card (slot 0 = A, 1 = B). */
  setCard(slot: number, dev: ExiDevice | null): void {
    if (dev && dev.attach) dev.attach(this.sys);
    this.ch[slot].devices[0] = dev ?? new NullDevice();
    // signal the insertion/removal (EXT interrupt)
    this.ch[slot].status |= 0x800;
    this.updateInterrupts();
  }

  updateInterrupts(): void {
    let any = false;
    for (const c of this.ch) if (c.causing()) any = true;
    this.sys.pi.setInterrupt(INT.EXI, any);
  }

  r32(off: number): number {
    const n = (off / 0x14) | 0;
    if (n > 2) return 0;
    return this.ch[n].r32(off - n * 0x14);
  }

  w32(off: number, v: number): void {
    const n = (off / 0x14) | 0;
    if (n > 2) return;
    this.ch[n].w32(off - n * 0x14, v);
  }

  save(): any { return { ch: this.ch.map(c => ({ status: c.status, dmaAddr: c.dmaAddr, dmaLen: c.dmaLen, control: c.control, imm: c.imm })), sram: Array.from(this.ipl.sram) }; }
  load(o: any): void { o.ch.forEach((c: any, i: number) => Object.assign(this.ch[i], c)); this.ipl.sram.set(o.sram); this.updateInterrupts(); }
}
