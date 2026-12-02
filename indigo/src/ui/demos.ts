// Built-in demo programs (compiled from indigo/demos/*.c by tools/build.mjs).
import type { LibraryEntry } from './storage';
import { DEMOS } from './demos.generated';

function b64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const BUILTIN_DEMOS: LibraryEntry[] = DEMOS.map((d, i) => ({
  id: 'demo:' + d.id,
  name: d.name,
  maker: 'Indigo demo',
  kind: 'demo',
  size: d.size,
  added: i,
  lastPlayed: 0,
  description: d.desc,
  banner: d.art || undefined,
  get bytes() { return b64(d.data); },
} as LibraryEntry));
