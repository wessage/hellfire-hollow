// Vertex loader: decodes GX vertex data (direct or indexed) into one fixed interleaved layout.
import type { GxState } from './state';
import { COMP_SIZE } from './state';

/** Output layout (bytes): pos 0, nrm 12, bin 24, tan 36, col0 48, col1 52, tex 56..119, mtx 120..131 */
export const VSTRIDE = 132;
export const VOFF = { POS: 0, NRM: 12, BIN: 24, TAN: 36, COL0: 48, COL1: 52, TEX: 56, MTX: 120 };

export interface VertexPlan {
  key: string;
  posMtx: boolean;
  texMtx: boolean[];
  posType: number; posCnt: number; posFmt: number; posShift: number;
  nrmType: number; nbt: boolean; nrm3: boolean; nrmFmt: number;
  colType: number[]; colFmt: number[];
  texType: number[]; texCnt: number[]; texFmt: number[]; texShift: number[];
  hasNormal: boolean;
  hasColor: boolean[];
}

export function vertexPlan(st: GxState, vat: number): VertexPlan {
  const lo = st.vcdLo, a = st.vatA[vat];
  const plan: VertexPlan = {
    key: `${st.vcdLo}:${st.vcdHi}:${st.vatA[vat]}:${st.vatB[vat]}:${st.vatC[vat]}`,
    posMtx: (lo & 1) !== 0,
    texMtx: Array.from({ length: 8 }, (_, i) => (lo & (2 << i)) !== 0),
    posType: st.posType(), posCnt: (a & 1) ? 3 : 2, posFmt: (a >>> 1) & 7, posShift: (a >>> 4) & 31,
    nrmType: st.nrmType(), nbt: ((a >>> 9) & 1) === 1, nrm3: (a >>> 31) === 1, nrmFmt: (a >>> 10) & 7,
    colType: [st.colType(0), st.colType(1)], colFmt: [(a >>> 14) & 7, (a >>> 18) & 7],
    texType: [], texCnt: [], texFmt: [], texShift: [],
    hasNormal: st.nrmType() !== 0,
    hasColor: [st.colType(0) !== 0, st.colType(1) !== 0],
  };
  for (let i = 0; i < 8; i++) {
    const [cnt, fmt, sh] = st.texFormat(vat, i);
    plan.texType.push(st.texType(i)); plan.texCnt.push(cnt ? 2 : 1); plan.texFmt.push(fmt); plan.texShift.push(sh);
  }
  return plan;
}

function readComp(dv: DataView, p: number, fmt: number): number {
  switch (fmt) {
    case 0: return dv.getUint8(p);
    case 1: return dv.getInt8(p);
    case 2: return dv.getUint16(p);
    case 3: return dv.getInt16(p);
    default: return dv.getFloat32(p);
  }
}

const e5 = (v: number) => (v << 3) | (v >> 2);
const e6 = (v: number) => (v << 2) | (v >> 4);
const e4 = (v: number) => (v << 4) | v;

/** Read a color at p, write RGBA bytes to out[o..o+3]; returns bytes consumed. */
function readColor(dv: DataView, p: number, fmt: number, out: Uint8Array, o: number): number {
  switch (fmt) {
    case 0: { const v = dv.getUint16(p); out[o] = e5(v >> 11); out[o + 1] = e6((v >> 5) & 63); out[o + 2] = e5(v & 31); out[o + 3] = 255; return 2; }
    case 1: out[o] = dv.getUint8(p); out[o + 1] = dv.getUint8(p + 1); out[o + 2] = dv.getUint8(p + 2); out[o + 3] = 255; return 3;
    case 2: out[o] = dv.getUint8(p); out[o + 1] = dv.getUint8(p + 1); out[o + 2] = dv.getUint8(p + 2); out[o + 3] = 255; return 4;
    case 3: { const b0 = dv.getUint8(p), b1 = dv.getUint8(p + 1); out[o] = e4(b0 >> 4); out[o + 1] = e4(b0 & 15); out[o + 2] = e4(b1 >> 4); out[o + 3] = e4(b1 & 15); return 2; }
    case 4: { const v = (dv.getUint8(p) << 16) | (dv.getUint8(p + 1) << 8) | dv.getUint8(p + 2); out[o] = e6((v >> 18) & 63); out[o + 1] = e6((v >> 12) & 63); out[o + 2] = e6((v >> 6) & 63); out[o + 3] = e6(v & 63); return 3; }
    default: out[o] = dv.getUint8(p); out[o + 1] = dv.getUint8(p + 1); out[o + 2] = dv.getUint8(p + 2); out[o + 3] = dv.getUint8(p + 3); return 4;
  }
}

export class VertexLoader {
  private plans = new Map<string, VertexPlan>();
  private planKey = '';
  private plan: VertexPlan | null = null;

  constructor(private st: GxState, private ram: DataView) { }

  getPlan(vat: number): VertexPlan {
    const st = this.st;
    const key = `${st.vcdLo}:${st.vcdHi}:${st.vatA[vat]}:${st.vatB[vat]}:${st.vatC[vat]}`;
    if (key === this.planKey && this.plan) return this.plan;
    let p = this.plans.get(key);
    if (!p) { p = vertexPlan(st, vat); this.plans.set(key, p); }
    this.planKey = key; this.plan = p;
    return p;
  }

  /**
   * Decode `count` vertices from src[off..] into out (Float32/Uint8 views of the same buffer) at vertex index `base`.
   */
  decode(plan: VertexPlan, src: Uint8Array, off: number, count: number, stride: number, f32: Float32Array, u8: Uint8Array, base: number): void {
    const st = this.st, ram = this.ram;
    const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
    const xfA = st.xfRegU32[0x18], xfB = st.xfRegU32[0x19];
    const defPos = xfA & 63;
    const defTex = [(xfA >>> 6) & 63, (xfA >>> 12) & 63, (xfA >>> 18) & 63, (xfA >>> 24) & 63, xfB & 63, (xfB >>> 6) & 63, (xfB >>> 12) & 63, (xfB >>> 18) & 63];
    const posScale = plan.posFmt === 4 ? 1 : 1 / (1 << plan.posShift);
    const nrmScale = plan.nrmFmt === 4 ? 1 : (plan.nrmFmt <= 1 ? 1 / 64 : 1 / 16384);
    const ab = st.arrayBase, as = st.arrayStride;
    const ramLen = ram.byteLength;
    for (let v = 0; v < count; v++) {
      let p = off + v * stride;
      const o = (base + v) * VSTRIDE;
      const fo = o >> 2;
      // matrix indices
      u8[o + VOFF.MTX] = plan.posMtx ? src[p++] : defPos;
      for (let t = 0; t < 8; t++) u8[o + VOFF.MTX + 1 + t] = plan.texMtx[t] ? src[p++] : defTex[t];
      // position
      if (plan.posType) {
        let rdv = dv, q = p;
        if (plan.posType === 1) p += plan.posCnt * COMP_SIZE[plan.posFmt];
        else {
          const idx = plan.posType === 2 ? src[p] : (src[p] << 8) | src[p + 1];
          p += plan.posType === 2 ? 1 : 2;
          q = ((ab[0] + idx * as[0]) & 0x01FFFFFF); rdv = ram;
          if (q + 12 > ramLen) q = 0;
        }
        const cs = COMP_SIZE[plan.posFmt];
        f32[fo] = readComp(rdv, q, plan.posFmt) * posScale;
        f32[fo + 1] = readComp(rdv, q + cs, plan.posFmt) * posScale;
        f32[fo + 2] = plan.posCnt === 3 ? readComp(rdv, q + cs * 2, plan.posFmt) * posScale : 0;
      }
      // normal (+ binormal, tangent)
      if (plan.nrmType) {
        const cs = COMP_SIZE[plan.nrmFmt];
        const nv = plan.nbt ? 3 : 1;
        if (plan.nrmType === 1) {
          for (let k = 0; k < nv; k++) {
            const t = fo + 3 + k * 3;
            f32[t] = readComp(dv, p, plan.nrmFmt) * nrmScale;
            f32[t + 1] = readComp(dv, p + cs, plan.nrmFmt) * nrmScale;
            f32[t + 2] = readComp(dv, p + 2 * cs, plan.nrmFmt) * nrmScale;
            p += 3 * cs;
          }
        } else {
          // indexed: one index for N (and B, T following it), or three separate indices (NBT3)
          const isz = plan.nrmType === 2 ? 1 : 2;
          const n3 = plan.nbt && plan.nrm3;
          let idx = 0;
          for (let k = 0; k < nv; k++) {
            if (k === 0 || n3) { idx = isz === 1 ? src[p] : (src[p] << 8) | src[p + 1]; p += isz; }
            let q = ((ab[1] + idx * as[1]) & 0x01FFFFFF) + k * 3 * cs;
            if (q + 3 * cs > ramLen) q = 0;
            const t = fo + 3 + k * 3;
            f32[t] = readComp(ram, q, plan.nrmFmt) * nrmScale;
            f32[t + 1] = readComp(ram, q + cs, plan.nrmFmt) * nrmScale;
            f32[t + 2] = readComp(ram, q + 2 * cs, plan.nrmFmt) * nrmScale;
          }
        }
      }
      // colors
      for (let c = 0; c < 2; c++) {
        const ct = plan.colType[c];
        const co = o + (c ? VOFF.COL1 : VOFF.COL0);
        if (!ct) { u8[co] = u8[co + 1] = u8[co + 2] = u8[co + 3] = 255; continue; }
        if (ct === 1) p += readColor(dv, p, plan.colFmt[c], u8, co);
        else {
          const idx = ct === 2 ? src[p] : (src[p] << 8) | src[p + 1];
          p += ct === 2 ? 1 : 2;
          let q = (ab[2 + c] + idx * as[2 + c]) & 0x01FFFFFF;
          if (q + 4 > ramLen) q = 0;
          readColor(ram, q, plan.colFmt[c], u8, co);
        }
      }
      // texture coordinates
      for (let t = 0; t < 8; t++) {
        const tt = plan.texType[t];
        const to = fo + (VOFF.TEX >> 2) + t * 2;
        if (!tt) { f32[to] = 0; f32[to + 1] = 0; continue; }
        const fmt = plan.texFmt[t], cs = COMP_SIZE[fmt], sc = fmt === 4 ? 1 : 1 / (1 << plan.texShift[t]);
        let rdv = dv, q = p;
        if (tt === 1) p += plan.texCnt[t] * cs;
        else {
          const idx = tt === 2 ? src[p] : (src[p] << 8) | src[p + 1];
          p += tt === 2 ? 1 : 2;
          q = (ab[4 + t] + idx * as[4 + t]) & 0x01FFFFFF; rdv = ram;
          if (q + 8 > ramLen) q = 0;
        }
        f32[to] = readComp(rdv, q, fmt) * sc;
        f32[to + 1] = plan.texCnt[t] === 2 ? readComp(rdv, q + cs, fmt) * sc : 0;
      }
    }
  }
}
