// Architectural state of the Gekko (PowerPC 750CL + paired singles).
import { SPR, GEKKO_PVR } from '../constants';

export class CpuState {
  /** General purpose registers (signed 32-bit view). */
  readonly r = new Int32Array(32);
  /** FPR paired-single slot 0 (the normal FPR value). */
  readonly fbuf = new ArrayBuffer(32 * 8);
  readonly f = new Float64Array(this.fbuf);
  /** Raw 32-bit words of f: word 2n = low half, 2n+1 = high half (little-endian host). */
  readonly fu = new Uint32Array(this.fbuf);
  /** FPR paired-single slot 1. */
  readonly gbuf = new ArrayBuffer(32 * 8);
  readonly g = new Float64Array(this.gbuf);
  readonly gu = new Uint32Array(this.gbuf);
  /** Condition register, one 4-bit field per entry (LT=8 GT=4 EQ=2 SO=1). */
  readonly c = new Int32Array(8);
  /** XER split into parts: [0]=SO [1]=OV [2]=CA [3]=byte count. */
  readonly x = new Int32Array(4);
  /** Special purpose registers (raw storage; XER/DEC/TB are handled specially). */
  readonly sp = new Int32Array(1024);
  /** Segment registers. */
  readonly sr = new Int32Array(16);

  pc = 0;
  npc = 0;
  msr = 0;
  fpscr = 0;

  /** Total CPU cycles executed. */
  t = 0;
  /** Cycles left until the scheduler must run. */
  down = 0;

  /** Pending exception bits (see EXC). */
  exc = 0;

  /** lwarx/stwcx. reservation */
  resv = false;
  resvAddr = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.r.fill(0); this.f.fill(0); this.g.fill(0); this.c.fill(0); this.x.fill(0);
    this.sp.fill(0); this.sr.fill(0);
    this.pc = 0xFFF00100; this.npc = 0; this.msr = 0x40; this.fpscr = 0;
    this.exc = 0; this.resv = false;
    this.sp[SPR.PVR] = GEKKO_PVR;
    this.sp[SPR.HID2] = 0;
    this.sp[SPR.WPAR] = 0x0C008000 | 0;
    this.down = 0;
  }

  getCR(): number {
    const c = this.c;
    return ((c[0] << 28) | (c[1] << 24) | (c[2] << 20) | (c[3] << 16) | (c[4] << 12) | (c[5] << 8) | (c[6] << 4) | c[7]) | 0;
  }

  setCR(v: number): void {
    for (let i = 0; i < 8; i++) this.c[i] = (v >>> (28 - i * 4)) & 0xF;
  }

  getXER(): number {
    const x = this.x;
    return ((x[0] << 31) | (x[1] << 30) | (x[2] << 29) | (x[3] & 0x7F)) | 0;
  }

  setXER(v: number): void {
    this.x[0] = (v >>> 31) & 1;
    this.x[1] = (v >>> 30) & 1;
    this.x[2] = (v >>> 29) & 1;
    this.x[3] = v & 0x7F;
  }

  get lr(): number { return this.sp[SPR.LR]; }
  set lr(v: number) { this.sp[SPR.LR] = v; }
  get ctr(): number { return this.sp[SPR.CTR]; }
  set ctr(v: number) { this.sp[SPR.CTR] = v; }

  /** Plain-object copy used for save states and lockstep testing. */
  save(): any {
    return {
      r: Array.from(this.r), fu: Array.from(this.fu), gu: Array.from(this.gu), c: Array.from(this.c),
      x: Array.from(this.x), sp: Array.from(this.sp), sr: Array.from(this.sr),
      pc: this.pc, msr: this.msr, fpscr: this.fpscr, t: this.t, exc: this.exc,
      resv: this.resv, resvAddr: this.resvAddr,
    };
  }

  load(o: any): void {
    this.r.set(o.r); this.fu.set(o.fu); this.gu.set(o.gu); this.c.set(o.c); this.x.set(o.x);
    this.sp.set(o.sp); this.sr.set(o.sr);
    this.pc = o.pc; this.msr = o.msr; this.fpscr = o.fpscr; this.t = o.t; this.exc = o.exc;
    this.resv = o.resv; this.resvAddr = o.resvAddr;
  }
}
