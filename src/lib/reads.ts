/**
 * Pure helpers for the on-device read state. No browser or Next.js imports, so vitest can
 * cover them; the IndexedDB plumbing lives in readStore.ts.
 */

/**
 * Unsaved items published longer ago than this are left out of the timeline, skipped on ingest
 * and deleted by every full poll; the local read set follows the same window. Saved items stay.
 */
export const RETENTION_DAYS = 1;

export type ReadEntry = { readAt: number; synced: boolean };
export type ReadMap = Map<number, ReadEntry>;

/** Ids read on this device that the server has not been told about yet. */
export function pendingIds(reads: ReadMap): number[] {
  const out: number[] = [];
  for (const [id, e] of reads) if (!e.synced) out.push(id);
  return out;
}

/** Synced entries past the retention window; the server has forgotten the item anyway. */
export function staleIds(reads: ReadMap, now: number, days = RETENTION_DAYS): number[] {
  const cutoff = now - days * 86_400_000;
  const out: number[] = [];
  for (const [id, e] of reads) if (e.synced && e.readAt < cutoff) out.push(id);
  return out;
}

type HasRead = { id: number; readAt: string | null };

/** Read on the server or on this device. */
export function isRead(item: HasRead, reads: ReadMap): boolean {
  return !!item.readAt || reads.has(item.id);
}

/**
 * The unread view drops items this device has read; every other view keeps them. Items in
 * `kept` (read by scrolling past) stay where they are, so the page does not jump under the
 * reader's thumb; they go at the next load.
 */
export function applyLocalReads<T extends HasRead>(
  items: T[],
  reads: ReadMap,
  show: "unread" | "all" | "saved",
  kept?: ReadonlySet<number>,
): T[] {
  if (show !== "unread") return items;
  return items.filter((i) => !reads.has(i.id) || !!kept?.has(i.id));
}

/**
 * Splits a newest-first list at local midnight, so a story from yesterday cannot be read as
 * today's. Stories without a publish time count as today.
 */
export function splitByDay<T extends { publishedAt: string | null }>(
  items: T[],
  now = Date.now(),
): { today: T[]; earlier: T[] } {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const start = midnight.getTime();
  const today: T[] = [];
  const earlier: T[] = [];
  for (const i of items) {
    (!i.publishedAt || new Date(i.publishedAt).getTime() >= start ? today : earlier).push(i);
  }
  return { today, earlier };
}

/** Per-source counts over the items actually on screen, keeping the server's source order. */
export function countBySource<S extends { id: number }>(
  sources: S[],
  visible: { sourceId: number }[],
): (S & { count: number })[] {
  const n = new Map<number, number>();
  for (const v of visible) n.set(v.sourceId, (n.get(v.sourceId) ?? 0) + 1);
  return sources.map((s) => ({ ...s, count: n.get(s.id) ?? 0 }));
}
