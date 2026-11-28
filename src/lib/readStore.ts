/**
 * On-device read state in IndexedDB, exposed to React through useSyncExternalStore.
 *
 * A click writes here and nowhere else. Pending entries reach the server in one batch
 * (`flush`) when the app opens, when it comes back to the foreground, or from the sync
 * button. If IndexedDB is unavailable the in-memory map still works for the session.
 */
import { useSyncExternalStore } from "react";
import { syncReads } from "@/app/actions";
import { pendingIds, staleIds, type ReadEntry, type ReadMap } from "./reads";

const DB_NAME = "toolmana";
const STORE = "reads";
const DB_VERSION = 1;

/** `kept`: ids read by scrolling past or opening this session; the unread view leaves them in place. */
type Snapshot = { loaded: boolean; reads: ReadMap; kept: ReadonlySet<number> };

let reads: ReadMap = new Map();
let kept: ReadonlySet<number> = new Set();
let snapshot: Snapshot = { loaded: false, reads, kept };
const SERVER_SNAPSHOT: Snapshot = { loaded: false, reads: new Map(), kept: new Set() };
const listeners = new Set<() => void>();

function emit() {
  snapshot = { loaded: snapshot.loaded, reads, kept };
  for (const l of listeners) l();
}

/* ---------- IndexedDB ---------- */

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/** Run one readwrite/readonly transaction; swallows failures so the UI never depends on the disk. */
async function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      let result: T | undefined;
      if (req) req.onsuccess = () => (result = req.result);
      t.oncomplete = () => resolve(result);
      t.onerror = () => resolve(undefined);
      t.onabort = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

let loadPromise: Promise<void> | null = null;

/** Read the whole store into memory once, dropping entries the server has already pruned. */
function load(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const db = await openDb();
    if (db) {
      const map: ReadMap = new Map();
      await new Promise<void>((resolve) => {
        try {
          const t = db.transaction(STORE, "readonly");
          const req = t.objectStore(STORE).openCursor();
          req.onsuccess = () => {
            const c = req.result;
            if (!c) return;
            const v = c.value as ReadEntry;
            if (typeof c.key === "number" && v && typeof v.readAt === "number")
              map.set(c.key, { readAt: v.readAt, synced: !!v.synced });
            c.continue();
          };
          t.oncomplete = () => resolve();
          t.onerror = () => resolve();
          t.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
      // Entries written during the load (a fast first click) win over what was on disk.
      for (const [id, e] of reads) map.set(id, e);
      reads = map;
      const stale = staleIds(reads, Date.now());
      if (stale.length) {
        for (const id of stale) reads.delete(id);
        void tx("readwrite", (s) => {
          for (const id of stale) s.delete(id);
        });
      }
    }
    snapshot = { loaded: true, reads, kept };
    for (const l of listeners) l();
  })();
  return loadPromise;
}

/* ---------- React binding ---------- */

function subscribe(cb: () => void) {
  listeners.add(cb);
  void load();
  return () => {
    listeners.delete(cb);
  };
}
const getSnapshot = () => snapshot;
const getServerSnapshot = () => SERVER_SNAPSHOT;

/** `loaded` is false on the server and until IndexedDB has been read once. */
export function useReads(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/* ---------- mutations ---------- */

/** `keep` leaves the story on screen in the unread view until the next load (scroll-reads). */
export function markRead(id: number, keep = false) {
  if (reads.has(id)) return;
  if (keep) kept = new Set(kept).add(id);
  const entry: ReadEntry = { readAt: Date.now(), synced: false };
  reads = new Map(reads).set(id, entry);
  emit();
  void tx("readwrite", (s) => s.put(entry, id));
}

/** Stop holding scroll-read stories in place; the unread view drops them at once. */
export function clearKept() {
  if (!kept.size) return;
  kept = new Set();
  emit();
}

/** Forget a local read. Returns true when the server had been told, so the caller must undo it there too. */
export function markUnread(id: number): boolean {
  const e = reads.get(id);
  if (!e) return false;
  reads = new Map(reads);
  reads.delete(id);
  emit();
  void tx("readwrite", (s) => s.delete(id));
  return e.synced;
}

function markSynced(ids: number[]) {
  const next = new Map(reads);
  const now = Date.now();
  for (const id of ids) {
    const e = next.get(id);
    if (e) next.set(id, { readAt: e.readAt, synced: true });
  }
  reads = next;
  emit();
  void tx("readwrite", (s) => {
    for (const id of ids) {
      const e = reads.get(id);
      if (e) s.put({ readAt: e.readAt || now, synced: true }, id);
    }
  });
}

/* ---------- sync ---------- */

let inFlight: Promise<number> | null = null;

/** Push every pending read to the server in one call. Resolves with the number sent. Concurrent calls share one push. */
export function flush(): Promise<number> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    await load();
    const ids = pendingIds(reads);
    if (!ids.length) return 0;
    await syncReads(ids);
    markSynced(ids);
    return ids.length;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
