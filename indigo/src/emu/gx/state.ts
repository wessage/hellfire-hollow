// GX (Flipper graphics) register state shared by the command processor and the renderer.

export const XF_MEM_WORDS = 0x1000;

/** Size in bytes of a vertex attribute component format. */
export const COMP_SIZE = [1, 1, 2, 2, 4, 0, 0, 0];
/** Size in bytes of a direct color for each color format. */
export const COLOR_SIZE = [2, 3, 4, 2, 3, 4, 0, 0];

export class GxState {
  // ---- CP (command processor) registers
  matIdxA = 0;
  matIdxB = 0;
  vcdLo = 0;
  vcdHi = 0;
  readonly vatA = new Uint32Array(8);
  readonly vatB = new Uint32Array(8);
  readonly vatC = new Uint32Array(8);
  readonly arrayBase = new Uint32Array(16);
  readonly arrayStride = new Uint32Array(16);

  // ---- XF (transform unit) memory and registers
  readonly xfBuf = new ArrayBuffer(XF_MEM_WORDS * 4 + 0x100 * 4);
  /** XF memory as raw 32-bit words, 0x0000..0x0FFF */
  readonly xfU32 = new Uint32Array(this.xfBuf, 0, XF_MEM_WORDS);
  readonly xfF32 = new Float32Array(this.xfBuf, 0, XF_MEM_WORDS);
  /** XF registers 0x1000..0x10FF as raw words */
  readonly xfRegU32 = new Uint32Array(this.xfBuf, XF_MEM_WORDS * 4, 0x100);
  readonly xfRegF32 = new Float32Array(this.xfBuf, XF_MEM_WORDS * 4, 0x100);

  // ---- BP (blitting processor / raster) registers
  readonly bp = new Uint32Array(256);
  bpMask = 0xFFFFFF;

  /** Texture memory (TMEM), used for TLUTs and preloaded textures. */
  readonly tmem = new Uint8Array(1024 * 1024);

  /** bump to invalidate derived caches whenever matrices or lights change */
  xfVersion = 0;

  reset(): void {
    this.matIdxA = 0; this.matIdxB = 0; this.vcdLo = 0; this.vcdHi = 0;
    this.vatA.fill(0); this.vatB.fill(0); this.vatC.fill(0);
    this.arrayBase.fill(0); this.arrayStride.fill(0);
    this.xfU32.fill(0); this.xfRegU32.fill(0);
    this.bp.fill(0); this.bpMask = 0xFFFFFF;
    this.tmem.fill(0);
    // sane defaults so that a freshly reset GPU draws something visible
    this.bp[0x40] = 0x17;           // z mode: enable, LEQUAL, update
    this.bp[0x41] = 0x18;           // blend: color/alpha update
    this.xfVersion++;
  }

  // ---------------------------------------------------------- vertex format helpers

  posType(): number { return (this.vcdLo >>> 9) & 3; }
  nrmType(): number { return (this.vcdLo >>> 11) & 3; }
  colType(n: number): number { return (this.vcdLo >>> (13 + n * 2)) & 3; }
  texType(n: number): number { return (this.vcdHi >>> (n * 2)) & 3; }

  /** Per-VAT texture coordinate format: [cnt, fmt, shift] */
  texFormat(vat: number, n: number): [number, number, number] {
    const a = this.vatA[vat], b = this.vatB[vat], c = this.vatC[vat];
    switch (n) {
      case 0: return [(a >>> 21) & 1, (a >>> 22) & 7, (a >>> 25) & 31];
      case 1: return [b & 1, (b >>> 1) & 7, (b >>> 4) & 31];
      case 2: return [(b >>> 9) & 1, (b >>> 10) & 7, (b >>> 13) & 31];
      case 3: return [(b >>> 18) & 1, (b >>> 19) & 7, (b >>> 22) & 31];
      case 4: return [(b >>> 27) & 1, (b >>> 28) & 7, c & 31];
      case 5: return [(c >>> 5) & 1, (c >>> 6) & 7, (c >>> 9) & 31];
      case 6: return [(c >>> 14) & 1, (c >>> 15) & 7, (c >>> 18) & 31];
      default: return [(c >>> 23) & 1, (c >>> 24) & 7, (c >>> 27) & 31];
    }
  }

  /** Size in bytes of one vertex for the given vertex attribute table entry. */
  vertexSize(vat: number): number {
    const lo = this.vcdLo, a = this.vatA[vat];
    let size = 0;
    // matrix indices
    if (lo & 1) size++;
    for (let i = 0; i < 8; i++) if (lo & (2 << i)) size++;
    // position
    const pt = this.posType();
    if (pt === 1) size += (((a & 1) ? 3 : 2) * COMP_SIZE[(a >>> 1) & 7]);
    else if (pt === 2) size += 1;
    else if (pt === 3) size += 2;
    // normal
    const nt = this.nrmType();
    if (nt) {
      const nbt = (a >>> 9) & 1;
      if (nt === 1) size += (nbt ? 9 : 3) * COMP_SIZE[(a >>> 10) & 7];
      else {
        const isz = nt === 2 ? 1 : 2;
        size += (nbt && (a >>> 31)) ? isz * 3 : isz;
      }
    }
    // colors
    for (let n = 0; n < 2; n++) {
      const ct = this.colType(n);
      if (ct === 1) size += COLOR_SIZE[n === 0 ? (a >>> 14) & 7 : (a >>> 18) & 7];
      else if (ct === 2) size += 1;
      else if (ct === 3) size += 2;
    }
    // texture coordinates
    for (let n = 0; n < 8; n++) {
      const tt = this.texType(n);
      if (!tt) continue;
      if (tt === 1) {
        const [cnt, fmt] = this.texFormat(vat, n);
        size += (cnt ? 2 : 1) * COMP_SIZE[fmt];
      } else size += tt === 2 ? 1 : 2;
    }
    return size;
  }

  save(): any {
    return {
      matIdxA: this.matIdxA, matIdxB: this.matIdxB, vcdLo: this.vcdLo, vcdHi: this.vcdHi,
      vatA: Array.from(this.vatA), vatB: Array.from(this.vatB), vatC: Array.from(this.vatC),
      arrayBase: Array.from(this.arrayBase), arrayStride: Array.from(this.arrayStride),
      xf: new Uint8Array(this.xfBuf.slice(0)), bp: Array.from(this.bp), tmem: this.tmem.slice(0),
    };
  }
  load(o: any): void {
    this.matIdxA = o.matIdxA; this.matIdxB = o.matIdxB; this.vcdLo = o.vcdLo; this.vcdHi = o.vcdHi;
    this.vatA.set(o.vatA); this.vatB.set(o.vatB); this.vatC.set(o.vatC);
    this.arrayBase.set(o.arrayBase); this.arrayStride.set(o.arrayStride);
    new Uint8Array(this.xfBuf).set(o.xf); this.bp.set(o.bp); this.tmem.set(o.tmem);
    this.xfVersion++;
  }
}
