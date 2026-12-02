// Convert a 32-bit big-endian PowerPC ELF executable into a GameCube DOL file.
import fs from 'node:fs';

export function elfToDol(elf) {
  const dv = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
  const be32 = (o) => dv.getUint32(o, false);
  const be16 = (o) => dv.getUint16(o, false);
  if (be32(0) !== 0x7F454C46) throw new Error('not an ELF file');
  const entry = be32(24), phoff = be32(28), phentsize = be16(42), phnum = be16(44);
  const text = [], data = [];
  let bssStart = 0xFFFFFFFF, bssEnd = 0;
  for (let i = 0; i < phnum; i++) {
    const p = phoff + i * phentsize;
    if (be32(p) !== 1) continue;
    const off = be32(p + 4), vaddr = be32(p + 8), filesz = be32(p + 16), memsz = be32(p + 20), flags = be32(p + 24);
    if (filesz) (flags & 1 ? text : data).push({ addr: vaddr, bytes: elf.subarray(off, off + filesz) });
    if (memsz > filesz) { bssStart = Math.min(bssStart, vaddr + filesz); bssEnd = Math.max(bssEnd, vaddr + memsz); }
  }
  if (text.length > 7 || data.length > 11) throw new Error('too many segments for a DOL');
  let size = 0x100;
  const place = (s) => { s.off = size; size += (s.bytes.length + 31) & ~31; };
  text.forEach(place); data.forEach(place);
  const out = new Uint8Array(size);
  const ov = new DataView(out.buffer);
  text.forEach((s, i) => { ov.setUint32(i * 4, s.off); ov.setUint32(0x48 + i * 4, s.addr); ov.setUint32(0x90 + i * 4, s.bytes.length); out.set(s.bytes, s.off); });
  data.forEach((s, i) => { ov.setUint32(0x1C + i * 4, s.off); ov.setUint32(0x64 + i * 4, s.addr); ov.setUint32(0xAC + i * 4, s.bytes.length); out.set(s.bytes, s.off); });
  if (bssEnd > bssStart) { ov.setUint32(0xD8, bssStart); ov.setUint32(0xDC, bssEnd - bssStart); }
  ov.setUint32(0xE0, entry);
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('elf2dol.mjs')) {
  const [inp, outp] = process.argv.slice(2);
  fs.writeFileSync(outp, elfToDol(new Uint8Array(fs.readFileSync(inp))));
}
