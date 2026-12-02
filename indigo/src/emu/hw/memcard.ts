// Memory card in an EXI slot: the flash command protocol games use to read and write saves.
import type { ExiDevice } from './exi';
import type { System } from '../system';
import type { SchedEvent } from '../scheduler';

const ST_BUSY = 0x80, ST_UNLOCKED = 0x40, ST_ERASE_ERR = 0x10, ST_PROG_ERR = 0x08, ST_READY = 0x01;

export class MemoryCardDevice implements ExiDevice {
  private status = ST_UNLOCKED | ST_READY;
  private cmd = 0;
  private pos = 0;
  private addr = 0;
  private intSwitch = 0;
  private intTrigger = false;
  private prog = new Uint8Array(128);
  private sys: System | null = null;
  private doneEv: SchedEvent | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  readonly cardId: number;

  constructor(public data: Uint8Array, private onChange: () => void) {
    this.cardId = (data.length * 8 / (1024 * 1024)) >>> 0; // size in megabits
  }

  attach(sys: System): void {
    this.sys = sys;
    this.doneEv = sys.sched.event('memcard', () => {
      this.status = (this.status | ST_READY) & ~ST_BUSY;
      this.intTrigger = true;
      sys.exi.updateInterrupts();
    });
  }

  present(): boolean { return true; }
  interrupt(): boolean { return !!this.intSwitch && this.intTrigger; }

  private changed(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.onChange(); }, 600);
  }

  private doneLater(cycles: number): void {
    this.status = (this.status | ST_BUSY) & ~ST_READY;
    if (this.sys && this.doneEv) this.sys.sched.schedule(this.doneEv, cycles);
  }

  private mask(a: number): number { return a & (this.data.length - 1); }

  select(on: boolean): void {
    if (on) { this.pos = 0; return; }
    switch (this.cmd) {
      case 0xF1: // sector erase
        if (this.pos > 2) {
          const a = this.mask(this.addr) & ~0x1FFF;
          this.data.fill(0xFF, a, a + 0x2000);
          this.changed();
          this.doneLater(4000);
        }
        break;
      case 0xF4: // chip erase
        if (this.pos > 2) { this.data.fill(0xFF); this.changed(); this.doneLater(4000); }
        break;
      case 0xF2: // page program
        if (this.pos >= 5) {
          let count = this.pos - 5, i = 0;
          while (count--) {
            this.data[this.mask(this.addr)] = this.prog[i++];
            i &= 127;
            this.addr = (this.addr & ~0x1FF) | ((this.addr + 1) & 0x1FF);
          }
          this.changed();
          this.doneLater(5000);
        }
        break;
    }
  }

  transfer(byte: number, _write: boolean): number {
    let out = 0xFF;
    if (this.pos === 0) {
      this.cmd = byte & 0xFF;
      if (this.cmd === 0x89) { // clear status
        this.status = (this.status & ~(ST_PROG_ERR | ST_ERASE_ERR)) | ST_READY;
        this.intTrigger = false;
        this.pos = 0;
        return 0xFF;
      }
    } else {
      const p = this.pos;
      switch (this.cmd) {
        case 0x00: // Nintendo ID
          out = p === 1 ? 0x80 : (this.cardId >>> (24 - ((p - 2) & 3) * 8)) & 0xFF;
          break;
        case 0x52: // read array
          if (p === 1) this.addr = (byte & 0x7F) << 17;
          else if (p === 2) this.addr |= byte << 9;
          else if (p === 3) this.addr |= (byte & 3) << 7;
          else if (p === 4) this.addr |= byte & 0x7F;
          if (p > 1) {
            out = this.data[this.mask(this.addr)];
            if (p >= 9) this.addr = (this.addr & ~0x1FF) | ((this.addr + 1) & 0x1FF);
          }
          break;
        case 0x83: out = this.status; break; // read status
        case 0x85: out = p & 1 ? 0x21 : 0xC2; break; // read flash id
        case 0x81: if (p === 1) this.intSwitch = byte; break; // set interrupt
        case 0xF1:
          if (p === 1) this.addr = (byte & 0x7F) << 17;
          else if (p === 2) this.addr |= byte << 9;
          break;
        case 0xF2:
          if (p === 1) this.addr = (byte & 0x7F) << 17;
          else if (p === 2) this.addr |= byte << 9;
          else if (p === 3) this.addr |= (byte & 3) << 7;
          else if (p === 4) this.addr |= byte & 0x7F;
          if (p >= 5) this.prog[(p - 5) & 0x7F] = byte;
          break;
        default: break;
      }
    }
    this.pos++;
    return out;
  }

  /** DMA read continuing a "read array" command. */
  dmaRead(len: number): Uint8Array {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) out[i] = this.data[this.mask(this.addr + i)];
    this.addr += len;
    return out;
  }

  /** DMA write continuing a "page program" command. */
  dmaWrite(src: Uint8Array): void {
    if (this.cmd === 0xF2) {
      for (let i = 0; i < src.length; i++) this.data[this.mask(this.addr + i)] = src[i];
      this.addr += src.length;
      this.changed();
      this.doneLater(5000);
      this.cmd = 0; // already programmed
    }
  }
}
