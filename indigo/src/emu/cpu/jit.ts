// Block recompiler: translates runs of PowerPC instructions into JavaScript functions.
// Common instructions get inline code; everything else calls the interpreter's handler,
// so both engines share one well-tested definition for the rare cases.
import type { System } from '../system';
import type { Cpu } from './cpu';
import { MASKS } from './cpu';
import { CpuFault } from '../memory';
import { SPR } from '../constants';

type BlockFn = (s: any, m: any, cpu: any) => void;
interface Block { fn: BlockFn; start: number; len: number; pages: number[]; real: boolean; runs: number; }

const MAX_LEN = 96;

const hex = (v: number) => '0x' + (v >>> 0).toString(16);
const simm = (i: number) => (i << 16) >> 16;

export class Jit {
  private blocksT = new Map<number, Block>();   // translated (MSR[IR] = 1)
  private blocksR = new Map<number, Block>();   // real mode
  private pages = new Map<number, Set<Block>>();
  private cold = new Map<number, number>();
  compiled = 0;
  enabled = true;
  /** blocks run this many times in the interpreter before being compiled */
  threshold = 2;
  failed = 0;

  constructor(private sys: System, private cpu: Cpu) { }

  invalidateAll(): void {
    this.blocksT.clear(); this.blocksR.clear(); this.pages.clear(); this.cold.clear();
  }

  invalidateRange(pa: number, len: number): void {
    const first = pa >>> 12, last = (pa + Math.max(1, len) - 1) >>> 12;
    for (let p = first; p <= last; p++) {
      const set = this.pages.get(p);
      if (!set) continue;
      for (const b of set) {
        (b.real ? this.blocksR : this.blocksT).delete(b.start);
        for (const q of b.pages) if (q !== p) this.pages.get(q)?.delete(b);
      }
      this.pages.delete(p);
    }
  }

  /** Run blocks until the scheduler needs attention. */
  run(): void {
    const s = this.cpu.s, cpu = this.cpu, m = this.sys.mem;
    let blk: Block | undefined;
    try {
      while (s.down > 0) {
        const real = (s.msr & 0x20) === 0;
        blk = (real ? this.blocksR : this.blocksT).get(s.pc);
        if (!blk) {
          blk = this.compile(s.pc, real) ?? undefined;
          if (!blk) { cpu.interpretBlock(); continue; }
        }
        blk.fn(s, m, cpu);
      }
    } catch (e) {
      if (e instanceof CpuFault) {
        if (blk) { const n = Math.max(1, ((s.pc - blk.start) >>> 2) + 1); s.t += n; s.down -= n; }
        cpu.fault(e);
        return;
      }
      throw e;
    }
  }

  private compile(pc: number, real: boolean): Block | null {
    // let code run a couple of times in the interpreter first (cheap for code that runs once)
    const seen = (this.cold.get(pc) ?? 0) + 1;
    if (seen <= this.threshold) { this.cold.set(pc, seen); return null; }
    this.cold.delete(pc);
    const m = this.sys.mem;
    const insts: number[] = [];
    let a = pc;
    let ends = false;
    let usesFp = false;
    for (let n = 0; n < MAX_LEN && !ends; n++) {
      const pa = m.fetchPhys(a);
      if (pa < 0) break;
      const inst = m.dv.getInt32(pa);
      insts.push(inst);
      if (isFp(inst)) usesFp = true;
      ends = endsBlock(inst);
      a = (a + 4) | 0;
    }
    if (!insts.length) return null;
    let src: string;
    try { src = this.generate(pc, insts, usesFp); } catch { this.failed++; return null; }
    let fn: BlockFn;
    try { fn = new Function('s', 'm', 'cpu', src) as BlockFn; } catch (e) {
      this.failed++;
      if (this.failed < 5) this.sys.log('JIT compile error at ' + hex(pc) + ': ' + (e as Error).message);
      return null;
    }
    const startPa = m.fetchPhys(pc);
    const endPa = startPa + insts.length * 4 - 1;
    const pages: number[] = [];
    for (let p = startPa >>> 12; p <= endPa >>> 12; p++) pages.push(p);
    const blk: Block = { fn, start: pc, len: insts.length, pages, real, runs: 0 };
    (real ? this.blocksR : this.blocksT).set(pc, blk);
    for (const p of pages) { let set = this.pages.get(p); if (!set) this.pages.set(p, set = new Set()); set.add(blk); }
    this.compiled++;
    return blk;
  }

  // ------------------------------------------------------------------ code generation

  private generate(start: number, insts: number[], usesFp: boolean): string {
    const out: string[] = [];
    out.push('"use strict";const r=s.r,f=s.f,fu=s.fu,g=s.g,gu=s.gu,c=s.c,x=s.x,sp=s.sp,dm=m.dmap,dv=m.dv,u8=m.u8,P=cpu.primary,fr=Math.fround;');
    out.push('let ea=0,b=0,t=0,t2=0,v=0;');
    const idle = this.isIdleBlock(start, insts);
    let fpChecked = false;
    for (let k = 0; k < insts.length; k++) {
      const inst = insts[k];
      const pc = (start + k * 4) | 0;
      const n = k + 1;
      const exit = (target: string) => `{s.pc=${target};s.t+=${n};s.down-=${n};return;}`;
      if (usesFp && !fpChecked && isFp(inst)) {
        fpChecked = true;
        out.push(`if(!(s.msr&0x2000)){s.t+=${k};s.down-=${k};s.pc=${pc};cpu.exception(0x800,${pc},0);return;}`);
      }
      const code = this.emit(inst, pc, n, exit, idle && k === insts.length - 1 ? start : null);
      out.push(code);
    }
    const last = insts[insts.length - 1];
    if (!endsBlock(last) || isFallthroughEnd(last)) {
      const n = insts.length;
      out.push(`s.pc=${(start + n * 4) | 0};s.t+=${n};s.down-=${n};`);
    }
    return out.join('\n');
  }

  /** A short loop that only loads and compares before branching back to itself. */
  private isIdleBlock(start: number, insts: number[]): boolean {
    if (insts.length > 6) return false;
    const last = insts[insts.length - 1];
    const op = last >>> 26;
    if (op === 18) return (((((last & 0x03FFFFFC) << 6) >> 6) + start + (insts.length - 1) * 4) | 0) === start && !(last & 3);
    if (op !== 16 || (last & 3)) return false;
    const target = (start + (insts.length - 1) * 4 + (((last & 0xFFFC) << 16) >> 16)) | 0;
    if (target !== start || !(((last >>> 21) & 31) & 4)) return false;
    return this.cpu.isIdleLoop(start, (start + (insts.length - 1) * 4) | 0);
  }

  private fallback(inst: number, pc: number, n: number, ends: boolean): string {
    const op = inst >>> 26;
    let s = `s.pc=${pc};s.npc=${(pc + 4) | 0};P[${op}](${inst});`;
    s += `if(s.npc!==${(pc + 4) | 0}){s.pc=s.npc;s.t+=${n};s.down-=${n};return;}`;
    if (ends) s += `s.pc=${(pc + 4) | 0};s.t+=${n};s.down-=${n};return;`;
    return s;
  }

  private emit(i: number, pc: number, n: number, exit: (t: string) => string, idleTarget: number | null): string {
    const op = i >>> 26;
    const D = (i >>> 21) & 31, A = (i >>> 16) & 31, B = (i >>> 11) & 31, C = (i >>> 6) & 31;
    const rc = i & 1;
    const cr0 = (v: string) => rc ? `t=${v};c[0]=(t<0?8:t>0?4:2)|x[0];` : '';
    const ra0 = A ? `r[${A}]` : '0';
    const eaD = (u: boolean) => u ? `ea=(r[${A}]+${simm(i)})|0;` : (A ? `ea=(r[${A}]+${simm(i)})|0;` : `ea=${simm(i)};`);
    const eaX = (u: boolean) => u || A ? `ea=(r[${A}]+r[${B}])|0;` : `ea=r[${B}];`;
    const ld = (size: 1 | 2 | 4, sign = false) => {
      const fast = size === 4 ? 'dv.getInt32(b+(ea&0x1FFFF))' : size === 2 ? (sign ? 'dv.getInt16(b+(ea&0x1FFFF))' : 'dv.getUint16(b+(ea&0x1FFFF))') : 'u8[b+(ea&0x1FFFF)]';
      const slow = size === 2 && sign ? `((s.pc=${pc},m.slowRead(ea,2))<<16>>16)` : `(s.pc=${pc},m.slowRead(ea,${size}))`;
      return `b=dm[ea>>>17];v=b>=0?${fast}:${slow};`;
    };
    const st = (size: 1 | 2 | 4, val: string) => {
      const fast = size === 4 ? `dv.setInt32(b+(ea&0x1FFFF),${val})` : size === 2 ? `dv.setUint16(b+(ea&0x1FFFF),${val})` : `u8[b+(ea&0x1FFFF)]=${val}`;
      const slow = size === 4 ? `m.slowWrite(ea,${val}|0,4)` : size === 2 ? `m.slowWrite(ea,${val}&0xFFFF,2)` : `m.slowWrite(ea,${val}&0xFF,1)`;
      return `b=dm[ea>>>17];if(b>=0)${fast};else{s.pc=${pc};${slow};}`;
    };
    const fb = () => this.fallback(i, pc, n, false);
    switch (op) {
      case 7: return `r[${D}]=Math.imul(r[${A}],${simm(i)});`;                                  // mulli
      case 8: return `t2=r[${A}];v=((~t2)>>>0)+(${simm(i) >>> 0})+1;r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;`; // subfic
      case 10: return `t=r[${A}]>>>0;c[${(i >>> 23) & 7}]=(t<${i & 0xFFFF}?8:t>${i & 0xFFFF}?4:2)|x[0];`; // cmpli
      case 11: return `t=r[${A}];c[${(i >>> 23) & 7}]=(t<${simm(i)}?8:t>${simm(i)}?4:2)|x[0];`;   // cmpi
      case 12: case 13:                                                                          // addic(.)
        return `v=(r[${A}]>>>0)+${simm(i) >>> 0};r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;` + (op === 13 ? `t=r[${D}];c[0]=(t<0?8:t>0?4:2)|x[0];` : '');
      case 14: return A ? `r[${D}]=(r[${A}]+${simm(i)})|0;` : `r[${D}]=${simm(i)};`;              // addi
      case 15: return A ? `r[${D}]=(r[${A}]+${(i << 16) | 0})|0;` : `r[${D}]=${(i << 16) | 0};`;   // addis
      case 16: {                                                                                  // bc
        const bo = D, bi = A;
        const bd = ((i & 0xFFFC) << 16) >> 16;
        const target = (i & 2) ? bd : (pc + bd) | 0;
        let s = '';
        if (!(bo & 4)) s += `sp[9]=(sp[9]-1)|0;`;
        const conds: string[] = [];
        if (!(bo & 4)) conds.push((bo & 2) ? 'sp[9]===0' : 'sp[9]!==0');
        if (!(bo & 16)) conds.push(`((c[${bi >> 2}]>>>${3 - (bi & 3)})&1)===${(bo >>> 3) & 1}`);
        if (i & 1) s += `sp[8]=${(pc + 4) | 0};`;
        const taken = idleTarget !== null && target === idleTarget ? `{cpu.idle();${exit(String(target))}}` : exit(String(target));
        if (conds.length) s += `if(${conds.join('&&')})${taken}`;
        else s += taken;
        s += exit(String((pc + 4) | 0));
        return s;
      }
      case 18: {                                                                                  // b
        const li = ((i & 0x03FFFFFC) << 6) >> 6;
        const target = (i & 2) ? li : (pc + li) | 0;
        let s = (i & 1) ? `sp[8]=${(pc + 4) | 0};` : '';
        if (idleTarget !== null && target === idleTarget) s += 'cpu.idle();';
        return s + exit(String(target));
      }
      case 19: {
        const xo = (i >>> 1) & 0x3FF;
        const bo = D, bi = A;
        const cond = (bo & 16) ? '' : `((c[${bi >> 2}]>>>${3 - (bi & 3)})&1)===${(bo >>> 3) & 1}`;
        if (xo === 16) {                                                                          // bclr
          let s = `t2=sp[8]&-4;`;
          const conds: string[] = [];
          if (!(bo & 4)) { s += `sp[9]=(sp[9]-1)|0;`; conds.push((bo & 2) ? 'sp[9]===0' : 'sp[9]!==0'); }
          if (cond) conds.push(cond);
          if (i & 1) s += `sp[8]=${(pc + 4) | 0};`;
          if (conds.length) s += `if(${conds.join('&&')})`;
          s += exit('t2');
          if (conds.length) s += exit(String((pc + 4) | 0));
          return s;
        }
        if (xo === 528) {                                                                         // bcctr
          let s = `t2=sp[9]&-4;`;
          if (i & 1) s += `sp[8]=${(pc + 4) | 0};`;
          if (cond) s += `if(${cond})`;
          s += exit('t2');
          if (cond) s += exit(String((pc + 4) | 0));
          return s;
        }
        if (xo === 150) return '';                                                                // isync
        if (xo === 0) return `c[${(i >>> 23) & 7}]=c[${(i >>> 18) & 7}];`;                        // mcrf
        return this.fallback(i, pc, n, xo === 50);
      }
      case 20: {                                                                                  // rlwimi
        const mask = MASKS[C * 32 + ((i >>> 1) & 31)];
        const rot = B ? `((r[${D}]<<${B})|(r[${D}]>>>${32 - B}))` : `r[${D}]`;
        return `r[${A}]=(${rot}&${mask})|(r[${A}]&${~mask});` + cr0(`r[${A}]`);
      }
      case 21: {                                                                                  // rlwinm
        const mask = MASKS[C * 32 + ((i >>> 1) & 31)];
        const rot = B ? `((r[${D}]<<${B})|(r[${D}]>>>${32 - B}))` : `r[${D}]`;
        return `r[${A}]=${mask === -1 ? rot + '|0' : `${rot}&${mask}`};` + cr0(`r[${A}]`);
      }
      case 23: {                                                                                  // rlwnm
        const mask = MASKS[C * 32 + ((i >>> 1) & 31)];
        return `t2=r[${B}]&31;t=r[${D}];r[${A}]=((t<<t2)|(t>>>(32-t2)))&${mask};` + cr0(`r[${A}]`);
      }
      case 24: return `r[${A}]=r[${D}]|${i & 0xFFFF};`;
      case 25: return `r[${A}]=r[${D}]|${(i & 0xFFFF) << 16};`;
      case 26: return `r[${A}]=r[${D}]^${i & 0xFFFF};`;
      case 27: return `r[${A}]=r[${D}]^${(i & 0xFFFF) << 16};`;
      case 28: return `r[${A}]=r[${D}]&${i & 0xFFFF};t=r[${A}];c[0]=(t<0?8:t>0?4:2)|x[0];`;
      case 29: return `r[${A}]=r[${D}]&${(i & 0xFFFF) << 16};t=r[${A}];c[0]=(t<0?8:t>0?4:2)|x[0];`;
      case 31: return this.emit31(i, pc, n, exit, eaX, ld, st, cr0);
      case 32: return eaD(false) + ld(4) + `r[${D}]=v;`;                                         // lwz
      case 33: return eaD(true) + ld(4) + `r[${D}]=v;r[${A}]=ea;`;                               // lwzu
      case 34: return eaD(false) + ld(1) + `r[${D}]=v;`;                                         // lbz
      case 35: return eaD(true) + ld(1) + `r[${D}]=v;r[${A}]=ea;`;
      case 36: return eaD(false) + st(4, `r[${D}]`);                                              // stw
      case 37: return eaD(true) + st(4, `r[${D}]`) + `r[${A}]=ea;`;
      case 38: return eaD(false) + st(1, `r[${D}]`);                                              // stb
      case 39: return eaD(true) + st(1, `r[${D}]`) + `r[${A}]=ea;`;
      case 40: return eaD(false) + ld(2) + `r[${D}]=v;`;                                         // lhz
      case 41: return eaD(true) + ld(2) + `r[${D}]=v;r[${A}]=ea;`;
      case 42: return eaD(false) + ld(2, true) + `r[${D}]=v;`;                                   // lha
      case 43: return eaD(true) + ld(2, true) + `r[${D}]=v;r[${A}]=ea;`;
      case 44: return eaD(false) + st(2, `r[${D}]`);                                              // sth
      case 45: return eaD(true) + st(2, `r[${D}]`) + `r[${A}]=ea;`;
      case 46: {                                                                                  // lmw
        let s = eaD(false);
        for (let rr = D; rr < 32; rr++) s += ld(4) + `r[${rr}]=v;ea=(ea+4)|0;`;
        return s;
      }
      case 47: {                                                                                  // stmw
        let s = eaD(false);
        for (let rr = D; rr < 32; rr++) s += st(4, `r[${rr}]`) + `ea=(ea+4)|0;`;
        return s;
      }
      case 48: case 49: {                                                                         // lfs(u)
        return eaD(op === 49) + `b=dm[ea>>>17];t=b>=0?dv.getFloat32(b+(ea&0x1FFFF)):(s.pc=${pc},m.rf32(ea));f[${D}]=t;g[${D}]=t;` + (op === 49 ? `r[${A}]=ea;` : '');
      }
      case 50: case 51: {                                                                         // lfd(u)
        return eaD(op === 51) + ld(4) + `t=v;ea=(ea+4)|0;` + ld(4) + `fu[${2 * D + 1}]=t;fu[${2 * D}]=v;` + (op === 51 ? `r[${A}]=(ea-4)|0;` : '');
      }
      case 52: case 53: {                                                                         // stfs(u)
        return eaD(op === 53) + `b=dm[ea>>>17];if(b>=0)dv.setFloat32(b+(ea&0x1FFFF),f[${D}]);else{s.pc=${pc};m.wf32(ea,f[${D}]);}` + (op === 53 ? `r[${A}]=ea;` : '');
      }
      case 54: case 55: {                                                                         // stfd(u)
        return eaD(op === 55) + `t=ea;` + st(4, `fu[${2 * D + 1}]`) + `ea=(t+4)|0;` + st(4, `fu[${2 * D}]`) + (op === 55 ? `r[${A}]=t;` : '');
      }
      case 59: return this.emit59(i) ?? fb();
      case 63: return this.emit63(i) ?? fb();
      case 4: return this.emit4(i) ?? fb();
      default: return this.fallback(i, pc, n, false);
    }
  }

  private emit31(i: number, pc: number, n: number, exit: (t: string) => string,
    eaX: (u: boolean) => string, ld: (s: 1 | 2 | 4, sign?: boolean) => string, st: (s: 1 | 2 | 4, v: string) => string, cr0: (v: string) => string): string {
    const D = (i >>> 21) & 31, A = (i >>> 16) & 31, B = (i >>> 11) & 31;
    const xo = (i >>> 1) & 0x3FF;
    const oe = (i >>> 10) & 1;
    if (oe && (xo & 0x200)) return this.fallback(i, pc, n, false); // overflow-checking forms
    switch (xo) {
      case 0: return `t=r[${A}];t2=r[${B}];c[${(i >>> 23) & 7}]=(t<t2?8:t>t2?4:2)|x[0];`;
      case 32: return `t=r[${A}]>>>0;t2=r[${B}]>>>0;c[${(i >>> 23) & 7}]=(t<t2?8:t>t2?4:2)|x[0];`;
      case 8: return `t=r[${A}];t2=r[${B}];r[${D}]=(t2-t)|0;x[2]=(t2>>>0)>=(t>>>0)?1:0;` + cr0(`r[${D}]`);   // subfc
      case 10: return `v=(r[${A}]>>>0)+(r[${B}]>>>0);r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;` + cr0(`r[${D}]`); // addc
      case 136: return `v=((~r[${A}])>>>0)+(r[${B}]>>>0)+x[2];r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;` + cr0(`r[${D}]`); // subfe
      case 138: return `v=(r[${A}]>>>0)+(r[${B}]>>>0)+x[2];r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;` + cr0(`r[${D}]`);    // adde
      case 200: return `v=((~r[${A}])>>>0)+x[2];r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;` + cr0(`r[${D}]`);              // subfze
      case 202: return `v=(r[${A}]>>>0)+x[2];r[${D}]=v|0;x[2]=v>0xFFFFFFFF?1:0;` + cr0(`r[${D}]`);                 // addze
      case 40: return `r[${D}]=(r[${B}]-r[${A}])|0;` + cr0(`r[${D}]`);                                              // subf
      case 104: return `r[${D}]=(-r[${A}])|0;` + cr0(`r[${D}]`);                                                    // neg
      case 266: return `r[${D}]=(r[${A}]+r[${B}])|0;` + cr0(`r[${D}]`);                                             // add
      case 235: return `r[${D}]=Math.imul(r[${A}],r[${B}]);` + cr0(`r[${D}]`);                                      // mullw
      case 11: return `r[${D}]=cpu.mulhwu(r[${A}],r[${B}]);` + cr0(`r[${D}]`);
      case 75: return `r[${D}]=cpu.mulhw(r[${A}],r[${B}]);` + cr0(`r[${D}]`);
      case 459: return `t=r[${A}]>>>0;t2=r[${B}]>>>0;r[${D}]=t2===0?0:(t/t2)|0;` + cr0(`r[${D}]`);                   // divwu
      case 491: return `t=r[${A}];t2=r[${B}];r[${D}]=(t2===0||(t===-2147483648&&t2===-1))?(t<0?-1:0):(t/t2)|0;` + cr0(`r[${D}]`); // divw
      case 28: return `r[${A}]=r[${D}]&r[${B}];` + cr0(`r[${A}]`);
      case 60: return `r[${A}]=r[${D}]&~r[${B}];` + cr0(`r[${A}]`);
      case 124: return `r[${A}]=~(r[${D}]|r[${B}]);` + cr0(`r[${A}]`);
      case 284: return `r[${A}]=~(r[${D}]^r[${B}]);` + cr0(`r[${A}]`);
      case 316: return `r[${A}]=r[${D}]^r[${B}];` + cr0(`r[${A}]`);
      case 412: return `r[${A}]=r[${D}]|~r[${B}];` + cr0(`r[${A}]`);
      case 444: return `r[${A}]=r[${D}]|r[${B}];` + cr0(`r[${A}]`);
      case 476: return `r[${A}]=~(r[${D}]&r[${B}]);` + cr0(`r[${A}]`);
      case 922: return `r[${A}]=(r[${D}]<<16)>>16;` + cr0(`r[${A}]`);
      case 954: return `r[${A}]=(r[${D}]<<24)>>24;` + cr0(`r[${A}]`);
      case 26: return `r[${A}]=Math.clz32(r[${D}]);` + cr0(`r[${A}]`);
      case 24: return `t2=r[${B}]&63;r[${A}]=t2>31?0:r[${D}]<<t2;` + cr0(`r[${A}]`);                                // slw
      case 536: return `t2=r[${B}]&63;r[${A}]=t2>31?0:(r[${D}]>>>t2)|0;` + cr0(`r[${A}]`);                         // srw
      case 792: return `t2=r[${B}]&63;t=r[${D}];if(t2>31){r[${A}]=t<0?-1:0;x[2]=t<0?1:0;}else{r[${A}]=t>>t2;x[2]=(t<0&&t2>0&&(t&((1<<t2)-1))!==0)?1:0;}` + cr0(`r[${A}]`);
      case 824: { const sh = B; return `t=r[${D}];r[${A}]=t>>${sh};x[2]=(t<0&&(t&${sh ? (1 << sh) - 1 : 0})!==0)?1:0;` + cr0(`r[${A}]`); } // srawi
      case 19: return `r[${D}]=s.getCR();`;                                                                        // mfcr
      case 144: {                                                                                                  // mtcrf
        const crm = (i >>> 12) & 0xFF;
        let s = `t=r[${D}];`;
        for (let k = 0; k < 8; k++) if (crm & (0x80 >> k)) s += `c[${k}]=(t>>>${28 - k * 4})&15;`;
        return s;
      }
      case 339: {                                                                                                  // mfspr
        const spr = ((i >>> 16) & 31) | (((i >>> 11) & 31) << 5);
        if (spr === SPR.LR) return `r[${D}]=sp[8];`;
        if (spr === SPR.CTR) return `r[${D}]=sp[9];`;
        if (spr === SPR.XER || spr === SPR.DEC || spr === SPR.TBL_R || spr === SPR.TBU_R || spr === SPR.WPAR) return `r[${D}]=cpu.mfspr(${spr});`;
        return `r[${D}]=sp[${spr}];`;
      }
      case 467: {                                                                                                  // mtspr
        const spr = ((i >>> 16) & 31) | (((i >>> 11) & 31) << 5);
        if (spr === SPR.LR) return `sp[8]=r[${D}];`;
        if (spr === SPR.CTR) return `sp[9]=r[${D}];`;
        if (spr >= SPR.GQR0 && spr < SPR.GQR0 + 8) return `sp[${spr}]=r[${D}];`;
        const ends = (spr >= SPR.IBAT0U && spr <= SPR.DBAT3L) || spr === SPR.HID0 || spr === SPR.HID2;
        let s = `s.pc=${pc};cpu.mtspr(${spr},r[${D}]);`;
        if (ends) s += exit(String((pc + 4) | 0));
        return s;
      }
      case 83: return `r[${D}]=s.msr;`;                                                                            // mfmsr
      case 146: return `s.pc=${pc};cpu.setMSR(r[${D}]);` + exit(String((pc + 4) | 0));                              // mtmsr
      case 23: return eaX(false) + ld(4) + `r[${D}]=v;`;
      case 55: return eaX(true) + ld(4) + `r[${D}]=v;r[${A}]=ea;`;
      case 87: return eaX(false) + ld(1) + `r[${D}]=v;`;
      case 119: return eaX(true) + ld(1) + `r[${D}]=v;r[${A}]=ea;`;
      case 279: return eaX(false) + ld(2) + `r[${D}]=v;`;
      case 311: return eaX(true) + ld(2) + `r[${D}]=v;r[${A}]=ea;`;
      case 343: return eaX(false) + ld(2, true) + `r[${D}]=v;`;
      case 375: return eaX(true) + ld(2, true) + `r[${D}]=v;r[${A}]=ea;`;
      case 151: return eaX(false) + st(4, `r[${D}]`);
      case 183: return eaX(true) + st(4, `r[${D}]`) + `r[${A}]=ea;`;
      case 215: return eaX(false) + st(1, `r[${D}]`);
      case 247: return eaX(true) + st(1, `r[${D}]`) + `r[${A}]=ea;`;
      case 407: return eaX(false) + st(2, `r[${D}]`);
      case 439: return eaX(true) + st(2, `r[${D}]`) + `r[${A}]=ea;`;
      case 535: return eaX(false) + `b=dm[ea>>>17];t=b>=0?dv.getFloat32(b+(ea&0x1FFFF)):(s.pc=${pc},m.rf32(ea));f[${D}]=t;g[${D}]=t;`;
      case 663: return eaX(false) + `b=dm[ea>>>17];if(b>=0)dv.setFloat32(b+(ea&0x1FFFF),f[${D}]);else{s.pc=${pc};m.wf32(ea,f[${D}]);}`;
      case 599: return eaX(false) + ld(4) + `t=v;ea=(ea+4)|0;` + ld(4) + `fu[${2 * D + 1}]=t;fu[${2 * D}]=v;`;
      case 727: return eaX(false) + `t=ea;` + st(4, `fu[${2 * D + 1}]`) + `ea=(t+4)|0;` + st(4, `fu[${2 * D}]`);
      case 983: return eaX(false) + st(4, `fu[${2 * D}]`);                                                              // stfiwx
      case 1014: return eaX(false) + `ea&=-32;for(t2=0;t2<32;t2+=4){t=(ea+t2)|0;b=dm[t>>>17];if(b>=0)dv.setInt32(b+(t&0x1FFFF),0);else{s.pc=${pc};m.slowWrite(t,0,4);}}`; // dcbz
      case 54: case 86: case 246: case 278: case 470: case 598: case 854: return '';                               // cache hints, sync, eieio
      case 982: return this.fallback(i, pc, n, true);                                                              // icbi: ends block
      default: return this.fallback(i, pc, n, false);
    }
  }

  private emit59(i: number): string | null {
    const D = (i >>> 21) & 31, A = (i >>> 16) & 31, B = (i >>> 11) & 31, C = (i >>> 6) & 31;
    const xo = (i >>> 1) & 31;
    let e: string;
    switch (xo) {
      case 18: e = `f[${A}]/f[${B}]`; break;
      case 20: e = `f[${A}]-f[${B}]`; break;
      case 21: e = `f[${A}]+f[${B}]`; break;
      case 25: e = `f[${A}]*f[${C}]`; break;
      case 28: e = `f[${A}]*f[${C}]-f[${B}]`; break;
      case 29: e = `f[${A}]*f[${C}]+f[${B}]`; break;
      case 30: e = `-(f[${A}]*f[${C}]-f[${B}])`; break;
      case 31: e = `-(f[${A}]*f[${C}]+f[${B}])`; break;
      default: return null;
    }
    return `t=fr(${e});f[${D}]=t;g[${D}]=t;` + ((i & 1) ? `c[1]=(s.fpscr>>>28)&15;` : '');
  }

  private emit63(i: number): string | null {
    const D = (i >>> 21) & 31, A = (i >>> 16) & 31, B = (i >>> 11) & 31, C = (i >>> 6) & 31;
    const rc = (i & 1) ? `c[1]=(s.fpscr>>>28)&15;` : '';
    const xo5 = (i >>> 1) & 31, xo = (i >>> 1) & 0x3FF;
    if (xo5 >= 18) {
      let e: string | null = null;
      switch (xo5) {
        case 18: e = `f[${A}]/f[${B}]`; break;
        case 20: e = `f[${A}]-f[${B}]`; break;
        case 21: e = `f[${A}]+f[${B}]`; break;
        case 23: e = `(f[${A}]>=0?f[${C}]:f[${B}])`; break;
        case 25: e = `f[${A}]*f[${C}]`; break;
        case 28: e = `f[${A}]*f[${C}]-f[${B}]`; break;
        case 29: e = `f[${A}]*f[${C}]+f[${B}]`; break;
        case 30: e = `-(f[${A}]*f[${C}]-f[${B}])`; break;
        case 31: e = `-(f[${A}]*f[${C}]+f[${B}])`; break;
      }
      return e ? `f[${D}]=${e};` + rc : null;
    }
    const bits = (expr: string) => `t=fu[${2 * B}];t2=fu[${2 * B + 1}];fu[${2 * D}]=t;fu[${2 * D + 1}]=${expr};` + rc;
    switch (xo) {
      case 72: return bits('t2');                    // fmr
      case 40: return bits('t2^0x80000000');         // fneg
      case 264: return bits('t2&0x7FFFFFFF');        // fabs
      case 136: return bits('t2|0x80000000');        // fnabs
      case 12: return `t=fr(f[${B}]);f[${D}]=t;g[${D}]=t;` + rc;  // frsp
      case 0: case 32: {                             // fcmpu / fcmpo
        const crf = (i >>> 23) & 7;
        return `t=f[${A}];t2=f[${B}];v=t<t2?8:t>t2?4:t===t2?2:1;c[${crf}]=v;s.fpscr=(s.fpscr&~0xF000)|(v<<12);`;
      }
      case 15: return `t=f[${B}];v=t!==t?-2147483648:t>=2147483647?2147483647:t<=-2147483648?-2147483648:Math.trunc(t)|0;fu[${2 * D}]=v;fu[${2 * D + 1}]=0xFFF80000;` + rc; // fctiwz
    }
    return null;
  }

  private emit4(i: number): string | null {
    const D = (i >>> 21) & 31, A = (i >>> 16) & 31, B = (i >>> 11) & 31, C = (i >>> 6) & 31;
    const xo5 = (i >>> 1) & 31, xo = (i >>> 1) & 0x3FF;
    if (i & 1) return null;
    const two = (e0: string, e1: string) => `t=fr(${e0});t2=fr(${e1});f[${D}]=t;g[${D}]=t2;`;
    switch (xo5) {
      case 10: return two(`f[${A}]+g[${B}]`, `g[${C}]`);
      case 11: return two(`f[${C}]`, `f[${A}]+g[${B}]`);
      case 12: return `v=f[${C}];` + two(`f[${A}]*v`, `g[${A}]*v`);
      case 13: return `v=g[${C}];` + two(`f[${A}]*v`, `g[${A}]*v`);
      case 14: return `v=f[${C}];` + two(`f[${A}]*v+f[${B}]`, `g[${A}]*v+g[${B}]`);
      case 15: return `v=g[${C}];` + two(`f[${A}]*v+f[${B}]`, `g[${A}]*v+g[${B}]`);
      case 18: return two(`f[${A}]/f[${B}]`, `g[${A}]/g[${B}]`);
      case 20: return two(`f[${A}]-f[${B}]`, `g[${A}]-g[${B}]`);
      case 21: return two(`f[${A}]+f[${B}]`, `g[${A}]+g[${B}]`);
      case 25: return two(`f[${A}]*f[${C}]`, `g[${A}]*g[${C}]`);
      case 28: return two(`f[${A}]*f[${C}]-f[${B}]`, `g[${A}]*g[${C}]-g[${B}]`);
      case 29: return two(`f[${A}]*f[${C}]+f[${B}]`, `g[${A}]*g[${C}]+g[${B}]`);
      case 30: return two(`-(f[${A}]*f[${C}]-f[${B}])`, `-(g[${A}]*g[${C}]-g[${B}])`);
      case 31: return two(`-(f[${A}]*f[${C}]+f[${B}])`, `-(g[${A}]*g[${C}]+g[${B}])`);
    }
    const merge = (sa: string, sb: string) => `t=${sa}[${2 * A}];t2=${sa}[${2 * A + 1}];v=${sb}[${2 * B}];b=${sb}[${2 * B + 1}];fu[${2 * D}]=t;fu[${2 * D + 1}]=t2;gu[${2 * D}]=v;gu[${2 * D + 1}]=b;`;
    switch (xo) {
      case 528: return merge('fu', 'fu');
      case 560: return merge('fu', 'gu');
      case 592: return merge('gu', 'fu');
      case 624: return merge('gu', 'gu');
      case 72: return `fu[${2 * D}]=fu[${2 * B}];fu[${2 * D + 1}]=fu[${2 * B + 1}];gu[${2 * D}]=gu[${2 * B}];gu[${2 * D + 1}]=gu[${2 * B + 1}];`; // ps_mr
    }
    return null;
  }
}

function isFp(i: number): boolean {
  const op = i >>> 26;
  if (op === 4 || op === 59 || op === 63 || (op >= 48 && op <= 57) || op === 60 || op === 61) return true;
  if (op === 31) {
    const xo = (i >>> 1) & 0x3FF;
    return xo === 535 || xo === 567 || xo === 599 || xo === 631 || xo === 663 || xo === 695 || xo === 727 || xo === 759 || xo === 983;
  }
  return false;
}

/** Instructions after which the block must stop. */
function endsBlock(i: number): boolean {
  const op = i >>> 26;
  if (op === 16 || op === 18 || op === 17) return true;
  if (op === 19) { const xo = (i >>> 1) & 0x3FF; return xo === 16 || xo === 528 || xo === 50; }
  if (op === 31) {
    const xo = (i >>> 1) & 0x3FF;
    if (xo === 146 || xo === 982) return true;
    if (xo === 467) {
      const spr = ((i >>> 16) & 31) | (((i >>> 11) & 31) << 5);
      return (spr >= SPR.IBAT0U && spr <= SPR.DBAT3L) || spr === SPR.HID0 || spr === SPR.HID2;
    }
  }
  return false;
}

/** Block-ending instructions whose generated code can fall through (handled by a final exit). */
function isFallthroughEnd(i: number): boolean {
  const op = i >>> 26;
  return op === 17;
}

export function setupJit(sys: System, enabled: boolean): void {
  let canEval = true;
  try { new Function('return 1')(); } catch { canEval = false; }
  if (!enabled || !canEval) { sys.runBlocks = null; sys.codeInvalidator = null; return; }
  const jit = new Jit(sys, sys.cpu);
  sys.runBlocks = () => jit.run();
  sys.codeInvalidator = { all: () => jit.invalidateAll(), range: (pa, len) => jit.invalidateRange(pa, len) };
  (sys as any).jit = jit;
}
