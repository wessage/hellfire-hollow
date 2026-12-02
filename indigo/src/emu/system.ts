// The whole console: CPU, memory, devices and the main run loop.
import { Memory, MmioBus } from './memory';
import { Scheduler } from './scheduler';
import { Cpu, CpuHost } from './cpu/cpu';
import { ProcessorInterface } from './hw/pi';
import { VideoInterface, FrameInfo } from './hw/vi';
import { SerialInterface } from './hw/si';
import { ExternalInterface } from './hw/exi';
import { DspInterface } from './hw/dsp';
import { AudioInterface } from './hw/ai';
import { DvdInterface } from './hw/di';
import { GraphicsPipe } from './hw/gp';
import { GxBackend, NullBackend } from './gx/commands';
import { CPU_HZ } from './constants';

export interface SystemOptions {
  log?: (msg: string) => void;
  backend?: GxBackend;
}

export type AudioSink = (ram: Uint8Array | null, addr: number, frames: number, rate: number) => void;

export class System implements CpuHost {
  readonly mem = new Memory();
  readonly cpu: Cpu;
  readonly sched: Scheduler;
  readonly pi: ProcessorInterface;
  readonly vi: VideoInterface;
  readonly si: SerialInterface;
  readonly exi: ExternalInterface;
  readonly dsp: DspInterface;
  readonly ai: AudioInterface;
  readonly di: DvdInterface;
  readonly gp: GraphicsPipe;
  private miRegs = new Uint16Array(0x80);

  logFn: (msg: string) => void;
  onFrame: ((info: FrameInfo) => void) | null = null;
  onAudio: AudioSink | null = null;
  /** true once a VI field was presented since the flag was last cleared */
  frameReady = false;
  /** a pending asynchronous read (disc) the CPU must wait for */
  private blocker: Promise<void> | null = null;
  /** code invalidation hooks (installed by the JIT) */
  codeInvalidator: { all(): void; range(pa: number, len: number): void } | null = null;
  /** use the JIT when available */
  runBlocks: (() => void) | null = null;

  constructor(opts: SystemOptions = {}) {
    this.logFn = opts.log ?? ((m) => console.log(m));
    // the CPU owns the cycle counter, so build the scheduler around its state
    const stateHolder = { t: 0, down: 0 };
    this.sched = new Scheduler(stateHolder);
    this.cpu = new Cpu(this.mem, this.sched, this);
    this.sched.ts = this.cpu.s;
    this.mem.mmio = this.makeBus();
    this.mem.logBad = (m) => this.log(m);
    this.mem.onCodeWrite = (pa, len) => { if (this.codeInvalidator) this.codeInvalidator.range(pa, len); this.cpu.clearIdleCache(); };
    this.pi = new ProcessorInterface(this);
    this.vi = new VideoInterface(this);
    this.si = new SerialInterface(this);
    this.exi = new ExternalInterface(this);
    this.ai = new AudioInterface(this);
    this.dsp = new DspInterface(this);
    this.di = new DvdInterface(this);
    this.gp = new GraphicsPipe(this, opts.backend ?? new NullBackend());
    this.mem.efb = {
      efbRead: (pa) => this.gp.cmd.backend.efbRead((pa >>> 2) & 0x3FF, (pa >>> 12) & 0x3FF, (pa & 0x00400000) !== 0),
      efbWrite: (pa, v) => this.gp.cmd.backend.efbWrite((pa >>> 2) & 0x3FF, (pa >>> 12) & 0x3FF, (pa & 0x00400000) !== 0, v),
    };
  }

  log(msg: string): void { this.logFn(msg); }

  /** Power-on reset of every component. */
  reset(pal = false): void {
    this.sched.clear();
    this.cpu.s.t = 0;
    this.mem.reset();
    this.cpu.reset();
    this.pi.reset();
    this.miRegs.fill(0);
    this.vi.reset(pal);
    this.si.reset();
    this.exi.reset();
    this.ai.reset();
    this.dsp.reset();
    this.di.reset();
    this.gp.reset();
    if (this.codeInvalidator) this.codeInvalidator.all();
    this.blocker = null;
    this.frameReady = false;
  }

  // ------------------------------------------------------------------ CpuHost

  invalidateAllCode(): void { if (this.codeInvalidator) this.codeInvalidator.all(); }
  invalidateCodeLine(ea: number): void {
    if (!this.codeInvalidator) return;
    const pa = this.mem.translateInstr(ea & ~31);
    if (pa >= 0) this.codeInvalidator.range(pa & 0x01FFFFFF, 32);
  }
  resetGatherPipe(): void { this.gp.resetPipe(); }

  // ------------------------------------------------------------------ output hooks

  presentFrame(info: FrameInfo): void {
    this.frameReady = true;
    if (this.onFrame) this.onFrame(info);
  }

  audioOut(ram: Uint8Array | null, addr: number, frames: number, rate: number): void {
    if (this.onAudio) this.onAudio(ram, addr, frames, rate);
  }

  /** Pause CPU execution until an asynchronous read finishes. */
  blockOn(p: Promise<unknown>): void {
    const b: Promise<void> = p.then(() => { if (this.blocker === b) this.blocker = null; }, (e) => { this.log('I/O error: ' + e); if (this.blocker === b) this.blocker = null; });
    this.blocker = b;
    this.cpu.s.down = 0;
  }
  get blocked(): Promise<void> | null { return this.blocker; }

  // ------------------------------------------------------------------ run loop

  /** Run for up to `cycles` CPU cycles. Returns early when blocked, halted or a frame is ready (if stopOnFrame). */
  run(cycles: number, stopOnFrame = false): void {
    const s = this.cpu.s;
    const end = s.t + cycles;
    const cpu = this.cpu;
    while (s.t < end) {
      this.sched.runDue();
      if (cpu.halted || this.blocker) break;
      if (stopOnFrame && this.frameReady) break;
      const left = end - s.t;
      if (s.down > left) s.down = left;
      cpu.checkInterrupts();
      if (this.runBlocks) this.runBlocks(); else cpu.interpret();
      if (cpu.halted || this.blocker) break;
    }
  }

  /** Run until the next VI field, or at most `maxCycles`. */
  runFrame(maxCycles = CPU_HZ / 30): void {
    this.frameReady = false;
    this.run(maxCycles, true);
  }

  // ------------------------------------------------------------------ save states

  /** Capture the whole machine. RAM and ARAM are copied; everything else is plain data. */
  saveState(): { version: number; ram: Uint8Array; aram: Uint8Array; state: any } {
    const { aram, ...dsp } = this.dsp.save();
    return {
      version: 1,
      ram: this.mem.u8.slice(0),
      aram: (aram as Uint8Array).slice(0),
      state: {
        cpu: this.cpu.s.save(), timers: this.cpu.saveTimers(), sched: this.sched.save(),
        pi: this.pi.save(), vi: this.vi.save(), si: this.si.save(), exi: this.exi.save(), dsp, ai: this.ai.save(),
        di: this.di.save(), gp: this.gp.save(), mi: Array.from(this.miRegs),
      },
    };
  }

  loadState(st: { version: number; ram: Uint8Array; aram: Uint8Array; state: any }): void {
    const o = st.state;
    this.mem.u8.set(st.ram.subarray(0, this.mem.u8.length));
    this.cpu.s.load(o.cpu);
    this.cpu.loadTimers(o.timers);
    this.mem.updateBATs(this.cpu.s.sp);
    this.cpu.setMSR(this.cpu.s.msr);
    this.pi.load(o.pi); this.si.load(o.si); this.exi.load(o.exi);
    this.dsp.load({ ...o.dsp, aram: st.aram }); this.ai.load(o.ai); this.di.load(o.di); this.gp.load(o.gp);
    this.miRegs.set(o.mi);
    this.vi.load(o.vi);
    this.sched.restore(o.sched);
    this.cpu.clearIdleCache();
    if (this.codeInvalidator) this.codeInvalidator.all();
    this.blocker = null;
  }

  // ------------------------------------------------------------------ MMIO

  private makeBus(): MmioBus {
    const sys = this;
    const r16dev = (pa: number): number => {
      const off = pa & 0xFFF;
      switch ((pa >>> 12) & 0xF) {
        case 0: return sys.gp.cpR16(off & 0x7E);
        case 1: return sys.gp.peR16(off & 0x3E);
        case 2: return sys.vi.r16(off & 0x7E);
        case 4: return sys.miRegs[(off & 0xFE) >> 1 & 0x7F];
        case 5: return sys.dsp.r16(off & 0x1FE);
      }
      return -1;
    };
    const w16dev = (pa: number, v: number): boolean => {
      const off = pa & 0xFFF;
      switch ((pa >>> 12) & 0xF) {
        case 0: sys.gp.cpW16(off & 0x7E, v & 0xFFFF); return true;
        case 1: sys.gp.peW16(off & 0x3E, v & 0xFFFF); return true;
        case 2: sys.vi.w16(off & 0x7E, v & 0xFFFF); return true;
        case 4: sys.miRegs[(off & 0xFE) >> 1 & 0x7F] = v; return true;
        case 5: sys.dsp.w16(off & 0x1FE, v & 0xFFFF); return true;
      }
      return false;
    };
    type D32 = { r32(o: number): number; w32(o: number, v: number): void; peek32?(o: number): number };
    const dev32 = (pa: number): [D32, number] | null => {
      const off = pa & 0xFFFF;
      if (off >= 0x3000 && off < 0x3100) return [sys.pi, off & 0xFC];
      if (off >= 0x6000 && off < 0x6040) return [sys.di, off & 0x3C];
      if (off >= 0x6400 && off < 0x6500) return [sys.si, off & 0xFC];
      if (off >= 0x6800 && off < 0x6840) return [sys.exi, off & 0x3C];
      if (off >= 0x6C00 && off < 0x6C20) return [sys.ai, off & 0x1C];
      return null;
    };
    const isPipe = (pa: number) => (pa & 0xF000) === 0x8000;
    return {
      read8(pa) {
        const d = dev32(pa);
        if (d) return (d[0].r32(d[1]) >>> ((3 - (pa & 3)) * 8)) & 0xFF;
        const v = r16dev(pa & ~1);
        return v < 0 ? 0 : (v >>> ((pa & 1) ? 0 : 8)) & 0xFF;
      },
      read16(pa) {
        const d = dev32(pa);
        if (d) return (d[0].r32(d[1]) >>> ((pa & 2) ? 0 : 16)) & 0xFFFF;
        const v = r16dev(pa);
        if (v < 0) { sys.log(`unhandled MMIO read16 ${(pa >>> 0).toString(16)}`); return 0; }
        return v;
      },
      read32(pa) {
        const d = dev32(pa);
        if (d) return d[0].r32(d[1]) | 0;
        const hi = r16dev(pa), lo = r16dev(pa + 2);
        if (hi < 0) { sys.log(`unhandled MMIO read32 ${(pa >>> 0).toString(16)}`); return 0; }
        return ((hi << 16) | lo) | 0;
      },
      write8(pa, v) {
        if (isPipe(pa)) { sys.gp.write8(v & 0xFF); return; }
        const d = dev32(pa);
        if (d) {
          const sh = (3 - (pa & 3)) * 8;
          const cur = d[0].peek32 ? d[0].peek32(d[1]) : d[0].r32(d[1]);
          d[0].w32(d[1], ((cur & ~(0xFF << sh)) | ((v & 0xFF) << sh)) >>> 0);
          return;
        }
        const cur = r16dev(pa & ~1);
        const sh = (pa & 1) ? 0 : 8;
        w16dev(pa & ~1, ((cur & ~(0xFF << sh)) | ((v & 0xFF) << sh)) & 0xFFFF);
      },
      write16(pa, v) {
        if (isPipe(pa)) { sys.gp.write16(v & 0xFFFF); return; }
        const d = dev32(pa);
        if (d) {
          const cur = d[0].peek32 ? d[0].peek32(d[1]) : d[0].r32(d[1]);
          const nv = (pa & 2) ? ((cur & 0xFFFF0000) | (v & 0xFFFF)) : (((v & 0xFFFF) << 16) | (cur & 0xFFFF));
          d[0].w32(d[1], nv >>> 0);
          return;
        }
        if (!w16dev(pa, v)) sys.log(`unhandled MMIO write16 ${(pa >>> 0).toString(16)} = ${(v & 0xFFFF).toString(16)}`);
      },
      write32(pa, v) {
        if (isPipe(pa)) { sys.gp.write32(v); return; }
        const d = dev32(pa);
        if (d) { d[0].w32(d[1], v >>> 0); return; }
        if (!w16dev(pa, v >>> 16)) { sys.log(`unhandled MMIO write32 ${(pa >>> 0).toString(16)} = ${(v >>> 0).toString(16)}`); return; }
        w16dev(pa + 2, v & 0xFFFF);
      },
    };
  }
}
