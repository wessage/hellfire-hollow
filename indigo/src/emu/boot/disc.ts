// GameCube disc images (.iso/.gcm and CISO): header, file system table, banner and disc boot.
import type { DiscSource } from '../hw/di';
import type { System } from '../system';
import { setupIplState, parseDol, loadExecutable } from './loader';
import { MSR } from '../constants';

const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const be16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];

/** Reads from a Blob/File with a small block cache. */
export class BlobDisc implements DiscSource {
  readonly size: number;
  private cache = new Map<number, Uint8Array>();
  private order: number[] = [];
  private static BLOCK = 64 * 1024;
  private static MAX_BLOCKS = 256; // 16 MB cache

  constructor(private blob: Blob) { this.size = blob.size; }

  private cachedRange(offset: number, len: number): Uint8Array | null {
    const B = BlobDisc.BLOCK;
    const first = Math.floor(offset / B), last = Math.floor((offset + len - 1) / B);
    if (last - first > 32) return null;
    const out = new Uint8Array(len);
    for (let b = first; b <= last; b++) {
      const blk = this.cache.get(b);
      if (!blk) return null;
      const s = Math.max(offset, b * B), e = Math.min(offset + len, (b + 1) * B);
      out.set(blk.subarray(s - b * B, e - b * B), s - offset);
    }
    return out;
  }

  read(offset: number, len: number): Uint8Array | Promise<Uint8Array> {
    if (len <= 0) return new Uint8Array(0);
    const hit = this.cachedRange(offset, len);
    if (hit) return hit;
    const B = BlobDisc.BLOCK;
    if (len > 2 * 1024 * 1024) {
      return this.blob.slice(offset, offset + len).arrayBuffer().then(b => new Uint8Array(b));
    }
    const first = Math.floor(offset / B), last = Math.floor((offset + len - 1) / B);
    const start = first * B, end = Math.min(this.size, (last + 1) * B);
    return this.blob.slice(start, end).arrayBuffer().then((buf) => {
      const all = new Uint8Array(buf);
      for (let b = first; b <= last; b++) {
        const blk = all.slice((b - first) * B, Math.min(all.length, (b - first + 1) * B));
        if (!this.cache.has(b)) { this.cache.set(b, blk); this.order.push(b); }
      }
      while (this.order.length > BlobDisc.MAX_BLOCKS) this.cache.delete(this.order.shift()!);
      const s = offset - start;
      return all.slice(s, s + len);
    });
  }
}

/** In-memory disc (tests, small images). */
export class BytesDisc implements DiscSource {
  constructor(private bytes: Uint8Array) { }
  get size(): number { return this.bytes.length; }
  read(offset: number, len: number): Uint8Array {
    const out = new Uint8Array(len);
    if (offset < this.bytes.length) out.set(this.bytes.subarray(offset, Math.min(offset + len, this.bytes.length)));
    return out;
  }
}

/** CISO (compact ISO): a block map followed by the blocks that are not empty. */
export class CisoDisc implements DiscSource {
  readonly size: number;
  private blockSize: number;
  private map: Int32Array;
  constructor(private inner: DiscSource, header: Uint8Array) {
    this.blockSize = header[4] | (header[5] << 8) | (header[6] << 16) | (header[7] << 24);
    const n = 0x8000 - 8;
    this.map = new Int32Array(n);
    let idx = 0, last = 0;
    for (let i = 0; i < n; i++) {
      if (header[8 + i]) { this.map[i] = idx++; last = i; } else this.map[i] = -1;
    }
    this.size = (last + 1) * this.blockSize;
  }
  read(offset: number, len: number): Uint8Array | Promise<Uint8Array> {
    const out = new Uint8Array(len);
    const parts: (Uint8Array | Promise<Uint8Array>)[] = [];
    const dests: number[] = [];
    let pos = offset;
    while (pos < offset + len) {
      const blk = Math.floor(pos / this.blockSize);
      const inBlk = pos - blk * this.blockSize;
      const n = Math.min(this.blockSize - inBlk, offset + len - pos);
      const m = blk < this.map.length ? this.map[blk] : -1;
      if (m >= 0) { parts.push(this.inner.read(0x8000 + m * this.blockSize + inBlk, n)); dests.push(pos - offset); }
      pos += n;
    }
    if (parts.some(p => p instanceof Promise)) {
      return Promise.all(parts).then(rs => { rs.forEach((r, i) => out.set(r, dests[i])); return out; });
    }
    (parts as Uint8Array[]).forEach((r, i) => out.set(r, dests[i]));
    return out;
  }
}

const readAsync = async (d: DiscSource, off: number, len: number): Promise<Uint8Array> => await d.read(off, len);

export interface FstEntry { name: string; path: string; dir: boolean; offset: number; size: number; }

export interface DiscInfo {
  gameId: string;
  maker: string;
  title: string;
  discNumber: number;
  version: number;
  region: 'NTSC-J' | 'NTSC-U' | 'PAL' | 'Unknown';
  pal: boolean;
  dolOffset: number;
  fstOffset: number;
  fstSize: number;
  banner?: { rgba: Uint8Array; width: number; height: number; name: string; maker: string; description: string };
}

/** Open a disc image file of any supported container. */
export async function openDisc(blob: Blob): Promise<DiscSource> {
  const head = new Uint8Array(await blob.slice(0, 0x8000).arrayBuffer());
  const base = new BlobDisc(blob);
  if (head[0] === 0x43 && head[1] === 0x49 && head[2] === 0x53 && head[3] === 0x4F) return new CisoDisc(base, head);
  if (be32(head, 0) === 0x01C00B1F) throw new Error('GCZ compressed images are not supported yet. Convert the game to ISO with Dolphin (right-click > Convert File).');
  if (head[0] === 0x52 && head[1] === 0x56 && head[2] === 0x5A) throw new Error('RVZ images are not supported yet. Convert the game to ISO with Dolphin (right-click > Convert File).');
  if (head[0] === 0x57 && head[1] === 0x42 && head[2] === 0x46 && head[3] === 0x53) throw new Error('WBFS files are Wii games, which Indigo does not run.');
  return base;
}

export function isGameCubeDisc(header: Uint8Array): boolean {
  return header.length >= 0x20 && be32(header, 0x1C) === 0xC2339F3D;
}

export function isWiiDisc(header: Uint8Array): boolean {
  return header.length >= 0x20 && be32(header, 0x18) === 0x5D1C9EA3;
}

function cstr(b: Uint8Array, o: number, max: number): string {
  let end = o;
  while (end < o + max && end < b.length && b[end]) end++;
  const bytes = b.subarray(o, end);
  try { return new TextDecoder('shift_jis').decode(bytes).trim(); } catch { /* fall through */ }
  return Array.from(bytes, c => String.fromCharCode(c)).join('').trim();
}

/** Decode an RGB5A3 texture laid out in 4x4 tiles. */
export function decodeRGB5A3(src: Uint8Array, off: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  let p = off;
  for (let ty = 0; ty < h; ty += 4) for (let tx = 0; tx < w; tx += 4) {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = (src[p] << 8) | src[p + 1]; p += 2;
      const o = ((ty + y) * w + tx + x) * 4;
      if (v & 0x8000) {
        out[o] = ((v >> 10) & 31) * 255 / 31; out[o + 1] = ((v >> 5) & 31) * 255 / 31; out[o + 2] = (v & 31) * 255 / 31; out[o + 3] = 255;
      } else {
        out[o] = ((v >> 8) & 15) * 17; out[o + 1] = ((v >> 4) & 15) * 17; out[o + 2] = (v & 15) * 17; out[o + 3] = ((v >> 12) & 7) * 255 / 7;
      }
    }
  }
  return out;
}

export async function readFst(disc: DiscSource, fstOffset: number, fstSize: number): Promise<FstEntry[]> {
  if (!fstOffset || !fstSize || fstSize > 16 * 1024 * 1024) return [];
  const fst = await readAsync(disc, fstOffset, fstSize);
  const count = be32(fst, 8);
  if (count * 12 > fst.length) return [];
  const strBase = count * 12;
  const entries: FstEntry[] = [];
  const dirEnds: { end: number; path: string }[] = [{ end: count, path: '' }];
  for (let i = 1; i < count; i++) {
    while (dirEnds.length > 1 && i >= dirEnds[dirEnds.length - 1].end) dirEnds.pop();
    const o = i * 12;
    const isDir = fst[o] === 1;
    const nameOff = ((fst[o + 1] << 16) | (fst[o + 2] << 8) | fst[o + 3]) >>> 0;
    const name = cstr(fst, strBase + nameOff, 256);
    const parent = dirEnds[dirEnds.length - 1].path;
    const path = parent + '/' + name;
    if (isDir) {
      entries.push({ name, path, dir: true, offset: 0, size: 0 });
      dirEnds.push({ end: be32(fst, o + 8), path });
    } else {
      entries.push({ name, path, dir: false, offset: be32(fst, o + 4), size: be32(fst, o + 8) });
    }
  }
  return entries;
}

export async function readDiscInfo(disc: DiscSource): Promise<DiscInfo> {
  const h = await readAsync(disc, 0, 0x2460);
  if (isWiiDisc(h)) throw new Error('This is a Wii game. Indigo only runs GameCube software.');
  if (!isGameCubeDisc(h)) throw new Error('This file is not a GameCube disc image.');
  const gameId = cstr(h, 0, 6);
  const country = be32(h, 0x458);
  const regionChar = String.fromCharCode(h[3]);
  let region: DiscInfo['region'] = 'Unknown';
  if (country === 0 || regionChar === 'J') region = 'NTSC-J';
  else if (country === 1 || regionChar === 'E') region = 'NTSC-U';
  else if (country === 2 || 'PDFSIXYU'.includes(regionChar)) region = 'PAL';
  const info: DiscInfo = {
    gameId, maker: cstr(h, 4, 2), title: cstr(h, 0x20, 0x3E0), discNumber: h[6], version: h[7],
    region, pal: region === 'PAL',
    dolOffset: be32(h, 0x420), fstOffset: be32(h, 0x424), fstSize: be32(h, 0x428),
  };
  try {
    const fst = await readFst(disc, info.fstOffset, info.fstSize);
    const bnr = fst.find(e => !e.dir && e.path.toLowerCase() === '/opening.bnr');
    if (bnr && bnr.size >= 0x1960) {
      const b = await readAsync(disc, bnr.offset, Math.min(bnr.size, 0x1960));
      const magic = String.fromCharCode(b[0], b[1], b[2], b[3]);
      if (magic === 'BNR1' || magic === 'BNR2') {
        info.banner = {
          rgba: decodeRGB5A3(b, 0x20, 96, 32), width: 96, height: 32,
          name: cstr(b, 0x1820 + 0x40, 0x40) || cstr(b, 0x1820, 0x20),
          maker: cstr(b, 0x1820 + 0x80, 0x40) || cstr(b, 0x1820 + 0x20, 0x20),
          description: cstr(b, 0x1820 + 0xC0, 0x80),
        };
      }
    }
  } catch { /* banner is optional */ }
  return info;
}

/** Run a guest function until it returns to the magic link address. */
function callGuest(sys: System, addr: number, maxCycles = 400_000_000): void {
  const s = sys.cpu.s;
  const MAGIC = 0x81300010 | 0;
  s.sp[8] = MAGIC; // LR
  s.pc = addr | 0;
  const limit = s.t + maxCycles;
  while (s.pc !== MAGIC) {
    if (s.t > limit) throw new Error('The disc loader did not finish');
    if (sys.cpu.halted) throw new Error('The disc loader crashed: ' + sys.cpu.haltReason);
    sys.cpu.step();
  }
}

/** High-level emulation of the boot ROM loading a disc: runs the disc's own apploader. */
export async function bootDisc(sys: System, disc: DiscSource, info: DiscInfo): Promise<void> {
  sys.reset(info.pal);
  setupIplState(sys, { pal: info.pal });
  sys.di.disc = disc;
  const mem = sys.mem;
  mem.dmaWrite(0, await readAsync(disc, 0, 0x20));
  mem.writeU32(0x80000020, 0x0D15EA5E);
  mem.writeU32(0x8000002C, 0x10000006);
  const ah = await readAsync(disc, 0x2440, 0x20);
  const entry = be32(ah, 0x10), size = be32(ah, 0x14), trailer = be32(ah, 0x18);
  let ok = false;
  if (entry && size && size + trailer < 0x200000) {
    try {
      mem.dmaWrite(0x01200000, await readAsync(disc, 0x2460, size + trailer));
      const s = sys.cpu.s;
      s.r[1] = 0x816FFFF0 | 0;
      s.r[3] = 0x80003100 | 0; s.r[4] = 0x80003104 | 0; s.r[5] = 0x80003108 | 0;
      mem.writeU32(0x81300000, 0x4E800020); // blr: the report callback
      callGuest(sys, entry);
      const init = mem.readU32(0x80003100), main = mem.readU32(0x80003104), close = mem.readU32(0x80003108);
      s.r[3] = 0x81300000 | 0;
      callGuest(sys, init);
      for (let guard = 0; guard < 10000; guard++) {
        s.r[3] = 0x81300004 | 0; s.r[4] = 0x81300008 | 0; s.r[5] = 0x8130000C | 0;
        callGuest(sys, main);
        if (s.r[3] === 0) break;
        const ram = mem.readU32(0x81300004), len = mem.readU32(0x81300008), off = mem.readU32(0x8130000C);
        if (len) mem.dmaWrite(ram, await readAsync(disc, off, len));
      }
      callGuest(sys, close);
      const pc = s.r[3];
      if (pc) {
        s.pc = pc;
        ok = true;
      }
    } catch (e) {
      sys.log('apploader failed, loading the program directly: ' + (e as Error).message);
    }
  }
  if (!ok) await directBoot(sys, disc, info);
  // the boot ROM hands over with translation on and interrupts off
  sys.cpu.setMSR(MSR.FP | MSR.IR | MSR.DR | MSR.RI | MSR.ME);
  sys.cpu.s.r[1] = 0x816FFFF0 | 0;
  sys.log(`booting ${info.gameId} "${info.title}" at ${(sys.cpu.s.pc >>> 0).toString(16)}`);
}

/** Fallback: load the main program and the file system table the way the apploader would. */
async function directBoot(sys: System, disc: DiscSource, info: DiscInfo): Promise<void> {
  const mem = sys.mem;
  const head = await readAsync(disc, info.dolOffset, 0x100);
  let dolSize = 0x100;
  for (let i = 0; i < 18; i++) dolSize = Math.max(dolSize, be32(head, i * 4) + be32(head, 0x90 + i * 4));
  const dol = await readAsync(disc, info.dolOffset, dolSize);
  loadExecutable(sys, parseDol(dol));
  const h = await readAsync(disc, 0x420, 0x20);
  const fstMax = be32(h, 0x0C) || info.fstSize;
  const fstAddr = ((0x81800000 - fstMax) & ~0x1F) >>> 0;
  mem.dmaWrite(fstAddr, await readAsync(disc, info.fstOffset, info.fstSize));
  mem.writeU32(0x80000038, fstAddr);
  mem.writeU32(0x8000003C, fstMax);
  mem.writeU32(0x80000034, fstAddr);
  const bi2Addr = (fstAddr - 0x2000) >>> 0;
  mem.dmaWrite(bi2Addr, await readAsync(disc, 0x440, 0x2000));
  mem.writeU32(0x800000F4, bi2Addr);
  sys.cpu.s.pc = be32(head, 0xE0) | 0;
}

export { be16 };
