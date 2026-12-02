// Runs a System in the browser: pacing against real time, video, audio and controllers.
import { System } from '../system';
import { Display } from './display';
import { AudioOut } from './audio';
import type { Input } from '../../ui/input';
import type { FrameInfo } from '../hw/vi';
import type { GxBackend } from '../gx/commands';
import { CPU_HZ } from '../constants';
import { bootExecutable } from '../boot/loader';

export interface SessionStats { fps: number; speed: number; mips: number; }

export class Session {
  readonly sys: System;
  running = false;
  limitSpeed = true;
  speedFactor = 1;
  stats: SessionStats = { fps: 0, speed: 0, mips: 0 };
  onHalt: ((reason: string) => void) | null = null;
  onStats: ((s: SessionStats) => void) | null = null;
  onLog: ((msg: string) => void) | null = null;
  private raf = 0;
  private lastNow = 0;
  private lastFrame: FrameInfo | null = null;
  private frames = 0;
  private statT0 = 0;
  private statCycles = 0;
  private waiting = false;
  private rumbleWas = [false, false, false, false];
  logLines: string[] = [];

  constructor(public display: Display, public audio: AudioOut, public input: Input, backend?: GxBackend) {
    this.sys = new System({ log: (m) => this.log(m), backend });
    this.sys.onFrame = (info) => { this.lastFrame = info; this.frames++; };
    this.sys.onAudio = (ram, addr, frames, rate) => this.audio.push(ram, addr, frames, rate);
    this.sys.exi.ipl.onUart = (line) => this.log('[game] ' + line);
  }

  log(msg: string): void {
    this.logLines.push(msg);
    if (this.logLines.length > 400) this.logLines.splice(0, 100);
    if (this.onLog) this.onLog(msg);
  }

  bootProgram(bytes: Uint8Array): void {
    this.stop();
    bootExecutable(this.sys, bytes);
    this.display.clear();
    this.start();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();
    this.statT0 = this.lastNow;
    this.statCycles = this.sys.cpu.s.t;
    this.frames = 0;
    this.audio.resume();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      try { this.tick(now); } catch (e) {
        this.running = false;
        cancelAnimationFrame(this.raf);
        const msg = (e as Error)?.stack ?? String(e);
        this.log('emulator error: ' + msg);
        if (this.onHalt) this.onHalt('The emulator hit an internal error:\n' + (e as Error).message);
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.audio.suspend();
  }

  private tick(now: number): void {
    const sys = this.sys;
    for (let p = 0; p < 4; p++) {
      this.input.updatePad(p, sys.si.pads[p]);
      const r = sys.si.pads[p].rumble;
      if (r && !this.rumbleWas[p]) this.input.rumble(p, true);
      this.rumbleWas[p] = r;
    }
    let dt = now - this.lastNow;
    this.lastNow = now;
    if (dt > 100) dt = 100;
    let budget = this.limitSpeed ? dt / 1000 * CPU_HZ * this.speedFactor : CPU_HZ / 10;
    const t0 = performance.now();
    const timeBudget = this.limitSpeed ? 14 : 30;
    if (!sys.blocked && !this.waiting) {
      while (budget > 0 && performance.now() - t0 < timeBudget) {
        const chunk = Math.min(budget, 3_000_000);
        const before = sys.cpu.s.t;
        sys.run(chunk);
        budget -= Math.max(1, sys.cpu.s.t - before);
        if (sys.cpu.halted) {
          this.stop();
          if (this.onHalt) this.onHalt(sys.cpu.haltReason);
          break;
        }
        const blocker = sys.blocked as Promise<void> | null;
        if (blocker) {
          this.waiting = true;
          blocker.then(() => { this.waiting = false; });
          break;
        }
      }
    }
    if (this.lastFrame) {
      this.display.presentXfb(sys.mem.u8, this.lastFrame);
      this.lastFrame = null;
    }
    this.display.resize();
    this.display.draw();

    const el = now - this.statT0;
    if (el >= 1000) {
      const cyc = sys.cpu.s.t - this.statCycles;
      this.stats = { fps: this.frames * 1000 / el, speed: cyc / CPU_HZ / (el / 1000), mips: cyc / 1e6 / (el / 1000) };
      this.frames = 0; this.statT0 = now; this.statCycles = sys.cpu.s.t;
      if (this.onStats) this.onStats(this.stats);
    }
  }
}
