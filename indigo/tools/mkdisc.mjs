// Build a small GameCube disc image (GCM) from a DOL, an apploader and a few files.
import fs from 'node:fs';

function rgb5a3(r, g, b, a = 255) {
  if (a >= 0xE0) return 0x8000 | ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  return ((a >> 5) << 12) | ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
}

/** banner: 96x32 image from a pixel function, plus text */
export function makeBanner(pix, name, maker, desc) {
  const b = new Uint8Array(0x1960);
  b.set([0x42, 0x4E, 0x52, 0x31]); // BNR1
  let p = 0x20;
  for (let ty = 0; ty < 32; ty += 4) for (let tx = 0; tx < 96; tx += 4) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const [r, g, bl, a] = pix(tx + x, ty + y);
    const v = rgb5a3(r, g, bl, a); b[p++] = v >> 8; b[p++] = v & 255;
  }
  const put = (s, o, n) => { for (let i = 0; i < Math.min(s.length, n - 1); i++) b[o + i] = s.charCodeAt(i); };
  put(name, 0x1820, 0x20); put(maker, 0x1840, 0x20); put(name, 0x1860, 0x40); put(maker, 0x18A0, 0x40); put(desc, 0x18E0, 0x80);
  return b;
}

export function makeDisc({ id, maker, title, dol, apploader, appEntry, files }) {
  const align = (v, a) => (v + a - 1) & ~(a - 1);
  const hdr = new Uint8Array(0x2440);
  const dv = new DataView(hdr.buffer);
  for (let i = 0; i < 4; i++) hdr[i] = id.charCodeAt(i);
  hdr[4] = maker.charCodeAt(0); hdr[5] = maker.charCodeAt(1);
  dv.setUint32(0x1C, 0xC2339F3D);
  for (let i = 0; i < title.length; i++) hdr[0x20 + i] = title.charCodeAt(i);
  dv.setUint32(0x458, 1); // bi2 country: NTSC-U
  // layout: apploader @0x2440, dol, fst, files
  const appHdr = new Uint8Array(0x20);
  const adv = new DataView(appHdr.buffer);
  '2026/12/02'.split('').forEach((c, i) => appHdr[i] = c.charCodeAt(0));
  adv.setUint32(0x10, appEntry); adv.setUint32(0x14, apploader.length); adv.setUint32(0x18, 0);
  let pos = align(0x2460 + apploader.length, 0x100);
  const dolOff = pos; pos = align(pos + dol.length, 0x100);
  // FST: root + one dir "data" + files
  const entries = [{ name: '', dir: true }, ...files.filter(f => !f.dir_child).map(f => f)];
  const names = [];
  let strSize = 0;
  const strOff = (n) => { const o = strSize; names.push(n); strSize += n.length + 1; return o; };
  const fstEntries = [];
  const fileData = [];
  fstEntries.push({ dir: 1, name: 0, a: 0, b: 0 }); // root, b = count (set later)
  const tops = files.filter(f => !f.path.includes('/'));
  const dirs = {};
  for (const f of files) { if (f.path.includes('/')) { const d = f.path.split('/')[0]; (dirs[d] ??= []).push(f); } }
  for (const f of tops) fstEntries.push({ dir: 0, name: strOff(f.path), file: f });
  for (const [d, list] of Object.entries(dirs)) {
    const di = fstEntries.length;
    const de = { dir: 1, name: strOff(d), a: 0, b: 0 };
    fstEntries.push(de);
    for (const f of list) fstEntries.push({ dir: 0, name: strOff(f.path.split('/')[1]), file: f });
    de.b = fstEntries.length; void di;
  }
  fstEntries[0].b = fstEntries.length;
  const fstSize = fstEntries.length * 12 + strSize;
  const fstOff = pos; pos = align(pos + fstSize, 0x100);
  for (const e of fstEntries) if (e.file) { e.a = pos; e.b = e.file.data.length; fileData.push([pos, e.file.data]); pos = align(pos + e.file.data.length, 0x20); }
  dv.setUint32(0x420, dolOff); dv.setUint32(0x424, fstOff); dv.setUint32(0x428, fstSize); dv.setUint32(0x42C, fstSize);
  const img = new Uint8Array(align(pos, 0x8000));
  img.set(hdr); img.set(appHdr, 0x2440); img.set(apploader, 0x2460); img.set(dol, dolOff);
  const fst = new Uint8Array(fstSize); const fdv = new DataView(fst.buffer);
  fstEntries.forEach((e, i) => { fdv.setUint32(i * 12, (e.dir << 24) | e.name); fdv.setUint32(i * 12 + 4, e.a ?? 0); fdv.setUint32(i * 12 + 8, e.b ?? 0); });
  let so = fstEntries.length * 12;
  for (const n of names) { for (let i = 0; i < n.length; i++) fst[so + i] = n.charCodeAt(i); so += n.length + 1; }
  img.set(fst, fstOff);
  for (const [o, d] of fileData) img.set(d, o);
  return img;
}
