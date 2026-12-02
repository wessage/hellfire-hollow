// Test runner: differential CPU tests (native vs emulated) plus hardware tests.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { buildPPC, buildHost } from './ppc.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'build', 'tests');
fs.mkdirSync(OUT, { recursive: true });

await esbuild.build({ entryPoints: [path.join(ROOT, 'src/headless.ts')], bundle: true, platform: 'node', format: 'esm', outfile: path.join(ROOT, 'build/headless.mjs'), logLevel: 'warning' });
const { runProgram } = await import(path.join(ROOT, 'build/headless.mjs') + '?t=' + Date.now());

const only = process.argv.slice(2);
let failed = 0;
function report(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failed++;
}

// ---------------------------------------------------------------- differential tests
const diffTests = ['arith', 'fpu'];
for (const t of diffTests) {
  if (only.length && !only.includes(t)) continue;
  const src = path.join(ROOT, 'tests/cpu', t + '.c');
  const host = buildHost(t, [src], OUT);
  const expected = execFileSync(host).toString().trim().split('\n').filter(Boolean);
  const { dol } = buildPPC(t, [src], OUT);
  const r = runProgram(new Uint8Array(fs.readFileSync(dol)));
  const got = r.lines.filter(Boolean);
  const mips = (r.cycles / 1e6 / (r.ms / 1000)).toFixed(1);
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  report(t, ok, `${(r.cycles / 1e6).toFixed(1)}M instr in ${r.ms} ms (${mips} MIPS)`);
  if (!ok) {
    for (let i = 0; i < Math.max(got.length, expected.length); i++) {
      if (got[i] !== expected[i]) console.log(`   line ${i}: expected "${expected[i]}" got "${got[i]}"`);
    }
    if (r.halted) console.log('   halted: ' + r.halted);
    for (const l of r.logs.slice(0, 20)) console.log('   log: ' + l);
  }
}

// ---------------------------------------------------------------- self-checking emulator tests
const selfTests = fs.readdirSync(path.join(ROOT, 'tests/hw')).filter(f => f.endsWith('.c') || f.endsWith('.S'));
for (const f of selfTests) {
  const t = f.replace(/\.(c|S)$/, '');
  if (only.length && !only.includes(t)) continue;
  const { dol } = buildPPC(t, [path.join(ROOT, 'tests/hw', f)], OUT);
  const setup = (sys) => {
    if (t === 'hardware') { const p = sys.si.pads[0]; p.buttons = 0x1100; p.stickX = 178; p.stickY = 108; p.triggerR = 77; }
  };
  const r = runProgram(new Uint8Array(fs.readFileSync(dol)), { maxCycles: 3_000_000_000, setup });
  const fails = r.lines.filter(l => l.startsWith('FAIL'));
  const ok = r.exitCode === 0 && fails.length === 0;
  report(t, ok, `${(r.cycles / 1e6).toFixed(1)}M cycles in ${r.ms} ms`);
  if (!ok || process.env.VERBOSE) {
    for (const l of r.lines) console.log('   > ' + l);
    if (r.halted) console.log('   halted: ' + r.halted + ' pc=' + r.pc.toString(16));
    for (const l of r.logs.slice(0, 30)) console.log('   log: ' + l);
  }
}

console.log(failed ? `\n${failed} test(s) failed` : '\nall tests passed');
process.exit(failed ? 1 : 0);
