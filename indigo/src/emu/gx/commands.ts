// GX command stream decoder: register loads, display lists and primitives.
import { GxState } from './state';
import type { Memory } from '../memory';

export interface GxBackend {
  /** Draw any batched geometry before render state changes. */
  flush(): void;
  /** Draw a primitive; raw vertex data lives in data[off .. off + count*stride). */
  draw(prim: number, vat: number, data: Uint8Array, off: number, count: number, stride: number): void;
  /** EFB copy (BP 0x52) with the trigger value. */
  efbCopy(trigger: number): void;
  /** Texture memory or cache invalidation. */
  invalidateTextures(): void;
  /** EFB direct access (CPU peeks/pokes at 0x08000000). */
  efbRead(x: number, y: number, z: boolean): number;
  efbWrite(x: number, y: number, z: boolean, v: number): void;
  /** Give the backend access to GX state and memory. */
  attach?(state: GxState, mem: Memory): void;
  /** Observe BP writes that need history (TEV registers vs. konst colors share addresses). */
  noteBp?(reg: number, value: number): void;
}

export interface PeHooks {
  setToken(token: number, irq: boolean): void;
  setFinish(): void;
}

export class NullBackend implements GxBackend {
  draws = 0;
  copies = 0;
  flush(): void { }
  draw(): void { this.draws++; }
  efbCopy(): void { this.copies++; }
  invalidateTextures(): void { }
  efbRead(): number { return 0; }
  efbWrite(): void { }
}

const r16 = (b: Uint8Array, p: number) => (b[p] << 8) | b[p + 1];
const r32 = (b: Uint8Array, p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;

export class GxCommands {
  private q = new Uint8Array(1 << 16);
  private qlen = 0;
  private unknownOps = 0;
  /** statistics, reset by the frontend each frame */
  stats = { prims: 0, verts: 0, dls: 0, bp: 0, xf: 0, cp: 0 };
  log: (msg: string) => void = () => { };

  constructor(public state: GxState, private mem: Memory, private pe: PeHooks, public backend: GxBackend) { }

  reset(): void { this.qlen = 0; }

  /** Push FIFO bytes; complete commands are executed, the remainder is kept. */
  feed(src: Uint8Array, off: number, len: number): void {
    if (this.qlen + len > this.q.length) {
      let n = this.q.length;
      while (n < this.qlen + len) n *= 2;
      const nq = new Uint8Array(n);
      nq.set(this.q.subarray(0, this.qlen));
      this.q = nq;
    }
    this.q.set(src.subarray(off, off + len), this.qlen);
    this.qlen += len;
    const used = this.parse(this.q, 0, this.qlen, false);
    if (used > 0) {
      if (used < this.qlen) this.q.copyWithin(0, used, this.qlen);
      this.qlen -= used;
    }
  }

  /** Execute commands in buf[start, end); returns bytes consumed. */
  parse(b: Uint8Array, start: number, end: number, inDL: boolean): number {
    let p = start;
    const st = this.state;
    while (p < end) {
      const op = b[p];
      if (op >= 0x80 && op < 0xC0) {
        if (p + 3 > end) break;
        const count = r16(b, p + 1);
        const vat = op & 7;
        const vsize = st.vertexSize(vat);
        const need = 3 + count * vsize;
        if (p + need > end) break;
        if (count) {
          this.stats.prims++; this.stats.verts += count;
          this.backend.draw(op & 0xF8, vat, b, p + 3, count, vsize);
        }
        p += need;
        continue;
      }
      switch (op) {
        case 0x00: p += 1; break;
        case 0x08:
          if (p + 6 > end) return p - start;
          this.writeCP(b[p + 1], r32(b, p + 2));
          p += 6;
          break;
        case 0x10: {
          if (p + 5 > end) return p - start;
          const v = r32(b, p + 1);
          const count = (v >>> 16) + 1;
          if (p + 5 + count * 4 > end) return p - start;
          this.writeXF(v & 0xFFFF, count, b, p + 5);
          p += 5 + count * 4;
          break;
        }
        case 0x20: case 0x28: case 0x30: case 0x38:
          if (p + 5 > end) return p - start;
          this.loadIndexed((op - 0x20) >> 3, r32(b, p + 1));
          p += 5;
          break;
        case 0x40: {
          if (p + 9 > end) return p - start;
          const addr = r32(b, p + 1), size = r32(b, p + 5);
          if (!inDL) this.callDisplayList(addr, size);
          p += 9;
          break;
        }
        case 0x44: case 0x48: p += 1; break;
        case 0x61:
          if (p + 5 > end) return p - start;
          this.writeBP(r32(b, p + 1));
          p += 5;
          break;
        default:
          this.unknownOps++;
          if (this.unknownOps <= 10) this.log(`GX: unknown opcode ${op.toString(16)} at fifo offset ${p - start}`);
          p += 1;
      }
    }
    return p - start;
  }

  callDisplayList(addr: number, size: number): void {
    const a = addr & 0x01FFFFFF;
    const end = Math.min(a + size, this.mem.u8.length);
    this.stats.dls++;
    this.parse(this.mem.u8, a, end, true);
  }

  writeCP(reg: number, v: number): void {
    const st = this.state;
    this.backend.flush();
    this.stats.cp++;
    switch (reg & 0xF0) {
      case 0x30: st.matIdxA = v; break;
      case 0x40: st.matIdxB = v; break;
      case 0x50: st.vcdLo = v; break;
      case 0x60: st.vcdHi = v; break;
      case 0x70: st.vatA[reg & 7] = v; break;
      case 0x80: st.vatB[reg & 7] = v; break;
      case 0x90: st.vatC[reg & 7] = v; break;
      case 0xA0: st.arrayBase[reg & 0xF] = v & 0x03FFFFFF; break;
      case 0xB0: st.arrayStride[reg & 0xF] = v & 0xFF; break;
    }
  }

  writeXF(addr: number, count: number, b: Uint8Array, off: number): void {
    const st = this.state;
    this.backend.flush();
    this.stats.xf++;
    for (let i = 0; i < count; i++) {
      const a = addr + i;
      const v = r32(b, off + i * 4);
      if (a < 0x1000) st.xfU32[a] = v;
      else if (a < 0x1100) st.xfRegU32[a - 0x1000] = v;
    }
    st.xfVersion++;
  }

  private loadIndexed(n: number, v: number): void {
    const st = this.state;
    const index = v >>> 16;
    const size = ((v >>> 12) & 0xF) + 1;
    const addr = v & 0xFFF;
    const src = (st.arrayBase[12 + n] + st.arrayStride[12 + n] * index) & 0x01FFFFFF;
    const dv = this.mem.dv;
    this.backend.flush();
    for (let i = 0; i < size; i++) {
      const a = addr + i;
      if (a < 0x1000 && src + i * 4 + 4 <= this.mem.u8.length) st.xfU32[a] = dv.getUint32(src + i * 4);
    }
    st.xfVersion++;
  }

  writeBP(v: number): void {
    const st = this.state;
    const reg = v >>> 24;
    const data = v & 0xFFFFFF;
    this.stats.bp++;
    if (reg === 0xFE) { st.bpMask = data; return; }
    this.backend.flush();
    const nv = ((st.bp[reg] & ~st.bpMask) | (data & st.bpMask)) & 0xFFFFFF;
    st.bp[reg] = nv;
    st.bpMask = 0xFFFFFF;
    if (reg >= 0xE0 && reg <= 0xE7 && this.backend.noteBp) this.backend.noteBp(reg, nv);
    switch (reg) {
      case 0x45: if ((nv & 0xFF) === 2) this.pe.setFinish(); break;
      case 0x47: this.pe.setToken(nv & 0xFFFF, false); break;
      case 0x48: this.pe.setToken(nv & 0xFFFF, true); break;
      case 0x52: this.backend.efbCopy(nv); break;
      case 0x65: { // load TLUT
        const tmemAddr = (nv & 0x3FF) << 9;
        const bytes = (nv & 0x1FFC00) >>> 5;
        const src = (st.bp[0x64] << 5) & 0x01FFFFFF;
        const n = Math.min(bytes, st.tmem.length - tmemAddr, this.mem.u8.length - src);
        if (n > 0) st.tmem.set(this.mem.u8.subarray(src, src + n), tmemAddr);
        this.backend.invalidateTextures();
        break;
      }
      case 0x63: { // texture preload into TMEM
        const src = (st.bp[0x60] << 5) & 0x01FFFFFF;
        const even = (st.bp[0x61] & 0x7FFF) << 5;
        const blocks = nv & 0x7FFF;
        const n = Math.min(blocks * 32, st.tmem.length - even, this.mem.u8.length - src);
        if (n > 0) st.tmem.set(this.mem.u8.subarray(src, src + n), even);
        this.backend.invalidateTextures();
        break;
      }
      case 0x66: this.backend.invalidateTextures(); break;
    }
  }
}
