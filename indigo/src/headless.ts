// Headless runner used by the test suite (Node).
import { System } from './emu/system';
import { bootExecutable } from './emu/boot/loader';
import { setupJit } from './emu/cpu/jit';

export interface RunResult {
  lines: string[];
  logs: string[];
  exitCode: number | null;
  cycles: number;
  ms: number;
  halted: string | null;
  pc: number;
  sys: System;
}

declare const process: any;
export function runProgram(bytes: Uint8Array, opts: { maxCycles?: number; setup?: (sys: System) => void; untilLine?: RegExp } = {}): RunResult {
  const lines: string[] = [];
  const logs: string[] = [];
  let exitCode: number | null = null;
  const sys = new System({ log: (m) => { if (logs.length < 500) logs.push(m); } });
  sys.exi.ipl.onUart = (l) => {
    lines.push(l);
    const m = /^EXIT (-?\d+)/.exec(l);
    if (m) exitCode = +m[1];
  };
  bootExecutable(sys, bytes);
  if (process.env.JIT) setupJit(sys, true);
  if (opts.setup) opts.setup(sys);
  const max = opts.maxCycles ?? 4_000_000_000;
  const t0 = Date.now();
  while (sys.cpu.s.t < max && exitCode === null && !sys.cpu.halted) {
    sys.run(2_000_000);
    if (opts.untilLine && lines.some(l => opts.untilLine!.test(l))) break;
  }
  return {
    lines, logs, exitCode, cycles: sys.cpu.s.t, ms: Date.now() - t0,
    halted: sys.cpu.halted ? sys.cpu.haltReason : null, pc: sys.cpu.s.pc >>> 0, sys,
  };
}

export { System };
export * as loader from './emu/boot/loader';
export { setupJit };
export * as disc from './emu/boot/disc';
