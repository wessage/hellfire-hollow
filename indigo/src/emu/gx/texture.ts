// GameCube texture formats: tile layouts and decoding to RGBA8.

export const TF = { I4: 0, I8: 1, IA4: 2, IA8: 3, RGB565: 4, RGB5A3: 5, RGBA8: 6, C4: 8, C8: 9, C14X2: 10, CMPR: 14 } as const;

/** [blockWidth, blockHeight, bytesPerBlock] for each format */
export function blockInfo(fmt: number): [number, number, number] {
  switch (fmt) {
    case TF.I4: case TF.C4: case TF.CMPR: return [8, 8, 32];
    case TF.I8: case TF.IA4: case TF.C8: return [8, 4, 32];
    case TF.RGBA8: return [4, 4, 64];
    default: return [4, 4, 32]; // IA8, RGB565, RGB5A3, C14X2
  }
}

export function textureSize(fmt: number, w: number, h: number): number {
  const [bw, bh, bb] = blockInfo(fmt);
  return Math.ceil(w / bw) * Math.ceil(h / bh) * bb;
}

export function isPaletted(fmt: number): boolean { return fmt === TF.C4 || fmt === TF.C8 || fmt === TF.C14X2; }

const e5 = (v: number) => (v << 3) | (v >> 2);
const e6 = (v: number) => (v << 2) | (v >> 4);
const e4 = (v: number) => (v << 4) | v;
const e3 = (v: number) => (v << 5) | (v << 2) | (v >> 1);

/** Decode a 16-bit palette entry to packed ABGR (little-endian RGBA bytes). */
function paletteColor(v: number, tlutFmt: number): number {
  let r, g, b, a;
  switch (tlutFmt) {
    case 0: // IA8: high byte alpha, low byte intensity
      a = v >> 8; r = g = b = v & 0xFF; break;
    case 1: // RGB565
      r = e5(v >> 11); g = e6((v >> 5) & 63); b = e5(v & 31); a = 255; break;
    default: // RGB5A3
      if (v & 0x8000) { r = e5((v >> 10) & 31); g = e5((v >> 5) & 31); b = e5(v & 31); a = 255; }
      else { a = e3((v >> 12) & 7); r = e4((v >> 8) & 15); g = e4((v >> 4) & 15); b = e4(v & 15); }
  }
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/** Decode `w`x`h` texels of format `fmt` from `src` at `off` into a new RGBA8 buffer. */
export function decodeTexture(src: Uint8Array, off: number, w: number, h: number, fmt: number, tlut: Uint8Array | null, tlutOff: number, tlutFmt: number): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  const o32 = new Uint32Array(out.buffer);
  const [bw, bh, bb] = blockInfo(fmt);
  const bx = Math.ceil(w / bw), by = Math.ceil(h / bh);
  const n = src.length;
  let p = off;
  const put = (x: number, y: number, c: number) => { if (x < w && y < h) o32[y * w + x] = c; };
  let pal: Uint32Array | null = null;
  if (isPaletted(fmt)) {
    const count = fmt === TF.C4 ? 16 : fmt === TF.C8 ? 256 : 16384;
    pal = new Uint32Array(count);
    if (tlut) for (let i = 0; i < count; i++) {
      const a = tlutOff + i * 2;
      pal[i] = a + 1 < tlut.length ? paletteColor((tlut[a] << 8) | tlut[a + 1], tlutFmt) : 0;
    }
  }
  for (let ty = 0; ty < by; ty++) for (let tx = 0; tx < bx; tx++) {
    if (p + bb > n) return out;
    const x0 = tx * bw, y0 = ty * bh;
    switch (fmt) {
      case TF.I4:
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) {
          const v = src[p++];
          const i1 = e4(v >> 4), i2 = e4(v & 15);
          put(x0 + x, y0 + y, ((i1 << 24) | (i1 << 16) | (i1 << 8) | i1) >>> 0);
          put(x0 + x + 1, y0 + y, ((i2 << 24) | (i2 << 16) | (i2 << 8) | i2) >>> 0);
        }
        break;
      case TF.I8:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { const i = src[p++]; put(x0 + x, y0 + y, ((i << 24) | (i << 16) | (i << 8) | i) >>> 0); }
        break;
      case TF.IA4:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
          const v = src[p++]; const a = e4(v >> 4), i = e4(v & 15);
          put(x0 + x, y0 + y, ((a << 24) | (i << 16) | (i << 8) | i) >>> 0);
        }
        break;
      case TF.IA8:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const a = src[p], i = src[p + 1]; p += 2;
          put(x0 + x, y0 + y, ((a << 24) | (i << 16) | (i << 8) | i) >>> 0);
        }
        break;
      case TF.RGB565:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const v = (src[p] << 8) | src[p + 1]; p += 2;
          put(x0 + x, y0 + y, ((255 << 24) | (e5(v & 31) << 16) | (e6((v >> 5) & 63) << 8) | e5(v >> 11)) >>> 0);
        }
        break;
      case TF.RGB5A3:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const v = (src[p] << 8) | src[p + 1]; p += 2;
          put(x0 + x, y0 + y, paletteColor(v, 2));
        }
        break;
      case TF.RGBA8:
        for (let i = 0; i < 16; i++) {
          const a = src[p + i * 2], r = src[p + i * 2 + 1], g = src[p + 32 + i * 2], b = src[p + 32 + i * 2 + 1];
          put(x0 + (i & 3), y0 + (i >> 2), ((a << 24) | (b << 16) | (g << 8) | r) >>> 0);
        }
        p += 64;
        break;
      case TF.C4:
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) {
          const v = src[p++];
          put(x0 + x, y0 + y, pal![v >> 4]); put(x0 + x + 1, y0 + y, pal![v & 15]);
        }
        break;
      case TF.C8:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) put(x0 + x, y0 + y, pal![src[p++]]);
        break;
      case TF.C14X2:
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const v = ((src[p] << 8) | src[p + 1]) & 0x3FFF; p += 2;
          put(x0 + x, y0 + y, pal![v]);
        }
        break;
      case TF.CMPR:
        for (let sub = 0; sub < 4; sub++) {
          const sx = x0 + (sub & 1) * 4, sy = y0 + (sub >> 1) * 4;
          const c0 = (src[p] << 8) | src[p + 1], c1 = (src[p + 2] << 8) | src[p + 3];
          const cols = [0, 0, 0, 0];
          const r0 = e5(c0 >> 11), g0 = e6((c0 >> 5) & 63), b0 = e5(c0 & 31);
          const r1 = e5(c1 >> 11), g1 = e6((c1 >> 5) & 63), b1 = e5(c1 & 31);
          const pk = (r: number, g: number, b: number, a: number) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
          cols[0] = pk(r0, g0, b0, 255); cols[1] = pk(r1, g1, b1, 255);
          if (c0 > c1) {
            cols[2] = pk(((r0 * 5 + r1 * 3) >> 3), ((g0 * 5 + g1 * 3) >> 3), ((b0 * 5 + b1 * 3) >> 3), 255);
            cols[3] = pk(((r0 * 3 + r1 * 5) >> 3), ((g0 * 3 + g1 * 5) >> 3), ((b0 * 3 + b1 * 5) >> 3), 255);
          } else {
            cols[2] = pk((r0 + r1) >> 1, (g0 + g1) >> 1, (b0 + b1) >> 1, 255);
            cols[3] = pk((r0 + r1) >> 1, (g0 + g1) >> 1, (b0 + b1) >> 1, 0);
          }
          for (let y = 0; y < 4; y++) {
            const bits = src[p + 4 + y];
            for (let x = 0; x < 4; x++) put(sx + x, sy + y, cols[(bits >> (6 - x * 2)) & 3]);
          }
          p += 8;
        }
        break;
      default:
        p += bb;
    }
  }
  return out;
}

/** Quick content hash for cache invalidation. */
export function hashBytes(src: Uint8Array, off: number, len: number): number {
  let h = 2166136261 >>> 0;
  const end = Math.min(src.length, off + len);
  const step = len > 65536 ? 7 : 1;
  for (let i = off; i + 3 < end; i += 4 * step) {
    h = Math.imul(h ^ ((src[i] << 24) | (src[i + 1] << 16) | (src[i + 2] << 8) | src[i + 3]), 16777619);
  }
  return (h ^ len) >>> 0;
}
