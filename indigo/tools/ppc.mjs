// Build GameCube test programs / demos with clang + ld.lld (no devkitPPC needed).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { elfToDol } from './elf2dol.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const SDK = path.join(ROOT, 'sdk');
const CFLAGS = ['--target=powerpc-unknown-eabi', '-mcpu=750', '-O2', '-ffreestanding', '-fno-builtin', '-nostdlib',
  '-mhard-float', '-ffp-contract=off', '-fno-stack-protector', '-fno-pic', '-Wall', '-Wno-unused-function'];

export function buildPPC(name, sources, outDir, extra = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const objs = [];
  const all = [path.join(SDK, 'crt0.S'), ...['libc.c', 'exc_asm.S', 'exc.c', 'video.c', 'pad.c', ...(extra.sdk ?? [])].map(f => path.join(SDK, f)), ...sources];
  for (const src of all) {
    const obj = path.join(outDir, `${name}__${path.basename(src).replace(/\W/g, '_')}.o`);
    const flags = [...CFLAGS, ...(extra.cflags ?? [])];
    execFileSync('clang', [...flags, '-I', SDK, '-c', src, '-o', obj], { stdio: 'inherit' });
    objs.push(obj);
  }
  const elf = path.join(outDir, `${name}.elf`);
  execFileSync('ld.lld', ['-T', path.join(SDK, 'link.ld'), '--no-dynamic-linker', '-static', '-z', 'norelro', '-z', 'max-page-size=32', '-o', elf, ...objs], { stdio: 'inherit' });
  const dol = path.join(outDir, `${name}.dol`);
  fs.writeFileSync(dol, elfToDol(new Uint8Array(fs.readFileSync(elf))));
  return { elf, dol };
}

export function buildHost(name, sources, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const exe = path.join(outDir, `${name}.host`);
  execFileSync('clang', ['-O2', '-DHOST', '-ffp-contract=off', '-fno-builtin', '-o', exe, ...sources, '-lm'], { stdio: 'inherit' });
  return exe;
}
