// Floating point helpers shared by the interpreter and the JIT.

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const f32 = new Float32Array(1);
const u32s = new Uint32Array(f32.buffer);

export const fround = Math.fround;

/** Raw bits of a single-precision value. */
export function floatBits(v: number): number { f32[0] = v; return u32s[0]; }
export function bitsFloat(b: number): number { u32s[0] = b; return f32[0]; }

/** High word of a double. */
export function doubleHi(v: number): number { f64[0] = v; return u32[1]; }

// ------------------------------------------------------------ paired-single quantization
// GQR types: 0 = float, 4 = u8, 5 = u16, 6 = s8, 7 = s16 (1-3 behave like float)

export const dequantTable = new Float64Array(64);
export const quantTable = new Float64Array(64);
for (let i = 0; i < 32; i++) {
  dequantTable[i] = 1 / Math.pow(2, i);
  quantTable[i] = Math.pow(2, i);
}
for (let i = 32; i < 64; i++) {
  dequantTable[i] = Math.pow(2, 64 - i);
  quantTable[i] = 1 / Math.pow(2, 64 - i);
}

/** Size in bytes of one quantized element. */
export function qsize(type: number): number {
  switch (type) {
    case 4: case 6: return 1;
    case 5: case 7: return 2;
    default: return 4;
  }
}

/** Clamp and convert a float to a quantized integer. */
export function quantize(v: number, type: number, scale: number): number {
  let x = v * quantTable[scale];
  switch (type) {
    case 4: // u8
      if (!(x > 0)) return 0; if (x > 255) return 255; return x | 0;
    case 5: // u16
      if (!(x > 0)) return 0; if (x > 65535) return 65535; return x | 0;
    case 6: // s8
      if (x !== x) return 0; if (x < -128) return -128; if (x > 127) return 127; return x | 0;
    case 7: // s16
      if (x !== x) return 0; if (x < -32768) return -32768; if (x > 32767) return 32767; return x | 0;
    default:
      return 0;
  }
}

// ------------------------------------------------------------ conversions

/** fctiw/fctiwz: convert to int32 with saturation using rounding mode rn (0 near, 1 zero, 2 +inf, 3 -inf). */
export function toInt32(v: number, rn: number): number {
  if (v !== v) return 0x80000000 | 0;
  let r: number;
  switch (rn) {
    case 1: r = Math.trunc(v); break;
    case 2: r = Math.ceil(v); break;
    case 3: r = Math.floor(v); break;
    default: {
      r = Math.floor(v);
      const d = v - r;
      if (d > 0.5 || (d === 0.5 && (r % 2) !== 0)) r += 1;
    }
  }
  if (r > 2147483647) return 0x7FFFFFFF;
  if (r < -2147483648) return 0x80000000 | 0;
  return r | 0;
}

/** fres: single-precision reciprocal estimate (we return the exact rounded value). */
export function fres(v: number): number {
  return Math.fround(1 / v);
}

/** frsqrte: reciprocal square root estimate. */
export function frsqrte(v: number): number {
  if (v < 0) return NaN;
  if (v === 0) return (1 / v); // +/- infinity, keeps sign of zero
  return 1 / Math.sqrt(v);
}

/** Floating compare result as a CR field (FL=8, FG=4, FE=2, FU=1). */
export function fcmp(a: number, b: number): number {
  if (a < b) return 8;
  if (a > b) return 4;
  if (a === b) return 2;
  return 1;
}

/** FPRF class bits for a double result (C + FPCC) — used by some record forms. */
export function fprf(v: number): number {
  if (v !== v) return 0x11; // quiet NaN
  if (v === 0) return (1 / v) < 0 ? 0x12 : 0x02;
  const neg = v < 0;
  const a = Math.abs(v);
  if (a === Infinity) return neg ? 0x09 : 0x05;
  if (a < 2.2250738585072014e-308) return neg ? 0x18 : 0x14; // denormal
  return neg ? 0x08 : 0x04;
}
