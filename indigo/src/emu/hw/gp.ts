// Graphics front end: CPU write-gather pipe, Command Processor FIFO registers and Pixel Engine registers.
import type { System } from '../system';
import { INT } from '../constants';
import { GxCommands, GxBackend, PeHooks } from '../gx/commands';
import { GxState } from '../gx/state';

export class GraphicsPipe implements PeHooks {
  // write gather pipe
  private pipe = new Uint8Array(128);
  private pipeLen = 0;

  // CP registers
  cpStatus = 0;
  cpCtrl = 0;
  cpClear = 0;
  cpToken = 0;
  fifoBase = 0;
  fifoEnd = 0;
  hiWater = 0;
  loWater = 0;
  rwDist = 0;
  writePtr = 0;
  readPtr = 0;
  bpPtr = 0;
  readonly cpRegs = new Uint16Array(0x80);

  // PE registers
  readonly peRegs = new Uint16Array(0x20);
  peCtrl = 0;
  peToken = 0;

  readonly state = new GxState();
  readonly cmd: GxCommands;
  private cpIntSet = false;

  constructor(private sys: System, backend: GxBackend) {
    this.cmd = new GxCommands(this.state, sys.mem, this, backend);
    this.cmd.log = (m) => sys.log(m);
    if (backend.attach) backend.attach(this.state, sys.mem);
  }

  reset(): void {
    this.pipeLen = 0;
    this.cpStatus = 0; this.cpCtrl = 0; this.cpClear = 0; this.cpToken = 0;
    this.fifoBase = 0; this.fifoEnd = 0; this.hiWater = 0; this.loWater = 0; this.rwDist = 0;
    this.writePtr = 0; this.readPtr = 0; this.bpPtr = 0; this.cpRegs.fill(0);
    this.peRegs.fill(0); this.peCtrl = 0; this.peToken = 0;
    this.state.reset();
    this.cmd.reset();
    this.cpIntSet = false;
    this.updatePe();
  }

  setBackend(b: GxBackend): void { this.cmd.backend = b; if (b.attach) b.attach(this.state, this.sys.mem); }

  // ------------------------------------------------------------- gather pipe

  resetPipe(): void { this.pipeLen = 0; }

  write8(v: number): void { this.pipe[this.pipeLen++] = v; this.check(); }
  write16(v: number): void { const p = this.pipe, n = this.pipeLen; p[n] = v >>> 8; p[n + 1] = v; this.pipeLen = n + 2; this.check(); }
  write32(v: number): void { const p = this.pipe, n = this.pipeLen; p[n] = v >>> 24; p[n + 1] = v >>> 16; p[n + 2] = v >>> 8; p[n + 3] = v; this.pipeLen = n + 4; this.check(); }

  private check(): void {
    if (this.pipeLen < 32) return;
    const pi = this.sys.pi;
    const mem = this.sys.mem;
    let off = 0;
    while (this.pipeLen - off >= 32) {
      const wp = pi.fifoWptr & 0x01FFFFE0;
      if (wp + 32 <= mem.u8.length) mem.u8.set(this.pipe.subarray(off, off + 32), wp);
      if ((pi.fifoWptr >>> 0) === (pi.fifoEnd >>> 0)) pi.fifoWptr = pi.fifoBase;
      else pi.fifoWptr = (pi.fifoWptr + 32) >>> 0;
      off += 32;
      this.burst();
    }
    this.pipe.copyWithin(0, off, this.pipeLen);
    this.pipeLen -= off;
  }

  /** One 32-byte burst reached memory: advance the GP FIFO if it is linked to the CPU FIFO. */
  private burst(): void {
    if (!(this.cpCtrl & 0x10)) return; // GP link disabled (display list recording)
    if ((this.writePtr >>> 0) === (this.fifoEnd >>> 0)) this.writePtr = this.fifoBase;
    else this.writePtr = (this.writePtr + 32) >>> 0;
    this.rwDist += 32;
    this.runGpu();
  }

  /** Consume everything between the read and write pointers. */
  runGpu(): void {
    if (!(this.cpCtrl & 1)) { this.updateCpStatus(); return; }
    const mem = this.sys.mem;
    let guard = 0;
    while (this.rwDist > 0 && this.readPtr !== this.writePtr && guard++ < 1 << 22) {
      if (this.bpPtr && (this.cpCtrl & 2) && this.readPtr === this.bpPtr) {
        this.cpStatus |= 0x10; // breakpoint reached
        break;
      }
      const rp = this.readPtr & 0x01FFFFE0;
      this.cmd.feed(mem.u8, rp, 32);
      if ((this.readPtr >>> 0) === (this.fifoEnd >>> 0)) this.readPtr = this.fifoBase;
      else this.readPtr = (this.readPtr + 32) >>> 0;
      this.rwDist -= 32;
    }
    if (this.rwDist < 0) this.rwDist = 0;
    if (this.readPtr === this.writePtr) this.rwDist = 0;
    this.updateCpStatus();
  }

  private updateCpStatus(): void {
    const hi = this.rwDist > this.hiWater;
    const lo = this.rwDist < this.loWater;
    let st = this.cpStatus & 0x10;
    if (hi) st |= 1;
    if (lo) st |= 2;
    st |= 0x0C; // read idle, command idle
    this.cpStatus = st;
    const bpInt = (st & 0x10) && (this.cpCtrl & 0x20);
    const ovf = hi && (this.cpCtrl & 4);
    const unf = lo && (this.cpCtrl & 8);
    const irq = !!((bpInt || ovf || unf) && (this.cpCtrl & 1));
    if (irq !== this.cpIntSet) {
      this.cpIntSet = irq;
      this.sys.pi.setInterrupt(INT.CP, irq);
    }
  }

  // ------------------------------------------------------------- CP registers (16-bit)

  cpR16(off: number): number {
    switch (off) {
      case 0x00: return this.cpStatus;
      case 0x02: return this.cpCtrl;
      case 0x04: return this.cpClear;
      case 0x0E: return this.cpToken;
      case 0x20: return this.fifoBase & 0xFFFF;
      case 0x22: return this.fifoBase >>> 16;
      case 0x24: return this.fifoEnd & 0xFFFF;
      case 0x26: return this.fifoEnd >>> 16;
      case 0x28: return this.hiWater & 0xFFFF;
      case 0x2A: return this.hiWater >>> 16;
      case 0x2C: return this.loWater & 0xFFFF;
      case 0x2E: return this.loWater >>> 16;
      case 0x30: return this.rwDist & 0xFFFF;
      case 0x32: return this.rwDist >>> 16;
      case 0x34: return this.writePtr & 0xFFFF;
      case 0x36: return this.writePtr >>> 16;
      case 0x38: return this.readPtr & 0xFFFF;
      case 0x3A: return this.readPtr >>> 16;
      case 0x3C: return this.bpPtr & 0xFFFF;
      case 0x3E: return this.bpPtr >>> 16;
    }
    return this.cpRegs[(off & 0x7F) >> 1];
  }

  cpW16(off: number, v: number): void {
    const lo = (x: number) => ((x & 0xFFFF0000) | (v & 0xFFFF)) >>> 0;
    const hi = (x: number) => (((v & 0xFFFF) << 16) | (x & 0xFFFF)) >>> 0;
    switch (off) {
      case 0x00: break;
      case 0x02:
        this.cpCtrl = v & 0x3F;
        if (!(v & 0x20)) this.cpStatus &= ~0x10;
        this.runGpu();
        break;
      case 0x04:
        this.cpClear = v;
        if (v & 1) this.cpStatus &= ~1;
        if (v & 2) this.cpStatus &= ~2;
        this.updateCpStatus();
        break;
      case 0x0E: this.cpToken = v; break;
      case 0x20: this.fifoBase = lo(this.fifoBase) & ~31; break;
      case 0x22: this.fifoBase = hi(this.fifoBase) & 0x03FFFFE0; break;
      case 0x24: this.fifoEnd = lo(this.fifoEnd) & ~31; break;
      case 0x26: this.fifoEnd = hi(this.fifoEnd) & 0x03FFFFE0; break;
      case 0x28: this.hiWater = lo(this.hiWater) & ~31; break;
      case 0x2A: this.hiWater = hi(this.hiWater) & 0x03FFFFE0; break;
      case 0x2C: this.loWater = lo(this.loWater) & ~31; break;
      case 0x2E: this.loWater = hi(this.loWater) & 0x03FFFFE0; break;
      case 0x30: this.rwDist = lo(this.rwDist) & ~31; break;
      case 0x32: this.rwDist = hi(this.rwDist) & 0x03FFFFE0; this.runGpu(); break;
      case 0x34: this.writePtr = lo(this.writePtr) & ~31; break;
      case 0x36: this.writePtr = hi(this.writePtr) & 0x03FFFFE0; this.runGpu(); break;
      case 0x38: this.readPtr = lo(this.readPtr) & ~31; break;
      case 0x3A: this.readPtr = hi(this.readPtr) & 0x03FFFFE0; break;
      case 0x3C: this.bpPtr = lo(this.bpPtr) & ~31; break;
      case 0x3E: this.bpPtr = hi(this.bpPtr) & 0x03FFFFE0; break;
      default: this.cpRegs[(off & 0x7F) >> 1] = v;
    }
  }

  // ------------------------------------------------------------- PE registers (16-bit)

  setToken(token: number, irq: boolean): void {
    this.peToken = token;
    this.cpToken = token;
    if (irq) { this.peCtrl |= 4; this.updatePe(); }
  }

  setFinish(): void {
    this.peCtrl |= 8;
    this.updatePe();
  }

  private updatePe(): void {
    this.sys.pi.setInterrupt(INT.PE_TOKEN, (this.peCtrl & 4) !== 0 && (this.peCtrl & 1) !== 0);
    this.sys.pi.setInterrupt(INT.PE_FINISH, (this.peCtrl & 8) !== 0 && (this.peCtrl & 2) !== 0);
  }

  peR16(off: number): number {
    switch (off) {
      case 0x0A: return this.peCtrl;
      case 0x0E: return this.peToken;
    }
    return this.peRegs[(off & 0x3F) >> 1];
  }

  peW16(off: number, v: number): void {
    switch (off) {
      case 0x0A: {
        let c = (this.peCtrl & ~3) | (v & 3);
        if (v & 4) c &= ~4;
        if (v & 8) c &= ~8;
        this.peCtrl = c;
        this.updatePe();
        break;
      }
      case 0x0E: this.peToken = v; break;
      default: this.peRegs[(off & 0x3F) >> 1] = v;
    }
  }

  save(): any {
    return {
      pipe: Array.from(this.pipe.subarray(0, this.pipeLen)),
      cp: [this.cpStatus, this.cpCtrl, this.cpClear, this.cpToken, this.fifoBase, this.fifoEnd, this.hiWater, this.loWater, this.rwDist, this.writePtr, this.readPtr, this.bpPtr],
      peCtrl: this.peCtrl, peToken: this.peToken, peRegs: Array.from(this.peRegs), gx: this.state.save(),
    };
  }
  load(o: any): void {
    this.pipe.set(o.pipe); this.pipeLen = o.pipe.length;
    [this.cpStatus, this.cpCtrl, this.cpClear, this.cpToken, this.fifoBase, this.fifoEnd, this.hiWater, this.loWater, this.rwDist, this.writePtr, this.readPtr, this.bpPtr] = o.cp;
    this.peCtrl = o.peCtrl; this.peToken = o.peToken; this.peRegs.set(o.peRegs); this.state.load(o.gx);
    this.cmd.reset();
    this.updatePe();
  }
}
