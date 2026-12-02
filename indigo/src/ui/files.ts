// Saving files to the viewer's computer, as an ordinary page and inside the claude.ai viewer.
// The viewer blocks <a download> links; there a page saves through its "downloads"
// capability, which only takes common file types, so card images and saves are wrapped in a
// .zip. Opening a card or save accepts those zips too.

type Downloads = { save(r: { filename: string; data: Blob }): Promise<{ status: string }> };

const host = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
let downloads: Downloads | null = null;
/** local: ordinary page · viewer: capability ready · none: saving not possible · pending: still asking */
let mode: 'local' | 'viewer' | 'none' | 'pending' = host && typeof host.use === 'function' ? 'pending' : 'local';
const ready: Promise<void> = mode === 'pending'
  ? Promise.resolve().then(() => host!.use!('downloads')).then(
    (ns) => { downloads = (ns as Downloads | null) ?? null; mode = downloads ? 'viewer' : 'none'; },
    () => { mode = 'none'; })
  : Promise.resolve();

/** False once it is known that this view cannot save files (hide download buttons). */
export function canSaveFiles(): boolean { return mode !== 'none'; }

export type SaveOutcome = 'started' | 'saved' | 'declined' | 'busy' | 'host' | 'failed' | 'unavailable';

export async function saveFile(data: Uint8Array, name: string): Promise<{ outcome: SaveOutcome; filename: string }> {
  await ready;
  if (mode === 'local') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/octet-stream' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return { outcome: 'started', filename: name };
  }
  const filename = name.replace(/\.[^.]*$/, '') + '.zip';
  if (!downloads) return { outcome: 'unavailable', filename };
  try {
    await downloads.save({ filename, data: new Blob([zipStore(name, data) as BlobPart]) });
    return { outcome: 'saved', filename };
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    if (code === 'declined') return { outcome: 'declined', filename };
    if (code === 'rate_limited') return { outcome: 'busy', filename };
    if (code === 'too_large' || code === 'bad_request' || code === 'transform_error') return { outcome: 'failed', filename };
    mode = 'none';
    return { outcome: code === 'host_unavailable' ? 'host' : 'unavailable', filename };
  }
}

// ---------------------------------------------------------------- zip (one file, stored)

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

function crc32(d: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

/** A .zip archive holding one uncompressed file. */
export function zipStore(name: string, data: Uint8Array): Uint8Array {
  const nm = new TextEncoder().encode(name);
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const crc = crc32(data);
  const cd = 30 + nm.length + data.length, end = cd + 46 + nm.length;
  const out = new Uint8Array(end + 22);
  const v = new DataView(out.buffer);
  const entry = (p: number, central: boolean) => {   // fields shared by the local and central headers
    const o = central ? 2 : 0;
    v.setUint16(p + 4 + o, 20, true);          // version needed
    v.setUint16(p + 6 + o, 0x0800, true);      // flags: UTF-8 name
    v.setUint16(p + 8 + o, 0, true);           // stored
    v.setUint16(p + 10 + o, time, true);
    v.setUint16(p + 12 + o, date, true);
    v.setUint32(p + 14 + o, crc, true);
    v.setUint32(p + 18 + o, data.length, true);
    v.setUint32(p + 22 + o, data.length, true);
    v.setUint16(p + 26 + o, nm.length, true);
  };
  v.setUint32(0, 0x04034b50, true); entry(0, false);
  out.set(nm, 30); out.set(data, 30 + nm.length);
  v.setUint32(cd, 0x02014b50, true); v.setUint16(cd + 4, 20, true); entry(cd, true);
  v.setUint32(cd + 42, 0, true);               // offset of the local header
  out.set(nm, cd + 46);
  v.setUint32(end, 0x06054b50, true);
  v.setUint16(end + 8, 1, true); v.setUint16(end + 10, 1, true);
  v.setUint32(end + 12, 46 + nm.length, true); v.setUint32(end + 16, cd, true);
  return out;
}

export function isZip(d: Uint8Array): boolean {
  return d.length >= 22 && d[0] === 0x50 && d[1] === 0x4b && d[2] === 3 && d[3] === 4;
}

/** The first file in a .zip whose name matches `prefer` (else the first file), stored or deflated. */
export async function unzip(z: Uint8Array, prefer: RegExp): Promise<Uint8Array | null> {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
  const stop = Math.max(0, z.length - 22 - 0xffff);
  let e = z.length - 22;
  while (e >= stop && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < stop) return null;
  const files: { name: string; method: number; size: number; off: number }[] = [];
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0 && p + 46 <= z.length && v.getUint32(p, true) === 0x02014b50; i--) {
    const nlen = v.getUint16(p + 28, true);
    const name = new TextDecoder().decode(z.subarray(p + 46, p + 46 + nlen));
    if (!name.endsWith('/')) files.push({ name, method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), off: v.getUint32(p + 42, true) });
    p += 46 + nlen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const f = files.find(x => prefer.test(x.name)) ?? files[0];
  if (!f || f.off + 30 > z.length) return null;
  const start = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true);
  const raw = z.subarray(start, start + f.size);
  if (f.method === 0) return raw.slice();
  if (f.method !== 8 || typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}
