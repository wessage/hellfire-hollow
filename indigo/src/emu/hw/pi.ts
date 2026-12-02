// Processor Interface: interrupt controller, CPU FIFO pointers, reset and console info.
import type { System } from '../system';

export class ProcessorInterface {
  cause = 0;
  mask = 0;
  fifoBase = 0;
  fifoEnd = 0;
  fifoWptr = 0;
  resetCode = 0;
  /** Reset button state: true while held. */
  resetPressed = false;

  constructor(private sys: System) { }

  reset(): void {
    this.cause = 0; this.mask = 0; this.fifoBase = 0; this.fifoEnd = 0; this.fifoWptr = 0; this.resetCode = 0;
    this.update();
  }

  /** Set or clear a level-triggered interrupt source. */
  setInterrupt(bit: number, active: boolean): void {
    const old = this.cause;
    if (active) this.cause |= bit; else this.cause &= ~bit;
    if (old !== this.cause) this.update();
  }

  update(): void {
    this.sys.cpu.setExternalInterrupt((this.cause & this.mask) !== 0);
  }

  r32(off: number): number {
    switch (off) {
      case 0x00: return this.cause | (this.resetPressed ? 0 : 0x10000);
      case 0x04: return this.mask;
      case 0x0C: return this.fifoBase;
      case 0x10: return this.fifoEnd;
      case 0x14: return this.fifoWptr;
      case 0x24: return this.resetCode;
      case 0x2C: return 0x246500B1; // Flipper revision C
      case 0x30: return 0;
      default: return 0;
    }
  }

  w32(off: number, v: number): void {
    switch (off) {
      case 0x00: this.cause &= ~v; this.update(); break;
      case 0x04: this.mask = v; this.update(); break;
      case 0x0C: this.fifoBase = v & 0xFFFFFFE0; break;
      case 0x10: this.fifoEnd = v & 0xFFFFFFE0; break;
      case 0x14: this.fifoWptr = v & 0xFFFFFFE0; break;
      case 0x18: break; // FIFO reset
      case 0x24:
        this.resetCode = v;
        break;
      default: break;
    }
  }

  save(): any { return { cause: this.cause, mask: this.mask, fifoBase: this.fifoBase, fifoEnd: this.fifoEnd, fifoWptr: this.fifoWptr, resetCode: this.resetCode }; }
  load(o: any): void { Object.assign(this, o); this.update(); }
}
