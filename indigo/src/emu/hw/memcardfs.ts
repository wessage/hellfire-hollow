// GameCube memory card file system: format, list, import/export (.gci) and delete saves.
// Card images use the same raw layout as Dolphin's .raw files.

export const BLOCK = 0x2000;
export const CARD_SIZES = { 59: 4, 251: 16, 1019: 64 } as const; // user blocks -> megabits

export interface SaveFile {
  index: number;
  gameCode: string;
  maker: string;
  name: string;
  comment: string;
  blocks: number;
  firstBlock: number;
  modified: Date;
  icon: Uint8Array | null; // 32x32 RGBA of the first icon frame
  entry: Uint8Array;       // the raw 64-byte directory entry
}

const rd16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const rd32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const wr16 = (b: Uint8Array, o: number, v: number) => { b[o] = (v >> 8) & 0xFF; b[o + 1] = v & 0xFF; };
const wr32 = (b: Uint8Array, o: number, v: number) => { b[o] = v >>> 24; b[o + 1] = (v >>> 16) & 0xFF; b[o + 2] = (v >>> 8) & 0xFF; b[o + 3] = v & 0xFF; };

function checksums(b: Uint8Array, start: number, len: number): [number, number] {
  let c = 0, ci = 0;
  for (let o = start; o < start + len; o += 2) {
    const w = rd16(b, o);
    c = (c + w) & 0xFFFF;
    ci = (ci + (w ^ 0xFFFF)) & 0xFFFF;
  }
  if (c === 0xFFFF) c = 0;
  if (ci === 0xFFFF) ci = 0;
  return [c, ci];
}

/** Seconds since 2000-01-01, the card's time unit. */
function gcSeconds(d = new Date()): number {
  return Math.max(0, Math.floor(d.getTime() / 1000) - 946684800 - d.getTimezoneOffset() * 60);
}

export class MemoryCardImage {
  constructor(public data: Uint8Array) { }

  static format(userBlocks: 59 | 251 | 1019 = 251, serialSeed = Date.now()): MemoryCardImage {
    const mbits = CARD_SIZES[userBlocks];
    const size = mbits * 1024 * 1024 / 8;
    const d = new Uint8Array(size).fill(0xFF);
    const img = new MemoryCardImage(d);
    // header
    d.fill(0, 0, 0x26);
    let s = serialSeed >>> 0;
    for (let i = 0; i < 12; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = s >>> 24; }
    const ticks = gcSeconds() * 40500000;
    wr32(d, 0x0C, Math.floor(ticks / 4294967296)); wr32(d, 0x10, ticks % 4294967296);
    wr16(d, 0x22, mbits);
    wr16(d, 0x24, 0);
    img.fixHeader();
    // directory (two copies) and block allocation map (two copies)
    for (const b of [1, 2]) {
      const o = b * BLOCK;
      d.fill(0xFF, o, o + BLOCK);
      wr16(d, o + 0x1FFA, b === 1 ? 0 : 0);
      img.fixDir(b);
    }
    for (const b of [3, 4]) {
      const o = b * BLOCK;
      d.fill(0, o, o + BLOCK);
      wr16(d, o + 4, 0);
      wr16(d, o + 6, img.totalBlocks - 5);
      wr16(d, o + 8, 4);
      img.fixBat(b);
    }
    return img;
  }

  get totalBlocks(): number { return this.data.length / BLOCK; }
  get megabits(): number { return rd16(this.data, 0x22) || (this.data.length * 8 / 1024 / 1024); }
  get userBlocks(): number { return this.totalBlocks - 5; }

  private fixHeader(): void { const [c, ci] = checksums(this.data, 0, 0x1FC); wr16(this.data, 0x1FC, c); wr16(this.data, 0x1FE, ci); }
  private fixDir(b: number): void { const o = b * BLOCK; const [c, ci] = checksums(this.data, o, 0x1FFC); wr16(this.data, o + 0x1FFC, c); wr16(this.data, o + 0x1FFE, ci); }
  private fixBat(b: number): void { const o = b * BLOCK; const [c, ci] = checksums(this.data, o + 4, BLOCK - 4); wr16(this.data, o, c); wr16(this.data, o + 2, ci); }

  private validDir(b: number): boolean { const o = b * BLOCK; const [c, ci] = checksums(this.data, o, 0x1FFC); return rd16(this.data, o + 0x1FFC) === c && rd16(this.data, o + 0x1FFE) === ci; }
  private validBat(b: number): boolean { const o = b * BLOCK; const [c, ci] = checksums(this.data, o + 4, BLOCK - 4); return rd16(this.data, o) === c && rd16(this.data, o + 2) === ci; }

  /** The newest valid directory block (1 or 2). */
  private dirBlock(): number {
    const v1 = this.validDir(1), v2 = this.validDir(2);
    if (v1 && v2) return ((rd16(this.data, 2 * BLOCK + 0x1FFA) - rd16(this.data, BLOCK + 0x1FFA)) << 16 >> 16) > 0 ? 2 : 1;
    return v2 && !v1 ? 2 : 1;
  }
  private batBlock(): number {
    const v1 = this.validBat(3), v2 = this.validBat(4);
    if (v1 && v2) return ((rd16(this.data, 4 * BLOCK + 4) - rd16(this.data, 3 * BLOCK + 4)) << 16 >> 16) > 0 ? 4 : 3;
    return v2 && !v1 ? 4 : 3;
  }

  isFormatted(): boolean {
    const [c, ci] = checksums(this.data, 0, 0x1FC);
    return rd16(this.data, 0x1FC) === c && rd16(this.data, 0x1FE) === ci && (this.validDir(1) || this.validDir(2));
  }

  freeBlocks(): number { return rd16(this.data, this.batBlock() * BLOCK + 6); }

  files(): SaveFile[] {
    if (!this.isFormatted()) return [];
    const d = this.data, base = this.dirBlock() * BLOCK;
    const out: SaveFile[] = [];
    for (let i = 0; i < 127; i++) {
      const o = base + i * 64;
      if (rd32(d, o) === 0xFFFFFFFF) continue;
      const str = (off: number, n: number) => { let s = ''; for (let k = 0; k < n && d[off + k]; k++) s += String.fromCharCode(d[off + k]); return s; };
      const first = rd16(d, o + 0x36), count = rd16(d, o + 0x38);
      const commentOff = rd32(d, o + 0x3C);
      let comment = '';
      if (first >= 5 && first < this.totalBlocks && commentOff < count * BLOCK) {
        const fileOff = first * BLOCK + commentOff;
        const c1 = str(fileOff, 32), c2 = str(fileOff + 32, 32);
        comment = c1 + (c2 ? ' — ' + c2 : '');
      }
      out.push({
        index: i, gameCode: str(o, 4), maker: str(o + 4, 2), name: str(o + 8, 32), comment,
        blocks: count, firstBlock: first, modified: new Date((rd32(d, o + 0x28) + 946684800) * 1000),
        icon: this.decodeIcon(o), entry: d.slice(o, o + 64),
      });
    }
    return out;
  }

  /** Read a file's data following the block chain. */
  fileData(f: SaveFile): Uint8Array {
    const out = new Uint8Array(f.blocks * BLOCK);
    const bat = this.batBlock() * BLOCK;
    let b = f.firstBlock;
    for (let i = 0; i < f.blocks && b >= 5 && b < this.totalBlocks; i++) {
      out.set(this.data.subarray(b * BLOCK, (b + 1) * BLOCK), i * BLOCK);
      b = rd16(this.data, bat + 0xA + (b - 5) * 2);
    }
    return out;
  }

  private decodeIcon(entryOff: number): Uint8Array | null {
    const d = this.data;
    const first = rd16(d, entryOff + 0x36), count = rd16(d, entryOff + 0x38);
    const imgOff = rd32(d, entryOff + 0x2C);
    if (imgOff === 0xFFFFFFFF || first < 5) return null;
    const file = this.fileData({ firstBlock: first, blocks: count } as SaveFile);
    const bannerFmt = d[entryOff + 7] & 3;
    const iconFmt = rd16(d, entryOff + 0x30);
    let p = imgOff;
    if (bannerFmt === 1) p += 96 * 32 + 512; else if (bannerFmt === 2) p += 96 * 32 * 2;
    const fmt0 = iconFmt & 3;
    if (!fmt0) return null;
    // find the shared palette (after all CI8 frames) if needed
    let sharedPal = -1;
    if (fmt0 === 1) {
      let q = p;
      for (let fi = 0; fi < 8; fi++) {
        const f = (iconFmt >> (fi * 2)) & 3;
        if (f === 1) q += 1024; else if (f === 2) q += 2048; else if (f === 3) q += 1024 + 512;
      }
      sharedPal = q;
    }
    const out = new Uint8Array(32 * 32 * 4);
    const pal = (i: number, palOff: number) => rd16(file, palOff + i * 2);
    const put = (x: number, y: number, v: number) => {
      const o = (y * 32 + x) * 4;
      if (v & 0x8000) { out[o] = ((v >> 10) & 31) * 255 / 31; out[o + 1] = ((v >> 5) & 31) * 255 / 31; out[o + 2] = (v & 31) * 255 / 31; out[o + 3] = 255; }
      else { out[o] = ((v >> 8) & 15) * 17; out[o + 1] = ((v >> 4) & 15) * 17; out[o + 2] = (v & 15) * 17; out[o + 3] = ((v >> 12) & 7) * 255 / 7; }
    };
    if (p + 1024 > file.length) return null;
    if (fmt0 === 2) {
      let q = p;
      for (let ty = 0; ty < 32; ty += 4) for (let tx = 0; tx < 32; tx += 4) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { put(tx + x, ty + y, rd16(file, q)); q += 2; }
    } else {
      const palOff = fmt0 === 3 ? p + 1024 : sharedPal;
      if (palOff + 512 > file.length) return null;
      let q = p;
      for (let ty = 0; ty < 32; ty += 4) for (let tx = 0; tx < 32; tx += 8) for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { put(tx + x, ty + y, pal(file[q], palOff)); q++; }
    }
    return out;
  }

  /** Export one save as a .gci file (directory entry + data). */
  exportGci(f: SaveFile): Uint8Array {
    const data = this.fileData(f);
    const out = new Uint8Array(64 + data.length);
    out.set(f.entry, 0);
    out.set(data, 64);
    return out;
  }

  private writeTables(dirBuf: Uint8Array, batBuf: Uint8Array): void {
    // write to the older copies, bump their update counters, then they become current
    const curDir = this.dirBlock(), newDir = curDir === 1 ? 2 : 1;
    const curBat = this.batBlock(), newBat = curBat === 3 ? 4 : 3;
    const dc = rd16(this.data, curDir * BLOCK + 0x1FFA), bc = rd16(this.data, curBat * BLOCK + 4);
    this.data.set(dirBuf, newDir * BLOCK);
    wr16(this.data, newDir * BLOCK + 0x1FFA, (dc + 1) & 0xFFFF);
    this.fixDir(newDir);
    this.data.set(batBuf, newBat * BLOCK);
    wr16(this.data, newBat * BLOCK + 4, (bc + 1) & 0xFFFF);
    this.fixBat(newBat);
  }

  deleteFile(f: SaveFile): void {
    const dir = this.data.slice(this.dirBlock() * BLOCK, this.dirBlock() * BLOCK + BLOCK);
    const bat = this.data.slice(this.batBlock() * BLOCK, this.batBlock() * BLOCK + BLOCK);
    let b = f.firstBlock;
    for (let i = 0; i < f.blocks && b >= 5 && b < this.totalBlocks; i++) {
      const next = rd16(bat, 0xA + (b - 5) * 2);
      wr16(bat, 0xA + (b - 5) * 2, 0);
      b = next;
    }
    wr16(bat, 6, rd16(bat, 6) + f.blocks);
    dir.fill(0xFF, f.index * 64, f.index * 64 + 64);
    this.writeTables(dir, bat);
  }

  /** Import a .gci save. Throws if there is no room or a save with the same name exists. */
  importGci(gci: Uint8Array): void {
    if (gci.length < 64 + BLOCK) throw new Error('This is not a valid .gci save file.');
    const entry = gci.slice(0, 64);
    const blocks = rd16(entry, 0x38);
    if (gci.length < 64 + blocks * BLOCK) throw new Error('The .gci file is incomplete.');
    const dir = this.data.slice(this.dirBlock() * BLOCK, this.dirBlock() * BLOCK + BLOCK);
    const bat = this.data.slice(this.batBlock() * BLOCK, this.batBlock() * BLOCK + BLOCK);
    for (const f of this.files()) {
      if (f.gameCode === String.fromCharCode(...entry.slice(0, 4)) && f.name === String.fromCharCode(...entry.slice(8, 40)).replace(/\0.*$/, '')) {
        throw new Error('A save with this name is already on the card.');
      }
    }
    let slot = -1;
    for (let i = 0; i < 127; i++) if (rd32(dir, i * 64) === 0xFFFFFFFF) { slot = i; break; }
    if (slot < 0) throw new Error('The card has no free file slots.');
    const free: number[] = [];
    for (let b = 5; b < this.totalBlocks && free.length < blocks; b++) if (rd16(bat, 0xA + (b - 5) * 2) === 0) free.push(b);
    if (free.length < blocks) throw new Error(`Not enough free blocks (needs ${blocks}).`);
    free.forEach((b, i) => {
      wr16(bat, 0xA + (b - 5) * 2, i === free.length - 1 ? 0xFFFF : free[i + 1]);
      this.data.set(gci.subarray(64 + i * BLOCK, 64 + (i + 1) * BLOCK), b * BLOCK);
    });
    wr16(bat, 6, rd16(bat, 6) - blocks);
    wr16(bat, 8, Math.max(rd16(bat, 8), free[free.length - 1]));
    wr16(entry, 0x36, free[0]);
    dir.set(entry, slot * 64);
    this.writeTables(dir, bat);
  }
}
