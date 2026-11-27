import { describe, expect, it } from "vitest";
import {
  applyLocalReads,
  countBySource,
  isRead,
  pendingIds,
  RETENTION_DAYS,
  splitByDay,
  staleIds,
  type ReadMap,
} from "../reads";

const DAY = 86_400_000;
const reads: ReadMap = new Map([
  [1, { readAt: 1_000, synced: false }],
  [2, { readAt: 2_000, synced: true }],
]);

describe("on-device read state", () => {
  it("lists only unsynced ids as pending", () => {
    expect(pendingIds(reads)).toEqual([1]);
    expect(pendingIds(new Map())).toEqual([]);
  });

  it("treats server readAt or a local entry as read", () => {
    expect(isRead({ id: 1, readAt: null }, reads)).toBe(true);
    expect(isRead({ id: 3, readAt: "2026-01-01T00:00:00Z" }, reads)).toBe(true);
    expect(isRead({ id: 3, readAt: null }, reads)).toBe(false);
  });

  it("hides local reads in the unread view only", () => {
    const items = [
      { id: 1, readAt: null },
      { id: 3, readAt: null },
    ];
    expect(applyLocalReads(items, reads, "unread").map((i) => i.id)).toEqual([3]);
    expect(applyLocalReads(items, reads, "all").map((i) => i.id)).toEqual([1, 3]);
    expect(applyLocalReads(items, reads, "saved").map((i) => i.id)).toEqual([1, 3]);
  });

  it("recounts sources from what is on screen, keeping order and zeroes", () => {
    const sources = [
      { id: 10, name: "A" },
      { id: 20, name: "B" },
    ];
    expect(countBySource(sources, [{ sourceId: 20 }, { sourceId: 20 }])).toEqual([
      { id: 10, name: "A", count: 0 },
      { id: 20, name: "B", count: 2 },
    ]);
  });

  it("prunes synced entries past retention but never pending ones", () => {
    const now = 100 * DAY;
    const old: ReadMap = new Map([
      [1, { readAt: now - (RETENTION_DAYS + 1) * DAY, synced: true }],
      [2, { readAt: now - (RETENTION_DAYS + 1) * DAY, synced: false }],
      [3, { readAt: now - (RETENTION_DAYS - 1) * DAY, synced: true }],
    ]);
    expect(staleIds(old, now)).toEqual([1]);
  });
});

describe("splitByDay", () => {
  it("splits at local midnight and keeps undated stories with today", () => {
    const now = new Date(2026, 10, 25, 9, 0).getTime();
    const at = (h: number, d = 25) => new Date(2026, 10, d, h, 0).toISOString();
    const list = [
      { id: 1, publishedAt: at(8) },
      { id: 2, publishedAt: at(0) },
      { id: 3, publishedAt: null },
      { id: 4, publishedAt: at(23, 24) },
    ];
    const { today, earlier } = splitByDay(list, now);
    expect(today.map((i) => i.id)).toEqual([1, 2, 3]);
    expect(earlier.map((i) => i.id)).toEqual([4]);
  });
});

describe("applyLocalReads with scroll-read stories", () => {
  it("keeps a kept story in the unread view and still drops other local reads", () => {
    const items = [1, 2, 3].map((id) => ({ id, readAt: null }));
    const reads = new Map([
      [1, { readAt: 1, synced: false }],
      [2, { readAt: 1, synced: false }],
    ]);
    const out = applyLocalReads(items, reads, "unread", new Set([2]));
    expect(out.map((i) => i.id)).toEqual([2, 3]);
  });
});
