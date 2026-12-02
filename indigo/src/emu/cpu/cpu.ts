// Gekko CPU: exceptions, special registers, timers and the reference interpreter.
import { CpuState } from './state';
import { Memory, CpuFault } from '../memory';
import { Scheduler, SchedEvent } from '../scheduler';
import { SPR, MSR, EXC, TB_RATIO } from '../constants';
import { dequantTable, quantize, toInt32, fres, frsqrte, fcmp } from './fpu';

export interface CpuHost {
  /** HID0[ICFI] or IBAT change: drop all compiled code. */
  invalidateAllCode(): void;
  /** icbi: drop compiled code in a 32-byte line. */
  invalidateCodeLine(ea: number): void;
  /** WPAR written: reset the write gather pipe. */
  resetGatherPipe(): void;
  /** Log helper. */
  log(msg: string): void;
}

/** rotate left (n in 0..31) */
export function rotl(v: number, n: number): number {
  return n ? (v << n) | (v >>> (32 - n)) : v;
}

/** PowerPC MB..ME mask table, index mb*32+me. */
export const MASKS = new Int32Array(32 * 32);
for (let mb = 0; mb < 32; mb++) {
  for (let me = 0; me < 32; me++) {
    const begin = 0xFFFFFFFF >>> mb;
    const end = me < 31 ? ~(0xFFFFFFFF >>> (me + 1)) : 0xFFFFFFFF;
    MASKS[mb * 32 + me] = (mb <= me ? (begin & end) : (begin | end)) | 0;
  }
}

/** High 32 bits of a signed 32x32 multiply. */
export function mulhw(a: number, b: number): number {
  const ah = a >> 16, al = a & 0xFFFF, bh = b >> 16, bl = b & 0xFFFF;
  const t = ah * bl + al * bh + Math.floor((al * bl) / 65536);
  return (ah * bh + Math.floor(t / 65536)) | 0;
}

/** High 32 bits of an unsigned 32x32 multiply. */
export function mulhwu(a: number, b: number): number {
  a >>>= 0; b >>>= 0;
  const ah = a >>> 16, al = a & 0xFFFF, bh = b >>> 16, bl = b & 0xFFFF;
  const t = ah * bl + al * bh + Math.floor((al * bl) / 65536);
  return (ah * bh + Math.floor(t / 65536)) | 0;
}

export type Handler = (i: number) => void;

export class Cpu {
  readonly s = new CpuState();
  primary: Handler[] = [];
  /** Set when the CPU hits something it can't continue from. */
  halted = false;
  haltReason = '';
  /** Count of executed instructions in interpreter mode (stats). */
  icount = 0;

  // time base / decrementer
  private tbRefCycles = 0;
  private tbRefLo = 0;
  private tbRefHi = 0;
  private decRefCycles = 0;
  private decRefValue = 0;
  private decEvent: SchedEvent;

  private idleCache = new Map<number, boolean>();
  illegalCount = 0;
  /** helpers used by recompiled code */
  readonly mulhw = mulhw;
  readonly mulhwu = mulhwu;

  /** Interpret one basic block (until a branch or 64 instructions). */
  interpretBlock(): void {
    const s = this.s;
    for (let n = 0; n < 64 && s.down > 0; n++) {
      const pc = s.pc;
      this.step();
      s.down--;
      if (s.pc !== ((pc + 4) | 0) || this.halted) break;
    }
  }

  constructor(public mem: Memory, public sched: Scheduler, public host: CpuHost) {
    mem.cpu = this.s;
    this.decEvent = sched.event('decrementer', () => {
      this.s.exc |= EXC.DECREMENTER;
      this.s.down = 0;
    });
    this.buildInterpreter();
  }

  reset(): void {
    this.s.reset();
    this.halted = false;
    this.haltReason = '';
    this.tbRefCycles = this.s.t; this.tbRefLo = 0; this.tbRefHi = 0;
    this.decRefCycles = this.s.t; this.decRefValue = 0;
    this.sched.remove(this.decEvent);
    this.mem.updateBATs(this.s.sp);
    this.setMSR(this.s.msr);
    this.idleCache.clear();
  }

  // ------------------------------------------------------------------ MSR / exceptions

  setMSR(v: number): void {
    const s = this.s;
    s.msr = v | 0;
    this.mem.setMSR(s.msr);
    if ((s.msr & MSR.EE) && s.exc) s.down = 0;
  }

  exception(vector: number, srr0: number, srr1bits: number): void {
    const s = this.s;
    s.sp[SPR.SRR0] = srr0;
    s.sp[SPR.SRR1] = (s.msr & 0x87C0FFFF) | srr1bits;
    let msr = s.msr & ~0x04EF36;
    if (s.msr & MSR.ILE) msr |= MSR.LE;
    this.setMSR(msr);
    s.pc = s.npc = (((s.msr & MSR.IP) ? 0xFFF00000 : 0) | vector) | 0;
    s.resv = false;
  }

  /** Take a pending interrupt if MSR[EE] allows it. Called between instructions/blocks. */
  checkInterrupts(): void {
    const s = this.s;
    if (!s.exc || !(s.msr & MSR.EE)) return;
    if (s.exc & EXC.EXTERNAL) {
      this.exception(0x500, s.pc, 0);
    } else if (s.exc & EXC.DECREMENTER) {
      s.exc &= ~EXC.DECREMENTER;
      this.exception(0x900, s.pc, 0);
    }
  }

  /** External interrupt line from the Processor Interface. */
  setExternalInterrupt(active: boolean): void {
    const s = this.s;
    if (active) {
      if (!(s.exc & EXC.EXTERNAL)) {
        s.exc |= EXC.EXTERNAL;
        if (s.msr & MSR.EE) s.down = 0;
      }
    } else {
      s.exc &= ~EXC.EXTERNAL;
    }
  }

  fault(e: CpuFault): void {
    const s = this.s;
    if (e.kind === 'dsi') {
      s.sp[SPR.DAR] = e.ea;
      s.sp[SPR.DSISR] = 0x40000000 | (e.write ? 0x02000000 : 0);
      this.exception(0x300, s.pc, 0);
    } else {
      this.exception(0x400, s.pc, 0x40000000);
    }
  }

  halt(reason: string): void {
    this.halted = true;
    this.haltReason = reason;
    this.s.down = 0;
    this.host.log('CPU halted: ' + reason);
  }

  // ------------------------------------------------------------------ timers

  readTB(): [number, number] {
    const ticks = Math.floor((this.s.t - this.tbRefCycles) / TB_RATIO);
    const lo = this.tbRefLo + ticks;
    const hi = (this.tbRefHi + Math.floor(lo / 4294967296)) >>> 0;
    return [hi, lo >>> 0];
  }

  private rebaseTB(hi: number, lo: number): void {
    // keep the sub-tick phase so that time keeps flowing smoothly
    const phase = (this.s.t - this.tbRefCycles) % TB_RATIO;
    this.tbRefCycles = this.s.t - phase;
    this.tbRefHi = hi >>> 0;
    this.tbRefLo = lo >>> 0;
  }

  writeTBL(v: number): void { const [hi] = this.readTB(); this.rebaseTB(hi, v); }
  writeTBU(v: number): void { const [, lo] = this.readTB(); this.rebaseTB(v, lo); }

  /** Set the 64-bit time base from a JS number of ticks (used at boot). */
  setTBTicks(ticks: number): void {
    this.rebaseTB(Math.floor(ticks / 4294967296), ticks % 4294967296);
  }

  readDEC(): number {
    return (this.decRefValue - Math.floor((this.s.t - this.decRefCycles) / TB_RATIO)) | 0;
  }

  writeDEC(v: number): void {
    v |= 0;
    this.decRefCycles = this.s.t;
    this.decRefValue = v;
    this.sched.remove(this.decEvent);
    if (v >= 0) this.sched.schedule(this.decEvent, (v + 1) * TB_RATIO);
  }

  saveTimers(): any {
    return { tbRefCycles: this.tbRefCycles, tbRefLo: this.tbRefLo, tbRefHi: this.tbRefHi, decRefCycles: this.decRefCycles, decRefValue: this.decRefValue };
  }
  loadTimers(o: any): void {
    this.tbRefCycles = o.tbRefCycles; this.tbRefLo = o.tbRefLo; this.tbRefHi = o.tbRefHi;
    this.decRefCycles = o.decRefCycles; this.decRefValue = o.decRefValue;
  }

  // ------------------------------------------------------------------ SPRs

  mfspr(n: number): number {
    const s = this.s;
    switch (n) {
      case SPR.XER: return s.getXER();
      case SPR.DEC: return this.readDEC();
      case SPR.TBL_R: case SPR.TBL_W: return this.readTB()[1] | 0;
      case SPR.TBU_R: case SPR.TBU_W: return this.readTB()[0] | 0;
      case SPR.WPAR: return s.sp[SPR.WPAR] & ~1; // pipe never reports "not empty"
      default: return s.sp[n];
    }
  }

  mtspr(n: number, v: number): void {
    const s = this.s;
    v |= 0;
    switch (n) {
      case SPR.XER: s.setXER(v); return;
      case SPR.DEC: this.writeDEC(v); return;
      case SPR.TBL_W: this.writeTBL(v); return;
      case SPR.TBU_W: this.writeTBU(v); return;
      case SPR.PVR: return;
      case SPR.HID0:
        s.sp[n] = v;
        if (v & 0x800) { // ICFI: flash invalidate instruction cache
          s.sp[n] = v & ~0x800;
          this.host.invalidateAllCode();
          this.idleCache.clear();
        }
        if (v & 0x400) s.sp[n] &= ~0x400; // DCFI
        return;
      case SPR.WPAR:
        s.sp[n] = v & ~0x1F;
        this.host.resetGatherPipe();
        return;
      case SPR.DMAL: {
        s.sp[n] = v;
        if (v & 2) {
          const u = s.sp[SPR.DMAU] >>> 0;
          const memAddr = u & ~0x1F;
          const lcAddr = (v >>> 0) & ~0x1F;
          let lines = ((u & 0x1F) << 2) | ((v >>> 2) & 3);
          if (lines === 0) lines = 128;
          this.mem.lockedCacheDma(memAddr, lcAddr, lines * 32, (v & 0x10) !== 0);
          s.sp[n] = v & ~2;
        }
        return;
      }
      default:
        s.sp[n] = v;
        if (n >= SPR.IBAT0U && n <= SPR.DBAT3L) {
          this.mem.updateBATs(s.sp);
          if (n <= SPR.IBAT3L) { this.host.invalidateAllCode(); this.idleCache.clear(); }
        }
    }
  }

  // ------------------------------------------------------------------ interpreter loop

  /** Run instructions until the scheduler needs attention (s.down <= 0). */
  interpret(): void {
    const s = this.s, m = this.mem, tbl = this.primary;
    try {
      while (s.down > 0) {
        const pc = s.pc;
        const inst = m.fetch(pc);
        s.npc = (pc + 4) | 0;
        tbl[inst >>> 26](inst);
        s.pc = s.npc;
        s.t++;
        s.down--;
      }
    } catch (e) {
      if (e instanceof CpuFault) { s.t++; s.down--; this.fault(e); return; }
      throw e;
    }
  }

  /** Execute exactly one instruction (debugger). */
  step(): void {
    const s = this.s;
    try {
      const inst = this.mem.fetch(s.pc);
      s.npc = (s.pc + 4) | 0;
      this.primary[inst >>> 26](inst);
      s.pc = s.npc;
      s.t++;
    } catch (e) {
      if (e instanceof CpuFault) { this.fault(e); return; }
      throw e;
    }
  }

  /** Fast-forward to the next scheduled event (idle loop). */
  idle(): void {
    const s = this.s;
    if (s.down > 1) { s.t += s.down - 1; s.down = 1; }
  }

  /** Decide whether the short backwards loop [target, branchPc] only polls memory. */
  isIdleLoop(target: number, branchPc: number): boolean {
    let v = this.idleCache.get(target);
    if (v !== undefined) return v;
    v = true;
    for (let a = target; a !== branchPc; a = (a + 4) | 0) {
      let inst: number;
      try { inst = this.mem.fetch(a); } catch { v = false; break; }
      const op = inst >>> 26;
      if (op === 32 || op === 34 || op === 40 || op === 42) continue;      // lwz lbz lhz lha
      if (op === 10 || op === 11) continue;                                // cmpli cmpi
      if (op === 28 || op === 29) continue;                                // andi. andis.
      if (op === 21 && (inst & 1)) continue;                               // rlwinm.
      if (op === 31) {
        const xo = (inst >>> 1) & 0x3FF;
        if (xo === 0 || xo === 32) continue;                               // cmp cmpl
        if (xo === 23 || xo === 87 || xo === 279) continue;                 // lwzx lbzx lhzx
      }
      v = false; break;
    }
    this.idleCache.set(target, v);
    return v;
  }

  clearIdleCache(): void { this.idleCache.clear(); }

  // ------------------------------------------------------------------ instruction table

  private buildInterpreter(): void {
    const cpu = this;
    const s = this.s, m = this.mem;
    const r = s.r, f = s.f, fu = s.fu, g = s.g, gu = s.gu, c = s.c, x = s.x, sp = s.sp;
    const LR = SPR.LR, CTR = SPR.CTR;

    const illegal: Handler = (i) => {
      cpu.illegalCount++;
      if (cpu.illegalCount < 20) cpu.host.log(`illegal instruction ${(i >>> 0).toString(16).padStart(8, '0')} at ${(s.pc >>> 0).toString(16)}`);
      if (i === 0) { cpu.halt(`executed zero word at ${(s.pc >>> 0).toString(16)}`); return; }
      cpu.exception(0x700, s.pc, 0x80000);
    };

    const primary: Handler[] = new Array(64).fill(illegal);
    const t19: Handler[] = new Array(1024).fill(illegal);
    const t31: Handler[] = new Array(1024).fill(illegal);
    const t59: Handler[] = new Array(32).fill(illegal);
    const t63: Handler[] = new Array(1024).fill(illegal);
    const t4: Handler[] = new Array(1024).fill(illegal);
    this.primary = primary;

    // ---- helpers
    const cr0 = (v: number) => { c[0] = (v < 0 ? 8 : v > 0 ? 4 : 2) | x[0]; };
    const cr1 = () => { c[1] = (s.fpscr >>> 28) & 0xF; };
    const ov = (o: boolean) => { if (o) { x[1] = 1; x[0] = 1; } else x[1] = 0; };
    const cmps = (a: number, b: number) => (a < b ? 8 : a > b ? 4 : 2) | x[0];
    const getCRBit = (b: number) => (c[b >> 2] >>> (3 - (b & 3))) & 1;
    const setCRBit = (b: number, v: number) => {
      const sh = 3 - (b & 3);
      c[b >> 2] = (c[b >> 2] & ~(1 << sh)) | ((v & 1) << sh);
    };
    const fpOk = (): boolean => {
      if (s.msr & MSR.FP) return true;
      cpu.exception(0x800, s.pc, 0);
      return false;
    };
    const trap = (to: number, a: number, b: number) => {
      const ua = a >>> 0, ub = b >>> 0;
      if (((to & 16) && a < b) || ((to & 8) && a > b) || ((to & 4) && a === b) ||
        ((to & 2) && ua < ub) || ((to & 1) && ua > ub)) {
        cpu.exception(0x700, s.pc, 0x20000);
      }
    };
    const fpres = (d: number, v: number) => { f[d] = v; };               // double result: ps0 only
    const fsres = (d: number, v: number) => { const q = Math.fround(v); f[d] = q; g[d] = q; }; // single: both

    // field decoders
    const D = (i: number) => (i >>> 21) & 31;
    const A = (i: number) => (i >>> 16) & 31;
    const B = (i: number) => (i >>> 11) & 31;
    const C = (i: number) => (i >>> 6) & 31;
    const SIMM = (i: number) => (i << 16) >> 16;
    const UIMM = (i: number) => i & 0xFFFF;
    const EA = (i: number) => (((i >>> 16) & 31 ? r[(i >>> 16) & 31] : 0) + ((i << 16) >> 16)) | 0;
    const EAX = (i: number) => (((i >>> 16) & 31 ? r[(i >>> 16) & 31] : 0) + r[(i >>> 11) & 31]) | 0;

    // ================================================================= primary opcodes
    primary[3] = (i) => trap(D(i), r[A(i)], SIMM(i));                                    // twi
    primary[4] = (i) => t4[(i >>> 1) & 0x3FF](i);
    primary[7] = (i) => { r[D(i)] = Math.imul(r[A(i)], SIMM(i)); };                       // mulli
    primary[8] = (i) => {                                                               // subfic
      const a = r[A(i)], imm = SIMM(i);
      const sum = (~a >>> 0) + (imm >>> 0) + 1;
      r[D(i)] = sum | 0; x[2] = sum > 0xFFFFFFFF ? 1 : 0;
    };
    primary[10] = (i) => {                                                              // cmpli
      const a = r[A(i)] >>> 0, b = UIMM(i);
      c[(i >>> 23) & 7] = (a < b ? 8 : a > b ? 4 : 2) | x[0];
    };
    primary[11] = (i) => { c[(i >>> 23) & 7] = cmps(r[A(i)], SIMM(i)); };                  // cmpi
    primary[12] = (i) => {                                                              // addic
      const sum = (r[A(i)] >>> 0) + (SIMM(i) >>> 0);
      r[D(i)] = sum | 0; x[2] = sum > 0xFFFFFFFF ? 1 : 0;
    };
    primary[13] = (i) => {                                                              // addic.
      const sum = (r[A(i)] >>> 0) + (SIMM(i) >>> 0);
      const d = D(i);
      r[d] = sum | 0; x[2] = sum > 0xFFFFFFFF ? 1 : 0; cr0(r[d]);
    };
    primary[14] = (i) => { const a = A(i); r[D(i)] = ((a ? r[a] : 0) + SIMM(i)) | 0; };     // addi
    primary[15] = (i) => { const a = A(i); r[D(i)] = ((a ? r[a] : 0) + (i << 16)) | 0; };   // addis
    primary[16] = (i) => {                                                              // bc
      const bo = (i >>> 21) & 31, bi = (i >>> 16) & 31;
      if (!(bo & 4)) sp[CTR] = (sp[CTR] - 1) | 0;
      const ctrOk = (bo & 4) || ((sp[CTR] !== 0) !== ((bo & 2) !== 0));
      const condOk = (bo & 16) || (getCRBit(bi) === ((bo >>> 3) & 1));
      const pc = s.pc;
      if (i & 1) sp[LR] = (pc + 4) | 0;
      if (ctrOk && condOk) {
        const bd = ((i & 0xFFFC) << 16) >> 16;
        const target = (i & 2) ? bd : (pc + bd) | 0;
        s.npc = target;
        if (bd < 0 && bd >= -16 && !(i & 3) && (bo & 4) && cpu.isIdleLoop(target, pc)) cpu.idle();
      }
    };
    primary[17] = (i) => { cpu.exception(0xC00, (s.pc + 4) | 0, 0); };                    // sc
    primary[18] = (i) => {                                                              // b
      const li = ((i & 0x03FFFFFC) << 6) >> 6;
      const pc = s.pc;
      const target = (i & 2) ? li : (pc + li) | 0;
      if (i & 1) sp[LR] = (pc + 4) | 0;
      else if (target === pc) cpu.idle();
      s.npc = target;
    };
    primary[19] = (i) => t19[(i >>> 1) & 0x3FF](i);
    primary[20] = (i) => {                                                              // rlwimi
      const sh = B(i), mask = MASKS[((i >>> 6) & 31) * 32 + ((i >>> 1) & 31)], a = A(i);
      const v = r[D(i)];
      r[a] = (((v << sh) | (v >>> (32 - sh))) & mask) | (r[a] & ~mask);
      if (i & 1) cr0(r[a]);
    };
    primary[21] = (i) => {                                                              // rlwinm
      const sh = B(i), mask = MASKS[((i >>> 6) & 31) * 32 + ((i >>> 1) & 31)], a = A(i);
      const v = r[D(i)];
      r[a] = ((v << sh) | (v >>> (32 - sh))) & mask;
      if (i & 1) cr0(r[a]);
    };
    primary[23] = (i) => {                                                              // rlwnm
      const sh = r[B(i)] & 31, mask = MASKS[((i >>> 6) & 31) * 32 + ((i >>> 1) & 31)], a = A(i);
      const v = r[D(i)];
      r[a] = ((v << sh) | (v >>> (32 - sh))) & mask;
      if (i & 1) cr0(r[a]);
    };
    primary[24] = (i) => { r[A(i)] = r[D(i)] | UIMM(i); };                                 // ori
    primary[25] = (i) => { r[A(i)] = r[D(i)] | (UIMM(i) << 16); };                         // oris
    primary[26] = (i) => { r[A(i)] = r[D(i)] ^ UIMM(i); };                                 // xori
    primary[27] = (i) => { r[A(i)] = r[D(i)] ^ (UIMM(i) << 16); };                         // xoris
    primary[28] = (i) => { const a = A(i); r[a] = r[D(i)] & UIMM(i); cr0(r[a]); };           // andi.
    primary[29] = (i) => { const a = A(i); r[a] = r[D(i)] & (UIMM(i) << 16); cr0(r[a]); };   // andis.
    primary[31] = (i) => t31[(i >>> 1) & 0x3FF](i);

    // integer loads / stores
    primary[32] = (i) => { r[D(i)] = m.r32(EA(i)); };                                      // lwz
    primary[33] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; r[D(i)] = m.r32(ea); r[a] = ea; };
    primary[34] = (i) => { r[D(i)] = m.r8(EA(i)); };                                       // lbz
    primary[35] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; r[D(i)] = m.r8(ea); r[a] = ea; };
    primary[36] = (i) => { m.w32(EA(i), r[D(i)]); };                                        // stw
    primary[37] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; m.w32(ea, r[D(i)]); r[a] = ea; };
    primary[38] = (i) => { m.w8(EA(i), r[D(i)]); };                                         // stb
    primary[39] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; m.w8(ea, r[D(i)]); r[a] = ea; };
    primary[40] = (i) => { r[D(i)] = m.r16(EA(i)); };                                      // lhz
    primary[41] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; r[D(i)] = m.r16(ea); r[a] = ea; };
    primary[42] = (i) => { r[D(i)] = (m.r16(EA(i)) << 16) >> 16; };                          // lha
    primary[43] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; r[D(i)] = (m.r16(ea) << 16) >> 16; r[a] = ea; };
    primary[44] = (i) => { m.w16(EA(i), r[D(i)]); };                                        // sth
    primary[45] = (i) => { const a = A(i), ea = (r[a] + SIMM(i)) | 0; m.w16(ea, r[D(i)]); r[a] = ea; };
    primary[46] = (i) => {                                                              // lmw
      let ea = EA(i);
      for (let n = D(i); n < 32; n++, ea = (ea + 4) | 0) r[n] = m.r32(ea);
    };
    primary[47] = (i) => {                                                              // stmw
      let ea = EA(i);
      for (let n = D(i); n < 32; n++, ea = (ea + 4) | 0) m.w32(ea, r[n]);
    };

    // floating loads / stores
    const lfs = (d: number, ea: number) => { const v = m.rf32(ea); f[d] = v; g[d] = v; };
    const lfd = (d: number, ea: number) => { const hi = m.r32(ea), lo = m.r32((ea + 4) | 0); fu[2 * d + 1] = hi; fu[2 * d] = lo; };
    const stfd = (sr: number, ea: number) => { const hi = fu[2 * sr + 1], lo = fu[2 * sr]; m.w32(ea, hi); m.w32((ea + 4) | 0, lo); };
    primary[48] = (i) => { if (fpOk()) lfs(D(i), EA(i)); };
    primary[49] = (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + SIMM(i)) | 0; lfs(D(i), ea); r[a] = ea; };
    primary[50] = (i) => { if (fpOk()) lfd(D(i), EA(i)); };
    primary[51] = (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + SIMM(i)) | 0; lfd(D(i), ea); r[a] = ea; };
    primary[52] = (i) => { if (fpOk()) m.wf32(EA(i), f[D(i)]); };
    primary[53] = (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + SIMM(i)) | 0; m.wf32(ea, f[D(i)]); r[a] = ea; };
    primary[54] = (i) => { if (fpOk()) stfd(D(i), EA(i)); };
    primary[55] = (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + SIMM(i)) | 0; stfd(D(i), ea); r[a] = ea; };

    // quantized loads / stores
    const qload = (ea: number, type: number, scale: number): number => {
      switch (type) {
        case 4: return m.r8(ea) * dequantTable[scale];
        case 5: return m.r16(ea) * dequantTable[scale];
        case 6: return ((m.r8(ea) << 24) >> 24) * dequantTable[scale];
        case 7: return ((m.r16(ea) << 16) >> 16) * dequantTable[scale];
        default: return m.rf32(ea);
      }
    };
    const qstore = (ea: number, v: number, type: number, scale: number) => {
      switch (type) {
        case 4: case 6: m.w8(ea, quantize(v, type, scale)); break;
        case 5: case 7: m.w16(ea, quantize(v, type, scale)); break;
        default: m.wf32(ea, v);
      }
    };
    const qsz = [4, 4, 4, 4, 1, 2, 1, 2];
    const psqLoad = (d: number, ea: number, w: number, gi: number) => {
      const gqr = sp[SPR.GQR0 + gi];
      const type = (gqr >>> 16) & 7, scale = (gqr >>> 24) & 0x3F;
      const v0 = qload(ea, type, scale);
      const v1 = w ? 1.0 : qload((ea + qsz[type]) | 0, type, scale);
      f[d] = v0; g[d] = v1;
    };
    const psqStore = (sr: number, ea: number, w: number, gi: number) => {
      const gqr = sp[SPR.GQR0 + gi];
      const type = gqr & 7, scale = (gqr >>> 8) & 0x3F;
      if (w) qstore(ea, f[sr], type, scale);
      else {
        const v0 = f[sr], v1 = g[sr];
        qstore(ea, v0, type, scale);
        qstore((ea + qsz[type]) | 0, v1, type, scale);
      }
    };
    const PSD = (i: number) => ((i & 0xFFF) << 20) >> 20;
    primary[56] = (i) => { if (!fpOk()) return; const a = A(i); psqLoad(D(i), ((a ? r[a] : 0) + PSD(i)) | 0, (i >>> 15) & 1, (i >>> 12) & 7); };
    primary[57] = (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + PSD(i)) | 0; psqLoad(D(i), ea, (i >>> 15) & 1, (i >>> 12) & 7); r[a] = ea; };
    primary[60] = (i) => { if (!fpOk()) return; const a = A(i); psqStore(D(i), ((a ? r[a] : 0) + PSD(i)) | 0, (i >>> 15) & 1, (i >>> 12) & 7); };
    primary[61] = (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + PSD(i)) | 0; psqStore(D(i), ea, (i >>> 15) & 1, (i >>> 12) & 7); r[a] = ea; };
    primary[59] = (i) => t59[(i >>> 1) & 31](i);
    primary[63] = (i) => t63[(i >>> 1) & 0x3FF](i);

    // ================================================================= opcode 19
    t19[0] = (i) => { c[(i >>> 23) & 7] = c[(i >>> 18) & 7]; };                              // mcrf
    t19[16] = (i) => {                                                                  // bclr
      const bo = (i >>> 21) & 31, bi = (i >>> 16) & 31;
      if (!(bo & 4)) sp[CTR] = (sp[CTR] - 1) | 0;
      const ctrOk = (bo & 4) || ((sp[CTR] !== 0) !== ((bo & 2) !== 0));
      const condOk = (bo & 16) || (getCRBit(bi) === ((bo >>> 3) & 1));
      const target = sp[LR] & ~3;
      if (i & 1) sp[LR] = (s.pc + 4) | 0;
      if (ctrOk && condOk) s.npc = target;
    };
    t19[528] = (i) => {                                                                 // bcctr
      const bo = (i >>> 21) & 31, bi = (i >>> 16) & 31;
      const condOk = (bo & 16) || (getCRBit(bi) === ((bo >>> 3) & 1));
      const target = sp[CTR] & ~3;
      if (i & 1) sp[LR] = (s.pc + 4) | 0;
      if (condOk) s.npc = target;
    };
    const crop = (fn: (a: number, b: number) => number): Handler => (i) => {
      setCRBit(D(i), fn(getCRBit(A(i)), getCRBit(B(i))));
    };
    t19[33] = crop((a, b) => ~(a | b));     // crnor
    t19[129] = crop((a, b) => a & ~b);      // crandc
    t19[193] = crop((a, b) => a ^ b);       // crxor
    t19[225] = crop((a, b) => ~(a & b));    // crnand
    t19[257] = crop((a, b) => a & b);       // crand
    t19[289] = crop((a, b) => ~(a ^ b));    // creqv
    t19[417] = crop((a, b) => a | ~b);      // crorc
    t19[449] = crop((a, b) => a | b);       // cror
    t19[150] = () => { };                    // isync
    t19[50] = () => {                        // rfi
      const mask = 0x87C0FFFF;
      const msr = ((s.msr & ~mask) | (sp[SPR.SRR1] & mask)) & ~0x40000;
      s.npc = sp[SPR.SRR0] & ~3;
      cpu.setMSR(msr);
    };

    // ================================================================= opcode 31
    const xo = (n: number, h: Handler, oe = false) => { t31[n] = h; if (oe) t31[n | 0x200] = h; };
    xo(0, (i) => { c[(i >>> 23) & 7] = cmps(r[A(i)], r[B(i)]); });                         // cmp
    xo(32, (i) => {                                                                     // cmpl
      const a = r[A(i)] >>> 0, b = r[B(i)] >>> 0;
      c[(i >>> 23) & 7] = (a < b ? 8 : a > b ? 4 : 2) | x[0];
    });
    xo(4, (i) => trap(D(i), r[A(i)], r[B(i)]));                                          // tw
    xo(8, (i) => {                                                                      // subfc
      const a = r[A(i)], b = r[B(i)], d = D(i);
      const res = (b - a) | 0;
      x[2] = (b >>> 0) >= (a >>> 0) ? 1 : 0;
      if (i & 0x400) ov(((~a ^ res) & (b ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(10, (i) => {                                                                     // addc
      const a = r[A(i)], b = r[B(i)], d = D(i);
      const sum = (a >>> 0) + (b >>> 0), res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((a ^ res) & (b ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(11, (i) => { const d = D(i); r[d] = mulhwu(r[A(i)], r[B(i)]); if (i & 1) cr0(r[d]); }, true); // mulhwu
    xo(75, (i) => { const d = D(i); r[d] = mulhw(r[A(i)], r[B(i)]); if (i & 1) cr0(r[d]); }, true);   // mulhw
    xo(19, (i) => { r[D(i)] = s.getCR(); });                                              // mfcr
    xo(20, (i) => { const ea = EAX(i); r[D(i)] = m.r32(ea); s.resv = true; s.resvAddr = ea; }); // lwarx
    xo(23, (i) => { r[D(i)] = m.r32(EAX(i)); });                                          // lwzx
    xo(55, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; r[D(i)] = m.r32(ea); r[a] = ea; }); // lwzux
    xo(24, (i) => {                                                                     // slw
      const n = r[B(i)] & 0x3F, a = A(i);
      r[a] = n > 31 ? 0 : r[D(i)] << n;
      if (i & 1) cr0(r[a]);
    });
    xo(26, (i) => { const a = A(i); r[a] = Math.clz32(r[D(i)]); if (i & 1) cr0(r[a]); });    // cntlzw
    xo(28, (i) => { const a = A(i); r[a] = r[D(i)] & r[B(i)]; if (i & 1) cr0(r[a]); });       // and
    xo(60, (i) => { const a = A(i); r[a] = r[D(i)] & ~r[B(i)]; if (i & 1) cr0(r[a]); });      // andc
    xo(124, (i) => { const a = A(i); r[a] = ~(r[D(i)] | r[B(i)]); if (i & 1) cr0(r[a]); });   // nor
    xo(284, (i) => { const a = A(i); r[a] = ~(r[D(i)] ^ r[B(i)]); if (i & 1) cr0(r[a]); });   // eqv
    xo(316, (i) => { const a = A(i); r[a] = r[D(i)] ^ r[B(i)]; if (i & 1) cr0(r[a]); });      // xor
    xo(412, (i) => { const a = A(i); r[a] = r[D(i)] | ~r[B(i)]; if (i & 1) cr0(r[a]); });     // orc
    xo(444, (i) => { const a = A(i); r[a] = r[D(i)] | r[B(i)]; if (i & 1) cr0(r[a]); });      // or
    xo(476, (i) => { const a = A(i); r[a] = ~(r[D(i)] & r[B(i)]); if (i & 1) cr0(r[a]); });   // nand
    xo(922, (i) => { const a = A(i); r[a] = (r[D(i)] << 16) >> 16; if (i & 1) cr0(r[a]); });  // extsh
    xo(954, (i) => { const a = A(i); r[a] = (r[D(i)] << 24) >> 24; if (i & 1) cr0(r[a]); });  // extsb
    xo(40, (i) => {                                                                     // subf
      const a = r[A(i)], b = r[B(i)], d = D(i), res = (b - a) | 0;
      if (i & 0x400) ov(((~a ^ res) & (b ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(104, (i) => {                                                                    // neg
      const a = r[A(i)], d = D(i), res = (-a) | 0;
      if (i & 0x400) ov(a === -2147483648);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(136, (i) => {                                                                    // subfe
      const a = r[A(i)], b = r[B(i)], d = D(i);
      const sum = (~a >>> 0) + (b >>> 0) + x[2], res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((~a ^ res) & (b ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(138, (i) => {                                                                    // adde
      const a = r[A(i)], b = r[B(i)], d = D(i);
      const sum = (a >>> 0) + (b >>> 0) + x[2], res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((a ^ res) & (b ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(200, (i) => {                                                                    // subfze
      const a = r[A(i)], d = D(i), ca = x[2];
      const sum = (~a >>> 0) + ca, res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((~a ^ res) & (ca ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(202, (i) => {                                                                    // addze
      const a = r[A(i)], d = D(i), ca = x[2];
      const sum = (a >>> 0) + ca, res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((a ^ res) & (ca ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(232, (i) => {                                                                    // subfme
      const a = r[A(i)], d = D(i);
      const sum = (~a >>> 0) + x[2] + 0xFFFFFFFF, res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((~a ^ res) & (-1 ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(234, (i) => {                                                                    // addme
      const a = r[A(i)], d = D(i);
      const sum = (a >>> 0) + x[2] + 0xFFFFFFFF, res = sum | 0;
      x[2] = sum > 0xFFFFFFFF ? 1 : 0;
      if (i & 0x400) ov(((a ^ res) & (-1 ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(235, (i) => {                                                                    // mullw
      const a = r[A(i)], b = r[B(i)], d = D(i), res = Math.imul(a, b);
      if (i & 0x400) { const p = a * b; ov(p < -2147483648 || p > 2147483647); }
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(266, (i) => {                                                                    // add
      const a = r[A(i)], b = r[B(i)], d = D(i), res = (a + b) | 0;
      if (i & 0x400) ov(((a ^ res) & (b ^ res)) < 0);
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(459, (i) => {                                                                    // divwu
      const a = r[A(i)] >>> 0, b = r[B(i)] >>> 0, d = D(i);
      let res: number;
      if (b === 0) { res = 0; if (i & 0x400) ov(true); }
      else { res = (a / b) | 0; if (i & 0x400) ov(false); }
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(491, (i) => {                                                                    // divw
      const a = r[A(i)], b = r[B(i)], d = D(i);
      let res: number;
      if (b === 0 || (a === -2147483648 && b === -1)) {
        res = a < 0 ? -1 : 0;
        if (i & 0x400) ov(true);
      } else { res = (a / b) | 0; if (i & 0x400) ov(false); }
      r[d] = res; if (i & 1) cr0(res);
    }, true);
    xo(83, (i) => { r[D(i)] = s.msr; });                                                  // mfmsr
    xo(146, (i) => { cpu.setMSR(r[D(i)]); });                                             // mtmsr
    xo(144, (i) => {                                                                    // mtcrf
      const crm = (i >>> 12) & 0xFF, v = r[D(i)];
      for (let n = 0; n < 8; n++) if (crm & (0x80 >> n)) c[n] = (v >>> (28 - n * 4)) & 0xF;
    });
    xo(150, (i) => {                                                                    // stwcx.
      const ea = EAX(i);
      if (s.resv) { m.w32(ea, r[D(i)]); c[0] = 2 | x[0]; } else c[0] = x[0];
      s.resv = false;
    });
    xo(151, (i) => { m.w32(EAX(i), r[D(i)]); });                                          // stwx
    xo(183, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; m.w32(ea, r[D(i)]); r[a] = ea; }); // stwux
    xo(215, (i) => { m.w8(EAX(i), r[D(i)]); });                                           // stbx
    xo(247, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; m.w8(ea, r[D(i)]); r[a] = ea; });  // stbux
    xo(407, (i) => { m.w16(EAX(i), r[D(i)]); });                                          // sthx
    xo(439, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; m.w16(ea, r[D(i)]); r[a] = ea; }); // sthux
    xo(87, (i) => { r[D(i)] = m.r8(EAX(i)); });                                           // lbzx
    xo(119, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; r[D(i)] = m.r8(ea); r[a] = ea; });  // lbzux
    xo(279, (i) => { r[D(i)] = m.r16(EAX(i)); });                                         // lhzx
    xo(311, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; r[D(i)] = m.r16(ea); r[a] = ea; }); // lhzux
    xo(343, (i) => { r[D(i)] = (m.r16(EAX(i)) << 16) >> 16; });                            // lhax
    xo(375, (i) => { const a = A(i), ea = (r[a] + r[B(i)]) | 0; r[D(i)] = (m.r16(ea) << 16) >> 16; r[a] = ea; }); // lhaux
    xo(534, (i) => {                                                                    // lwbrx
      const v = m.r32(EAX(i));
      r[D(i)] = ((v >>> 24) | ((v >>> 8) & 0xFF00) | ((v << 8) & 0xFF0000) | (v << 24)) | 0;
    });
    xo(662, (i) => {                                                                    // stwbrx
      const v = r[D(i)];
      m.w32(EAX(i), (v >>> 24) | ((v >>> 8) & 0xFF00) | ((v << 8) & 0xFF0000) | (v << 24));
    });
    xo(790, (i) => { const v = m.r16(EAX(i)); r[D(i)] = ((v >>> 8) | (v << 8)) & 0xFFFF; }); // lhbrx
    xo(918, (i) => { const v = r[D(i)]; m.w16(EAX(i), ((v >>> 8) & 0xFF) | ((v & 0xFF) << 8)); }); // sthbrx
    const lsw = (d: number, ea: number, n: number) => {
      let reg = (d - 1) & 31, shift = 24;
      for (let k = 0; k < n; k++) {
        if (shift === 24) { reg = (reg + 1) & 31; r[reg] = 0; }
        r[reg] |= m.r8((ea + k) | 0) << shift;
        shift = shift === 0 ? 24 : shift - 8;
      }
    };
    const stsw = (sr: number, ea: number, n: number) => {
      let reg = (sr - 1) & 31, shift = 24;
      for (let k = 0; k < n; k++) {
        if (shift === 24) reg = (reg + 1) & 31;
        m.w8((ea + k) | 0, (r[reg] >>> shift) & 0xFF);
        shift = shift === 0 ? 24 : shift - 8;
      }
    };
    xo(597, (i) => { const a = A(i), nb = B(i); lsw(D(i), a ? r[a] : 0, nb ? nb : 32); });  // lswi
    xo(725, (i) => { const a = A(i), nb = B(i); stsw(D(i), a ? r[a] : 0, nb ? nb : 32); }); // stswi
    xo(533, (i) => { lsw(D(i), EAX(i), x[3] & 0x7F); });                                  // lswx
    xo(661, (i) => { stsw(D(i), EAX(i), x[3] & 0x7F); });                                 // stswx
    xo(536, (i) => {                                                                    // srw
      const n = r[B(i)] & 0x3F, a = A(i);
      r[a] = n > 31 ? 0 : (r[D(i)] >>> n) | 0;
      if (i & 1) cr0(r[a]);
    });
    xo(792, (i) => {                                                                    // sraw
      const n = r[B(i)] & 0x3F, v = r[D(i)], a = A(i);
      if (n > 31) { r[a] = v < 0 ? -1 : 0; x[2] = v < 0 ? 1 : 0; }
      else { r[a] = v >> n; x[2] = (v < 0 && n > 0 && (v & ((1 << n) - 1)) !== 0) ? 1 : 0; }
      if (i & 1) cr0(r[a]);
    });
    xo(824, (i) => {                                                                    // srawi
      const n = B(i), v = r[D(i)], a = A(i);
      r[a] = v >> n;
      x[2] = (v < 0 && n > 0 && (v & ((1 << n) - 1)) !== 0) ? 1 : 0;
      if (i & 1) cr0(r[a]);
    });
    const spr = (i: number) => ((i >>> 16) & 31) | (((i >>> 11) & 31) << 5);
    xo(339, (i) => { r[D(i)] = cpu.mfspr(spr(i)); });                                     // mfspr
    xo(467, (i) => { cpu.mtspr(spr(i), r[D(i)]); });                                      // mtspr
    xo(371, (i) => {                                                                    // mftb
      const n = spr(i);
      const [hi, lo] = cpu.readTB();
      r[D(i)] = (n === SPR.TBU_R ? hi : lo) | 0;
    });
    xo(512, (i) => {                                                                    // mcrxr
      c[(i >>> 23) & 7] = (x[0] << 3) | (x[1] << 2) | (x[2] << 1);
      x[0] = 0; x[1] = 0; x[2] = 0;
    });
    xo(210, (i) => { s.sr[(i >>> 16) & 15] = r[D(i)]; });                                 // mtsr
    xo(242, (i) => { s.sr[(r[B(i)] >>> 28) & 15] = r[D(i)]; });                           // mtsrin
    xo(595, (i) => { r[D(i)] = s.sr[(i >>> 16) & 15]; });                                 // mfsr
    xo(659, (i) => { r[D(i)] = s.sr[(r[B(i)] >>> 28) & 15]; });                           // mfsrin
    const nop: Handler = () => { };
    for (const n of [54, 86, 246, 278, 470, 598, 854, 306, 370, 566]) xo(n, nop);       // cache hints, sync, eieio, tlb*
    xo(310, (i) => { r[D(i)] = 0; });                                                     // eciwx
    xo(438, nop);                                                                         // ecowx
    xo(982, (i) => { cpu.host.invalidateCodeLine(EAX(i)); cpu.idleCache.clear(); });     // icbi
    xo(1014, (i) => {                                                                   // dcbz
      const ea = EAX(i) & ~31;
      for (let k = 0; k < 32; k += 4) m.w32((ea + k) | 0, 0);
    });
    // floating indexed loads / stores
    xo(535, (i) => { if (fpOk()) lfs(D(i), EAX(i)); });                                   // lfsx
    xo(567, (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + r[B(i)]) | 0; lfs(D(i), ea); r[a] = ea; }); // lfsux
    xo(599, (i) => { if (fpOk()) lfd(D(i), EAX(i)); });                                   // lfdx
    xo(631, (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + r[B(i)]) | 0; lfd(D(i), ea); r[a] = ea; }); // lfdux
    xo(663, (i) => { if (fpOk()) m.wf32(EAX(i), f[D(i)]); });                             // stfsx
    xo(695, (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + r[B(i)]) | 0; m.wf32(ea, f[D(i)]); r[a] = ea; }); // stfsux
    xo(727, (i) => { if (fpOk()) stfd(D(i), EAX(i)); });                                  // stfdx
    xo(759, (i) => { if (!fpOk()) return; const a = A(i), ea = (r[a] + r[B(i)]) | 0; stfd(D(i), ea); r[a] = ea; }); // stfdux
    xo(983, (i) => { if (fpOk()) m.w32(EAX(i), fu[2 * D(i)]); });                         // stfiwx

    // ================================================================= opcode 59 (single precision)
    const s59 = (fn: (a: number, b: number, cc: number) => number): Handler => (i) => {
      if (!fpOk()) return;
      fsres(D(i), fn(f[A(i)], f[B(i)], f[C(i)]));
      if (i & 1) cr1();
    };
    t59[18] = s59((a, b) => a / b);              // fdivs
    t59[20] = s59((a, b) => a - b);              // fsubs
    t59[21] = s59((a, b) => a + b);              // fadds
    t59[22] = s59((a, b) => Math.sqrt(b));       // fsqrts (not on Gekko, harmless)
    t59[24] = s59((a, b) => fres(b));            // fres
    t59[25] = s59((a, b, cc) => a * cc);         // fmuls
    t59[28] = s59((a, b, cc) => a * cc - b);     // fmsubs
    t59[29] = s59((a, b, cc) => a * cc + b);     // fmadds
    t59[30] = s59((a, b, cc) => -(a * cc - b));  // fnmsubs
    t59[31] = s59((a, b, cc) => -(a * cc + b));  // fnmadds

    // ================================================================= opcode 63 (double precision)
    const d63 = (fn: (a: number, b: number, cc: number) => number): Handler => (i) => {
      if (!fpOk()) return;
      fpres(D(i), fn(f[A(i)], f[B(i)], f[C(i)]));
      if (i & 1) cr1();
    };
    for (let hi = 0; hi < 32; hi++) {
      const base = hi << 5;
      t63[base | 18] = d63((a, b) => a / b);              // fdiv
      t63[base | 20] = d63((a, b) => a - b);              // fsub
      t63[base | 21] = d63((a, b) => a + b);              // fadd
      t63[base | 22] = d63((a, b) => Math.sqrt(b));       // fsqrt
      t63[base | 23] = d63((a, b, cc) => (a >= 0 ? cc : b)); // fsel
      t63[base | 25] = d63((a, b, cc) => a * cc);         // fmul
      t63[base | 26] = d63((a, b) => frsqrte(b));         // frsqrte
      t63[base | 28] = d63((a, b, cc) => a * cc - b);     // fmsub
      t63[base | 29] = d63((a, b, cc) => a * cc + b);     // fmadd
      t63[base | 30] = d63((a, b, cc) => -(a * cc - b));  // fnmsub
      t63[base | 31] = d63((a, b, cc) => -(a * cc + b));  // fnmadd
    }
    const fcmpH: Handler = (i) => {
      if (!fpOk()) return;
      const res = fcmp(f[A(i)], f[B(i)]);
      c[(i >>> 23) & 7] = res;
      s.fpscr = (s.fpscr & ~0xF000) | (res << 12);
    };
    t63[0] = fcmpH;   // fcmpu
    t63[32] = fcmpH;  // fcmpo
    t63[12] = (i) => { if (!fpOk()) return; fsres(D(i), f[B(i)]); if (i & 1) cr1(); };       // frsp
    t63[14] = (i) => {                                                                  // fctiw
      if (!fpOk()) return;
      const d = D(i);
      fu[2 * d] = toInt32(f[B(i)], s.fpscr & 3); fu[2 * d + 1] = 0xFFF80000;
      if (i & 1) cr1();
    };
    t63[15] = (i) => {                                                                  // fctiwz
      if (!fpOk()) return;
      const d = D(i);
      fu[2 * d] = toInt32(f[B(i)], 1); fu[2 * d + 1] = 0xFFF80000;
      if (i & 1) cr1();
    };
    const fbits = (fn: (hi: number) => number): Handler => (i) => {
      if (!fpOk()) return;
      const d = D(i), b = B(i);
      const lo = fu[2 * b], hi = fu[2 * b + 1];
      fu[2 * d] = lo; fu[2 * d + 1] = fn(hi);
      if (i & 1) cr1();
    };
    t63[40] = fbits((hi) => hi ^ 0x80000000);    // fneg
    t63[72] = fbits((hi) => hi);                 // fmr
    t63[136] = fbits((hi) => hi | 0x80000000);   // fnabs
    t63[264] = fbits((hi) => hi & 0x7FFFFFFF);   // fabs
    t63[38] = (i) => { s.fpscr |= (0x80000000 >>> D(i)); if (i & 1) cr1(); };               // mtfsb1
    t63[70] = (i) => { s.fpscr &= ~(0x80000000 >>> D(i)); if (i & 1) cr1(); };              // mtfsb0
    t63[64] = (i) => {                                                                  // mcrfs
      const sh = 28 - ((i >>> 18) & 7) * 4;
      c[(i >>> 23) & 7] = (s.fpscr >>> sh) & 0xF;
      // clear exception bits that were copied (FX, OX, UX, ZX, XX, VX*)
      s.fpscr &= ~((0xF << sh) & 0x9FF80700);
    };
    t63[134] = (i) => {                                                                 // mtfsfi
      const sh = 28 - ((i >>> 23) & 7) * 4;
      s.fpscr = (s.fpscr & ~(0xF << sh)) | (((i >>> 12) & 0xF) << sh);
      if (i & 1) cr1();
    };
    t63[583] = (i) => {                                                                 // mffs
      if (!fpOk()) return;
      const d = D(i);
      fu[2 * d] = s.fpscr; fu[2 * d + 1] = 0xFFF80000;
      if (i & 1) cr1();
    };
    t63[711] = (i) => {                                                                 // mtfsf
      if (!fpOk()) return;
      const fm = (i >>> 17) & 0xFF;
      let mask = 0;
      for (let n = 0; n < 8; n++) if (fm & (0x80 >> n)) mask |= 0xF << (28 - n * 4);
      s.fpscr = (s.fpscr & ~mask) | (fu[2 * B(i)] & mask);
      if (i & 1) cr1();
    };

    // ================================================================= opcode 4 (paired singles)
    const fr = Math.fround;
    const ps = (fn: (d: number, a: number, b: number, cc: number) => void): Handler => (i) => {
      if (!fpOk()) return;
      fn(D(i), A(i), B(i), C(i));
      if (i & 1) cr1();
    };
    const ps2 = (d: number, v0: number, v1: number) => { f[d] = fr(v0); g[d] = fr(v1); };
    const aform: [number, Handler][] = [
      [10, ps((d, a, b, cc) => { const v0 = f[a] + g[b], v1 = g[cc]; ps2(d, v0, v1); })],                 // ps_sum0
      [11, ps((d, a, b, cc) => { const v0 = f[cc], v1 = f[a] + g[b]; ps2(d, v0, v1); })],                 // ps_sum1
      [12, ps((d, a, b, cc) => { const c0 = f[cc]; ps2(d, f[a] * c0, g[a] * c0); })],                    // ps_muls0
      [13, ps((d, a, b, cc) => { const c1 = g[cc]; ps2(d, f[a] * c1, g[a] * c1); })],                    // ps_muls1
      [14, ps((d, a, b, cc) => { const c0 = f[cc]; ps2(d, f[a] * c0 + f[b], g[a] * c0 + g[b]); })],      // ps_madds0
      [15, ps((d, a, b, cc) => { const c1 = g[cc]; ps2(d, f[a] * c1 + f[b], g[a] * c1 + g[b]); })],      // ps_madds1
      [18, ps((d, a, b) => ps2(d, f[a] / f[b], g[a] / g[b]))],                                          // ps_div
      [20, ps((d, a, b) => ps2(d, f[a] - f[b], g[a] - g[b]))],                                          // ps_sub
      [21, ps((d, a, b) => ps2(d, f[a] + f[b], g[a] + g[b]))],                                          // ps_add
      [23, ps((d, a, b, cc) => {                                                                       // ps_sel
        const v0 = f[a] >= 0 ? f[cc] : f[b], v1 = g[a] >= 0 ? g[cc] : g[b];
        f[d] = v0; g[d] = v1;
      })],
      [24, ps((d, a, b) => ps2(d, fres(f[b]), fres(g[b])))],                                            // ps_res
      [25, ps((d, a, b, cc) => ps2(d, f[a] * f[cc], g[a] * g[cc]))],                                    // ps_mul
      [26, ps((d, a, b) => ps2(d, frsqrte(f[b]), frsqrte(g[b])))],                                      // ps_rsqrte
      [28, ps((d, a, b, cc) => ps2(d, f[a] * f[cc] - f[b], g[a] * g[cc] - g[b]))],                      // ps_msub
      [29, ps((d, a, b, cc) => ps2(d, f[a] * f[cc] + f[b], g[a] * g[cc] + g[b]))],                      // ps_madd
      [30, ps((d, a, b, cc) => ps2(d, -(f[a] * f[cc] - f[b]), -(g[a] * g[cc] - g[b])))],                // ps_nmsub
      [31, ps((d, a, b, cc) => ps2(d, -(f[a] * f[cc] + f[b]), -(g[a] * g[cc] + g[b])))],                // ps_nmadd
    ];
    for (let hi = 0; hi < 32; hi++) for (const [op, h] of aform) t4[(hi << 5) | op] = h;
    const psqx = (store: boolean, update: boolean): Handler => (i) => {
      if (!fpOk()) return;
      const a = A(i), b = B(i);
      const ea = update ? (r[a] + r[b]) | 0 : ((a ? r[a] : 0) + r[b]) | 0;
      const w = (i >>> 10) & 1, gi = (i >>> 7) & 7;
      if (store) psqStore(D(i), ea, w, gi); else psqLoad(D(i), ea, w, gi);
      if (update) r[a] = ea;
    };
    for (let hi = 0; hi < 16; hi++) {
      t4[(hi << 6) | 6] = psqx(false, false);   // psq_lx
      t4[(hi << 6) | 7] = psqx(true, false);    // psq_stx
      t4[(hi << 6) | 38] = psqx(false, true);   // psq_lux
      t4[(hi << 6) | 39] = psqx(true, true);    // psq_stux
    }
    const pscmp = (slot: number): Handler => (i) => {
      if (!fpOk()) return;
      const src = slot ? g : f;
      const res = fcmp(src[A(i)], src[B(i)]);
      c[(i >>> 23) & 7] = res;
      s.fpscr = (s.fpscr & ~0xF000) | (res << 12);
    };
    t4[0] = pscmp(0);    // ps_cmpu0
    t4[32] = pscmp(0);   // ps_cmpo0
    t4[64] = pscmp(1);   // ps_cmpu1
    t4[96] = pscmp(1);   // ps_cmpo1
    const psbits = (fn: (hi: number) => number): Handler => (i) => {
      if (!fpOk()) return;
      const d = D(i), b = B(i);
      const l0 = fu[2 * b], h0 = fu[2 * b + 1], l1 = gu[2 * b], h1 = gu[2 * b + 1];
      fu[2 * d] = l0; fu[2 * d + 1] = fn(h0); gu[2 * d] = l1; gu[2 * d + 1] = fn(h1);
      if (i & 1) cr1();
    };
    t4[40] = psbits((h) => h ^ 0x80000000);   // ps_neg
    t4[72] = psbits((h) => h);                // ps_mr
    t4[136] = psbits((h) => h | 0x80000000);  // ps_nabs
    t4[264] = psbits((h) => h & 0x7FFFFFFF);  // ps_abs
    const merge = (sa: number, sb: number): Handler => (i) => {
      if (!fpOk()) return;
      const d = D(i), a = A(i), b = B(i);
      const ua = sa ? gu : fu, ub = sb ? gu : fu;
      const al = ua[2 * a], ah = ua[2 * a + 1], bl = ub[2 * b], bh = ub[2 * b + 1];
      fu[2 * d] = al; fu[2 * d + 1] = ah; gu[2 * d] = bl; gu[2 * d + 1] = bh;
      if (i & 1) cr1();
    };
    t4[528] = merge(0, 0);   // ps_merge00
    t4[560] = merge(0, 1);   // ps_merge01
    t4[592] = merge(1, 0);   // ps_merge10
    t4[624] = merge(1, 1);   // ps_merge11
    t4[1014] = (i) => {      // dcbz_l
      const ea = EAX(i) & ~31;
      for (let k = 0; k < 32; k += 4) m.w32((ea + k) | 0, 0);
    };
  }
}
