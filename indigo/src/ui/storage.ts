// IndexedDB storage for the game library, memory cards and save states.
// Every call tolerates a missing or blocked database (private windows, sandboxes).

export interface LibraryEntry {
  id: string;
  name: string;
  maker: string;
  kind: 'dol' | 'elf' | 'disc' | 'demo';
  size: number;
  added: number;
  lastPlayed: number;
  banner?: string;        // data URL
  gameId?: string;        // disc ID (e.g. "GXXE01")
  bytes?: Uint8Array;     // small programs are kept
  description?: string;
}

const DB_NAME = 'indigo-gc';
let dbp: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('games')) d.createObjectStore('games', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('cards')) d.createObjectStore('cards');
        if (!d.objectStoreNames.contains('states')) d.createObjectStore('states');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  return db().then((d) => new Promise<T | undefined>((resolve) => {
    if (!d) { resolve(undefined); return; }
    try {
      const tx = d.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => resolve(undefined);
    } catch { resolve(undefined); }
  }));
}

export const storage = {
  async games(): Promise<LibraryEntry[]> { return (await run<LibraryEntry[]>('games', 'readonly', s => s.getAll())) ?? []; },
  async putGame(e: LibraryEntry): Promise<void> { await run('games', 'readwrite', s => s.put(e)); },
  async deleteGame(id: string): Promise<void> { await run('games', 'readwrite', s => s.delete(id)); },
  async card(slot: string): Promise<Uint8Array | undefined> { return run<Uint8Array>('cards', 'readonly', s => s.get(slot)); },
  async putCard(slot: string, data: Uint8Array): Promise<void> { await run('cards', 'readwrite', s => s.put(data, slot)); },
  async deleteCard(slot: string): Promise<void> { await run('cards', 'readwrite', s => s.delete(slot)); },
  async state(key: string): Promise<any> { return run('states', 'readonly', s => s.get(key)); },
  async putState(key: string, v: any): Promise<void> { await run('states', 'readwrite', s => s.put(v, key)); },
};
