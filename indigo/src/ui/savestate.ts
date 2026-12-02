// Save states: compress the machine snapshot and keep it in IndexedDB.
import type { System } from '../emu/system';
import { storage } from './storage';

async function gzip(data: Uint8Array): Promise<Uint8Array | null> {
  const CS = (globalThis as any).CompressionStream;
  if (!CS) return null;
  try {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CS('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

async function gunzip(data: Uint8Array): Promise<Uint8Array> {
  const DS = (globalThis as any).DecompressionStream;
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DS('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface SavedState { when: number; thumb: string; ram: Uint8Array; aram: Uint8Array; zipped: boolean; state: any; }

export async function saveStateTo(key: string, sys: System, thumb: string): Promise<number> {
  const snap = sys.saveState();
  const zr = await gzip(snap.ram), za = await gzip(snap.aram);
  const zipped = !!(zr && za);
  const rec: SavedState = { when: Date.now(), thumb, ram: zipped ? zr! : snap.ram, aram: zipped ? za! : snap.aram, zipped, state: snap.state };
  await storage.putState(key, rec);
  return rec.ram.length + rec.aram.length;
}

export async function loadStateFrom(key: string, sys: System): Promise<boolean> {
  const rec = (await storage.state(key)) as SavedState | undefined;
  if (!rec) return false;
  const ram = rec.zipped ? await gunzip(rec.ram) : rec.ram;
  const aram = rec.zipped ? await gunzip(rec.aram) : rec.aram;
  sys.loadState({ version: 1, ram, aram, state: rec.state });
  return true;
}

export async function stateInfo(key: string): Promise<{ when: number; thumb: string } | null> {
  const rec = (await storage.state(key)) as SavedState | undefined;
  return rec ? { when: rec.when, thumb: rec.thumb } : null;
}
