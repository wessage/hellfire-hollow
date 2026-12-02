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

// ---------------------------------------------------------------- disc boot (apploader, FST, DVD reads)
if (!only.length || only.includes('disc')) {
  const { makeDisc, makeBanner } = await import('./mkdisc.mjs');
  const appObj = path.join(OUT, 'apploader.o'), appElf = path.join(OUT, 'apploader.elf'), appBin = path.join(OUT, 'apploader.bin');
  execFileSync('clang', ['--target=powerpc-unknown-eabi', '-mcpu=750', '-O2', '-ffreestanding', '-fno-builtin', '-nostdlib', '-mhard-float', '-fno-pic', '-c', path.join(ROOT, 'tests/disc/apploader.c'), '-o', appObj]);
  execFileSync('ld.lld', ['-T', path.join(ROOT, 'tests/disc/apploader.ld'), '-static', '-z', 'max-page-size=32', '-o', appElf, appObj]);
  execFileSync('llvm-objcopy', ['-O', 'binary', appElf, appBin]);
  const { dol } = buildPPC('disctest', [path.join(ROOT, 'tests/disc/disctest.c')], OUT);
  const banner = makeBanner((x, y) => [40 + x * 2, 30 + y * 4, 200, 255], 'Indigo Test Disc', 'Indigo', 'A disc image built by the test suite.');
  const img = makeDisc({ id: 'GIND', maker: '00', title: 'Indigo Test Disc', dol: new Uint8Array(fs.readFileSync(dol)), apploader: new Uint8Array(fs.readFileSync(appBin)), appEntry: 0x81200000,
    files: [{ path: 'opening.bnr', data: banner }, { path: 'data/hello.txt', data: new TextEncoder().encode('Hello from the disc!') }] });
  fs.writeFileSync(path.join(OUT, 'testdisc.iso'), img);
  const h = await import(path.join(ROOT, 'build/headless.mjs') + '?d=' + Date.now());
  const sys = new h.System({ log: () => {} });
  const lines = [];
  let exit = null;
  sys.exi.ipl.onUart = (l) => { lines.push(l); const m = /^EXIT (-?\d+)/.exec(l); if (m) exit = +m[1]; };
  const d = new h.disc.BytesDisc(img);
  const info = await h.disc.readDiscInfo(d);
  await h.disc.bootDisc(sys, d, info);
  if (process.env.JIT) h.setupJit(sys, true);
  for (let i = 0; i < 200 && exit === null && !sys.cpu.halted; i++) sys.run(2_000_000);
  const ok = exit === 0 && info.title === 'Indigo Test Disc' && info.banner && info.banner.name === 'Indigo Test Disc';
  report('disc', ok, `title "${info.title}", banner "${info.banner?.name}"`);
  if (!ok || process.env.VERBOSE) for (const l of lines) console.log('   > ' + l);
}

console.log(failed ? `\n${failed} test(s) failed` : '\nall tests passed');
process.exit(failed ? 1 : 0);
