// Main memory, address translation (BATs + hashed page table) and the physical bus.
import { MEM1_SIZE, LC_OFFSET, RAM_BUFFER_SIZE, LOCKED_CACHE_SIZE, SPR, MSR } from './constants';
import type { CpuState } from './cpu/state';

/** Thrown by the slow path when a translation fails (DSI / ISI). */
export class CpuFault {
  constructor(public kind: 'dsi' | 'isi', public ea: number, public write: boolean) { }
}

/** Memory-mapped I/O bus (physical 0x0C000000 - 0x0C00FFFF). */
export interface MmioBus {
  read8(pa: number): number;
  read16(pa: number): number;
  read32(pa: number): number;
  write8(pa: number, v: number): void;
  write16(pa: number, v: number): void;
  write32(pa: number, v: number): void;
}

/** Embedded frame buffer direct access (physical 0x08000000). */
export interface EfbPort {
  efbRead(pa: number): number;
  efbWrite(pa: number, v: number): void;
}

const BLOCKS = 1 << 15; // 128 KB blocks across the 4 GB effective address space

export class Memory {
  readonly buf = new ArrayBuffer(RAM_BUFFER_SIZE);
  readonly u8 = new Uint8Array(this.buf);
  readonly dv = new DataView(this.buf);

  // EA block -> RAM byte offset, or -1 for "use the slow path"
  readonly dmapT = new Int32Array(BLOCKS);
  readonly imapT = new Int32Array(BLOCKS);
  readonly dmapR = new Int32Array(BLOCKS);
  readonly imapR = new Int32Array(BLOCKS);
  // EA block -> physical block (15 bits) or -1 when no BAT covers it
  readonly dphysT = new Int32Array(BLOCKS);
  readonly iphysT = new Int32Array(BLOCKS);

  /** Current maps, switched when MSR[DR]/MSR[IR] change. */
  dmap: Int32Array = this.dmapR;
  imap: Int32Array = this.imapR;
  private dTranslate = false;
  private iTranslate = false;

  mmio!: MmioBus;
  efb: EfbPort | null = null;
  cpu!: CpuState;
  /** Called after DMA or loader writes so the JIT can drop stale code. */
  onCodeWrite: ((pa: number, len: number) => void) | null = null;
  /** Diagnostics for bad accesses */
  badAccessCount = 0;
  logBad: ((msg: string) => void) | null = null;

  private scratch = new DataView(new ArrayBuffer(8));

  constructor() {
    // Real-mode maps: effective address == physical address.
    this.dmapR.fill(-1); this.imapR.fill(-1);
    for (let b = 0; b < (MEM1_SIZE >>> 17); b++) { this.dmapR[b] = b << 17; this.imapR[b] = b << 17; }
    this.dmapR[0xE0000000 >>> 17] = LC_OFFSET;
    this.dmapT.fill(-1); this.imapT.fill(-1); this.dphysT.fill(-1); this.iphysT.fill(-1);
  }

  reset(): void {
    this.u8.fill(0);
    this.badAccessCount = 0;
  }

  // ---------------------------------------------------------------- translation setup

  /** Rebuild the BAT lookup tables from the SPRs. */
  updateBATs(sp: Int32Array): void {
    this.buildBatMap(sp, 536, this.dmapT, this.dphysT);
    this.buildBatMap(sp, 528, this.imapT, this.iphysT);
  }

  private buildBatMap(sp: Int32Array, base: number, fast: Int32Array, phys: Int32Array): void {
    fast.fill(-1); phys.fill(-1);
    // Lower-numbered BATs take priority, so fill from BAT3 down to BAT0.
    for (let n = 3; n >= 0; n--) {
      const upper = sp[base + n * 2] >>> 0;
      const lower = sp[base + n * 2 + 1] >>> 0;
      if (!(upper & 2)) continue; // Vs (supervisor valid) — the GameCube always runs supervisor code
      const bl = (upper >>> 2) & 0x7FF;
      const bepi = (upper >>> 17) & ~bl & 0x7FFF;
      const brpn = (lower >>> 17) & ~bl & 0x7FFF;
      for (let i = 0; i <= bl; i++) {
        if ((i & bl) !== i) continue;
        const eb = bepi | i, pb = brpn | i;
        phys[eb] = pb;
        const pa = pb << 17 >>> 0;
        if (pa < MEM1_SIZE) fast[eb] = pa;
        else if (pa === 0xE0000000) fast[eb] = LC_OFFSET;
        else fast[eb] = -1;
      }
    }
  }

  /** Select translated / real-mode maps based on MSR. */
  setMSR(msr: number): void {
    this.dTranslate = (msr & MSR.DR) !== 0;
    this.iTranslate = (msr & MSR.IR) !== 0;
    this.dmap = this.dTranslate ? this.dmapT : this.dmapR;
    this.imap = this.iTranslate ? this.imapT : this.imapR;
  }

  /** Translate an effective data address to physical (slow path). Returns -1 when unmapped. */
  translateData(ea: number, write: boolean): number {
    ea >>>= 0;
    if (!this.dTranslate) return ea;
    const pb = this.dphysT[ea >>> 17];
    if (pb >= 0) return ((pb << 17) | (ea & 0x1FFFF)) >>> 0;
    return this.pageTable(ea, write, false);
  }

  translateInstr(ea: number): number {
    ea >>>= 0;
    if (!this.iTranslate) return ea;
    const pb = this.iphysT[ea >>> 17];
    if (pb >= 0) return ((pb << 17) | (ea & 0x1FFFF)) >>> 0;
    return this.pageTable(ea, false, true);
  }

  /** Hashed page table walk. Returns -1 when no table is configured; throws on a miss. */
  private pageTable(ea: number, write: boolean, fetch: boolean): number {
    const cpu = this.cpu;
    const sdr1 = cpu.sp[SPR.SDR1] >>> 0;
    if (sdr1 === 0) return -1; // no page table: treat as an invalid access
    const sr = cpu.sr[ea >>> 28] >>> 0;
    if (sr & 0x80000000) throw new CpuFault(fetch ? 'isi' : 'dsi', ea, write);
    const vsid = sr & 0xFFFFFF;
    const pageIndex = (ea >>> 12) & 0xFFFF;
    const api = pageIndex >>> 10;
    const htaborg = sdr1 & 0xFFFF0000;
    const htabmask = sdr1 & 0x1FF;
    const hash1 = ((vsid & 0x7FFFF) ^ pageIndex) >>> 0;
    for (let h = 0; h < 2; h++) {
      const hash = h ? (~hash1 >>> 0) : hash1;
      const pteg = ((htaborg & 0xFE000000) |
        (((((htaborg >>> 16) & 0x1FF) | ((hash >>> 10) & htabmask)) & 0x1FF) << 16) |
        ((hash & 0x3FF) << 6)) >>> 0;
      for (let i = 0; i < 8; i++) {
        const a = pteg + i * 8;
        if (a + 8 > MEM1_SIZE) break;
        const w0 = this.dv.getUint32(a);
        if (!(w0 & 0x80000000)) continue;
        if (((w0 >>> 7) & 0xFFFFFF) !== vsid) continue;
        if (((w0 >>> 6) & 1) !== h) continue;
        if ((w0 & 0x3F) !== api) continue;
        let w1 = this.dv.getUint32(a + 4);
        w1 |= 0x100; // referenced
        if (write) w1 |= 0x80; // changed
        this.dv.setUint32(a + 4, w1);
        return ((w1 & 0xFFFFF000) | (ea & 0xFFF)) >>> 0;
      }
    }
    throw new CpuFault(fetch ? 'isi' : 'dsi', ea, write);
  }

  // ---------------------------------------------------------------- CPU data access (fast paths)

  r8(ea: number): number {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) return this.u8[b + (ea & 0x1FFFF)];
    return this.slowRead(ea, 1);
  }
  r16(ea: number): number {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) return this.dv.getUint16(b + (ea & 0x1FFFF));
    return this.slowRead(ea, 2);
  }
  r32(ea: number): number {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) return this.dv.getInt32(b + (ea & 0x1FFFF));
    return this.slowRead(ea, 4);
  }
  rf32(ea: number): number {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) return this.dv.getFloat32(b + (ea & 0x1FFFF));
    this.scratch.setInt32(0, this.slowRead(ea, 4));
    return this.scratch.getFloat32(0);
  }
  w8(ea: number, v: number): void {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) { this.u8[b + (ea & 0x1FFFF)] = v; return; }
    this.slowWrite(ea, v & 0xFF, 1);
  }
  w16(ea: number, v: number): void {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) { this.dv.setUint16(b + (ea & 0x1FFFF), v); return; }
    this.slowWrite(ea, v & 0xFFFF, 2);
  }
  w32(ea: number, v: number): void {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) { this.dv.setInt32(b + (ea & 0x1FFFF), v); return; }
    this.slowWrite(ea, v | 0, 4);
  }
  wf32(ea: number, v: number): void {
    const b = this.dmap[ea >>> 17];
    if (b >= 0) { this.dv.setFloat32(b + (ea & 0x1FFFF), v); return; }
    this.scratch.setFloat32(0, v);
    this.slowWrite(ea, this.scratch.getInt32(0), 4);
  }

  /** Instruction fetch. */
  fetch(ea: number): number {
    const b = this.imap[ea >>> 17];
    if (b >= 0) return this.dv.getInt32(b + (ea & 0x1FFFF));
    const pa = this.translateInstr(ea);
    if (pa < 0) throw new CpuFault('isi', ea >>> 0, false);
    return this.physRead(pa, 4, ea);
  }

  /** Physical address of an instruction (for code caches); -1 if it can't be fetched from RAM. */
  fetchPhys(ea: number): number {
    const b = this.imap[ea >>> 17];
    if (b >= 0) return b + (ea & 0x1FFFF);
    return -1;
  }

  // ---------------------------------------------------------------- slow paths

  slowRead(ea: number, size: number): number {
    const pa = this.translateData(ea, false);
    if (pa < 0) { this.bad('read', ea, size); return 0; }
    return this.physRead(pa, size, ea);
  }

  slowWrite(ea: number, v: number, size: number): void {
    const pa = this.translateData(ea, true);
    if (pa < 0) { this.bad('write', ea, size, v); return; }
    this.physWrite(pa, v, size, ea);
  }

  physRead(pa: number, size: number, ea = pa): number {
    pa >>>= 0;
    if (pa + size <= MEM1_SIZE) {
      return size === 4 ? this.dv.getInt32(pa) : size === 2 ? this.dv.getUint16(pa) : this.u8[pa];
    }
    if (pa >= 0x0C000000 && pa < 0x0C010000) {
      return size === 4 ? this.mmio.read32(pa) : size === 2 ? this.mmio.read16(pa) : this.mmio.read8(pa);
    }
    if (pa >= 0xE0000000 && pa < 0xE0000000 + LOCKED_CACHE_SIZE) {
      const o = LC_OFFSET + (pa & (LOCKED_CACHE_SIZE - 1));
      return size === 4 ? this.dv.getInt32(o) : size === 2 ? this.dv.getUint16(o) : this.u8[o];
    }
    if (pa >= 0x08000000 && pa < 0x0C000000) {
      const v = this.efb ? this.efb.efbRead(pa & ~3) : 0;
      if (size === 4) return v | 0;
      if (size === 2) return (v >>> ((2 - (pa & 2)) * 8)) & 0xFFFF;
      return (v >>> ((3 - (pa & 3)) * 8)) & 0xFF;
    }
    if (pa >= 0xFFF00000) return 0; // IPL ROM is not included
    this.bad('read', ea, size);
    return 0;
  }

  physWrite(pa: number, v: number, size: number, ea = pa): void {
    pa >>>= 0;
    if (pa + size <= MEM1_SIZE) {
      if (size === 4) this.dv.setInt32(pa, v); else if (size === 2) this.dv.setUint16(pa, v); else this.u8[pa] = v;
      return;
    }
    if (pa >= 0x0C000000 && pa < 0x0C010000) {
      if (size === 4) this.mmio.write32(pa, v); else if (size === 2) this.mmio.write16(pa, v); else this.mmio.write8(pa, v);
      return;
    }
    if (pa >= 0xE0000000 && pa < 0xE0000000 + LOCKED_CACHE_SIZE) {
      const o = LC_OFFSET + (pa & (LOCKED_CACHE_SIZE - 1));
      if (size === 4) this.dv.setInt32(o, v); else if (size === 2) this.dv.setUint16(o, v); else this.u8[o] = v;
      return;
    }
    if (pa >= 0x08000000 && pa < 0x0C000000) {
      if (this.efb && size === 4) this.efb.efbWrite(pa, v);
      return;
    }
    this.bad('write', ea, size, v);
  }

  private bad(kind: string, ea: number, size: number, v?: number): void {
    this.badAccessCount++;
    if (this.logBad && this.badAccessCount <= 50) {
      const pc = this.cpu ? (this.cpu.pc >>> 0).toString(16) : '?';
      this.logBad(`invalid ${kind}${size * 8} at ${(ea >>> 0).toString(16)}${v !== undefined ? ' = ' + (v >>> 0).toString(16) : ''} (pc ${pc})`);
    }
  }

  // ---------------------------------------------------------------- helpers for DMA / loaders

  /** Physical RAM offset of an address given either as physical or as a cached/uncached alias. */
  static ramAddr(a: number): number {
    return (a & 0x01FFFFFF) >>> 0;
  }

  readU32(pa: number): number { return this.dv.getUint32(Memory.ramAddr(pa)); }
  writeU32(pa: number, v: number): void { this.dv.setUint32(Memory.ramAddr(pa), v >>> 0); }

  /** DMA from RAM: returns a view (no copy). Clamped to RAM. */
  ramView(pa: number, len: number): Uint8Array {
    const a = Memory.ramAddr(pa);
    const end = Math.min(a + len, MEM1_SIZE);
    return this.u8.subarray(a, Math.max(a, end));
  }

  /** DMA into RAM. */
  dmaWrite(pa: number, data: Uint8Array): void {
    const a = Memory.ramAddr(pa);
    const n = Math.min(data.length, MEM1_SIZE - a);
    if (n <= 0) return;
    this.u8.set(n === data.length ? data : data.subarray(0, n), a);
    if (this.onCodeWrite) this.onCodeWrite(a, n);
  }

  /** Locked-cache DMA (HID2[LCE], DMAU/DMAL). */
  lockedCacheDma(memAddr: number, lcAddr: number, len: number, load: boolean): void {
    const ma = Memory.ramAddr(memAddr);
    const la = LC_OFFSET + (lcAddr & (LOCKED_CACHE_SIZE - 1));
    const n = Math.min(len, LOCKED_CACHE_SIZE - (lcAddr & (LOCKED_CACHE_SIZE - 1)), MEM1_SIZE - ma);
    if (n <= 0) return;
    if (load) this.u8.copyWithin(la, ma, ma + n);
    else this.u8.copyWithin(ma, la, la + n);
  }

  /** Read a NUL-terminated string from RAM (debug helper). */
  readString(pa: number, max = 256): string {
    let s = '';
    let a = Memory.ramAddr(pa);
    for (let i = 0; i < max && a < MEM1_SIZE; i++, a++) {
      const c = this.u8[a];
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  }
}
