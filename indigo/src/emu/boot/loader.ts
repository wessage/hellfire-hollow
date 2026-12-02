// Executable loaders (DOL / ELF) and the high-level emulation of what the boot ROM leaves behind.
import type { System } from '../system';
import { SPR, MSR, MEM1_SIZE, TB_HZ } from '../constants';

export interface Segment { addr: number; data: Uint8Array; }
export interface Executable { entry: number; segments: Segment[]; bss: { addr: number; size: number }[]; kind: 'dol' | 'elf'; }

const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const be16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];

export function isElf(b: Uint8Array): boolean {
  return b.length > 52 && b[0] === 0x7F && b[1] === 0x45 && b[2] === 0x4C && b[3] === 0x46;
}

export function looksLikeDol(b: Uint8Array): boolean {
  if (b.length < 0x100) return false;
  const entry = be32(b, 0xE0);
  if (((entry & 0xFC000000) >>> 0) !== 0x80000000) return false;
  let any = false;
  for (let i = 0; i < 18; i++) {
    const off = be32(b, i * 4), addr = be32(b, 0x48 + i * 4), size = be32(b, 0x90 + i * 4);
    if (!size) continue;
    any = true;
    if (off + size > b.length + 32) return false;
    if (((addr & 0xF0000000) >>> 0) !== 0x80000000) return false;
  }
  return any;
}

export function parseDol(b: Uint8Array): Executable {
  const segments: Segment[] = [];
  for (let i = 0; i < 18; i++) {
    const off = be32(b, i * 4), addr = be32(b, 0x48 + i * 4), size = be32(b, 0x90 + i * 4);
    if (!size || !off) continue;
    segments.push({ addr, data: b.subarray(off, Math.min(off + size, b.length)) });
  }
  const bssAddr = be32(b, 0xD8), bssSize = be32(b, 0xDC);
  return { entry: be32(b, 0xE0), segments, bss: bssSize ? [{ addr: bssAddr, size: bssSize }] : [], kind: 'dol' };
}

export function parseElf(b: Uint8Array): Executable {
  if (b[4] !== 1 || b[5] !== 2) throw new Error('Only 32-bit big-endian ELF files are supported');
  const entry = be32(b, 24);
  const phoff = be32(b, 28);
  const phentsize = be16(b, 42), phnum = be16(b, 44);
  const segments: Segment[] = [];
  const bss: { addr: number; size: number }[] = [];
  for (let i = 0; i < phnum; i++) {
    const p = phoff + i * phentsize;
    const type = be32(b, p);
    if (type !== 1) continue; // PT_LOAD
    const off = be32(b, p + 4), vaddr = be32(b, p + 8), paddr = be32(b, p + 12);
    const filesz = be32(b, p + 16), memsz = be32(b, p + 20);
    const addr = ((vaddr & 0xF0000000) >>> 0) === 0x80000000 ? vaddr : (paddr | 0x80000000) >>> 0;
    if (filesz) segments.push({ addr, data: b.subarray(off, off + filesz) });
    if (memsz > filesz) bss.push({ addr: (addr + filesz) >>> 0, size: memsz - filesz });
  }
  return { entry, segments, bss, kind: 'elf' };
}

export function parseExecutable(b: Uint8Array): Executable {
  if (isElf(b)) return parseElf(b);
  if (looksLikeDol(b)) return parseDol(b);
  throw new Error('Not a GameCube DOL or ELF program');
}

/** Copy an executable into RAM. */
export function loadExecutable(sys: System, exe: Executable): void {
  for (const bs of exe.bss) {
    const a = bs.addr & 0x01FFFFFF;
    sys.mem.u8.fill(0, a, Math.min(a + bs.size, MEM1_SIZE));
  }
  for (const seg of exe.segments) {
    const a = seg.addr & 0x01FFFFFF;
    if (a + seg.data.length > MEM1_SIZE) throw new Error(`Segment at ${seg.addr.toString(16)} does not fit in memory`);
    sys.mem.dmaWrite(a, seg.data);
  }
}

/**
 * Leave the machine in the state the boot ROM (IPL) would: BATs, MSR, low-memory globals,
 * time base and default exception vectors.
 */
export function setupIplState(sys: System, opts: { pal?: boolean; consoleType?: number } = {}): void {
  const cpu = sys.cpu, s = cpu.s, mem = sys.mem;
  s.sp[SPR.IBAT0U] = 0x80001FFF | 0; s.sp[SPR.IBAT0L] = 0x00000002;
  s.sp[SPR.DBAT0U] = 0x80001FFF | 0; s.sp[SPR.DBAT0L] = 0x00000002;
  s.sp[SPR.DBAT1U] = 0xC0001FFF | 0; s.sp[SPR.DBAT1L] = 0x0000002A;
  s.sp[SPR.HID0] = 0x0011C464;
  s.sp[SPR.HID2] = 0xA0000000 | 0; // LSQE, PSE
  mem.updateBATs(s.sp);
  cpu.setMSR(MSR.FP | MSR.IR | MSR.DR | MSR.RI);

  const w32 = (a: number, v: number) => mem.writeU32(a, v);
  w32(0x80000020, 0x0D15EA5E);           // booted from the boot ROM
  w32(0x80000024, 0x00000001);
  w32(0x80000028, MEM1_SIZE);            // physical memory size
  w32(0x8000002C, opts.consoleType ?? 0x10000006);
  w32(0x80000030, 0);                    // arena low (let the OS decide)
  w32(0x80000034, 0x81800000);           // arena high
  w32(0x800000CC, opts.pal ? 1 : 0);     // TV mode
  w32(0x800000D0, 0x01000000);           // ARAM size
  w32(0x800000EC, 0x81800000);           // debugger monitor address
  w32(0x800000F0, MEM1_SIZE);            // simulated memory size
  w32(0x800000F8, 162_000_000);          // bus clock
  w32(0x800000FC, 486_000_000);          // CPU clock
  // default exception handlers: rfi
  for (let v = 0x100; v <= 0x1700; v += 0x100) w32(0x80000000 + v, 0x4C000064);

  // time base: ticks since 2000-01-01 (local time)
  const now = new Date();
  const local = now.getTime() / 1000 - now.getTimezoneOffset() * 60;
  const ticks = Math.floor((local - 946684800) * TB_HZ);
  cpu.setTBTicks(ticks);
  const hi = Math.floor(ticks / 4294967296), lo = ticks % 4294967296;
  w32(0x800030D8, hi); w32(0x800030DC, lo);
  sys.exi.ipl.defaultSram(!!opts.pal);
}

/** Boot a homebrew executable directly. */
export function bootExecutable(sys: System, bytes: Uint8Array, opts: { pal?: boolean } = {}): Executable {
  const exe = parseExecutable(bytes);
  sys.reset(!!opts.pal);
  setupIplState(sys, opts);
  loadExecutable(sys, exe);
  const s = sys.cpu.s;
  s.r[1] = 0x816FFFF0 | 0;
  s.pc = exe.entry | 0;
  return exe;
}
