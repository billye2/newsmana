import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { items, sources, type Source } from "@/db/schema";
import { canonicalUrl } from "./canonical";
import { fetchers } from "./fetchers";

export const RETENTION_DAYS = 30;

export type SourceResult = {
  sourceId: number;
  name: string;
  fetched: number;
  inserted: number;
  error?: string;
};

/** Fetch one source and upsert its items. Never throws: errors land in sources.last_error. */
export async function pollSource(source: Source): Promise<SourceResult> {
  const db = getDb();
  const result: SourceResult = { sourceId: source.id, name: source.name, fetched: 0, inserted: 0 };
  try {
    const raw = await fetchers[source.kind](source);
    result.fetched = raw.length;

    // Dedupe within the batch: ON CONFLICT DO UPDATE cannot touch the same row twice.
    const byCanonical = new Map<string, (typeof raw)[number]>();
    for (const r of raw) {
      const c = canonicalUrl(r.url);
      if (!byCanonical.has(c)) byCanonical.set(c, r);
    }
    const canonicals = [...byCanonical.keys()];

    if (canonicals.length) {
      const existing = await db
        .select({ canonicalUrl: items.canonicalUrl })
        .from(items)
        .where(inArray(items.canonicalUrl, canonicals));
      const existingSet = new Set(existing.map((e) => e.canonicalUrl));
      result.inserted = canonicals.filter((c) => !existingSet.has(c)).length;

      await db
        .insert(items)
        .values(
          [...byCanonical.entries()].map(([canonical, r]) => ({
            sourceId: source.id,
            canonicalUrl: canonical,
            url: r.url,
            title: r.title.slice(0, 500),
            summary: r.summary ?? null,
            publishedAt: r.publishedAt ?? new Date(),
            meta: r.meta ?? {},
          })),
        )
        .onConflictDoUpdate({
          target: items.canonicalUrl,
          // Refresh volatile fields (HN points, view counts); never touch read/saved state or the owning source.
          set: {
            title: sql`excluded.title`,
            summary: sql`excluded.summary`,
            meta: sql`excluded.meta`,
          },
        });
    }

    await db
      .update(sources)
      .set({ lastFetchedAt: new Date(), lastError: null })
      .where(eq(sources.id, source.id));
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    await db
      .update(sources)
      .set({ lastFetchedAt: new Date(), lastError: result.error.slice(0, 500) })
      .where(eq(sources.id, source.id));
  }
  return result;
}

/** Poll every enabled source (sequentially per source, sources in parallel), then prune. */
export async function pollAll(): Promise<{ results: SourceResult[]; pruned: number }> {
  const db = getDb();
  const enabled = await db.select().from(sources).where(eq(sources.enabled, true));
  const results = await Promise.all(enabled.map(pollSource));
  const pruned = await pruneOld();
  return { results, pruned };
}

/** Delete unsaved items older than the retention window. */
export async function pruneOld(): Promise<number> {
  const db = getDb();
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000);
  const deleted = await db
    .delete(items)
    .where(and(isNull(items.savedAt), lt(items.publishedAt, cutoff)))
    .returning({ id: items.id });
  return deleted.length;
}
